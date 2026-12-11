/**
 * Copis 可独立安装、校验和更新的功能模块。
 *
 * Skill 只描述能力和调用规则，模块负责提供实际的 CLI 或其他运行时组件。
 */

export type FunctionalModuleName = 'officecli' | 'rust-http-api' | 'python-runtime' | 'dsh' | 'bot-runtime' | 'codex-cli' | 'chrome-desktop-cli' | (string & {})

export const BOT_RUNTIME_ENTRYPOINT = 'app/src/host.mjs'

/** 创造模式与助理运行时由各自入口下载，桌面设置保留可手动下载的组件。 */
export function isDesktopDownloadableModule(name: FunctionalModuleName): boolean {
  return !['dsh', 'bot-runtime', 'pi-worker', 'pi-web-extension', 'codex-cli'].includes(name)
}

export type FunctionalModulePlatform = 'darwin' | 'linux' | 'win32'

export type FunctionalModuleArchitecture = 'arm64' | 'x64'

export type FunctionalModuleFormat = 'binary' | 'tar.gz'

export interface FunctionalModuleManifestArtifact {
  version: string
  url: string
  sha256: string
  size: number
  format: FunctionalModuleFormat
  entrypoint: string
  required: boolean
}

export interface FunctionalModuleManifestPlatform {
  minClientVersion?: string
  modules: Record<string, FunctionalModuleManifestArtifact>
}

export interface FunctionalModuleClientUpdate {
  version: string
  url: string
  sha256: string
  size: number
  releaseNotes?: string
}

export interface FunctionalModuleClientConfig {
  minVersion?: string
  /** 按 platform-arch 保存客户端安装包，避免不同系统互相覆盖。 */
  updates?: Record<string, FunctionalModuleClientUpdate>
  /** 旧版全局更新字段，仅用于兼容历史 manifest。 */
  update?: FunctionalModuleClientUpdate
}

export interface FunctionalModuleManifest {
  schema: number
  channel: string
  client?: FunctionalModuleClientConfig
  platforms: Record<string, FunctionalModuleManifestPlatform>
}

export interface FunctionalModuleArtifact {
  name: FunctionalModuleName
  version: string
  platform: FunctionalModulePlatform
  arch: FunctionalModuleArchitecture
  url: string
  sha256: string
  size: number
  format: FunctionalModuleFormat
  entrypoint: string
  required: boolean
}

export interface FunctionalModuleStatus {
  name: FunctionalModuleName
  displayName: string
  installed: boolean
  version: string | null
  path: string | null
  availableVersion: string | null
  updateAvailable: boolean
  required: boolean
  error: string | null
  /** 本地 MCC 静态校验失败；刷新状态不启动进程或修改权限。 */
  localIssue?: 'upgrade-required' | 'invalid-installation'
  /** 更新检查失败独立记录，不能把本地可用组件降级为未准备。 */
  updateError?: { code: 'not-published' | 'check-failed'; message: string }
}

export type FunctionalModuleProgressPhase =
  | 'manifest'
  | 'download'
  | 'verify'
  | 'install'
  | 'activate'
  | 'done'
  | 'error'

export interface FunctionalModuleProgressPayload {
  name: FunctionalModuleName
  phase: FunctionalModuleProgressPhase
  detail: string
  progress: number
  downloadedBytes?: number
  totalBytes?: number
  version?: string
}

export type FunctionalModuleStartupProgressPhase =
  | 'checking'
  | 'modules'
  | 'health'
  | 'ready'
  | 'error'

export interface FunctionalModuleStartupProgressPayload {
  phase: FunctionalModuleStartupProgressPhase
  detail: string
  progress: number
  activeModule?: FunctionalModuleName
  downloadedBytes?: number
  totalBytes?: number
  error?: string
}

export interface FunctionalModuleInstallInput {
  name: FunctionalModuleName
  force?: boolean
}

export const FUNCTIONAL_MODULE_IPC_CHANNELS = {
  LIST: 'functional-module:list',
  CHECK: 'functional-module:check',
  INSTALL: 'functional-module:install',
  PROGRESS: 'functional-module:progress',
  ENSURE_REQUIRED: 'functional-module:ensure-required',
  STARTUP_PROGRESS: 'functional-module:startup-progress',
} as const
