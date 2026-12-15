import { app, BrowserWindow, dialog, Menu, nativeImage, nativeTheme, protocol, screen, shell, type BrowserWindowConstructorOptions } from 'electron'
import { FUNCTIONAL_MODULE_IPC_CHANNELS, type FunctionalModuleProgressPayload } from '@copis/shared'
import { join } from 'path'
import { existsSync } from 'fs'
import { httpApiPortArgument, httpApiWebTokenArgument } from './lib/http-api-web-token'

app.setName('Copis')
if (process.platform === 'win32') {
  app.setAppUserModelId('com.zalsay.copis')
}

// Dev 与正式版使用独立的 userData 目录，避免共享 Chromium SingletonLock 导致 dev 启动被静默退出
// 必须在任何会读取 userData 路径的模块加载之前执行
if (!app.isPackaged) {
  app.setPath('userData', process.env.COPIS_ELECTRON_USER_DATA ?? join(app.getPath('appData'), '@copis/electron-dev'))
}

// 单实例锁：防止重复启动同一个版本（dev/prod 因 userData 已隔离，互不影响）
//
// 失败的常见原因：用户升级新版本时旧版进程仍在后台运行（macOS 关闭窗口 = hide
// 不退出）。原先此处直接 process.exit(0)，没有任何用户可见反馈——如果旧进程
// 卡在启动期，second-instance 也唤不起窗口，用户表现就是"双击应用没反应"。
// 改为：留下 stderr 排查线索后正常退出，让 Electron 触发已存在实例的
// second-instance 事件，由主实例负责显示窗口。
if (!app.requestSingleInstanceLock()) {
  console.warn(
    '[启动] 已有 Copis 进程持有单实例锁，本次启动将退出。\n' +
      '  如果窗口未出现，可能旧进程已卡死。请运行 `killall Copis` 后重试。',
  )
  app.quit()
} else {
  // 主流程：正常启动（单实例锁已获取）
  registerProtocolsAndHandlers()
}

function registerProtocolsAndHandlers(): void {
  // 注册自定义协议方案为"特权"（必须在 app ready 之前）
  // 用于内联预览本地文件（renderer 用 iframe 加载 copis-file:// 资源）
  protocol.registerSchemesAsPrivileged([
    { scheme: 'copis-file', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  ])

  // 设置 Chromium 默认语言为简体中文，确保内嵌网页、错误页和 HTTP 请求头优先使用中文
  app.commandLine.appendSwitch('lang', 'zh-CN')

  // Windows: 禁用 LCD 次像素抗锯齿（ClearType），改用灰度 AA。
  // ClearType 是为浅色背景+深色文字设计的，在深色代码块背景下会产生彩色边缘，导致文字模糊。
  if (process.platform === 'win32') {
    app.commandLine.appendSwitch('disable-lcd-text')
  }

  // macOS 文件关联：在 app ready 之前注册 open-file 事件
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    handleMigrationFileOpen(filePath)
  })

  // Windows 文件关联：当用户双击文件时，新实例的参数会通过 second-instance 传给已有实例
  app.on('second-instance', (_event, argv) => {
    showAndFocusMainWindow()
    const fileArg = argv.find(isMigrationFilePath)
    if (fileArg) {
      handleMigrationFileOpen(fileArg)
    } else if (argv.includes('--bot') && app.isReady()) {
      void activateBotMode()
    }
  })
}



import { getSettings, updateSettings } from './lib/settings-service'
import { syncNativeThemeSource } from './lib/theme-sync'
import { handleCopisFileRequest } from './lib/local-file-protocol'
import { cleanupLegacyChatData } from './lib/legacy-chat-cleanup'

// 处理 EPIPE 错误：当 stdout/stderr 管道被关闭时（如 electronmon 重启），忽略写入错误
// 这在开发环境热重载时经常发生，不影响应用功能
process.stdout?.on?.('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') return
  throw err
})
process.stderr?.on?.('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') return
  throw err
})

// 清理本地环境中的 ANTHROPIC_* 变量，防止干扰应用的认证流程
// Electron 桌面应用通过渠道系统管理 API Key，不应受终端环境变量影响
// 注意：此操作必须在运行时环境加载之前执行
for (const key of Object.keys(process.env)) {
  if (key.startsWith('ANTHROPIC_')) {
    delete process.env[key]
  }
}

