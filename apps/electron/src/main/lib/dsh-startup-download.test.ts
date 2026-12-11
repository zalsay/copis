import { afterEach, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { installFunctionalModule } from './functional-module-manager'
import { ensureDshStartupRuntime } from './dsh-startup-download'
import { getFunctionalModulePaths, readActiveFunctionalModule } from './functional-module-store'

const roots: string[] = []
afterEach(() => {for (const root of roots.splice(0)) rmSync(root,{recursive:true,force:true})})
async function fixture(runtimeVersion = '0.2.2-rc.2') {
  const rootDir = mkdtempSync(join(tmpdir(),'copis-startup-dsh-')); roots.push(rootDir)
  const remote = 'https://fixture.invalid/manifest.json', archive = 'https://fixture.invalid/dsh.tar.gz'
  const bytes = gzipSync(await new Bun.Archive({'bin/dsh':'launcher', 'runtime/node_modules/@deepseek-ai/dsh/package.json':JSON.stringify({name:'@deepseek-ai/dsh',version:runtimeVersion}), 'runtime/node_modules/@deepseek-ai/dsh/lib/bin.js':'// CLI'}).bytes())
  const artifact = {version:'0.2.2-rc.2',format:'tar.gz',entrypoint:'bin/dsh',url:archive,size:bytes.length,required:false,sha256:createHash('sha256').update(bytes).digest('hex')}
  const requests: string[] = []
  const options = {rootDir,platform:'darwin' as const, arch:'arm64' as const, manifestUrl:remote, fetchImpl:async (url:string) => {
    requests.push(url)
    return url === remote ? Response.json({schema:1,channel:'stable',platforms:{'darwin-arm64':{modules:{dsh:artifact}}}}) : new Response(bytes)
  }}
  return {options,artifact,requests,paths:getFunctionalModulePaths(rootDir)}
}
test('首次启动从远端清单安装 RC2，已就绪时不再请求清单或下载',async () => {
  const f = await fixture(); await ensureDshStartupRuntime(f.options)
  expect(f.requests).toHaveLength(2)
  const active=readActiveFunctionalModule(f.paths,'dsh')!; expect(active.version).toBe('0.2.2-rc.2'); expect(active.required).toBe(true)
  const before=statSync(f.paths.activeFile).mtimeMs
  await ensureDshStartupRuntime(f.options); expect(f.requests).toHaveLength(2); expect(statSync(f.paths.activeFile).mtimeMs).toBe(before)
  // 缓存存在也要能修复已激活但缺少真实 CLI 的版本。
  const cli=join(dirname(dirname(active.path)),'runtime/node_modules/@deepseek-ai/dsh/lib/bin.js'); rmSync(cli)
  await ensureDshStartupRuntime(f.options); expect(existsSync(cli)).toBe(true)
})
test('远端版本过旧不下载；归档摘要错误、内部版本不符都不能激活',async () => {
  const stale=await fixture(); stale.artifact.version='0.2.2-alpha.2'
  await expect(ensureDshStartupRuntime(stale.options)).rejects.toThrow('0.2.2-rc.2'); expect(stale.requests).toHaveLength(1)
  const corrupt=await fixture(); corrupt.artifact.sha256='f'.repeat(64)
  await expect(ensureDshStartupRuntime(corrupt.options)).rejects.toThrow(); expect(existsSync(corrupt.paths.activeFile)).toBe(false)
  const wrong=await fixture('0.2.2-alpha.2'); await expect(ensureDshStartupRuntime(wrong.options)).rejects.toThrow(); expect(existsSync(wrong.paths.activeFile)).toBe(false)
})

test('已有 alpha 版时先验证新下载，失败保留旧指针，成功再切换到 RC2', async () => {
  const old = await fixture('0.2.2-alpha.2'); old.artifact.version = '0.2.2-alpha.2'
  await installFunctionalModule({ name: 'dsh' }, old.options)
  const next = await fixture(); next.options.rootDir = old.options.rootDir
  const sha = next.artifact.sha256; next.artifact.sha256 = 'a'.repeat(64)
  await expect(ensureDshStartupRuntime(next.options)).rejects.toThrow()
  expect(readActiveFunctionalModule(old.paths,'dsh')?.version).toBe('0.2.2-alpha.2')
  next.artifact.sha256 = sha; next.artifact.required = true
  await ensureDshStartupRuntime(next.options)
  expect(readActiveFunctionalModule(old.paths,'dsh')?.version).toBe('0.2.2-rc.2')
})
