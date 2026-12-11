import { execFileSync } from 'node:child_process'
import { mkdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { BOT_RUNTIME_ENTRYPOINT, type FunctionalModuleArchitecture, type FunctionalModulePlatform } from '@copis/shared'
import type { FunctionalModuleBinaryInput } from './functional-module-publisher'
import versions from './functional-module-versions.json'

const appDir = resolve(import.meta.dir, '../apps/electron')

export function botRuntimeModuleInput(
  platform: FunctionalModulePlatform, arch: FunctionalModuleArchitecture, archive?: string,
): FunctionalModuleBinaryInput {
  return {
    module: 'bot-runtime',
    version: versions['bot-runtime'],
    platform,
    arch,
    binaryPath: archive ?? join(appDir, 'dist/functional-modules/bot-runtime', `${platform}-${arch}.tar.gz`),
    format: 'tar.gz',
    entrypoint: BOT_RUNTIME_ENTRYPOINT,
    required: false,
  }
}

if (import.meta.main) {
  const { platform, arch } = process
  if (!['darwin', 'win32', 'linux'].includes(platform) || !['arm64', 'x64'].includes(arch)) {
    throw new Error(`当前平台无法生成助理运行时归档：${platform}-${arch}`)
  }
  for (const [flag, native] of [['--platform', platform], ['--arch', arch]] as const) {
    const index = process.argv.indexOf(flag)
    if (index !== -1 && process.argv[index + 1] !== native) {
      throw new Error(`助理运行时归档必须在目标系统和架构构建，当前 Bun 为 ${platform}-${arch}`)
    }
  }
  const nodeTarget = execFileSync('node', ['-p', 'process.platform + "-" + process.arch'], { encoding: 'utf8' }).trim()
  if (nodeTarget !== `${platform}-${arch}`) {
    throw new Error(`助理运行时构建所用的 Node.js 为 ${nodeTarget}，需要 ${platform}-${arch}`)
  }
  execFileSync(process.execPath, ['run', 'build:bot-mode'], { cwd: appDir, stdio: 'inherit' })
  const output = botRuntimeModuleInput(platform as FunctionalModulePlatform, arch as FunctionalModuleArchitecture).binaryPath
  mkdirSync(dirname(output), { recursive: true })
  const temporary = `${output}.${process.pid}.tmp`
  try {
    // 解引用本地 npm 包链接，归档安装时无需 Windows 创建符号链接的权限。
    execFileSync('tar', ['-cLzf', temporary, '--format=ustar', '--exclude=.bin', '--exclude=._*',
      '-C', join(appDir, 'dist/bot-runtime'), 'LICENSE', 'NOTICE', 'app/package.json',
      'app/src', 'app/ui/dist', 'app/node_modules'], {
      stdio: 'inherit',
      env: { ...process.env, COPYFILE_DISABLE: '1' },
    })
    renameSync(temporary, output)
  } finally {
    rmSync(temporary, { force: true })
  }
  console.log(`已生成 ${output}`)
}