import { createApplicationMenu } from './menu'
import { registerIpcHandlers } from './ipc'
import { ensureRustHttpApiServerReady, stopHttpApiServer } from './lib/http-api-server'
import { createTray, destroyTray, getTray } from './tray'
import { initializeRuntime } from './lib/runtime-init'
import { ensureDshStartupRuntime } from './lib/dsh-startup-download'
import { ensureBotRuntime, getInstalledBotRuntime } from './lib/bot-runtime-download'
import { installFunctionalModule } from './lib/functional-module-manager'
import { resolveDshNode } from './lib/dsh-runtime'
import { getFunctionalModulesDir, seedDefaultSkills } from './lib/config-paths'
import { ensureDefaultWorkspace, ensureInvestmentWorkspace, upgradeDefaultSkillsInWorkspaces, migrateLegacyAgentWorkspaceProjectDirectories } from './lib/agent-workspace-manager'
import { formatBootstrapErrorDialog } from './lib/bootstrap-error'
import { hasActiveAgentSessions, stopAllAgents, cleanupAgentRuntimeResources } from './lib/agent-service'
import { disposePiMcpConnections } from './lib/adapters/pi-mcp-tools'
import { markRunningDelegationsAsInterrupted } from './lib/agent-session-manager'
import { stopDshTradingServer } from './lib/dsh-trading-service'
import { stopDshCordisServer, registerDshCordisWebSessionHeaders } from './lib/dsh-cordis-service'
import { stopCodexAppServer } from './lib/codex-app-server-service'
import { configureUpdater, initAutoUpdater, cleanupUpdater } from './lib/updater/auto-updater'
import { startWorkspaceWatcher, stopWorkspaceWatcher } from './lib/workspace-watcher'
import { disposeWebTabs, saveWebTabsSession, setWebTabHostWindow } from './lib/web-tab-manager'
import { setDshHostWindow, destroyDshView } from './lib/dsh-view-manager'
import { stopAllBrowserWorkflowRecordings } from './lib/browser-workflow-service'
import { stopAllBrowserWorkflowRuns } from './lib/browser-workflow-runner'
import { startAgentToolsWatcher, stopAgentToolsWatcher } from './lib/agent-tools-watcher'
import { getIsQuitting, setQuitting } from './lib/app-lifecycle'
import { focusBotMode, openBotMode, stopBotMode } from './lib/bot-mode'
import {
  registerBridge,
  stopAllBridges,
} from './lib/bridge-registry'
import { feishuBridgeManager } from './lib/feishu-bridge-manager'
import { getFeishuMultiBotConfig } from './lib/feishu-config'
import { stopFeishuSyncSleepBlocker } from './lib/feishu-sleep-blocker'
import { getDefaultMainWindowSize, getPersistableMainWindowState, hideMacMainWindowAfterClose } from './lib/main-window-lifecycle'
import { dingtalkBridgeManager } from './lib/dingtalk-bridge-manager'
import { getDingTalkMultiBotConfig } from './lib/dingtalk-config'
import { wechatBridge } from './lib/wechat-bridge'
import { getWeChatConfig } from './lib/wechat-config'
import { createQuickTaskWindow, toggleQuickTaskWindow, destroyQuickTaskWindow } from './lib/quick-task-window'
import {
  createVoiceDictationWindow,
  toggleVoiceDictationWindow,
  destroyVoiceDictationWindow,
  shouldSuppressVoiceDictationActivate,
} from './lib/voice-dictation-window'
import { registerGlobalShortcut, unregisterAllGlobalShortcuts } from './lib/global-shortcut-service'
import { getCustomWindowChromeOptions } from './lib/window-chrome'
import { readCopisClientVersion } from './lib/copis-client-version'
import { setCopisVersion } from '@copis/core'
import { TRAY_IPC_CHANNELS } from '../types'

const MIGRATION_IPC_OPEN = 'migration:open-import-file'
let piWorkersStoppedForQuit = false
let piWorkerStopInProgress = false

/** 检查文件路径是否为迁移文件，如果是则通知渲染进程打开导入流程 */
function handleMigrationFileOpen(filePath: string): void {
  if (isMigrationFilePath(filePath)) {
    sendToMainWindow(MIGRATION_IPC_OPEN, { filePath })
  }
}

function isMigrationFilePath(filePath: string): boolean {
  const lowerPath = filePath.toLowerCase()
  return ['.copis-backup', '.copis-share', '.proma-backup', '.proma-share']
    .some((extension) => lowerPath.endsWith(extension))
}

// ===== Bridge 注册（新增 Bridge 只需在此添加一个 registerBridge 调用） =====

registerBridge({
  name: '飞书 BridgeManager',
  shouldAutoStart: () => {
    const config = getFeishuMultiBotConfig()
    return config.bots.some((b) => b.enabled && b.appId && b.appSecret)
  },
  needsRecovery: () => {
    const config = getFeishuMultiBotConfig()
    const states = feishuBridgeManager.getStates()
    return config.bots.some((bot) => (
      bot.enabled &&
      !!bot.appId &&
      !!bot.appSecret &&
      states.bots[bot.id]?.status === 'error'
    ))
  },
  start: () => feishuBridgeManager.startAll(),
  stop: () => feishuBridgeManager.stopAll(),
  recover: () => recoverEnabledFeishuBots(),
})

