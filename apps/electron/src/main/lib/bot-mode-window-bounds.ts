import type { MainWindowState } from '../../types'
import { getDefaultMainWindowSize } from './main-window-lifecycle'

export const MIN_BOT_WINDOW_WIDTH = 508
export const MIN_BOT_WINDOW_HEIGHT = 480

export interface BotWindowBounds {
  x?: number
  y?: number
  width: number
  height: number
}

export interface BotWindowPlacement {
  bounds: BotWindowBounds
  isMaximized: boolean
  isFullScreen: boolean
}

export interface BotParentWindowReadable {
  isDestroyed(): boolean
  isMinimized(): boolean
  isMaximized(): boolean
  isFullScreen(): boolean
  getBounds(): { x: number; y: number; width: number; height: number }
  getNormalBounds(): { x: number; y: number; width: number; height: number }
}

export interface ResolveBotWindowPlacementOptions {
  parent: BotParentWindowReadable | null | undefined
  savedMainWindowState?: MainWindowState
  /** 主窗口尚未展示时（如 --bot 直接启动），沿用持久化的最大化偏好 */
  pendingMainWindowMaximize?: boolean
  platform?: NodeJS.Platform
}

function toValidBounds(rect: unknown): { x: number; y: number; width: number; height: number } | undefined {
  if (!rect || typeof rect !== 'object') return undefined
  const candidate = rect as Record<string, unknown>
  const x = Math.round(Number(candidate.x))
  const y = Math.round(Number(candidate.y))
  const width = Math.round(Number(candidate.width))
  const height = Math.round(Number(candidate.height))
  if (![x, y, width, height].every(Number.isFinite)) return undefined
  if (width < MIN_BOT_WINDOW_WIDTH || height < MIN_BOT_WINDOW_HEIGHT) return undefined
  return { x, y, width, height }
}

/**
 * 解析助理窗口的初始几何尺寸与最大化/全屏状态，使之与 Copis 主窗口保持一致。
 */
export function resolveBotWindowPlacement({
  parent,
  savedMainWindowState,
  pendingMainWindowMaximize = false,
  platform = process.platform,
}: ResolveBotWindowPlacementOptions): BotWindowPlacement {
  const savedBounds = toValidBounds(savedMainWindowState)
  const defaultSize = getDefaultMainWindowSize(platform)

  if (parent && !parent.isDestroyed()) {
    const isFullScreen = pendingMainWindowMaximize ? false : parent.isFullScreen()
    const isMaximized = pendingMainWindowMaximize
      ? (savedMainWindowState?.isMaximized ?? true)
      : (!isFullScreen && parent.isMaximized())
    const useNormal = pendingMainWindowMaximize || isMaximized || isFullScreen || parent.isMinimized()
    const primaryRect = useNormal ? parent.getNormalBounds() : parent.getBounds()
    const fallbackRect = useNormal ? parent.getBounds() : parent.getNormalBounds()
    const bounds = toValidBounds(primaryRect)
      ?? toValidBounds(fallbackRect)
      ?? savedBounds
      ?? defaultSize

    return { bounds, isMaximized, isFullScreen }
  }

  if (savedBounds) {
    return {
      bounds: savedBounds,
      isMaximized: savedMainWindowState?.isMaximized ?? true,
      isFullScreen: false,
    }
  }

  return {
    bounds: defaultSize,
    isMaximized: true,
    isFullScreen: false,
  }
}
