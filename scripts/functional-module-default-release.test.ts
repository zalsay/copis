import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { FunctionalModuleManifest } from '@copis/shared'
import { buildFunctionalModuleBinaryInputs, validateExistingModulesForSingleModuleRelease, assertPublishedManifestComplete } from './publish-functional-modules'
import { mergeFunctionalModuleManifests } from './functional-module-manifest-merge'
import { buildFunctionalModuleRelease } from './functional-module-publisher'
import { applyFunctionalModuleVersionLocks, excludeUnchangedLockedModules, loadFunctionalModuleVersionLocks } from './functional-module-version-lock'

const root = resolve(import.meta.dir, '..')
const excluded = ['codex-cli', 'pi-worker', 'pi-web-extension']
const base = {
  rustOnly: false, rustBinary: '/tmp/rust', rustVersion: '1.0.0',
  officeCliBinary: '/tmp/office', officeCliVersion: '1.0.0',
  nodeRuntimeArchive: '/tmp/node', alipayBotArchive: '/tmp/alipay',
  playwrightCoreArchive: '/tmp/playwright', pythonRuntimeArchive: '/tmp/python',
  agentlyCliArchive: '/tmp/agently', dshArchive: '/tmp/dsh', codexCliArchive: '/tmp/codex',
  platform: 'linux' as const, arch: 'x64' as const,
}

