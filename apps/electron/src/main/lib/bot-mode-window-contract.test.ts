import { expect, test } from 'bun:test'

test('助理窗口原生关闭请求退出 Copis，返回创造模式的 IPC 保留窗口切换', async () => {
  const source = await Bun.file(new URL('./bot-mode.ts', import.meta.url)).text()
  expect(source).toMatch(/ipc\.on\(RETURN_EVENT,[\s\S]*?returningToCreation = true\s+win\.close\(\)/)
  expect(source).toMatch(/win\.on\('close', \(event\) => \{\s+if \(returningToCreation\) \{\s+returningToCreation = false\s+return\s+\}\s+if \(!showing \|\| getIsQuitting\(\)\) return\s+event\.preventDefault\(\)\s+app\.quit\(\)/)
  expect(source).toMatch(/win\.once\('closed',[\s\S]*?if \(showing && !getIsQuitting\(\)\) onReturn\(\)/)
})