registerBridge({
  name: '钉钉 BridgeManager',
  shouldAutoStart: () => {
    const config = getDingTalkMultiBotConfig()
    return config.bots.some((b) => b.enabled && b.clientId && b.clientSecret)
  },
  needsRecovery: () => {
    const config = getDingTalkMultiBotConfig()
    const states = dingtalkBridgeManager.getStates()
    return config.bots.some((bot) => (
      bot.enabled &&
      !!bot.clientId &&
      !!bot.clientSecret &&
      states.bots[bot.id]?.status === 'error'
    ))
  },
  start: () => dingtalkBridgeManager.startAll(),
  stop: () => dingtalkBridgeManager.stopAll(),
  recover: () => recoverEnabledDingTalkBots(),
})

registerBridge({
  name: '微信 Bridge',
  shouldAutoStart: () => {
    const config = getWeChatConfig()
    return !!(config.enabled && config.credentials)
  },
  needsRecovery: () => wechatBridge.getStatus().status === 'error',
  start: () => wechatBridge.start(),
  stop: () => wechatBridge.stop(),
})

async function recoverEnabledFeishuBots(): Promise<void> {
  const config = getFeishuMultiBotConfig()
  let failedCount = 0
  for (const bot of config.bots) {
    if (!bot.enabled || !bot.appId || !bot.appSecret) continue
    try {
      await feishuBridgeManager.restartBot(bot.id)
    } catch (error) {
      failedCount++
      console.error(`[飞书 BridgeManager] Bot "${bot.name}" 自愈恢复失败:`, error)
    }
  }
  if (failedCount > 0) {
    throw new Error(`${failedCount} 个飞书 Bot 自愈恢复失败`)
  }
}

async function recoverEnabledDingTalkBots(): Promise<void> {
  const config = getDingTalkMultiBotConfig()
  let failedCount = 0
  for (const bot of config.bots) {
    if (!bot.enabled || !bot.clientId || !bot.clientSecret) continue
    try {
      await dingtalkBridgeManager.restartBot(bot.id)
    } catch (error) {
      failedCount++
      console.error(`[钉钉 BridgeManager] Bot "${bot.name}" 自愈恢复失败:`, error)
    }
  }
  if (failedCount > 0) {
    throw new Error(`${failedCount} 个钉钉 Bot 自愈恢复失败`)
  }
}

let launchBotAtStartup = process.env.COPIS_BOT_MODE === '1' || process.argv.includes('--bot')
let mainWindow: BrowserWindow | null = null
let startupWindow: BrowserWindow | null = null
let mainWindowContentStarted = false
let ipcRegistrationStarted = false
const pendingMainWindowMessages: Array<{ channel: string; data: unknown }> = []

/** 获取主窗口实例（供其他模块使用） */
export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

function installWindowsZoomInFallback(win: BrowserWindow): void {
  if (process.platform !== 'win32') return

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !input.control || input.alt || input.meta) return

    // Windows 下主键盘的 Ctrl++ 常会以 Ctrl+= 上报；小键盘加号也需要兜底。
    const key = input.key.toLowerCase()
    if (!['=', '+', 'numadd', 'add'].includes(key)) return

    event.preventDefault()
    const currentZoomLevel = win.webContents.getZoomLevel()
    win.webContents.setZoomLevel(Math.min(currentZoomLevel + 0.5, 9))
  })
}

/**
 * 检查窗口是否在可用显示器范围内
 * 处理外接显示器断开后窗口位于不可见区域的情况
 */
function ensureWindowOnScreen(win: BrowserWindow): void {
  const bounds = win.getBounds()
  const displays = screen.getAllDisplays()
  // 检查窗口中心点是否在任一显示器范围内
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  const isOnScreen = displays.some((display) => {
    const { x, y, width, height } = display.workArea
    return centerX >= x && centerX <= x + width && centerY >= y && centerY <= y + height
  })
  if (!isOnScreen) {
    // 窗口不在任何屏幕内，移动到主显示器居中位置
    const primary = screen.getPrimaryDisplay()
    const { x, y, width, height } = primary.workArea
    win.setBounds({
      x: x + Math.round((width - bounds.width) / 2),
      y: y + Math.round((height - bounds.height) / 2),
      width: bounds.width,
      height: bounds.height,
    })
    console.log('[窗口] 窗口已重新定位到主显示器')
  }
}

/** 显示并聚焦主窗口，确保窗口在可见区域；若窗口已销毁则重新创建 */
function showAndFocusMainWindow(): void {
  if (!app.isReady() || getIsQuitting()) return

  if (startupWindow && !startupWindow.isDestroyed()) {
    startupWindow.show()
    startupWindow.focus()
    return
  }

  if (process.platform === 'darwin') {
    if (app.dock) app.dock.show()
    app.show()
  }

  if (focusBotMode()) return

  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (!mainWindowContentStarted) {
    loadMainWindowContent(mainWindow)
    return
  }
  ensureWindowOnScreen(mainWindow)
  if (mainWindow.isMinimized()) {
    mainWindow.restore()
  }
  mainWindow.show()
  mainWindow.focus()
}

