import { expect, test } from 'bun:test'
import { appendChiefProjectGuidance, assistantCopy, MAIN_ASSISTANT, migrateMainAssistant } from './assistant-copy.mjs'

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