describe('默认功能模块发布边界（离线）', () => {
  test('Given 默认发布 When 生成上传输入 Then 包含必需 DSH 且不选取其他旧模块', () => {
    const names = buildFunctionalModuleBinaryInputs(base).map(module => module.module)
    for (const name of excluded) expect(names).not.toContain(name)
    expect(names).toEqual(['rust-http-api', 'officecli', 'node-runtime', 'alipay-bot', 'playwright-core', 'python-runtime', 'agently-cli', 'dsh'])
    expect(buildFunctionalModuleBinaryInputs(base).find(item => item.module === 'dsh')?.required).toBe(true)
    expect(buildFunctionalModuleBinaryInputs({ ...base, dshOnly: true }).map(item => item.module)).toEqual(['dsh'])
    expect(buildFunctionalModuleBinaryInputs({ ...base, codexCliOnly: true }).map(item => item.module)).toEqual(['codex-cli'])
    expect(() => buildFunctionalModuleBinaryInputs({ ...base, dshArchive: undefined })).toThrow('dsh 归档')
    for (const flag of ['rustOnly', 'officeCliOnly', 'nodeRuntimeOnly', 'alipayBotOnly', 'playwrightCoreOnly', 'pythonRuntimeOnly', 'agentlyCliOnly'] as const) {
      expect(buildFunctionalModuleBinaryInputs({ ...base, [flag]: true }).map(item => item.module)).not.toContain('dsh')
    }
  })

  test('Given 默认和显式历史模式 When 离线生成 manifest Then 默认包含必需 DSH 且历史入口仍可用', () => {
    const dir = mkdtempSync(join(tmpdir(), 'copis-manifest-offline-'))
    try {
      const file = join(dir, 'fixture'); writeFileSync(file, 'offline fixture')
      const output = join(dir, 'manifest.json')
      const args = ['--platform', 'linux', '--arch', 'x64', '--version', '1.0.0', '--public-base-url', 'https://example.invalid', '--output', output]
      const run = (extra: string[]) => {
        const result = Bun.spawnSync({ cmd: [process.execPath, 'run', join(root, 'scripts/build-functional-module-manifest.ts'), ...args, ...extra], cwd: root, env: { PATH: process.env.PATH, HOME: dir }, stdout: 'pipe', stderr: 'pipe' })
        expect(result.exitCode).toBe(0)
        return JSON.parse(readFileSync(output, 'utf8')) as FunctionalModuleManifest
      }
      const inputs = ['--rust-binary', '--officecli-binary', '--node-runtime-archive', '--alipay-bot-archive', '--playwright-core-archive', '--python-runtime-archive', '--agently-cli-archive'].flatMap(option => [option, file])
      const manifest = run([...inputs, '--dsh-archive', file, '--codex-cli-archive', '/missing/codex'])
      const modules = manifest.platforms['linux-x64']!.modules
      for (const name of excluded) expect(modules[name]).toBeUndefined()
      expect(Object.keys(modules)).toHaveLength(8)
      expect(modules.dsh?.required).toBe(true)
      assertPublishedManifestComplete(manifest, 'linux', 'x64')
      const locks = JSON.parse(readFileSync(join(root, 'scripts/functional-module-versions.json'), 'utf8'))
      const dsh = run(['--dsh', '--dsh-archive', file, '--dsh-version', locks.dsh]).platforms['linux-x64']!.modules
      expect(Object.keys(dsh)).toEqual(['dsh'])
      expect(dsh.dsh?.required).toBe(true)
      const mismatch = Bun.spawnSync({ cmd: [process.execPath, 'run', join(root, 'scripts/build-functional-module-manifest.ts'), ...args, '--dsh', '--dsh-archive', file, '--dsh-version', '0.0.1'], cwd: root, env: { PATH: process.env.PATH, HOME: dir }, stdout: 'pipe', stderr: 'pipe' })
      expect(mismatch.exitCode).not.toBe(0)
      expect(mismatch.stderr.toString()).toContain('与版本锁')
      expect(Object.keys(run(['--codex-cli', '--codex-cli-archive', file]).platforms['linux-x64']!.modules)).toEqual(['codex-cli'])
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given Rust 单模块和旧条目 When 合并 Then 保留旧平台与旧模块并严格验证必要模块', () => {
    const artifact = (entrypoint: string, format: 'binary' | 'tar.gz', required = true) => ({ version: '1.0.0', url: 'https://example.invalid/a', sha256: 'a'.repeat(64), size: 1, format, entrypoint, required })
    const existing: FunctionalModuleManifest = { schema: 1, channel: 'stable', platforms: {
      'linux-x64': { modules: {
        officecli: artifact('bin/officecli', 'binary'), 'node-runtime': artifact('bin/node', 'tar.gz'),
        'alipay-bot': artifact('bin/alipay-bot', 'tar.gz'), 'playwright-core': artifact('node_modules/playwright-core/index.js', 'tar.gz'),
        'python-runtime': artifact('bin/python', 'tar.gz'),
      } },
      'win32-x64': { modules: { dsh: artifact('bin/dsh.cmd', 'tar.gz', false) } },
    } }
    const validate = () => validateExistingModulesForSingleModuleRelease({ manifest: existing, rustOnly: true, officeCliOnly: false, nodeRuntimeOnly: false, alipayBotOnly: false, platform: 'linux', arch: 'x64' })
    expect(validate).not.toThrow()
    const removed = existing.platforms['linux-x64']!.modules['node-runtime']!
    delete existing.platforms['linux-x64']!.modules['node-runtime']
    expect(validate).toThrow('缺少 node-runtime')
    existing.platforms['linux-x64']!.modules['node-runtime'] = removed
    const old = artifact('bin/dsh', 'tar.gz', false)
    existing.platforms['linux-x64']!.modules.dsh = old
    existing.platforms['linux-x64']!.modules['codex-cli'] = artifact('bin/codex', 'tar.gz', false)
    existing.platforms['linux-x64']!.modules['pi-worker'] = artifact('bin/copis', 'binary', false)
    existing.platforms['linux-x64']!.modules['pi-web-extension'] = artifact('extensions/index.js', 'tar.gz', false)
    const incoming: FunctionalModuleManifest = { schema: 1, channel: 'stable', platforms: { 'linux-x64': { modules: { 'rust-http-api': artifact('bin/copis-http-api-server', 'binary') } } } }
    const merged = mergeFunctionalModuleManifests(existing, incoming)
    expect(merged.platforms['linux-x64']!.modules.dsh).toEqual(old)
    for (const name of ['codex-cli', 'pi-worker', 'pi-web-extension'] as const) {
      expect(merged.platforms['linux-x64']!.modules[name]).toEqual(existing.platforms['linux-x64']!.modules[name])
    }
    expect(merged.platforms['win32-x64']).toEqual(existing.platforms['win32-x64'])
    expect(() => assertPublishedManifestComplete(merged, 'linux', 'x64')).not.toThrow()
    delete merged.platforms['linux-x64']!.modules['python-runtime']
    expect(() => assertPublishedManifestComplete(merged, 'linux', 'x64')).toThrow('python-runtime')
  })

  test('Given 旧 DSH 可选条目 When 按版本锁生成发布合并 Then 同版本保留旧值、新版本为必需且不删除其他平台', () => {
    const dir = mkdtempSync(join(tmpdir(), 'copis-dsh-release-'))
    try {
      const file = join(dir, 'dsh.tar.gz')
      writeFileSync(file, 'offline dsh fixture')
      const locks = loadFunctionalModuleVersionLocks()
      const modules = applyFunctionalModuleVersionLocks(buildFunctionalModuleBinaryInputs({ ...base, dshOnly: true, dshVersion: locks.dsh, dshArchive: file }), locks)
      expect(() => applyFunctionalModuleVersionLocks([{ ...modules[0]!, version: '0.0.1' }], locks)).toThrow('与版本锁')
      const oldDsh = { version: locks.dsh, url: 'https://example.invalid/dsh', sha256: 'a'.repeat(64), size: 1, format: 'tar.gz' as const, entrypoint: 'bin/dsh', required: false }
      const old: FunctionalModuleManifest = { schema: 1, channel: 'stable', platforms: {
        'linux-x64': { modules: { dsh: oldDsh } },
        'win32-x64': { modules: { dsh: { ...oldDsh, entrypoint: 'bin/dsh.cmd' } } },
      } }
      expect(excludeUnchangedLockedModules(modules, old, 'linux', 'x64', locks)).toEqual([])
      const older: FunctionalModuleManifest = { ...old, platforms: { ...old.platforms, 'linux-x64': { modules: { dsh: { ...oldDsh, version: '0.0.1' } } } } }
      const publish = excludeUnchangedLockedModules(modules, older, 'linux', 'x64', locks)
      const release = buildFunctionalModuleRelease({ channel: 'stable', publicBaseUrl: 'https://example.invalid', modules: publish })
      const merged = mergeFunctionalModuleManifests(older, release.manifest)
      expect(merged.platforms['linux-x64']!.modules.dsh).toMatchObject({ version: locks.dsh, required: true })
      expect(merged.platforms['win32-x64']).toEqual(old.platforms['win32-x64'])
    } finally { rmSync(dir, { recursive: true, force: true }) }
  })

  test('Given 部署入口 When 默认准备和传参 Then DSH 包含在默认流程且 Codex 仅显式发布', () => {
    const shell = readFileSync(join(root, 'deploy.sh'), 'utf8')
    const powershell = readFileSync(join(root, 'deploy.ps1'), 'utf8')
    expect(shell).toMatch(/if \[\[ "\$RUST_ONLY" != '1'.*"\$CODEX_CLI_ONLY" != '1'.*\]\]; then\n  if \[\[ -n "\$DSH_ARCHIVE"/)
    expect(shell).toContain(`if [[ "$CODEX_CLI_ONLY" == '1' ]]; then\n  if [[ -n "$CODEX_CLI_ARCHIVE"`)
    expect(shell).toMatch(/if \[\[ "\$RUST_ONLY" != '1'.*"\$CODEX_CLI_ONLY" != '1'.*\]\]; then\n    RELEASE_ARGS\+=\(--dsh-archive/)
    expect(shell).toContain(`if [[ "$CODEX_CLI_ONLY" == '1' ]]; then\n    RELEASE_ARGS+=(--codex-cli-archive`)
    expect(powershell).toMatch(/if \(-not \$RustOnly.*-not \$CodexCliOnly.*\) \{\n    \$dshArchivePath =/)
    expect(powershell).toContain('if ($CodexCliOnly) {\n    $codexCliArchivePath =')
    expect(powershell).toMatch(/if \(-not \$RustOnly.*-not \$CodexCliOnly.*\) \{ \$releaseArguments \+= @\('--dsh-archive'/)
    expect(powershell).toContain("if ($CodexCliOnly) { $releaseArguments += @('--codex-cli-archive'")
  })
})