/**
 * Get the appropriate app icon path for the current platform
 */
function getIconPath(): string {
  // 开发环境资源位于 dist/resources，生产环境资源位于 process.resourcesPath。
  const resourcesDir = app.isPackaged ? process.resourcesPath : join(__dirname, 'resources')

  if (process.platform === 'darwin') {
    return join(resourcesDir, 'icon.icns')
  } else if (process.platform === 'win32') {
    return join(resourcesDir, 'icon.ico')
  } else {
    return join(resourcesDir, 'icon.png')
  }
}

function saveMainWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const mainWindowState = getPersistableMainWindowState(mainWindow)
  if (!mainWindowState) return
  updateSettings({
    mainWindowState,
  })
}

const DEV_SERVER_URL = process.env.COPIS_DEV_SERVER_URL ?? 'http://127.0.0.1:5174'

function isDevServerNavigation(url: string): boolean {
  try {
    return new URL(url).origin === new URL(DEV_SERVER_URL).origin
  } catch {
    return false
  }
}

function createWindow(): void {
  const iconPath = getIconPath()
  const iconExists = existsSync(iconPath)
  const appIcon = iconExists ? nativeImage.createFromPath(iconPath) : undefined

  if (!iconExists) {
    console.warn('App icon not found at:', iconPath)
  } else if (appIcon?.isEmpty()) {
    console.warn('App icon could not be loaded from:', iconPath)
  }

  const titleBarOptions = getCustomWindowChromeOptions({
    platform: process.platform,
    trafficLightPosition: { x: 18, y: 10 },
  })

  const currentSettings = getSettings()
  syncNativeThemeSource(currentSettings.themeMode, currentSettings.themeStyle)
  const savedState = currentSettings.mainWindowState
  const initialBounds = savedState
    ? { width: savedState.width, height: savedState.height, x: savedState.x, y: savedState.y }
    : getDefaultMainWindowSize()

  mainWindow = new BrowserWindow({
    ...initialBounds,
    title: 'Copis',
    minWidth: 800,
    minHeight: 600,
    icon: appIcon?.isEmpty() === false ? appIcon : undefined,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      additionalArguments: [httpApiWebTokenArgument(), httpApiPortArgument()],
    },
    ...titleBarOptions,
  })
  mainWindowContentStarted = false
  setWebTabHostWindow(mainWindow)
  setDshHostWindow(mainWindow)
  installWindowsZoomInFallback(mainWindow)

  const isDev = !app.isPackaged

  // 窗口就绪后，按保存的状态决定是否最大化
  mainWindow.once('ready-to-show', () => {
    if (getIsQuitting() || launchBotAtStartup) return
    // Windows 在原地升级后可能沿用旧的任务栏图标缓存。窗口就绪时重新设置
    // NativeImage，确保任务栏按钮获得当前版本的 HICON，而不是空白占位图标。
    if (process.platform === 'win32' && appIcon?.isEmpty() === false) {
      mainWindow?.setIcon(appIcon)
    }
    if (savedState?.isMaximized ?? true) {
      mainWindow?.maximize()
    }
    if (process.platform === 'darwin' && app.dock) {
      app.dock.show()
    }
    mainWindow?.show()
    startupWindow?.destroy()
  })

  // 持久化窗口大小和位置（防抖 500ms，避免频繁写入）
  let windowStateSaveTimer: ReturnType<typeof setTimeout> | null = null
  const scheduleWindowStateSave = (): void => {
    if (windowStateSaveTimer) clearTimeout(windowStateSaveTimer)
    windowStateSaveTimer = setTimeout(() => {
      windowStateSaveTimer = null
      saveMainWindowState()
    }, 500)
  }
  mainWindow.on('resize', scheduleWindowStateSave)
  mainWindow.on('move', scheduleWindowStateSave)

  // 拦截页面内导航，外部链接用系统浏览器打开，防止 Electron 窗口被覆盖
  mainWindow.webContents.on('will-navigate', (event, url) => {
    // 允许开发模式下的 Vite HMR 热重载
    if (isDev && isDevServerNavigation(url)) return
    event.preventDefault()
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url)
    }
  })

  // 拦截 window.open / target="_blank" 链接
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  // macOS: 点击关闭按钮时隐藏窗口+应用，而不是退出
  // 同时隐藏应用（类似 Cmd+H），确保点击 Dock 图标时 macOS 能正确触发 activate 事件
  if (process.platform === 'darwin') {
    mainWindow.on('close', (event) => {
      if (!getIsQuitting()) {
        // 隐藏前先刷新挂起的窗口状态保存
        if (windowStateSaveTimer) {
          clearTimeout(windowStateSaveTimer)
          windowStateSaveTimer = null
        }
        saveMainWindowState()
        event.preventDefault()
        if (mainWindow && !mainWindow.isDestroyed()) {
          hideMacMainWindowAfterClose(mainWindow, app)
        }
      }
    })
  }

  // Windows: 点击关闭按钮时隐藏窗口到托盘，而不是退出
  if (process.platform === 'win32') {
    mainWindow.on('close', (event) => {
      if (!getIsQuitting() && getTray()) {
        // 隐藏前先刷新挂起的窗口状态保存
        if (windowStateSaveTimer) {
          clearTimeout(windowStateSaveTimer)
          windowStateSaveTimer = null
        }
        saveMainWindowState()
        event.preventDefault()
        mainWindow?.hide()
      }
    })
  }

  mainWindow.on('closed', () => {
    stopAllBrowserWorkflowRecordings()
    stopAllBrowserWorkflowRuns()
    disposeWebTabs()
    mainWindow = null
  })

  if (!launchBotAtStartup) loadMainWindowContent(mainWindow)
}

