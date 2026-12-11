import { afterEach, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { BOT_RUNTIME_ENTRYPOINT, type FunctionalModuleProgressPayload } from '@copis/shared'
import versions from '../../../../../scripts/functional-module-versions.json'
import { ensureBotRuntime, getInstalledBotRuntime } from './bot-runtime-download'

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

async function fixture(includeUi = true) {
  const rootDir = mkdtempSync(join(tmpdir(), 'copis-bot-module-'))
  roots.push(rootDir)
  const manifestUrl = 'https://fixture.invalid/manifest.json'
  const archiveUrl = 'https://fixture.invalid/bot-runtime.tar.gz'
  const bytes = gzipSync(await new Bun.Archive({
    [BOT_RUNTIME_ENTRYPOINT]: '// host',
    'app/package.json': '{}',
    'app/src/host-port.mjs': '// port',
    ...(includeUi ? { 'app/ui/dist/index.html': '<h1>助理</h1>' } : {}),
    'app/node_modules/ds-bot/package.json': '{}',
    'app/node_modules/dsbot-engine/package.json': '{}',
    'app/node_modules/pnpm/bin/pnpm.mjs': '// pnpm',
  }).bytes())
  const artifact = {
    version: versions['bot-runtime'], format: 'tar.gz', entrypoint: BOT_RUNTIME_ENTRYPOINT,
    url: archiveUrl, size: bytes.length, required: false,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
  const requests: string[] = []
  const progress: FunctionalModuleProgressPayload[] = []
  const options = {
    rootDir, platform: 'win32' as const, arch: 'x64' as const, manifestUrl,
    onProgress: (value: FunctionalModuleProgressPayload) => progress.push(value),
    fetchImpl: async (url: string) => {
      requests.push(url)
      if (url === archiveUrl) return new Response(bytes)
      return Response.json({ schema: 1, channel: 'stable', platforms: {
        'win32-x64': { modules: { 'bot-runtime': artifact } },
      } })
    },
  }
  return { options, artifact, progress, requests }
}

test('首次打开助理下载并显示安装进度，之后离线复用', async () => {
  const { options, progress, requests } = await fixture()
  expect(getInstalledBotRuntime(options.rootDir)).toBeUndefined()
  expect(requests).toHaveLength(0)
  const runtime = await ensureBotRuntime(options)
  expect(await Bun.file(join(runtime, 'ui/dist/index.html')).text()).toContain('助理')
  expect(progress.map(value => value.phase)).toContain('verify')
  expect(progress.some(value => value.phase === 'download' && value.downloadedBytes === value.totalBytes)).toBe(true)
  expect(progress.some(value => value.phase === 'install' && value.detail.includes('解压'))).toBe(true)
  expect(progress.at(-1)?.progress).toBe(1)
  expect(requests).toHaveLength(2)
  expect(await ensureBotRuntime(options)).toBe(runtime)
  expect(requests).toHaveLength(2)
})

test('清单版本不兼容或归档缺少页面时不激活', async () => {
  const stale = await fixture()
  stale.artifact.version = '0.0.1'
  await expect(ensureBotRuntime(stale.options)).rejects.toThrow('兼容的助理运行时')
  expect(stale.requests).toHaveLength(1)
  const incomplete = await fixture(false)
  await expect(ensureBotRuntime(incomplete.options)).rejects.toThrow('模块内容')
  expect(getInstalledBotRuntime(incomplete.options.rootDir)).toBeUndefined()
})
