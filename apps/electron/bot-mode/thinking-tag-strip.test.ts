import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

test('助理回复展示前会剥离网关内联的 thinking 标签', () => {
  const patch = readFileSync(resolve(import.meta.dir, 'ds-bot-team.patch'), 'utf8')
  // 客户端复用 host 的 stripReasoning，统一处理 <think>/<thinking> 标记
  expect(patch).toContain("import { stripReasoning } from '../host/text.js'")
  expect(patch).toContain('export { stripToolCallTags, stripReasoning }')
  // 私聊会话转录（已提交与流式回复）与气泡渲染都应用剥离
  expect(patch.match(/stripReasoning\(stripToolCallTags\(block\.text\)\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
  expect(patch).toContain('stripReasoning(stripToolCallTags(text))')
  // 侧边栏预览也清理
  expect(patch).toContain('stripReasoning(stripHeader(text))')
})
