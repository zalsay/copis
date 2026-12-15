import { describe, expect, test } from 'bun:test'
import {
  resolveBotWindowPlacement,
  type BotParentWindowReadable,
} from './bot-mode-window-bounds'
import { getDefaultMainWindowSize } from './main-window-lifecycle'

function createParentMock(overrides: Partial<{
  destroyed: boolean
  minimized: boolean
  maximized: boolean
  fullScreen: boolean
  bounds: { x: number; y: number; width: number; height: number }
  normalBounds: { x: number; y: number; width: number; height: number }
}> = {}): BotParentWindowReadable {
  const bounds = overrides.bounds ?? { x: 100, y: 80, width: 1440, height: 920 }
  const normalBounds = overrides.normalBounds ?? bounds
  return {
    isDestroyed: () => overrides.destroyed ?? false,
    isMinimized: () => overrides.minimized ?? false,
    isMaximized: () => overrides.maximized ?? false,
    isFullScreen: () => overrides.fullScreen ?? false,
    getBounds: () => bounds,
    getNormalBounds: () => normalBounds,
  }
}

describe('助理窗口跟随 Copis 主窗口大小', () => {
  test('Given 主窗口为普通窗口状态 When 打开我的助理 Then 沿用主窗口当前的坐标和尺寸', () => {
    const parent = createParentMock({ bounds: { x: 120, y: 60, width: 1560, height: 980 } })
    expect(resolveBotWindowPlacement({ parent })).toEqual({
      bounds: { x: 120, y: 60, width: 1560, height: 980 },
      isMaximized: false,
      isFullScreen: false,
    })
  })

  test('Given 主窗口已最大化 When 打开我的助理 Then 保留正常尺寸并同样最大化', () => {
    const parent = createParentMock({
      maximized: true,
      bounds: { x: -8, y: -8, width: 1936, height: 1056 },
      normalBounds: { x: 160, y: 90, width: 1400, height: 900 },
    })
    expect(resolveBotWindowPlacement({ parent })).toEqual({
      bounds: { x: 160, y: 90, width: 1400, height: 900 },
      isMaximized: true,
      isFullScreen: false,
    })
  })

  test('Given 主窗口处于 Windows 最小化（-32000 哨兵坐标）When 打开我的助理 Then 回退到 normalBounds 而不是缩成最小尺寸', () => {
    const parent = createParentMock({
      minimized: true,
      bounds: { x: -32000, y: -32000, width: 160, height: 28 },
      normalBounds: { x: 200, y: 120, width: 1480, height: 920 },
    })
    expect(resolveBotWindowPlacement({ parent })).toEqual({
      bounds: { x: 200, y: 120, width: 1480, height: 920 },
      isMaximized: false,
      isFullScreen: false,
    })
  })

  test('Given --bot 直接启动且主窗口尚未展示 When 打开我的助理 Then 沿用持久化的最大化状态和尺寸', () => {
    const parent = createParentMock({
      maximized: false,
      bounds: { x: 100, y: 100, width: 1400, height: 900 },
    })
    expect(resolveBotWindowPlacement({
      parent,
      pendingMainWindowMaximize: true,
      savedMainWindowState: { x: 100, y: 100, width: 1400, height: 900, isMaximized: true },
    })).toEqual({
      bounds: { x: 100, y: 100, width: 1400, height: 900 },
      isMaximized: true,
      isFullScreen: false,
    })
  })

  test('Given 主窗口已销毁且无持久化状态 When 打开我的助理 Then 使用与对应平台主窗口一致的默认尺寸和最大化状态', () => {
    const parent = createParentMock({ destroyed: true })
    expect(resolveBotWindowPlacement({ parent, platform: 'win32' })).toEqual({
      bounds: { width: 1440, height: 900 },
      isMaximized: true,
      isFullScreen: false,
    })
    expect(resolveBotWindowPlacement({ parent, platform: 'darwin' })).toEqual({
      bounds: { width: 1400, height: 900 },
      isMaximized: true,
      isFullScreen: false,
    })
    expect(getDefaultMainWindowSize('win32')).toEqual({ width: 1440, height: 900 })
    expect(getDefaultMainWindowSize('darwin')).toEqual({ width: 1400, height: 900 })
  })
})