function createRuntimeProgressWindow(title: string, options?: BrowserWindowConstructorOptions): BrowserWindow {
  const settings = getSettings()
  syncNativeThemeSource(settings.themeMode, settings.themeStyle)
  const window = new BrowserWindow({
    title,
    width: 600,
    height: 620,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    show: false,
    webPreferences: { sandbox: true, preload: join(__dirname, 'preload.cjs') },
    ...options,
  })
  if (process.platform !== 'darwin') window.removeMenu()
  window.once('ready-to-show', () => {
    if (!getIsQuitting()) window.show()
  })
  return window
}

function createStartupWindow(): BrowserWindow {
  const window = createRuntimeProgressWindow('正在启动 Copis')
  startupWindow = window
  window.on('close', (event) => {
    if (getIsQuitting()) return
    event.preventDefault()
    app.quit()
  })
  window.once('closed', () => { startupWindow = null })
  return window
}

function loadStartupProgressPage(window: BrowserWindow): Promise<void> {
  const settings = getSettings()
  const query = {
    window: 'startup-progress',
    dsh: app.isPackaged ? 'required' : 'skipped',
    themeStyle: settings.themeMode === 'special' ? settings.themeStyle ?? 'default' : 'default',
  }
  if (app.isPackaged) return window.loadFile(join(__dirname, 'renderer', 'index.html'), { query })

  const url = new URL(DEV_SERVER_URL)
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value)
  return window.loadURL(url.toString())
}

function loadMainWindowContent(window: BrowserWindow): void {
  if (window.isDestroyed() || mainWindowContentStarted) return
  mainWindowContentStarted = true
  const load = app.isPackaged
    ? window.loadFile(join(__dirname, 'renderer', 'index.html'))
    : window.loadURL(DEV_SERVER_URL)
  if (!app.isPackaged) window.webContents.openDevTools()
  void load.then(() => {
    if (window.isDestroyed()) return
    for (const { channel, data } of pendingMainWindowMessages.splice(0)) {
      window.webContents.send(channel, data)
    }
  }).catch((error: unknown) => {
    if (!window.isDestroyed()) console.error('[启动] 主界面加载失败:', error)
  })
}

function sendToMainWindow(channel: string, data?: unknown): void {
  showAndFocusMainWindow()

  const win = mainWindow
  if (!win || win.isDestroyed() || !mainWindowContentStarted) {
    pendingMainWindowMessages.push({ channel, data })
    return
  }

  const send = (): void => {
    if (!win.isDestroyed()) {
      win.webContents.send(channel, data)
    }
  }

  if (win.webContents.isLoading()) {
    win.webContents.once('did-finish-load', send)
  } else {
    send()
  }
}

app.whenReady().then(bootstrap).catch(handleBootstrapFailure)

/**
 * 启动主流程。所有非关键步骤用 safeRun / safeAwait 隔离，
 * 单点失败不应阻止窗口和托盘的创建（用户至少要能看到界面）。
 */
