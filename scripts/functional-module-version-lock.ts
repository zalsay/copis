/** 功能模块版本锁：修改此配置才会触发对应模块的新版本发布。 */

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { FunctionalModuleManifest, FunctionalModuleName, FunctionalModulePlatform, FunctionalModuleArchitecture } from '@copis/shared'
import type { FunctionalModuleBinaryInput } from './functional-module-publisher'

const LOCKED_MODULES = ['node-runtime', 'python-runtime', 'alipay-bot', 'playwright-core', 'agently-cli', 'dsh', 'bot-runtime', 'codex-cli', 'chrome-desktop-cli'] as const
type LockedModuleName = (typeof LOCKED_MODULES)[number]

export interface FunctionalModuleVersionLocks {
  'node-runtime': string
  'python-runtime': string
  'alipay-bot': string
  'playwright-core': string
  'agently-cli': string
  'dsh': string
  'bot-runtime': string
  'codex-cli': string
  'chrome-desktop-cli': string
}

export const DEFAULT_FUNCTIONAL_MODULE_VERSIONS_PATH = resolve(
  import.meta.dir,
  'functional-module-versions.json',
)

export function loadFunctionalModuleVersionLocks(
  path = DEFAULT_FUNCTIONAL_MODULE_VERSIONS_PATH,
): FunctionalModuleVersionLocks {
  let value: unknown
  try {
    value = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    throw new Error(`无法读取功能模块版本锁配置：${path}`, { cause: error })
  }
  if (!isRecord(value)) throw new Error(`功能模块版本锁配置必须是对象：${path}`)

  return {
    'node-runtime': validateVersion(value['node-runtime'], 'node-runtime', path),
    'python-runtime': validateVersion(value['python-runtime'], 'python-runtime', path),
    'alipay-bot': validateVersion(value['alipay-bot'], 'alipay-bot', path),
    'playwright-core': validateVersion(value['playwright-core'], 'playwright-core', path),
    'agently-cli': validateVersion(value['agently-cli'], 'agently-cli', path),
    'dsh': validateVersion(value['dsh'], 'dsh', path),
    'bot-runtime': validateVersion(value['bot-runtime'], 'bot-runtime', path),
    'chrome-desktop-cli': validateVersion(value['chrome-desktop-cli'], 'chrome-desktop-cli', path),
    'codex-cli': validateVersion(value['codex-cli'], 'codex-cli', path),
  }
}

/** 锁定模块以配置文件版本为准；DSH 归档版本也必须一致。 */
export function applyFunctionalModuleVersionLocks(
  modules: readonly FunctionalModuleBinaryInput[],
  locks: FunctionalModuleVersionLocks,
): FunctionalModuleBinaryInput[] {
  return modules.map((module) => {
    if (!isLockedModule(module.module)) return module
    const version = locks[module.module]
    if (module.module === 'dsh' && module.version !== version) {
      throw new Error(`DSH 归档版本 ${module.version} 与版本锁 ${version} 不一致，请重新准备归档`)
    }
    const locked = { ...module, version }
    if (module.module === 'chrome-desktop-cli') {
      locked.entrypoint = `copis-chrome-${version}-darwin-${module.arch}/mcc`
    }
    return locked
  })
}

/**
 * 仅当配置的锁定版本高于 COS manifest 当前版本时才发布。
 * 因此 deploy 不会覆盖、回退或自动递增 runtime 归档版本。
 */
export function excludeUnchangedLockedModules(
  modules: readonly FunctionalModuleBinaryInput[],
  manifest: FunctionalModuleManifest | undefined,
  platform: FunctionalModulePlatform,
  arch: FunctionalModuleArchitecture,
  locks: FunctionalModuleVersionLocks,
): FunctionalModuleBinaryInput[] {
  const existingModules = manifest?.platforms[`${platform}-${arch}`]?.modules
  return modules.filter((module) => {
    if (!isLockedModule(module.module)) return true
    const publishedArtifact = existingModules?.[module.module]
    const publishedVersion = publishedArtifact?.version
    // Chrome 顶层目录包含独立版本；远端更新版本的不同入口不能触发回退发布。
    if (module.module === 'chrome-desktop-cli' && publishedVersion && compareStableVersions(locks[module.module], publishedVersion) < 0) return false
    if (publishedArtifact && compareModuleContract(module, publishedArtifact) !== 0) return true
    return !publishedVersion || (module.module === 'dsh'
      ? Bun.semver.order(locks.dsh, publishedVersion)
      : compareStableVersions(locks[module.module], publishedVersion)) > 0
  })
}

function compareModuleContract(
  module: FunctionalModuleBinaryInput,
  artifact: FunctionalModuleManifest['platforms'][string]['modules'][string],
): number {
  if (module.format !== undefined && artifact.format !== module.format) return 1
  if (module.entrypoint !== undefined && artifact.entrypoint !== module.entrypoint) return 1
  return 0
}

export function isLockedModule(name: FunctionalModuleName): name is LockedModuleName {
  return (LOCKED_MODULES as readonly string[]).includes(name)
}

export function lockedFunctionalModuleNames(): readonly LockedModuleName[] {
  return LOCKED_MODULES
}

function validateVersion(value: unknown, name: string, path: string): string {
  const pattern = name === 'dsh' ? /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/ : /^\d+\.\d+\.\d+$/
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`功能模块版本锁配置缺少合法 ${name} 版本：${path}`)
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function compareStableVersions(left: string, right: string): number {
  const parse = (value: string): [bigint, bigint, bigint] => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value)
    if (!match) throw new Error(`锁定模块版本必须是稳定三段式版本：${value}`)
    return [BigInt(match[1]!), BigInt(match[2]!), BigInt(match[3]!)]
  }
  const leftParts = parse(left)
  const rightParts = parse(right)
  for (let index = 0; index < leftParts.length; index += 1) {
    if (leftParts[index]! !== rightParts[index]!) return leftParts[index]! > rightParts[index]! ? 1 : -1
  }
  return 0
}
