import { expect, test } from 'bun:test'
import { appendChiefProjectGuidance, assistantCopy, MAIN_ASSISTANT, migrateMainAssistant, migrateMainAssistantIcon } from './assistant-copy.mjs'

test('助理界面用语在插入会话名等参数之前转换', () => {
  expect(assistantCopy('Bots · {count}')).toBe('助理 · {count}')
  expect(assistantCopy('正在设置你的主 Bot…')).toBe('正在设置你的主助理…')
  expect(assistantCopy('这个 Bot 的名字是「{name}」')).toBe('这个助理的名字是「{name}」')
  expect(assistantCopy('New Bot “{name}”')).toBe('New 助理 “{name}”')
  expect(assistantCopy('DS Bot')).toBe('Copis 助理')
  expect(assistantCopy('BotFather /newbot')).toBe('BotFather /newbot')
})

test('升级旧版默认主助理的名称和职责并保持原 ID', () => {
  const primary = { id: 'main', name: 'Chief', role: 'Chief of Staff' }
  const other = { id: 'secondary', name: 'Chief', role: 'Chief of Staff' }
  const state = { mainBotIds: ['main', 'secondary'], bots: { main: primary, secondary: other } }
  expect(migrateMainAssistant(state)).toBe(true)
  expect(primary).toEqual({ id: 'main', ...MAIN_ASSISTANT })
  expect(other).toEqual({ id: 'secondary', name: 'Chief', role: 'Chief of Staff' })
  expect(migrateMainAssistant(state)).toBe(false)
})

test('保留自定义主助理与已被占用的主管名称', () => {
  const state = {
    mainBotIds: ['main'],
    bots: {
      main: { name: 'Chief', role: '我的自定义角色' },
      other: { name: '主管', role: '另一名助理' },
    },
  }
  expect(migrateMainAssistant(state)).toBe(false)
  state.bots.main.role = 'Chief of Staff'
  expect(migrateMainAssistant(state)).toBe(false)
  expect(state.bots.main).toEqual({ name: 'Chief', role: 'Chief of Staff' })
})

test('主管已有的首次问候在原消息末尾追加一次项目迁移提示', () => {
  const original = '你好，我会帮你统筹 Bot 团队；需要做决定或协调任务时，随时来找我。你想先让团队帮你做什么？'
  const updated = appendChiefProjectGuidance(original)
  expect(updated).toBe('你好，我会帮你统筹助理团队；需要做决定或协调任务时，随时来找我。你想先让团队帮你做什么？\n\n你也可以把创造模式里的项目迁移到助理模式。告诉我项目名，我可以为它创建专属助理，并继续使用原项目目录。')
  expect(appendChiefProjectGuidance(updated)).toBe(updated)
  expect(appendChiefProjectGuidance('你想先让团队帮你做什么？')).toBe('你想先让团队帮你做什么？')
})

test('Given 旧团队主助理为默认 whale 或无头像且未迁移 When 执行图标迁移 Then 写入 Mais 图标且不影响其他助理', () => {
  const iconDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  const primary = { id: 'main', avatar: { shape: 'whale' } }
  const secondary = { id: 'worker', avatar: { shape: 'whale' } }
  const state = {
    mainBotIds: ['main'],
    bots: { main: primary, worker: secondary },
  }
  expect(migrateMainAssistantIcon(state, iconDataUrl)).toBe(true)
  expect(primary.avatar).toEqual({ shape: 'whale', image: iconDataUrl })
  expect(secondary.avatar).toEqual({ shape: 'whale' })
  expect(state.copisMainIconStored).toBe(true)
  expect(state.copisMainIcon).toBe(iconDataUrl)
})

test('Given 已完成一次图标迁移 When 用户手动切回 whale 或清除图片后再次加载 Then 不覆盖用户选择', () => {
  const oldIconDataUrl = 'data:image/svg+xml;base64,OLD'
  const newIconDataUrl = 'data:image/svg+xml;base64,NEW'
  const sameVersionState = {
    copisMainIconStored: true,
    copisMainIcon: newIconDataUrl,
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'whale' } } },
  }
  expect(migrateMainAssistantIcon(sameVersionState, newIconDataUrl)).toBe(false)
  expect(sameVersionState.bots.main.avatar).toEqual({ shape: 'whale' })

  const updatedVersionState = {
    copisMainIconStored: true,
    copisMainIcon: oldIconDataUrl,
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'whale' } } },
  }
  expect(migrateMainAssistantIcon(updatedVersionState, newIconDataUrl)).toBe(true)
  expect(updatedVersionState.bots.main.avatar).toEqual({ shape: 'whale' })
  expect(updatedVersionState.copisMainIcon).toBe(newIconDataUrl)
})

test('Given 用户此前已迁移为旧版内置 SVG 图标 When 内置图标更新后再次加载 Then 自动同步为新版图标', () => {
  const oldIconDataUrl = 'data:image/svg+xml;base64,OLD_ICON'
  const newIconDataUrl = 'data:image/svg+xml;base64,NEW_ICON'
  const stateWithTrackedVersion = {
    copisMainIconStored: true,
    copisMainIcon: oldIconDataUrl,
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'whale', image: oldIconDataUrl } } },
  }
  expect(migrateMainAssistantIcon(stateWithTrackedVersion, newIconDataUrl)).toBe(true)
  expect(stateWithTrackedVersion.bots.main.avatar).toEqual({ shape: 'whale', image: newIconDataUrl })
  expect(stateWithTrackedVersion.copisMainIcon).toBe(newIconDataUrl)

  const stateFromFirstMigration = {
    copisMainIconStored: true,
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'whale', image: oldIconDataUrl } } },
  }
  expect(migrateMainAssistantIcon(stateFromFirstMigration, newIconDataUrl)).toBe(true)
  expect(stateFromFirstMigration.bots.main.avatar).toEqual({ shape: 'whale', image: newIconDataUrl })
  expect(stateFromFirstMigration.copisMainIcon).toBe(newIconDataUrl)
})

test('Given 旧团队主助理已设置自定义照片或非 whale 角色 When 执行图标迁移 Then 保留原有头像并标记已迁移', () => {
  const iconDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  const customPhotoState = {
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'whale', image: 'data:image/png;base64,AAAA' } } },
  }
  expect(migrateMainAssistantIcon(customPhotoState, iconDataUrl)).toBe(true)
  expect(customPhotoState.bots.main.avatar).toEqual({ shape: 'whale', image: 'data:image/png;base64,AAAA' })
  expect(customPhotoState.copisMainIconStored).toBe(true)
  expect(customPhotoState.copisMainIcon).toBe(iconDataUrl)

  const customShapeState = {
    mainBotIds: ['main'],
    bots: { main: { id: 'main', avatar: { shape: 'star' } } },
  }
  expect(migrateMainAssistantIcon(customShapeState, iconDataUrl)).toBe(true)
  expect(customShapeState.bots.main.avatar).toEqual({ shape: 'star' })
  expect(customShapeState.copisMainIconStored).toBe(true)
  expect(customShapeState.copisMainIcon).toBe(iconDataUrl)
})

test('Given 全新空团队尚未创建主助理 When 执行图标迁移 Then 返回 false 且不提前写入标记', () => {
  const iconDataUrl = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
  const state = { mainBotIds: [], bots: {} }
  expect(migrateMainAssistantIcon(state, iconDataUrl)).toBe(false)
  expect(state.copisMainIconStored).toBeUndefined()
  expect(state.copisMainIcon).toBeUndefined()
})
