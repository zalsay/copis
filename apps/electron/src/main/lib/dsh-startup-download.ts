import { dirname } from 'node:path'
import versions from '../../../../../scripts/functional-module-versions.json'
import { getFunctionalModulePaths, readActiveFunctionalModule } from './functional-module-store'
import { installFunctionalModule, resolveFunctionalModuleArtifact, type FunctionalModuleManagerOptions } from './functional-module-manager'
import { isCompleteDshVersion } from './dsh-client-runtime-validation'

/** 在 Rust 与群执行器读取运行环境前准备 DSH。精确版本已激活时可离线复用。 */
export async function ensureDshStartupRuntime(options: FunctionalModuleManagerOptions & {rootDir: string}): Promise<void> {
  const version = versions.dsh
  const platform = options.platform ?? process.platform, arch = options.arch ?? process.arch
  const entrypoint = platform === 'win32' ? 'bin/dsh.cmd' : 'bin/dsh'
  const paths = getFunctionalModulePaths(options.rootDir)
  const ready = () => {
    const active = readActiveFunctionalModule(paths, 'dsh')
    return active?.version === version && active.format === 'tar.gz' && active.entrypoint === entrypoint &&
      isCompleteDshVersion(dirname(dirname(active.path)), version)
  }
  if (ready()) return
  options.onProgress?.({name:'dsh',phase:'manifest',detail:'正在检查创造模式运行时',progress:0})
  const artifact = await resolveFunctionalModuleArtifact('dsh', options)
  if (artifact.version !== version || artifact.platform !== platform || artifact.arch !== arch || artifact.format !== 'tar.gz' || artifact.entrypoint !== entrypoint || artifact.size <= 0) {
    throw new Error(`当前平台 ${platform}-${arch} 的清单未提供匹配的 DSH ${version}`)
  }
  // 已通过上述精确版本检查。force 用于损坏安装的修复，以及切换为本客户端兼容版本。
  await installFunctionalModule({name:'dsh',force:true}, {...options, artifactOverride: artifact})
  if (!ready()) throw new Error(`DSH ${version} 尚未正确激活`)
}
