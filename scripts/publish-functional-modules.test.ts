import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BOT_RUNTIME_ENTRYPOINT, type FunctionalModuleManifest } from '@copis/shared'
import versions from './functional-module-versions.json'
import { mergeFunctionalModuleManifests } from './functional-module-manifest-merge'
import {
  buildFunctionalModuleBinaryInputs,
  validateExistingModulesForSingleModuleRelease,
  requireExistingAlipayBot,
  requireExistingAgentlyCli,
  requireExistingDsh,
  requireExistingCodexCli,
  requireExistingOfficeCli,
  requireExistingNodeRuntime,
  requireExistingPythonRuntime,
  requireExistingRustApi,
  assertPublishedManifestComplete,
  writePublishedManifest,
} from './publish-functional-modules'

function createCompleteManifest(platformKey = 'darwin-arm64'): FunctionalModuleManifest {
  const artifact = (format: 'binary' | 'tar.gz', entrypoint: string) => ({
    version: '1.0.0',
    url: `https://download.example.com/${entrypoint}`,
    sha256: 'a'.repeat(64),
    size: 1,
    format,
    entrypoint,
    required: true,
  })

  return {
    schema: 1,
    channel: 'stable',
    platforms: {
      [platformKey]: {
        modules: {
          'rust-http-api': artifact('binary', 'bin/copis-http-api-server'),
          officecli: artifact('binary', 'bin/officecli'),
          'node-runtime': artifact('tar.gz', 'bin/node'),
          'alipay-bot': artifact('tar.gz', 'bin/alipay-bot'),
          'playwright-core': artifact('tar.gz', 'node_modules/playwright-core/index.js'),
          'python-runtime': artifact('tar.gz', 'bin/python'),
          'agently-cli': artifact('tar.gz', 'bin/agently-cli'),
          dsh: artifact('tar.gz', 'bin/dsh'),
        },
      },
    },
  }
}

test.each([
  ['darwin', 'arm64', 'win32-x64'],
  ['win32', 'x64', 'darwin-arm64'],
])('%s/%s 助理模块版本已发布时跳过 COS 写入，并将远端完整清单回写到本地', async (platform, arch, otherPlatform) => {
  const root = mkdtempSync(join(tmpdir(), 'copis-functional-module-bot-only-'))
  const platformKey = `${platform}-${arch}`
  const manifest = createCompleteManifest(otherPlatform)
  const { modules } = createCompleteManifest(platformKey).platforms[platformKey]!
  modules['bot-runtime'] = {
    version: versions['bot-runtime'],
    url: `https://download.example.com/stable/${platformKey}/bot-runtime-${versions['bot-runtime']}.tar.gz`,
    sha256: 'b'.repeat(64),
    size: 100,
    format: 'tar.gz',
    entrypoint: BOT_RUNTIME_ENTRYPOINT,
    required: false,
  }
  manifest.platforms[platformKey] = { modules }
  const server = Bun.serve({ port: 0, fetch: () => Response.json(manifest) })
  try {
    const archive = join(root, 'bot-runtime.tar.gz')
    const output = join(root, 'manifest.json')
    const preload = join(root, 'block-cos.ts')
    writeFileSync(archive, 'local bot runtime archive')
    writeFileSync(output, '{}')
    const cosSdk = Bun.resolveSync('cos-nodejs-sdk-v5', import.meta.dir)
    writeFileSync(preload, `
      import Cos from ${JSON.stringify(cosSdk)}
      Cos.prototype.headObject = Cos.prototype.putObject = () => { throw new Error('跳过发布时不应请求 COS 对象') }
    `)
    const child = Bun.spawn([
      'bun', 'run', '--no-env-file', '--preload', preload, 'scripts/publish-functional-modules.ts',
      '--bot-runtime', '--bot-runtime-archive', archive,
      '--platform', platform, '--arch', arch, '--channel', 'stable',
      '--bucket-url', 'https://bucket.cos.ap-shanghai.myqcloud.com',
      '--public-base-url', `http://127.0.0.1:${server.port}`,
      '--manifest-output', output,
    ], {
      env: { ...process.env, COS_SECRET_ID: 'test-id', COS_SECRET_KEY: 'test-key' },
      stdout: 'ignore',
      stderr: 'pipe',
    })
    const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()])

    expect({ exitCode, stderr }).toEqual({ exitCode: 0, stderr: '' })
    expect(JSON.parse(readFileSync(output, 'utf8'))).toEqual(manifest)
  } finally {
    server.stop(true)
    rmSync(root, { recursive: true, force: true })
  }
})

