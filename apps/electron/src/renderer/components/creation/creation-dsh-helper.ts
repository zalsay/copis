import { DSH_SIDEBAR_MIN_WIDTH, DSH_SIDEBAR_MAX_WIDTH } from '@copis/shared/types/dsh'

/**
 * 判断启动错误是否由于缺少/未安装 dsh 功能模块引起。
 */
export function isDshModuleMissingError(error?: string | null): boolean {
  if (!error) return false
  return /未找到.*激活.*(dsh|创造模式)|(dsh|创造模式).*未安装|未安装.*(dsh|创造模式)|缺少.*(dsh|创造模式)/i.test(error)
}

const CLIENT_VERSION_LOW_PATTERN = /Copis 版本过低[，,\s]+需要至少\s*v?([^\s'"]+)/i

export interface CreationClientUpdateRequired {
  minClientVersion: string
}

export function parseCreationClientUpdateRequired(error?: string | null): CreationClientUpdateRequired | null {
  if (!error) return null
  const match = error.match(CLIENT_VERSION_LOW_PATTERN)
  return match ? { minClientVersion: match[1]! } : null
}

export function isCreationClientUpdateRequired(error?: string | null): boolean {
  return parseCreationClientUpdateRequired(error) !== null
}

export function formatCreationErrorMessage(error?: string | null): string {
  if (!error) return '创造模式微内核服务未能成功启动，请点击下方重试。'
  if (isDshModuleMissingError(error)) return '创造模式运行时未就绪，请重启 Copis 以自动下载，或检查本地开发环境。'
  const updateReq = parseCreationClientUpdateRequired(error)
  if (updateReq) {
    return `当前 Copis 版本过低，需要至少 v${updateReq.minClientVersion}，请打开官网下载最新版本。`
  }
  return error.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
}

/**
 * 侧边栏宽度限制在合理区间 [264, 420]，防止全屏展开或异常上报值污染。
 */
export function clampDshSidebarWidth(width?: number): number {
  if (width === undefined || width === null || !Number.isFinite(width)) return 280
  return Math.max(DSH_SIDEBAR_MIN_WIDTH, Math.min(DSH_SIDEBAR_MAX_WIDTH, Math.round(width)))
}


/** DSH 原生设置属于原生视图，Copis 设置则完全由主窗口渲染。 */
export function dshViewportWidth(hostWidth: number, sidebarWidth: number, subView: string | null, nativeSettingsOpen: boolean, externalRoomDialog = false): number {
  if (subView === 'settings') return 0
  if (externalRoomDialog || (subView && !nativeSettingsOpen)) return Math.min(clampDshSidebarWidth(sidebarWidth), hostWidth)
  return hostWidth
}