async function bootstrap(): Promise<void> {
  // 核心模块的主程序兼容门槛按当前平台和架构读取版本；DSH 使用独立模块版本。
  const copisVersion = readCopisClientVersion(
    join(app.getAppPath(), 'package.json'),
    app.getVersion(),
  )
  process.env.COPIS_VERSION = copisVersion
  process.env.COPIS_PACKAGED = app.isPackaged ? '1' : '0'
  setCopisVersion(copisVersion)

  // 注册自定义协议 copis-file:// 用于内联预览本地文件。
  // 协议只接受主进程签发的 opaque token，不解析 renderer 提供的绝对路径。
  protocol.handle('copis-file', handleCopisFileRequest)

  // 先设置全局菜单，避免 Windows/Linux 在启动窗口显示后重新挂上菜单栏。
  Menu.setApplicationMenu(createApplicationMenu())

  // 先显示可原生关闭的启动窗口，核心服务就绪后再加载登录界面。
  const splash = createStartupWindow()
  app.on('activate', () => {
    if (!shouldSuppressVoiceDictationActivate()) showAndFocusMainWindow()
  })
  await safeAwait('加载启动页', () => loadStartupProgressPage(splash))
  if (splash.isDestroyed() || getIsQuitting()) return
  let lastDownloadPercent: number | undefined
  const reportProgress = (payload: FunctionalModuleProgressPayload): void => {
    if (splash.isDestroyed() || getIsQuitting()) return
    // 下载器按块报告，窗口只在百分比变化时刷新。
    const downloadPercent = payload.phase === 'download' && payload.totalBytes && payload.downloadedBytes !== undefined
      ? Math.min(100, Math.floor(100 * payload.downloadedBytes / payload.totalBytes))
      : undefined
    if (downloadPercent !== undefined && downloadPercent === lastDownloadPercent) return
    lastDownloadPercent = downloadPercent
    splash.setProgressBar(downloadPercent === undefined ? -1 : downloadPercent / 100)
    splash.webContents.send(FUNCTIONAL_MODULE_IPC_CHANNELS.PROGRESS, payload)
  }
  if (app.isPackaged) {
    while (!splash.isDestroyed() && !getIsQuitting()) {
      reportProgress({ name: 'dsh', phase: 'manifest', detail: '正在检查创造模式组件', progress: 0 })
      try {
        await ensureDshStartupRuntime({
          rootDir: getFunctionalModulesDir(),
          onProgress: (payload) => {
            if (payload.phase !== 'done' && payload.phase !== 'error') reportProgress(payload)
          },
        })
        reportProgress({ name: 'dsh', phase: 'done', detail: '创造模式组件已就绪', progress: 1 })
        break
      } catch (error) {
        if (splash.isDestroyed() || getIsQuitting()) return
        reportProgress({ name: 'dsh', phase: 'error', detail: '创造模式组件准备失败', progress: 0 })
        console.error('[启动] DSH 下载或激活失败:', error)
        const {response} = await dialog.showMessageBox(splash, {type:'error', message:'创造模式运行时尚未就绪',
          detail:'请检查网络和磁盘空间，并确认当前平台已发布匹配的 DSH 组件。重试不会清除已有工作区。',
          buttons:['重试','退出'], defaultId:0, cancelId:1})
        if (response !== 0) { app.quit(); return }
      }
    }
    if (splash.isDestroyed() || getIsQuitting()) return
  }
  try {
    const core = await ensureRustHttpApiServerReady({ onProgress: reportProgress })
    if (core.status === 'ready') {
      reportProgress({ name: 'rust-http-api', phase: 'done', detail: '系统核心模块已就绪', progress: 1 })
    } else {
      reportProgress({ name: 'rust-http-api', phase: 'error', detail: '需要更新 Copis', progress: 0 })
    }
  } catch (error) {
    reportProgress({ name: 'rust-http-api', phase: 'error', detail: '系统核心模块准备失败', progress: 0 })
    throw error
  }
  if (splash.isDestroyed() || getIsQuitting()) return

  // Runtime 检测在 Rust 子进程中异步执行。
  void safeAwait('initializeRuntime', () => initializeRuntime())

  // 同步默认 Skills 模板到 ~/.copis/default-skills/
  safeRun('seedDefaultSkills', seedDefaultSkills)

  // 启动早期幂等清理旧 Chat 数据，避免旧目录被后续初始化重新创建。
  safeRun('cleanupLegacyChatData', cleanupLegacyChatData)

  // 确保默认工作区绑定到用户文稿下的 Copis 目录，并允许 Agent 写入。
  // 同时固定新会话的默认工作区，避免渲染进程只依赖工作区列表顺序。
  safeRun('ensureDefaultWorkspace', () => {
    const defaultWorkspace = ensureDefaultWorkspace()
    if (getSettings().agentWorkspaceId !== defaultWorkspace.id) {
      updateSettings({ agentWorkspaceId: defaultWorkspace.id })
    }
  })

  // 确保「我的投资」固定工作区存在，用于承载基金股市/金融投研全部会话
  safeRun('ensureInvestmentWorkspace', ensureInvestmentWorkspace)

  // 升级所有工作区中版本过旧的默认 Skills
  safeRun('upgradeDefaultSkillsInWorkspaces', upgradeDefaultSkillsInWorkspaces)

  // 迁移所有工作区的旧 project 目录并清理旧根目录 .context 残留
  safeRun('migrateLegacyAgentWorkspaceProjectDirectories', migrateLegacyAgentWorkspaceProjectDirectories)

  // Register IPC handlers
  ipcRegistrationStarted = true
  registerIpcHandlers(activateBotMode)
  // 注册 DSH Cordis 创造模式内嵌 Web Session 请求头拦截器
  safeRun('registerDshCordisWebSessionHeaders', registerDshCordisWebSessionHeaders)

  // 收敛上次退出时遗留的运行中委派子会话（内存态丢失，无法续跑）
  safeRun('markRunningDelegationsAsInterrupted', markRunningDelegationsAsInterrupted)

  // Set dock icon on macOS
  // 确保 Dock 图标可见（dev 模式下通过 spawn 启动时可能不会自动显示）
  // 如果用户有保存的图标偏好则使用，否则用默认图标
  if (process.platform === 'darwin' && app.dock) {
    await app.dock.show()
    const { resolveAppIconPath } = require('./ipc')
    const settings = getSettings()
    const variantId = settings.appIconVariant
    const dockIconPath = resolveAppIconPath(variantId ?? 'default')
    if (dockIconPath && existsSync(dockIconPath)) {
      app.dock.setIcon(dockIconPath)
    }
  }

  createWindow()

  // Create system tray icon
  createTray({
    showMainWindow: showAndFocusMainWindow,
    openAgentSession: (sessionId, title) => {
      sendToMainWindow(TRAY_IPC_CHANNELS.OPEN_AGENT_SESSION, { sessionId, title })
    },
    createAgentSession: () => {
      sendToMainWindow(TRAY_IPC_CHANNELS.CREATE_SESSION)
    },
  })

  // 启动工作区文件监听（Agent MCP/Skills + 文件浏览器自动刷新）
  if (mainWindow) {
    safeRun('startWorkspaceWatcher', () => startWorkspaceWatcher(mainWindow!))
  }

  // 启动 Agent 工具配置文件监听（自定义工具变化后通知渲染进程）
  safeRun('startAgentToolsWatcher', startAgentToolsWatcher)

  // 更新器配置为主窗口绑定引用；定时检查和自动安装仅在生产环境启用。
  if (mainWindow) {
    configureUpdater(mainWindow, { hasActiveAgents: hasActiveAgentSessions })
    if (app.isPackaged) {
      safeRun('initAutoUpdater', () => initAutoUpdater(mainWindow!))
    }
  }

  // 预创建快速任务窗口（隐藏状态，首次唤起秒开）
  safeRun('createQuickTaskWindow', createQuickTaskWindow)
  // Chrome Desktop 依赖主窗口的 display media handler，与语音听写开关无关。
  // 只安装权限/采集路由，不会在语音功能关闭时启动录音。
  safeRun('createVoiceDictationWindow', createVoiceDictationWindow)

  // 注册全局快捷键
  safeRun('registerGlobalShortcut:quick-task', () =>
    registerGlobalShortcut('quick-task', toggleQuickTaskWindow),
  )
  safeRun('registerGlobalShortcut:show-main-window', () =>
    registerGlobalShortcut('show-main-window', showAndFocusMainWindow),
  )
  safeRun('registerGlobalShortcut:voice-dictation', () =>
    registerGlobalShortcut('voice-dictation', () => {
      toggleVoiceDictationWindow({ targetIsCopis: mainWindow?.isFocused() === true })
    }),
  )

  if (launchBotAtStartup) await activateBotMode()
}