describe('功能模块发布脚本 --rust', () => {
  test('发布前拒绝当前平台缺少必要模块的 manifest', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-x64': { modules: { 'rust-http-api': {
          version: '0.0.70', url: 'https://download.example.com/rust', sha256: 'a'.repeat(64), size: 1,
          format: 'binary', entrypoint: 'bin/copis-http-api-server', required: true,
        } } },
      },
    }

    expect(() => assertPublishedManifestComplete(manifest, 'darwin', 'x64')).toThrow('缺少必要模块')
  })

  test('自动升版后将最终 manifest 写回本地构建目录', () => {
    const root = mkdtempSync(join(tmpdir(), 'copis-functional-module-manifest-'))
    const output = join(root, 'nested', 'manifest.json')
    const body = Buffer.from('{"version":"0.0.37"}\n')

    try {
      writePublishedManifest(output, body)
      expect(readFileSync(output)).toEqual(body)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test('Rust-only 输入只包含 Rust，不触碰本地 OfficeCLI 路径', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: true,
      rustBinary: '/tmp/copis-http-api-server',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toHaveLength(1)
    expect(modules[0]).toMatchObject({ module: 'rust-http-api', binaryPath: '/tmp/copis-http-api-server' })
  })

  test('OfficeCLI-only 输入只包含 OfficeCLI，不触碰本地 Rust 路径', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      officeCliOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli',
      officeCliVersion: '1.0.143',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toHaveLength(1)
    expect(modules[0]).toMatchObject({ module: 'officecli', binaryPath: '/tmp/officecli' })
  })

  test('Node runtime-only 输入使用 tar.gz 归档并保留稳定入口', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      officeCliOnly: false,
      nodeRuntimeOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      nodeRuntimeArchive: '/tmp/node-runtime.tar.gz',
      nodeRuntimeVersion: '22.21.1',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'node-runtime',
      format: 'tar.gz',
      entrypoint: 'bin/node',
      binaryPath: '/tmp/node-runtime.tar.gz',
    })])
  })

  test('Python runtime-only 输入使用 tar.gz 归档并保留稳定入口', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      pythonRuntimeOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      pythonRuntimeArchive: '/tmp/python-runtime.tar.gz',
      pythonRuntimeVersion: '3.12.14',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'python-runtime',
      format: 'tar.gz',
      entrypoint: 'bin/python',
      binaryPath: '/tmp/python-runtime.tar.gz',
    })])
  })

  test('支付宝智能体 CLI-only 输入使用 tar.gz 归档并保留稳定入口', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      alipayBotOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      nodeRuntimeArchive: '/tmp/node-runtime-does-not-exist.tar.gz',
      nodeRuntimeVersion: '22.21.1',
      alipayBotArchive: '/tmp/alipay-bot.tar.gz',
      alipayBotVersion: '0.3.40',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'alipay-bot',
      format: 'tar.gz',
      entrypoint: 'bin/alipay-bot',
      binaryPath: '/tmp/alipay-bot.tar.gz',
    })])
  })

  test('Agent QQ 邮箱 CLI-only 输入使用 tar.gz 归档并保留稳定入口', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      agentlyCliOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      agentlyCliArchive: '/tmp/agently-cli.tar.gz',
      agentlyCliVersion: '1.0.17',
      platform: 'darwin',
      arch: 'x64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'agently-cli',
      format: 'tar.gz',
      entrypoint: 'bin/agently-cli',
      binaryPath: '/tmp/agently-cli.tar.gz',
      required: false,
    })])
  })

  test('dsh-only 输入使用 tar.gz 归档并保留稳定入口', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      dshOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      dshArchive: '/tmp/dsh.tar.gz',
      dshVersion: '0.1.2',
      platform: 'darwin',
      arch: 'x64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'dsh',
      format: 'tar.gz',
      entrypoint: 'bin/dsh',
      binaryPath: '/tmp/dsh.tar.gz',
      required: true,
    })])
  })

  test('codex-cli-only 输入使用 tar.gz 归档并标记 required=false', () => {
    const modules = buildFunctionalModuleBinaryInputs({
      rustOnly: false,
      codexCliOnly: true,
      rustBinary: '/tmp/rust-api-does-not-exist',
      rustVersion: '0.2.0',
      officeCliBinary: '/tmp/officecli-does-not-exist',
      officeCliVersion: '1.0.143',
      codexCliArchive: '/tmp/codex-cli.tar.gz',
      codexCliVersion: '0.154.0',
      platform: 'darwin',
      arch: 'arm64',
    })

    expect(modules).toEqual([expect.objectContaining({
      module: 'codex-cli',
      format: 'tar.gz',
      entrypoint: 'bin/codex',
      binaryPath: '/tmp/codex-cli.tar.gz',
      required: false,
    })])
  })

  test('codex-cli artifact 校验支持 tar.gz 格式且 required 为 false', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            'codex-cli': {
              version: '0.154.0',
              url: 'https://download.example.com/codex-cli.tar.gz',
              sha256: 'a'.repeat(64),
              size: 100,
              format: 'tar.gz',
              entrypoint: 'bin/codex',
              required: false,
            },
          },
        },
      },
    }

    expect(requireExistingCodexCli(manifest, 'darwin', 'arm64')).toBe(true)
    expect(() => requireExistingCodexCli(manifest, 'darwin', 'x64')).toThrow('缺少 codex-cli')
  })

  test('Node runtime-only 发布要求 COS 已有 Rust 与 OfficeCLI', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            'rust-http-api': {
              version: '0.2.0', url: 'https://download.example.com/rust', sha256: 'a'.repeat(64), size: 1,
              format: 'binary', entrypoint: 'bin/copis-http-api-server', required: true,
            },
            officecli: {
              version: '1.0.143', url: 'https://download.example.com/office', sha256: 'b'.repeat(64), size: 1,
              format: 'binary', entrypoint: 'bin/officecli', required: true,
            },
          },
        },
      },
    }

    requireExistingOfficeCli(manifest, 'darwin', 'arm64')
    requireExistingRustApi(manifest, 'darwin', 'arm64')
    expect(() => requireExistingNodeRuntime(manifest, 'darwin', 'arm64')).toThrow('缺少 node-runtime')
  })

  test('Python runtime artifact 要求 tar.gz 和统一 Python 入口', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            'python-runtime': {
              version: '3.12.14',
              url: 'https://download.example.com/python-runtime.tar.gz',
              sha256: 'a'.repeat(64),
              size: 1,
              format: 'tar.gz',
              entrypoint: 'bin/python',
              required: true,
            },
          },
        },
      },
    }

    expect(requireExistingPythonRuntime(manifest, 'darwin', 'arm64')).toBe(true)
    expect(() => requireExistingPythonRuntime(manifest, 'win32', 'x64')).toThrow('缺少 python-runtime')
  })

  test('支付宝智能体 CLI-only 发布要求 COS 已有兼容归档模块', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            'alipay-bot': {
              version: '0.3.40', url: 'https://download.example.com/alipay-bot.tar.gz', sha256: 'a'.repeat(64), size: 1,
              format: 'tar.gz', entrypoint: 'bin/alipay-bot', required: true,
            },
          },
        },
      },
    }

    requireExistingAlipayBot(manifest, 'darwin', 'arm64')
    expect(() => requireExistingAlipayBot(manifest, 'win32', 'x64')).toThrow('缺少 alipay-bot')
  })

  test('Agent QQ 邮箱 CLI artifact 要求兼容归档模块', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-x64': {
          modules: {
            'agently-cli': {
              version: '1.0.17', url: 'https://download.example.com/agently-cli.tar.gz', sha256: 'a'.repeat(64), size: 1,
              format: 'tar.gz', entrypoint: 'bin/agently-cli', required: true,
            },
          },
        },
      },
    }

    expect(requireExistingAgentlyCli(manifest, 'darwin', 'x64')).toBe(true)
    expect(() => requireExistingAgentlyCli(manifest, 'win32', 'x64')).toThrow('缺少 agently-cli')
  })

  test('dsh artifact 要求兼容归档模块', () => {
    const manifest: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-x64': {
          modules: {
            dsh: {
              version: '0.1.2', url: 'https://download.example.com/dsh.tar.gz', sha256: 'a'.repeat(64), size: 1,
              format: 'tar.gz', entrypoint: 'bin/dsh', required: true,
            },
          },
        },
      },
    }

    expect(requireExistingDsh(manifest, 'darwin', 'x64')).toBe(true)
    expect(() => requireExistingDsh(manifest, 'win32', 'x64')).toThrow('缺少 dsh')
  })

  test('Rust-only 发布前置校验拒绝缺少任一必要远端模块', () => {
    const requiredExistingModules = [
      'officecli',
      'node-runtime',
      'alipay-bot',
      'playwright-core',
      'python-runtime',
    ] as const

    for (const missingModule of requiredExistingModules) {
      const manifest = createCompleteManifest()
      delete manifest.platforms['darwin-arm64']!.modules[missingModule]

      expect(() => validateExistingModulesForSingleModuleRelease({
        manifest,
        rustOnly: true,
        officeCliOnly: false,
        nodeRuntimeOnly: false,
        alipayBotOnly: false,
        platform: 'darwin',
        arch: 'arm64',
      })).toThrow(`缺少 ${missingModule}`)
    }
  })

  test('Rust-only 发布前置校验拒绝契约无效的 OfficeCLI artifact', () => {
    const manifest = createCompleteManifest()
    manifest.platforms['darwin-arm64']!.modules.officecli.entrypoint = 'bin/not-officecli'

    expect(() => validateExistingModulesForSingleModuleRelease({
      manifest,
      rustOnly: true,
      officeCliOnly: false,
      nodeRuntimeOnly: false,
      alipayBotOnly: false,
      platform: 'darwin',
      arch: 'arm64',
    })).toThrow('officecli 无效')
  })

  test('合并 Rust 发布时保留远端当前平台的 OfficeCLI artifact', () => {
    const officeCli = {
      version: '1.0.143',
      url: 'https://download.example.com/officecli-1.0.143',
      sha256: 'b'.repeat(64),
      size: 1,
      format: 'binary' as const,
      entrypoint: 'bin/officecli',
      required: true,
    }
    const existing: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': { modules: { officecli: officeCli } },
      },
    }
    const incoming: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            'rust-http-api': {
              version: '0.2.0',
              url: 'https://download.example.com/rust-http-api-0.2.0',
              sha256: 'a'.repeat(64),
              size: 1,
              format: 'binary',
              entrypoint: 'bin/copis-http-api-server',
              required: true,
            },
          },
        },
      },
    }

    requireExistingOfficeCli(existing, 'darwin', 'arm64')
    const merged = mergeFunctionalModuleManifests(existing, incoming)

    expect(merged.platforms['darwin-arm64']?.modules.officecli).toEqual(officeCli)
  })

  test('合并 OfficeCLI 发布时保留远端当前平台的 Rust API artifact', () => {
    const rustApi = {
      version: '0.2.0',
      url: 'https://download.example.com/rust-http-api-0.2.0',
      sha256: 'a'.repeat(64),
      size: 1,
      format: 'binary' as const,
      entrypoint: 'bin/copis-http-api-server',
      required: true,
    }
    const existing: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': { modules: { 'rust-http-api': rustApi } },
      },
    }
    const incoming: FunctionalModuleManifest = {
      schema: 1,
      channel: 'stable',
      platforms: {
        'darwin-arm64': {
          modules: {
            officecli: {
              version: '1.0.143',
              url: 'https://download.example.com/officecli-1.0.143',
              sha256: 'b'.repeat(64),
              size: 1,
              format: 'binary',
              entrypoint: 'bin/officecli',
              required: true,
            },
          },
        },
      },
    }

    requireExistingRustApi(existing, 'darwin', 'arm64')
    const merged = mergeFunctionalModuleManifests(existing, incoming)

    expect(merged.platforms['darwin-arm64']?.modules['rust-http-api']).toEqual(rustApi)
  })

  test('远端当前平台缺少 OfficeCLI 时在上传前给出明确错误', async () => {
    const root = mkdtempSync(join(tmpdir(), 'copis-functional-module-rust-only-'))
    const server = Bun.serve({
      port: 0,
      fetch() {
        return Response.json({
          schema: 1,
          channel: 'stable',
          platforms: {
            'darwin-arm64': {
              modules: {
                'rust-http-api': {
                  version: '0.1.0',
                  url: 'https://download.example.com/rust-http-api-0.1.0',
                  sha256: 'a'.repeat(64),
                  size: 1,
                  format: 'binary',
                  entrypoint: 'bin/copis-http-api-server',
                  required: true,
                },
              },
            },
          },
        })
      },
    })
    try {
      const rustBinary = join(root, 'copis-http-api-server')
      writeFileSync(rustBinary, 'rust-api-binary')
      const child = Bun.spawn([
        'bun',
        'run',
        'scripts/publish-functional-modules.ts',
        '--rust',
        '--platform',
        'darwin',
        '--arch',
        'arm64',
        '--bucket-url',
        'https://bucket.cos.ap-shanghai.myqcloud.com',
        '--public-base-url',
        `http://127.0.0.1:${server.port}/copis/modules`,
      ], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          COS_SECRET_ID: 'test-id',
          COS_SECRET_KEY: 'test-key',
          COPIS_RUST_HTTP_API_BINARY: rustBinary,
          COPIS_OFFICECLI_BINARY: join(root, 'officecli-does-not-exist'),
        },
        stdout: 'pipe',
        stderr: 'pipe',
      })
      const [stdout, stderr] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ])
      const output = `${stdout}\n${stderr}`

      expect(child.exitCode).not.toBe(0)
      expect(output).toContain('COS manifest 当前平台/架构缺少 officecli')
    } finally {
      server.stop(true)
      rmSync(root, { recursive: true, force: true })
    }
  })
})
