import { $ } from 'bun'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { resolveNpmInvocation } from '../../../scripts/prepare-dsh-module'

const revision = '5af851bb634f97f6db3c12bc08d0bd68204ec292'
const archiveDigest = 'ad45124dd7a66f74b61f8bcf2640c550d8fb77555768c9cb235a8e32ee4d3a61'
const electronDir = resolve(import.meta.dir, '..')
const output = join(electronDir, 'dist', 'bot-runtime')
const patch = join(electronDir, 'bot-mode', 'ds-bot-team.patch')
const route = join(electronDir, 'bot-mode', 'team-settings.mjs')
const historyTool = join(electronDir, 'bot-mode', 'dsh-history-tool.mjs')
const assistantCopy = join(electronDir, 'bot-mode', 'assistant-copy.mjs')
const maisTheme = join(electronDir, 'bot-mode', 'mais-theme.css')
const stamp = createHash('sha256').update(`${revision}:${process.platform}:${process.arch}`)
  .update(readFileSync(import.meta.path))
  .update(readFileSync(patch)).update(readFileSync(route)).update(readFileSync(historyTool))
  .update(readFileSync(assistantCopy)).update(readFileSync(maisTheme)).digest('hex')
const stampPath = join(output, '.copis-build')
const indexPath = join(output, 'app', 'ui', 'dist', 'index.html')

if (existsSync(indexPath) && existsSync(stampPath) && readFileSync(stampPath, 'utf8') === stamp) {
  console.log('[Bot] DS-Bot 开发运行时已就绪')
} else {
  mkdirSync(join(electronDir, 'dist'), { recursive: true })
  const staging = mkdtempSync(join(electronDir, 'dist', 'bot-build-'))
  try {
    const archive = join(staging, 'source.tar.gz')
    const res = await fetch(`https://codeload.github.com/Fei-Craft/DS-Bot/tar.gz/${revision}`)
    if (!res.ok) throw new Error(`DS-Bot 源码下载失败（HTTP ${res.status}）`)
    const bytes = Buffer.from(await res.arrayBuffer())
    if (createHash('sha256').update(bytes).digest('hex') !== archiveDigest) {
      throw new Error('DS-Bot 源码归档校验失败')
    }
    writeFileSync(archive, bytes)
    await $`tar -xzf ${archive} --strip-components=1 -C ${staging}`
    rmSync(archive)
    await $`git apply ${patch}`.cwd(staging)
      .env({ ...process.env, GIT_CEILING_DIRECTORIES: join(electronDir, 'dist') })
    copyFileSync(route, join(staging, 'ds-bot', 'src', 'client', 'copis-team-settings.mjs'))
    copyFileSync(historyTool, join(staging, 'ds-bot', 'src', 'host', 'copis-dsh-history-tool.mjs'))
    copyFileSync(assistantCopy, join(staging, 'ds-bot', 'src', 'shared', 'copis-assistant-copy.mjs'))
    // 注入 Mais 视觉主题：在所有 DS-Bot 样式之后加载，只覆盖样式不改请求逻辑
    copyFileSync(maisTheme, join(staging, 'app', 'ui', 'src', 'copis-mais-theme.css'))
    const uiMain = join(staging, 'app', 'ui', 'src', 'main.js')
    writeFileSync(uiMain, `${readFileSync(uiMain, 'utf8')}\nimport './copis-mais-theme.css'\n`)
    const { command, args } = resolveNpmInvocation()
    const appDir = join(staging, 'app')
    await $`${command} ${args} ci --no-audit --no-fund`.cwd(appDir)
      .env({ ...process.env, ELECTRON_SKIP_BINARY_DOWNLOAD: '1' })
    await $`${command} ${args} run build`.cwd(appDir)
    await $`${command} ${args} prune --omit=dev --ignore-scripts --no-audit --no-fund`.cwd(appDir)
    writeFileSync(join(staging, '.copis-build'), stamp)
    rmSync(output, { recursive: true, force: true })
    renameSync(staging, output)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
