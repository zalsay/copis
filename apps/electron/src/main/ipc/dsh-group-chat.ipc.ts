/**
 * DSH 群聊专属 IPC 通道注册层
 * 
 * 严格遵守零交叉原则，使用 DSH_GROUP_CHAT_IPC_CHANNELS，绝不与 chatrooms.ipc.ts 交叉。
 */

import { ipcMain, BrowserWindow } from 'electron'
import {
  DSH_GROUP_CHAT_IPC_CHANNELS,
  type DshCreateGroupInput,
  type DshSharedRoomCommand,
  type DshUpdateGroupInput,
  type DshPostMessageInput,
  type DshCreateTaskInput,
  type DshUpdateTaskInput,
  type DshDecomposeTaskInput,
  type DshGroupChatAgent,
  type DshUpdateAgentModelInput,
} from '@copis/shared'
import { createAttachmentTransfer, type AttachmentPublicCommand } from '../lib/dsh-group-chat/attachment-transfer'
import { DshGroupChatService } from '../lib/dsh-group-chat/dsh-group-chat-service'

let sharedService: DshGroupChatService | null = null

export function getDshGroupChatService(): DshGroupChatService {
  if (!sharedService) {
    sharedService = new DshGroupChatService()
    // 监听实时事件并广播到渲染进程
    sharedService.addEventListener((event) => {
      const windows = BrowserWindow.getAllWindows()
      for (const win of windows) {
        if (!win.isDestroyed()) {
          win.webContents.send(DSH_GROUP_CHAT_IPC_CHANNELS.EVENT_STREAM, event)
        }
      }
    })
  }
  return sharedService
}

