import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

test('主 Bot 提示词包含新任务启动 Bot 并同步更新记忆文档的规则', () => {
  const patchPath = resolve(import.meta.dir, 'ds-bot-team.patch')
  const patch = readFileSync(patchPath, 'utf8')
  expect(patch).toContain('starts a new task')
  expect(patch).toContain('call create_bot to launch a new Bot')
  expect(patch).toContain('bot_remember')
})
