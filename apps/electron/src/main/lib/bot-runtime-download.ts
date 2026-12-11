import { dirname, join } from 'node:path'
import { BOT_RUNTIME_ENTRYPOINT } from '@copis/shared'
import versions from '../../../../../scripts/functional-module-versions.json'
import { installFunctionalModule, isCompleteBotRuntime, resolveFunctionalModuleArtifact, type FunctionalModuleManagerOptions } from './functional-module-manager'
import { getFunctionalModulePaths, readActiveFunctionalModule } from './functional-module-store'

const version = versions['bot-runtime']

export function getInstalledBotRuntime(rootDir: string): string | undefined {
  const active = readActiveFunctionalModule(getFunctionalModulePaths(rootDir), 'bot-runtime')
  if (active?.version !== version || active.format !== 'tar.gz' || active.entrypoint !== BOT_RUNTIME_ENTRYPOINT) return
  const versionDir = dirname(dirname(dirname(active.path)))
  if (isCompleteBotRuntime(versionDir)) return join(versionDir, 'app')
}

/** 首次打开助理时下载兼容版本，安装后可离线重新打开。 */
export async function ensureBotRuntime(options: FunctionalModuleManagerOptions & { rootDir: string }): Promise<string> {
  const installed = getInstalledBotRuntime(options.rootDir)
  if (installed) return installed

  options.onProgress?.({ name: 'bot-runtime', phase: 'manifest', detail: '正在检查助理运行时', progress: 0 })
  const artifact = await resolveFunctionalModuleArtifact('bot-runtime', options)
  if (artifact.version !== version || artifact.format !== 'tar.gz' || artifact.entrypoint !== BOT_RUNTIME_ENTRYPOINT || artifact.size <= 0) {
    throw new Error(`当前平台的功能模块清单未提供兼容的助理运行时 ${version}`)
  }
  await installFunctionalModule({ name: 'bot-runtime', force: true }, { ...options, artifactOverride: artifact })
  const runtime = getInstalledBotRuntime(options.rootDir)
  if (!runtime) throw new Error('助理运行时尚未正确激活')
  return runtime
}
