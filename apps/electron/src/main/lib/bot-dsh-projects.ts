import { isAbsolute } from 'node:path'
import WebSocket from 'ws'
import type { DshConnection } from './bot-dsh-history'

type DshWorkspace = { workspaceId: string; title: string; path: string }

async function readWorkspaces({ origin, cookie }: DshConnection): Promise<DshWorkspace[]> {
  const url = new URL('/api/remote.mux', origin)
  url.protocol = 'ws:'
  const socket = new WebSocket(url.href, { headers: { cookie }, handshakeTimeout: 20_000 })
  const streamId = 'copis-projects'
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<DshWorkspace[]>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('读取创造模式项目超时')), 20_000)
      socket.once('open', () => {
        socket.send(JSON.stringify({ type: 'open', streamId, endpoint: 'workspace/follow', payload: { args: {} } }))
      })
      socket.once('message', data => {
        try {
          const frame = JSON.parse(data.toString())
          if (frame.streamId !== streamId || frame.type !== 'item' || frame.value?.type !== 'baseline'
            || !Array.isArray(frame.value.value?.items)) {
            throw new Error('创造模式未返回项目列表')
          }
          resolve(frame.value.value.items)
        } catch (error) {
          reject(error)
        }
      })
      socket.on('error', reject)
      socket.once('close', () => reject(new Error('创造模式项目服务已断开')))
    })
  } finally {
    clearTimeout(timer)
    socket.close()
  }
}

export function createBotDshProjectReader(connect: () => Promise<DshConnection>) {
  return async (projectId?: unknown) => {
    const projects = (await readWorkspaces(await connect())).filter(item => isAbsolute(item.path))
    if (projectId === undefined) {
      return { projects: projects.map(item => ({ project_id: item.workspaceId, title: item.title })) }
    }
    const project = projects.find(item => item.workspaceId === projectId)
    if (!project) throw new Error('找不到创造模式项目，请重新列出项目并选择')
    return { work_dir: project.path }
  }
}