export function registerDshGroupChatIpcHandlers(): void {
  const service = getDshGroupChatService()
  void import('../lib/dsh-group-chat/shared-room-executor-service').then(module => module.startSharedRoomExecutorService()).catch(() => { console.warn('[共享群] 执行器启动失败') })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.SHARED_ROOM_COMMAND, async (event, expectedUserId: string, command: DshSharedRoomCommand | AttachmentPublicCommand) => {
    const { getMainWindow } = await import('../index')
    const main = getMainWindow()
    if (!main || main.isDestroyed() || main.webContents !== event.sender || event.senderFrame !== main.webContents.mainFrame) {
      throw new Error('共享群仅允许 Copis 主窗口顶层调用')
    }
    const { getWorkingApiClient } = await import('../lib/working-api-service')
    const { getHttpApiInternalToken } = await import('../lib/http-api-server')
    const allowed = ['list', 'create', 'join', 'removeMember', 'leave', 'dissolve', 'detail', 'events', 'unreadEvents', 'readRoom', 'messages', 'send', 'agentOptions', 'registerAgent', 'removeAgent', 'roomModelOptions', 'setRoomModel', 'uploadAttachment', 'downloadAttachment']
    if (!command || typeof command !== 'object' || !allowed.includes(command.action)) throw new Error('共享群命令无效')
    if (command.action === 'readRoom' || command.action === 'unreadEvents') {
      if (command.action === 'readRoom' && (!main.isFocused() || !main.isVisible() || main.isMinimized())) return null
      const key = command.action === 'readRoom' ? 'seq' : 'afterSeq'
      const seq = command.action === 'readRoom' ? command.seq : command.afterSeq
      if (Object.keys(command).some(field => !['action', 'roomId', key].includes(field)) ||
          typeof command.roomId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(command.roomId) ||
          !Number.isSafeInteger(seq) || seq < 0) throw new Error('共享群未读参数无效')
    }
    const client = getWorkingApiClient()
    if (command.action === 'unreadEvents') {
      const events = await client.sharedRoomCommand(expectedUserId, command, getHttpApiInternalToken())
      // 原生侧栏和内嵌网页获得焦点时，主渲染页面的 document.hasFocus() 可能仍为 false。
      return { events, windowFocused: BrowserWindow.getAllWindows().some(win => !win.isDestroyed() && win.isFocused()) }
    }
    if (command.action === 'uploadAttachment' || command.action === 'downloadAttachment') {
      const fields = command.action === 'uploadAttachment' ? ['action', 'roomId', 'name', 'mimeType', 'bytes'] : ['action', 'roomId', 'attachmentId']
      if (Object.keys(command).some(key => !fields.includes(key))) throw new Error('附件参数无效')
      if (!client.getCachedUser() || String(client.getCachedUser()?.id) !== expectedUserId) throw new Error('共享群账号已切换，请重新打开')
      const transfer = createAttachmentTransfer({
        revision: () => client.getIdentityRevision(),
        command: internal => client.sharedRoomCommand(expectedUserId, internal, getHttpApiInternalToken()),
      })
      return command.action === 'uploadAttachment' ? transfer.upload(command) : transfer.download(command)
    }
    if (command.action === 'roomModelOptions' || command.action === 'setRoomModel') {
      const revision = client.getIdentityRevision()
      const executor = await import('../lib/dsh-group-chat/shared-room-executor-service')
      const { getRoomModelCatalog } = await import('../lib/dsh-group-chat/shared-room-model-runtime')
      return executor.getSharedRoomAgents().modelCommand(expectedUserId, command, revision, {
        detail: roomId => client.sharedRoomCommand(expectedUserId, {action:'detail', roomId}, getHttpApiInternalToken()),
        catalog: getRoomModelCatalog, active: executor.activeRoomModel, prepare: executor.prepareRoomModelChange,
      })
    }
    if (command.action === 'agentOptions' || command.action === 'registerAgent' || command.action === 'removeAgent') {
      const identityRevision = client.getIdentityRevision()
      const executor = await import('../lib/dsh-group-chat/shared-room-executor-service')
      const agents = executor.getSharedRoomAgents()
      const before = command.action === 'agentOptions' ? JSON.stringify(agents.executorBindings(expectedUserId)) : ''
      if (command.action === 'removeAgent') executor.suspendSharedRoomExecutors(command.roomId)
      try { return await agents.command(expectedUserId, command, identityRevision) }
      finally {
        if (command.action === 'removeAgent') executor.refreshSharedRoomExecutors(command.roomId)
        else if (command.action !== 'agentOptions' || JSON.stringify(agents.executorBindings(expectedUserId)) !== before) executor.refreshSharedRoomExecutors()
      }
    }
    if (command.action === 'leave' || command.action === 'dissolve') {
      const executor = await import('../lib/dsh-group-chat/shared-room-executor-service')
      const revision = client.getIdentityRevision()
      executor.suspendSharedRoomExecutors(command.roomId)
      try {
        const result = await client.sharedRoomCommand(expectedUserId, command, getHttpApiInternalToken())
        if (command.action === 'dissolve') {
          if (!result || typeof result !== 'object' || (result as {roomId?:unknown}).roomId !== command.roomId) throw new Error('共享群解散回执不匹配')
          await executor.getSharedRoomAgents().removeRoomBindings(expectedUserId,command.roomId,revision)
        }
        return result
      } finally { executor.refreshSharedRoomExecutors(command.roomId) }
    }
    return client.sharedRoomCommand(expectedUserId, command, getHttpApiInternalToken())
  })

  // 0. 创造模式专属工作区
  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.LIST_CREATION_WORKSPACES, () => {
    return service.listCreationWorkspaces()
  })

  // 1. 群组与会话管理
  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.LIST_GROUPS, () => {
    return service.listGroups()
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.GET_GROUP, (_event, groupId: string) => {
    return service.getGroup(groupId)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.CREATE_GROUP, (_event, input: DshCreateGroupInput) => {
    return service.createGroup(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.UPDATE_GROUP, (_event, input: DshUpdateGroupInput) => {
    return service.updateGroup(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.DELETE_GROUP, (_event, groupId: string) => {
    return service.deleteGroup(groupId)
  })

  ipcMain.handle(
    DSH_GROUP_CHAT_IPC_CHANNELS.ADD_AGENT,
    (_event, groupId: string, agent: Omit<DshGroupChatAgent, 'addedAt'>) => {
      return service.addAgent(groupId, agent)
    }
  )

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.REMOVE_AGENT, (_event, groupId: string, agentId: string) => {
    return service.removeAgent(groupId, agentId)
  })

  ipcMain.handle(
    DSH_GROUP_CHAT_IPC_CHANNELS.UPDATE_AGENT_RESPONSIBILITY,
    (_event, groupId: string, agentId: string, responsibility: string) => {
      return service.updateAgentResponsibility(groupId, agentId, responsibility)
    }
  )

  ipcMain.handle(
    DSH_GROUP_CHAT_IPC_CHANNELS.UPDATE_AGENT_MODEL,
    (_event, input: DshUpdateAgentModelInput) => {
      return service.updateAgentModel(input)
    }
  )

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.GET_AVAILABLE_MODELS, () => {
    return service.getAvailableModels()
  })

  // 2. 消息流收发与已读标记
  ipcMain.handle(
    DSH_GROUP_CHAT_IPC_CHANNELS.GET_MESSAGES,
    (_event, groupId: string, limit?: number, beforeSeq?: number) => {
      return service.getMessages(groupId, limit, beforeSeq)
    }
  )

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.POST_MESSAGE, (_event, input: DshPostMessageInput) => {
    return service.postMessage(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.MARK_READ, (_event, groupId: string, readSeq: number) => {
    service.markRead(groupId, readSeq)
    return true
  })

  // 3. 任务看板管理
  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.GET_TASKS, (_event, groupId: string) => {
    return service.getTasks(groupId)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.CREATE_TASK, (_event, input: DshCreateTaskInput) => {
    return service.createTask(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.UPDATE_TASK, (_event, input: DshUpdateTaskInput) => {
    return service.updateTask(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.DECOMPOSE_TASKS, (_event, input: DshDecomposeTaskInput) => {
    return service.decomposeTasks(input)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.ARCHIVE_TASK, (_event, groupId: string, taskId: string) => {
    return service.archiveTask(groupId, taskId)
  })

  // 4. 执行轨迹查询与停止
  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.GET_INVOCATION, (_event, groupId: string, invocationId: string) => {
    return service.getInvocation(groupId, invocationId)
  })

  ipcMain.handle(DSH_GROUP_CHAT_IPC_CHANNELS.STOP_INVOCATION, async (_event, groupId: string, invocationId: string) => {
    return service.stopInvocation(groupId, invocationId)
  })
}