async function prepareBotModeRuntime(): Promise<string> {
  if (!app.isPackaged) return join(app.getAppPath(), 'dist', 'bot-runtime', 'app')
  const rootDir = getFunctionalModulesDir()
  const installed = getInstalledBotRuntime(rootDir)
  const nodeReady = Boolean(resolveDshNode(rootDir))
  if (installed && nodeReady) return installed

  const startupSplash = startupWindow
  const parent = startupSplash ? null : mainWindow
  const splash = createRuntimeProgressWindow('正在准备我的助理', {
    ...(parent ? { parent, modal: true } : {}),
    height: nodeReady ? 500 : 620,
    // 安装事务完成后关闭窗口，避免关闭窗口被误当成取消下载。
    closable: false,
  })
  splash.once('show', () => {
    if (startupSplash && !startupSplash.isDestroyed()) startupSplash.hide()
  })
  try {
    await splash.loadFile(join(__dirname, 'renderer', 'index.html'), {
      query: { window: 'bot-runtime-progress', node: nodeReady ? 'ready' : 'missing', bot: installed ? 'ready' : 'missing' },
    })
    const options: Parameters<typeof ensureBotRuntime>[0] = {
      rootDir,
      onProgress: (payload) => {
        if (splash.isDestroyed() || payload.phase === 'error') return
        splash.setProgressBar(payload.progress)
        splash.webContents.send(FUNCTIONAL_MODULE_IPC_CHANNELS.PROGRESS, payload)
      },
    }
    if (!nodeReady) await installFunctionalModule({ name: 'node-runtime' }, options)
    return await ensureBotRuntime(options)
  } finally {
    if (!splash.isDestroyed()) splash.destroy()
  }
}

