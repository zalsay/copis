import { expect, test } from 'bun:test'

const electronEntry = Bun.file(new URL('../index.ts', import.meta.url))

test('DSH 启动不连接旧 IM，也不注册唤醒重连；手动连接仍可在退出时清理', async () => {
  const source = await electronEntry.text()
  expect(source).not.toContain('startAllBridges')
  expect(source).not.toContain('startBridgeSelfHealing')
  expect(source).toContain('stopAllBridges()')
})

test('默认 Rust 构建不启动旧桌面支付轮询器', async () => {
  const rust = new URL('../../../../../native/http-api-server/', import.meta.url)
  const entry = await Bun.file(new URL('src/main.rs', rust)).text()
  const manifest = Bun.TOML.parse(await Bun.file(new URL('Cargo.toml', rust)).text()) as { features?: { default?: string[] } }
  expect(manifest.features?.default ?? []).not.toContain('legacy-desktop-payment-poller')
  expect(entry).toMatch(/if cfg!\(feature = "legacy-desktop-payment-poller"\) \{\s*start_desktop_payment_poller\(/)
})

test('Given 旧任务、日程与定时任务 IPC 已停用 When 创造模式启动 Then 不挂载对应的加载器和界面', async () => {
  const ipcSource = await Bun.file(new URL('../ipc.ts', import.meta.url)).text()
  const appSource = await Bun.file(new URL('../../renderer/App.tsx', import.meta.url)).text()
  const rendererEntry = await Bun.file(new URL('../../renderer/main.tsx', import.meta.url)).text()
  expect(ipcSource).not.toContain('registerPlanningIpcHandlers')
  expect(ipcSource).not.toContain('registerAutomationIpcHandlers')
  expect(appSource).not.toContain('PlanningReminderRail')
  expect(rendererEntry).not.toMatch(/<(PlanningInitializer|AutomationInitializer|PlanningWindowApp)\b/)
})
