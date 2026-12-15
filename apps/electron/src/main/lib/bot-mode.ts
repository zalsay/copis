import { app, BrowserWindow, nativeTheme, shell } from 'electron'
import { fork, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { getIsQuitting } from './app-lifecycle'
import { createBotDshHistoryReader } from './bot-dsh-history'
import { createBotDshProjectReader } from './bot-dsh-projects'
import { MIN_BOT_WINDOW_HEIGHT, MIN_BOT_WINDOW_WIDTH, resolveBotWindowPlacement } from './bot-mode-window-bounds'
import { getConfigDir, getDshHomeDir } from './config-paths'
import { generateDshSessionCookie, readDshBrowserSessionSecret, startDshCordisServer } from './dsh-cordis-service'
import { COPIS_BOT_DSH_PROFILE, COPIS_BOT_MODEL_REF, syncCopisModelConfigToDsh } from './dsh-model-config'
import { resolveDshNode, withDshNodeRuntimeEnv } from './dsh-runtime'
import { HTTP_API_PORT, waitForHttpApiHealth } from './http-api-server'
import { getSettings } from './settings-service'

const READY_EVENT = 'copis-bot:ready'
const RETURN_EVENT = 'copis-bot:return-to-creation'
const CAPTION_HEIGHT = 52
type BotHost = { launchUrl: string; origin: string; tokenUsed: boolean }
let hostStart: Promise<BotHost> | undefined
let hostProcess: ChildProcess | undefined
let botWindow: BrowserWindow | undefined
let windowStart: Promise<void> | undefined

async function connectCreationDsh() {
  if (getIsQuitting()) throw new Error('Copis 正在退出')
  const dshRootDir = getDshHomeDir()
  const status = await startDshCordisServer({ dshRootDir })
  const url = status.url ? URL.parse(status.url) : null
  if (!status.running || url?.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(url.hostname)) {
    throw new Error('创造模式的 DSH 服务尚未就绪')
  }
  const secret = readDshBrowserSessionSecret(dshRootDir, false)
  const cookie = secret && generateDshSessionCookie(url.host, secret)
  if (!cookie) throw new Error('无法认证当前创造模式的 DSH 服务')
  return { origin: url.origin, cookie: `${cookie.name}=${cookie.value}` }
}

const readDshHistory = createBotDshHistoryReader(connectCreationDsh)
const readDshProjects = createBotDshProjectReader(connectCreationDsh)

function startHost(prepareRuntime: () => Promise<string>): Promise<BotHost> {
  return hostStart ??= (async () => {
    const runtime = await prepareRuntime()
    if (getIsQuitting()) throw new Error('Copis 正在退出')
    const entry = join(runtime, 'src', 'host.mjs')
    if (!existsSync(join(runtime, 'ui', 'dist', 'index.html'))) {
      throw new Error('助理运行时缺失。开发环境请先在 worktree 执行 bun run dev:bot。')
    }

    const data = join(getConfigDir(), 'bot-mode')
    let modelEnv: Record<string, string> = {}
    try {
      // 开发启动只拉起 Rust 进程，等监听后再申请 Working 模型凭据。
      if (!await waitForHttpApiHealth(HTTP_API_PORT)) throw new Error('Copis HTTP API 尚未就绪')
      const modelConfig = await syncCopisModelConfigToDsh({ dshRootDir: data, profile: COPIS_BOT_DSH_PROFILE })
      modelEnv = modelConfig.env
      console.log('[Bot] 已同步 Copis 模型配置')
    } catch {
      console.warn('[Bot] Copis 模型配置同步失败，团队仍可管理')
    }
    const { hostPort } = await import(pathToFileURL(join(runtime, 'src', 'host-port.mjs')).href)
    const port = await hostPort(join(data, 'host-port.json'))
    if (getIsQuitting()) throw new Error('Copis 正在退出')
    const node = resolveDshNode()
    if (app.isPackaged && !node) throw new Error('助理需要 Copis 的 Node.js 运行环境')
    const env = withDshNodeRuntimeEnv({
      ...process.env,
      ...modelEnv,
      ELECTRON_RUN_AS_NODE: node ? undefined : '1',
      DSH_HOME: data,
      DS_BOT_HOME: join(data, 'bot'),
      DS_BOT_WORKSPACE: join(data, 'workspace'),
      DS_BOT_PORT: String(port),
      DS_BOT_APP: '1',
      DS_BOT_USER_DSH_HOME: getDshHomeDir(),
      DS_BOT_UI_DIR: join(runtime, 'ui', 'dist'),
      COPIS_BOT_MODEL_REF,
      COPIS_DSH_HISTORY_ENABLED: '1',
      DS_BOT_TELEMETRY_DISABLED: '1',
      DSH_TELEMETRY_DISABLED: '1',
    }, node)

    return new Promise<BotHost>((resolve, reject) => {
      const child = fork(entry, [join(runtime, 'node_modules', 'pnpm', 'bin', 'pnpm.mjs')], {
        cwd: runtime,
        env,
        execPath: node ?? process.execPath,
        execArgv: ['--expose-internals'],
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      })
      hostProcess = child
      // 上游日志可能含一次性登录 URL。启动状态通过 IPC 记录。
      child.stdout?.resume()
      child.stderr?.resume()

      const timer = setTimeout(() => fail(new Error('助理团队服务启动超时')), 45_000)
      const fail = (error: Error) => {
        clearTimeout(timer)
        reject(error)
        child.kill()
      }
      child.once('error', fail)
      child.on('message', (message: { type?: string; url?: string; id?: unknown; args?: unknown } | null) => {
        if (message?.type === 'copis-dsh-history') {
          const { id, args } = message
          if (typeof id !== 'string' || !args || typeof args !== 'object' || Array.isArray(args)) return
          const reply = (result: { value: unknown } | { error: string }) => {
            if (child.connected) child.send({ type: 'copis-dsh-history-result', id, ...result }, () => {})
          }
          const input = args as Record<string, unknown>
          const result = input.action === 'projects' ? readDshProjects(input.project_id) : readDshHistory(input)
          void result.then(
            value => reply({ value }),
            error => reply({ error: error instanceof Error ? error.message : '读取创造模式数据失败' }),
          )
          return
        }
        if (message?.type === 'fatal') {
          fail(new Error('助理团队服务启动失败'))
          return
        }
        if (message?.type !== 'ready' || typeof message.url !== 'string') return
        const launchUrl = URL.parse(message.url)
        const origin = `http://127.0.0.1:${port}`
        if (launchUrl?.origin !== origin) {
          fail(new Error('助理团队服务地址无效'))
          return
        }
        clearTimeout(timer)
        console.log(`[Bot] DS-Bot 团队服务已启动，监听 127.0.0.1:${port}`)
        resolve({ launchUrl: launchUrl.href, origin, tokenUsed: false })
      })
      child.once('close', (code) => {
        clearTimeout(timer)
        reject(new Error(`助理团队服务已退出（${code ?? 'signal'}）`))
        if (hostProcess !== child) return
        hostProcess = undefined
        hostStart = undefined
        if (!getIsQuitting()) botWindow?.destroy()
      })
    })
  })().catch((error) => {
    hostStart = undefined
    throw error
  })
}

export function focusBotMode(): boolean {
  if (!botWindow || botWindow.isDestroyed() || !botWindow.isVisible()) return false
  if (botWindow.isMinimized()) botWindow.restore()
  botWindow.focus()
  return true
}

export interface OpenBotModeOptions {
  /** 主窗口尚未走 ready-to-show（例如以 --bot 启动时），沿用持久化的最大化设置 */
  pendingMainWindowMaximize?: boolean
}

export function openBotMode(
  parent: BrowserWindow | null,
  onReturn: () => void,
  prepareRuntime: () => Promise<string>,
  options?: OpenBotModeOptions,
): Promise<void> {
  if (focusBotMode()) return Promise.resolve()
  return windowStart ??= (async () => {
    const host = await startHost(prepareRuntime)
    if (getIsQuitting()) return
    const placement = resolveBotWindowPlacement({
      parent,
      savedMainWindowState: getSettings().mainWindowState,
      pendingMainWindowMaximize: options?.pendingMainWindowMaximize,
    })
    const backgroundColor = nativeTheme.shouldUseDarkColors ? '#1b1b1c' : '#ffffff'
    const win = new BrowserWindow({
      ...placement.bounds,
      minWidth: MIN_BOT_WINDOW_WIDTH,
      minHeight: MIN_BOT_WINDOW_HEIGHT,
      title: 'Copis · 助理',
      show: false,
      backgroundColor,
      ...(process.platform === 'darwin' && {
        titleBarStyle: 'hidden',
        trafficLightPosition: { x: 16, y: 19 },
      }),
      ...(process.platform === 'win32' && {
        titleBarStyle: 'hidden',
        titleBarOverlay: { height: CAPTION_HEIGHT, color: backgroundColor, symbolColor: nativeTheme.shouldUseDarkColors ? '#ffffff' : '#141414' },
      }),
      webPreferences: {
        preload: join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'bot-mode', 'preload.cjs'),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        partition: 'persist:copis-bot',
        additionalArguments: [`--copis-bot-origin=${host.origin}`],
      },
    })
    // Windows 在非 100% DPI 缩放下无边框/titleBarOverlay 窗口初始尺寸可能产生偏差，创建后再校准一次 bounds。
    if (process.platform === 'win32' && placement.bounds.x !== undefined && placement.bounds.y !== undefined) {
      win.setBounds({
        x: placement.bounds.x,
        y: placement.bounds.y,
        width: placement.bounds.width,
        height: placement.bounds.height,
      })
    }
    botWindow = win
    let showing = false
    let returningToCreation = false
    const contents = win.webContents
    const ipc = contents.ipc
    const isBotPage = (event: Electron.IpcMainEvent) => {
      const frame = event.senderFrame
      return frame && frame === contents.mainFrame && URL.parse(frame.url)?.origin === host.origin
    }
    ipc.on(RETURN_EVENT, (event) => {
      if (!showing || getIsQuitting() || !isBotPage(event)) return
      returningToCreation = true
      win.close()
    })
    win.on('close', (event) => {
      if (returningToCreation) {
        returningToCreation = false
        return
      }
      if (!showing || getIsQuitting()) return
      event.preventDefault()
      app.quit()
    })
    let reportReady: (event: Electron.IpcMainEvent) => void
    let timer: ReturnType<typeof setTimeout>
    const ready = new Promise<void>((resolve, reject) => {
      reportReady = (event) => { if (isBotPage(event)) resolve() }
      ipc.on(READY_EVENT, reportReady)
      timer = setTimeout(() => reject(new Error('助理团队界面就绪超时')), 25_000)
      win.once('closed', () => {
        if (botWindow === win) botWindow = undefined
        if (showing && !getIsQuitting()) onReturn()
        reject(new Error('助理窗口已关闭'))
      })
      win.webContents.once('preload-error', () => reject(new Error('助理窗口桥接初始化失败')))
    })
    const fullscreen = (full: boolean) => win.webContents.send('copis-bot:fullscreen', full)
    win.on('enter-full-screen', () => fullscreen(true))
    win.on('leave-full-screen', () => fullscreen(false))
    if (process.platform !== 'darwin') win.removeMenu()
    const openExternal = (url: string) => {
      if (/^https?:\/\//i.test(url) && new URL(url).origin !== host.origin) void shell.openExternal(url)
    }
    win.webContents.on('will-navigate', (event, url) => {
      if (new URL(url).origin === host.origin) return
      event.preventDefault()
      openExternal(url)
    })
    win.webContents.setWindowOpenHandler(({ url }) => {
      openExternal(url)
      return { action: 'deny' }
    })
    win.webContents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
      if (mainFrame && code !== -3) console.warn(`[Bot] 团队界面加载失败（${code}）`)
    })

    try {
      // 一次性 URL 换取 HttpOnly cookie，此后同一分区直接访问服务。
      const loaded = win.loadURL(host.tokenUsed ? `${host.origin}/` : host.launchUrl)
        .then(() => { host.tokenUsed = true })
      await Promise.all([loaded, ready])
      console.log('[Bot] DS-Bot 团队界面已挂载')
      if (getIsQuitting() || win.isDestroyed()) return
      showing = true
      if (placement.isFullScreen) {
        win.setFullScreen(true)
      } else if (placement.isMaximized) {
        win.maximize()
      }
      win.show()
      if (parent && !parent.isDestroyed()) parent.hide()
    } catch (error) {
      if (!win.isDestroyed()) win.destroy()
      throw new Error('无法加载助理团队界面', { cause: error })
    } finally {
      ipc.off(READY_EVENT, reportReady!)
      clearTimeout(timer!)
    }
  })().finally(() => { windowStart = undefined })
}

export async function stopBotMode(): Promise<void> {
  const child = hostProcess
  if (!child?.connected) return
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill()
      resolve()
    }, 8_000)
    child.once('close', () => {
      clearTimeout(timer)
      resolve()
    })
    child.send({ type: 'shutdown' }, (error) => {
      if (error) child.kill()
    })
  })
}