async function activateBotMode(): Promise<void> {
  try {
    await openBotMode(mainWindow, showAndFocusMainWindow, prepareBotModeRuntime, {
      pendingMainWindowMaximize: launchBotAtStartup,
    })
  } catch (error) {
    if (getIsQuitting()) return
    dialog.showErrorBox('无法打开我的助理', error instanceof Error ? error.message : String(error))
  } finally {
    if (launchBotAtStartup) {
      launchBotAtStartup = false
      startupWindow?.destroy()
      if (!focusBotMode()) showAndFocusMainWindow()
    }
  }
}

/** 同步启动钩子隔离：单点失败仅记录日志，不阻断启动链。 */
function safeRun(name: string, fn: () => void): void {
  try {
    fn()
  } catch (err) {
    console.error(`[启动] ${name} 失败（已隔离）:`, err)
  }
}

/** 异步启动钩子隔离：同 safeRun，但适用于返回 Promise 的钩子。 */
async function safeAwait(name: string, fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn()
  } catch (err) {
    console.error(`[启动] ${name} 失败（已隔离）:`, err)
  }
}

/**
 * whenReady 顶层兜底：理论上 bootstrap 内的 safeRun/safeAwait 已经把所有可预期
 * 异常隔离掉了，能走到这里说明出了 bootstrap 本身控制流的意外（极端情况），
 * 此时仍尝试创建一个降级窗口，让用户至少能看到界面、复制日志、提交反馈。
 */
function handleBootstrapFailure(err: unknown): void {
  if (getIsQuitting()) return
  console.error('[启动] bootstrap 致命错误，进入降级模式:', err)

  try {
    const dialogOptions = formatBootstrapErrorDialog(err, app.getPath('logs'))
    dialog.showErrorBox(dialogOptions.title, dialogOptions.content)
  } catch {
    /* dialog 也失败，无能为力 */
  }

  try {
    launchBotAtStartup = false
    if (!ipcRegistrationStarted) {
      ipcRegistrationStarted = true
      registerIpcHandlers(activateBotMode)
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      loadMainWindowContent(mainWindow)
    } else if (!getIsQuitting()) {
      createWindow()
    }
  } catch (fallbackErr) {
    console.error('[启动] 降级窗口创建也失败:', fallbackErr)
  }
}

app.on('window-all-closed', () => {
  // 非 macOS：关闭所有窗口时退出应用
  // macOS：保持应用运行（可通过 tray 或 Dock 重新打开）
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', (event) => {
  setQuitting()
  // Rust 是 Pi Worker 唯一控制面。先等待 stop-all 写入每个 Worker stdin，
  // 再进入第二次 before-quit 关闭 HTTP API，避免关闭顺序吞掉停止命令。
  if (!piWorkersStoppedForQuit) {
    event.preventDefault()
    if (!piWorkerStopInProgress) {
      piWorkerStopInProgress = true
      void (async () => {
        // 独立 Chrome 组件包含后台进程；在主进程退出前等待其停止，避免留下屏幕采集和输入资源。
        try {
          const { chromeDesktopService } = await import('./lib/chrome-desktop-service')
          await chromeDesktopService.shutdown()
        } catch { console.warn('[退出] Chrome 组件清理失败，继续停止其他服务') }
        try {
          const { stopSharedRoomExecutorService } = await import('./lib/dsh-group-chat/shared-room-executor-service')
          await stopSharedRoomExecutorService()
        } catch { console.warn('[退出] 共享群执行器清理失败') }
        try {
          await stopBotMode()
          await stopAllAgents()
        } finally {
          await stopHttpApiServer()
        }
      })()
        .catch((error: unknown) => {
          console.warn('[退出] Pi Worker 批量停止失败:', error)
        })
        .finally(() => {
          piWorkersStoppedForQuit = true
          piWorkerStopInProgress = false
          app.quit()
        })
    }
    return
  }
  // 先保存网页页签恢复状态，再释放原生 WebContentsView。
  saveWebTabsSession()
  stopAllBrowserWorkflowRecordings()
  stopAllBrowserWorkflowRuns()
  disposeWebTabs()

  // 释放 Pi runtime 资源
  cleanupAgentRuntimeResources()
  // 停止 DSH 创造模式与股市服务
  destroyDshView()
  stopDshCordisServer()
  stopDshTradingServer()
  stopCodexAppServer().catch(() => {})
  // 清理更新器定时器
  cleanupUpdater()
  // 停止工作区文件监听
  stopWorkspaceWatcher()
  // 停止 Agent 工具配置文件监听
  stopAgentToolsWatcher()
  // DSH 不自动连接旧 IM；仍清理通过 IPC 手动建立的连接。
  stopAllBridges()
  // 释放飞书同步防休眠
  stopFeishuSyncSleepBlocker()
  // 注销全局快捷键
  unregisterAllGlobalShortcuts()
  // 销毁辅助窗口
  destroyQuickTaskWindow()
  destroyVoiceDictationWindow()
  // 关闭 Pi MCP 桥接连接（释放 stdio 子进程）
  disposePiMcpConnections().catch(() => {})
  // Clean up system tray before quitting
  destroyTray()
})
