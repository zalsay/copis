import { $ } from 'bun'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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
const maisIcon = join(electronDir, 'bot-mode', 'mais-icon.svg')
const stamp = createHash('sha256').update(`${revision}:${process.platform}:${process.arch}`)
  .update(readFileSync(import.meta.path))
  .update(readFileSync(patch)).update(readFileSync(route)).update(readFileSync(historyTool))
  .update(readFileSync(assistantCopy)).update(readFileSync(maisTheme)).update(readFileSync(maisIcon)).digest('hex')
const stampPath = join(output, '.copis-build')
const indexPath = join(output, 'app', 'ui', 'dist', 'index.html')

async function downloadSourceArchive(): Promise<Buffer> {
  const url = `https://codeload.github.com/Fei-Craft/DS-Bot/tar.gz/${revision}`
  for (let attempt = 1; ; attempt++) {
    let status: number | undefined
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
      if (response.ok) return Buffer.from(await response.arrayBuffer())
      status = response.status
      await response.body?.cancel()
    } catch (error) {
      console.warn(`[Bot] GitHub 下载连接失败（第 ${attempt} 次）:`, error)
      if (attempt === 3) throw new Error('DS-Bot 源码下载失败，请检查 GitHub 网络和证书信任配置', { cause: error })
    }
    if (status !== undefined) {
      if (attempt === 3 || (status !== 429 && status < 500)) {
        throw new Error(`DS-Bot 源码下载失败（HTTP ${status}）`)
      }
      console.warn(`[Bot] GitHub 返回 HTTP ${status}（第 ${attempt} 次）`)
    }
    await Bun.sleep(attempt * 1000)
  }
}

if (existsSync(indexPath) && existsSync(stampPath) && readFileSync(stampPath, 'utf8') === stamp) {
  console.log('[Bot] DS-Bot 开发运行时已就绪')
} else {
  mkdirSync(join(electronDir, 'dist'), { recursive: true })
  const staging = mkdtempSync(join(electronDir, 'dist', 'bot-build-'))
  try {
    const archive = join(staging, 'source.tar.gz')
    const bytes = await downloadSourceArchive()
    if (createHash('sha256').update(bytes).digest('hex') !== archiveDigest) {
      throw new Error('DS-Bot 源码归档校验失败')
    }
    writeFileSync(archive, bytes)
    await $`tar -xzf ${archive} --strip-components=1 -C ${staging}`
    rmSync(archive)
    // Git for Windows 可能以 CRLF 检出补丁，但上游源码归档使用 LF。
    execFileSync('git', ['apply', '-'], {
      cwd: staging,
      input: readFileSync(patch, 'utf8').replaceAll('\r\n', '\n'),
      env: { ...process.env, GIT_CEILING_DIRECTORIES: join(electronDir, 'dist') },
      stdio: ['pipe', 'inherit', 'inherit'],
    })
    copyFileSync(route, join(staging, 'ds-bot', 'src', 'client', 'copis-team-settings.mjs'))
    copyFileSync(historyTool, join(staging, 'ds-bot', 'src', 'host', 'copis-dsh-history-tool.mjs'))
    copyFileSync(assistantCopy, join(staging, 'ds-bot', 'src', 'shared', 'copis-assistant-copy.mjs'))
    // 注入主 Bot 默认 Mais SVG 图标（Host 与 Vite 客户端共享同一模块）
    const maisIconDataUrl = `data:image/svg+xml;base64,${readFileSync(maisIcon).toString('base64')}`
    writeFileSync(
      join(staging, 'ds-bot', 'src', 'shared', 'copis-mais-icon.mjs'),
      `// 由 prepare-bot-runtime 从 bot-mode/mais-icon.svg 自动生成\nexport const MAIN_BOT_ICON = ${JSON.stringify(maisIconDataUrl)}\n`,
    )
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
    // npm 在 Windows 上为本地 engine 创建绝对路径 junction，移动构建目录前需复制实体。
    const engine = join(appDir, 'node_modules', 'dsbot-engine')
    if (lstatSync(engine).isSymbolicLink()) {
      const source = realpathSync(engine)
      // 使用 npm 配套的 Node 删除链接本身，兼容 Bun 在 Windows 上的 junction 删除限制。
      execFileSync('node', ['-e', 'require("node:fs").unlinkSync(process.argv[1])', engine])
      cpSync(source, engine, { recursive: true, dereference: true })
    }
    writeFileSync(join(staging, '.copis-build'), stamp)
    rmSync(output, { recursive: true, force: true })
    renameSync(staging, output)
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
