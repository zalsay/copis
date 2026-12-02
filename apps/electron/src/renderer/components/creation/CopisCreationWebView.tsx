/**
 * 创造模式全功能 Web 工作台。
 *
 * 架构重构为 Electron 原生 WebContentsView 承载，彻底去除 <iframe> 标签：
 * - 由主进程单例 WebContentsView 直接渲染原生 Chromium 网页，无沙箱与层级割裂；
 * - 尺寸矩形 Bounds 实时对齐，保证生命周期完全独立于 React 渲染，零重载、长连接不中断；
 * - 创造模式下左侧保持 DSH Web 原生侧边栏，点击 Copis 功能（记忆/知识库/日程等）时，
 *   WebContentsView 宽度自适应收敛至侧边栏，右侧无缝呈现对应的 Copis 原生功能组件；
 * - 点击新建会话或历史会话瞬间切回 DSH 聊天界面，外层 Agent 侧边栏绝对不渲染。
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { toast } from 'sonner'
import {
  Loader2,
  RefreshCw,
  Lightbulb,
  AlertCircle,
  Download,
  ExternalLink,
} from 'lucide-react'
import { COPIS_OFFICIAL_URL } from '@/components/functional-modules/functional-module-startup-ui'
import { dshCordisStatusAtom, setAppModeAndRuntimeAtom } from '@/atoms/app-mode'
import { activeViewAtom } from '@/atoms/active-view'
import { acknowledgeDshNewSessionAtom, browserDshPaneHostAtom, dshReturnToSessionAtom, pendingDshNewSessionsAtom, revealDshWorkspaceAtom } from '@/atoms/dsh-navigation'
import { searchDialogOpenAtom } from '@/atoms/search-atoms'
import { planningTabAtom } from '@/atoms/planning-atoms'
import { workingSettingsOpenAtom } from '@/atoms/working-atoms'
import { activeWebTabIdAtom } from '@/atoms/web-tabs'
import { automationFormAtom } from '@/atoms/automation-atoms'
import { resolvedThemeAtom, agentThemeColorAtom, creationThemeColorAtom } from '@/atoms/theme'
import { CopisWorkingFeedbackDialog } from '@/components/app-shell/CopisWorkingFeedbackDialog'
import { Button } from '@/components/ui/button'
import { PlanningView } from '@/components/planning/PlanningView'
import { AutomationsListView } from '@/components/automation/AutomationsListView'
import { AutomationFormView } from '@/components/automation/AutomationFormView'
import { MemoryView } from '@/components/memory/MemoryView'
import { KnowledgeView } from '@/components/knowledge/KnowledgeView'
import { ExpertTeamView } from '@/components/expert-team/ExpertTeamView'
import { AgentSkillsView } from '@/components/agent-skills/AgentSkillsView'
import { FundStockTerminalView } from '@/components/trading/FundStockTerminalView'
import { ManagedRoomDialog } from '../dsh-group-chat/ManagedRoomDialog'
import { roomDirectoryAtom, useRoomSidebarBridge } from '../dsh-group-chat/shared-room-directory'
import { DshGroupChatView } from '@/components/dsh-group-chat/DshGroupChatView'
import { CopisWorkingSettingsPanel } from '@/components/app-shell/CopisWorkingSettingsPanel'
import { cn } from '@/lib/utils'
import { isDshExpandedSidebarWidth, type DshClientEvent } from '@copis/shared'

type CreationSubView =
  | 'planning'
  | 'automations'
  | 'memory'
  | 'knowledge'
  | 'expert-team'
  | 'agent-skills'
  | 'fund-stock'
  | 'group-chat'
  | 'settings'
  | null

import { clampDshSidebarWidth, formatCreationErrorMessage, isDshModuleMissingError, shouldInstallDshModule } from './creation-dsh-helper'
export { clampDshSidebarWidth, isDshModuleMissingError }


export function CopisCreationWebView(): React.ReactElement {
  const [status, setStatus] = useAtom(dshCordisStatusAtom)
  const setAppModeAndRuntime = useSetAtom(setAppModeAndRuntimeAtom)
  const [searchDialogOpen, setSearchDialogOpen] = useAtom(searchDialogOpenAtom)
  const setPlanningTab = useSetAtom(planningTabAtom)
  const setWorkingSettingsOpen = useSetAtom(workingSettingsOpenAtom)
  const workingSettingsOpen = useAtomValue(workingSettingsOpenAtom)
  const activeWebTabId = useAtomValue(activeWebTabIdAtom)
  const automationFormOpen = useAtomValue(automationFormAtom).open
  const setActiveView = useSetAtom(activeViewAtom)
  const [clientGeneration, setClientGeneration] = useState(0)
  const [pendingRequest] = useAtomValue(pendingDshNewSessionsAtom)
  const browserPane = useAtomValue(browserDshPaneHostAtom)
  const revealDshWorkspace = useSetAtom(revealDshWorkspaceAtom)
  const returnToSession = useAtomValue(dshReturnToSessionAtom)
  const acknowledgeNewSession = useSetAtom(acknowledgeDshNewSessionAtom)
  const resolvedTheme = useAtomValue(resolvedThemeAtom)
  const agentThemeColor = useAtomValue(agentThemeColorAtom)
  const creationThemeColor = useAtomValue(creationThemeColorAtom)

  const [feedbackOpen, setFeedbackOpen] = useState(false)
  // 未就绪时默认处于启动/检测状态，避免首帧闪现未就绪/错误页
  const [starting, setStarting] = useState(!status.running || !status.url)
  const [startError, setStartError] = useState<string | null>(null)
  const [installingModule, setInstallingModule] = useState(false)
  const [installProgressText, setInstallProgressText] = useState<string | null>(null)
  const [installPercentage, setInstallPercentage] = useState(0)
  const [creationSubView, setCreationSubView] = useState<CreationSubView>(null)
  const showRoom = useCallback(() => {
    setCreationSubView('group-chat')
    void window.electronAPI?.dshCordis?.dispatchToClient?.({ type: 'COPIS_SUBVIEW_CHANGE', subview: 'group-chat' })
      .catch(error => console.warn('[群聊通知] 同步侧栏失败', error))
  }, [])
  const roomSidebarIntent = useRoomSidebarBridge(status.running && Boolean(status.url), clientGeneration, showRoom)
  const externalRoomDialog = !!useAtomValue(roomDirectoryAtom).management && creationSubView !== 'group-chat'
  const [dshSidebarWidth, setDshSidebarWidth] = useState(280)

  const nativeHostRef = useRef<HTMLDivElement>(null)
  const hasAttemptedRef = useRef(false)

  // 1. 同步原生 WebContentsView 的坐标矩形与可见性给主进程
  const updateNativeBounds = useCallback(() => {
    if (!nativeHostRef.current || !status.running || !status.url) {
      void window.electronAPI?.dshCordis?.updateViewBounds?.({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        visible: false,
      })
      return
    }

    if (activeWebTabId && browserPane?.isConnected) {
      const { left, top, width, height } = browserPane.getBoundingClientRect()
      void window.electronAPI?.dshCordis?.updateViewBounds?.({
        x: Math.round(left), y: Math.round(top), width: Math.round(width), height: Math.round(height),
        visible: width > 0 && height > 0, browserPane: true,
      }, status.url)
      return
    }

    const rect = nativeHostRef.current.getBoundingClientRect()
    // 若当前打开了 Copis 功能视图，则原生视图保持展开左侧 DSH 侧边栏（宽度与原生会话侧栏一致），右侧腾出空间渲染 React 视图；
    // 设置页面则完全隐藏原生 DSH 侧边栏与网页内容，由 Copis 设置面板全屏覆盖呈现。
    const isSettings = creationSubView === 'settings'
    const effectiveSidebarWidth = clampDshSidebarWidth(dshSidebarWidth)
    const effectiveWidth = isSettings
      ? 0
      : (creationSubView || externalRoomDialog)
        ? Math.min(effectiveSidebarWidth, rect.width)
        : rect.width
    const isVisible = !workingSettingsOpen && !isSettings && !activeWebTabId && rect.width > 0 && rect.height > 0

    void window.electronAPI?.dshCordis?.updateViewBounds?.(
      {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(effectiveWidth),
        height: Math.round(rect.height),
        visible: isVisible,
      },
      status.url
    )
  }, [status.running, status.url, creationSubView, externalRoomDialog, dshSidebarWidth, workingSettingsOpen, activeWebTabId, browserPane])

  useLayoutEffect(() => {
    updateNativeBounds()
    const handleResize = () => updateNativeBounds()
    window.addEventListener('resize', handleResize)

    let ro: ResizeObserver | null = null
    if (nativeHostRef.current) {
      ro = new ResizeObserver(() => updateNativeBounds())
      ro.observe(nativeHostRef.current)
      if (browserPane) ro.observe(browserPane)
    }

    return () => {
      window.removeEventListener('resize', handleResize)
      ro?.disconnect()
    }
  }, [updateNativeBounds, browserPane])

  // 切离创造模式时隐藏原生 WebContentsView
  useEffect(() => {
    return () => {
      void window.electronAPI?.dshCordis?.updateViewBounds?.({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        visible: false,
      })
    }
  }, [])

  // 实时同步 Copis 当前生效的主题至 DSH 原生网页
  useEffect(() => {
    if (!status.running || !status.url) return
    void window.electronAPI?.dshCordis?.dispatchToClient?.({
      type: 'COPIS_THEME_CHANGED',
      isDark: resolvedTheme === 'dark',
      browserPane: Boolean(activeWebTabId && browserPane?.isConnected),
      agentThemeColor,
      creationThemeColor,
    })
  }, [resolvedTheme, agentThemeColor, creationThemeColor, status.running, status.url, activeWebTabId, browserPane, clientGeneration])

  // 2. 监听 DSH 客户端事件（通过 preload IPC 与 message 双向监听）
  useEffect(() => {
    const handleClientEvent = (e: DshClientEvent) => {
      if (!e || typeof e !== 'object') return
      if (e.type === 'COPIS_SWITCH_MODE' && e.mode) {
        setAppModeAndRuntime('creation')
        setCreationSubView(null)
        setActiveView('conversations')
      } else if (e.type === 'COPIS_NAVIGATE') {
        if (e.view === 'group-chat') {
          if (roomSidebarIntent(e.tab)) showRoom()
          return
        }
        if (e.view === 'conversations' && e.tab === 'dsh-client-ready') {
          setClientGeneration((n) => n + 1)
        } else if (e.view === 'conversations' && e.tab?.startsWith('dsh-session-accepted:')) {
          acknowledgeNewSession(e.tab.slice('dsh-session-accepted:'.length))
        } else if (e.view === 'conversations' && e.tab?.startsWith('dsh-session-failed:')) {
          acknowledgeNewSession(e.tab.slice('dsh-session-failed:'.length))
          toast.error('无法准备 DSH 网页对话草稿，请关闭面板后重试')
        } else if (e.view === 'conversations') {
          setCreationSubView(null)
          setActiveView('conversations')
          void window.electronAPI?.dshCordis?.dispatchToClient?.({
            type: 'COPIS_ACTIVE_VIEW_CHANGE',
            view: 'conversations',
          })
          void window.electronAPI?.dshCordis?.dispatchToClient?.({
            type: 'COPIS_SUBVIEW_CHANGE',
            subview: null,
          })
          if (!browserPane && nativeHostRef.current && status.url) {
            const rect = nativeHostRef.current.getBoundingClientRect()
            void window.electronAPI?.dshCordis?.updateViewBounds?.(
              {
                x: Math.round(rect.left),
                y: Math.round(rect.top),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                visible: !workingSettingsOpen && !activeWebTabId && rect.width > 0 && rect.height > 0,
              },
              status.url
            )
          }
        } else if (e.view) {
          if (browserPane) revealDshWorkspace()
          const nextView = e.view as CreationSubView
          setCreationSubView(nextView)
          void window.electronAPI?.dshCordis?.dispatchToClient?.({
            type: 'COPIS_SUBVIEW_CHANGE',
            subview: nextView,
          })
          if (e.view === 'planning' && e.tab) {
            setPlanningTab(e.tab as any)
          }
        }
      } else if (e.type === 'COPIS_DSH_SIDEBAR_INFO') {
        if (isDshExpandedSidebarWidth(e.width)) {
          setDshSidebarWidth(clampDshSidebarWidth(e.width))
        }
      } else if (e.type === 'COPIS_OPEN_SEARCH') {
        void window.electronAPI?.dshCordis?.dispatchToClient?.({
          type: 'COPIS_OPEN_SEARCH_MODAL',
        })
      } else if (e.type === 'COPIS_OPEN_SETTINGS') {
        if (browserPane) revealDshWorkspace()
        setCreationSubView('settings')
        void window.electronAPI?.dshCordis?.dispatchToClient?.({
          type: 'COPIS_SUBVIEW_CHANGE',
          subview: 'settings',
        })
        if (nativeHostRef.current && status.url) {
          const rect = nativeHostRef.current.getBoundingClientRect()
          void window.electronAPI?.dshCordis?.updateViewBounds?.(
            {
              x: Math.round(rect.left),
              y: Math.round(rect.top),
              width: 0,
              height: Math.round(rect.height),
              visible: false,
            },
            status.url
          )
        }
      } else if (e.type === 'COPIS_OPEN_FEEDBACK') {
        setFeedbackOpen(true)
      }
    }

    const unsubIpc = window.electronAPI?.dshCordis?.onClientEvent?.(handleClientEvent)
    const onMsg = (event: MessageEvent) => {
      // 群目录只接受由主进程校验过 DSH 主 frame 的导航事件。
      if (event.data?.type === 'COPIS_NAVIGATE' && event.data.view === 'group-chat') return
      if (event.data && typeof event.data === 'object' && 'type' in event.data) {
        handleClientEvent(event.data as DshClientEvent)
      }
    }
    window.addEventListener('message', onMsg)

    return () => {
      unsubIpc?.()
      window.removeEventListener('message', onMsg)
    }
  }, [roomSidebarIntent, showRoom, setAppModeAndRuntime, setActiveView, acknowledgeNewSession, setPlanningTab, setWorkingSettingsOpen, status.url, workingSettingsOpen, activeWebTabId, browserPane, revealDshWorkspace])

  // 创造模式下如果从全局快捷键触发了 searchDialogOpen，转发给 DSH 客户端打开原生搜索浮层并重置
  useEffect(() => {
    if (searchDialogOpen) {
      void window.electronAPI?.dshCordis?.dispatchToClient?.({
        type: 'COPIS_OPEN_SEARCH_MODAL',
      })
      setSearchDialogOpen(false)
    }
  }, [searchDialogOpen, setSearchDialogOpen])

  // 3. 关闭右侧 Copis 功能视图并切回 DSH 聊天
  const closeSubView = useCallback(() => {
    setCreationSubView(null)
    void window.electronAPI?.dshCordis?.dispatchToClient?.({
      type: 'COPIS_ACTIVE_VIEW_CHANGE',
      view: 'conversations',
    })
    void window.electronAPI?.dshCordis?.dispatchToClient?.({
      type: 'COPIS_SUBVIEW_CHANGE',
      subview: null,
    })
    if (!browserPane && nativeHostRef.current && status.url) {
      const rect = nativeHostRef.current.getBoundingClientRect()
      void window.electronAPI?.dshCordis?.updateViewBounds?.(
        {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          visible: !workingSettingsOpen && !activeWebTabId && rect.width > 0 && rect.height > 0,
        },
        status.url
      )
    }
  }, [status.url, workingSettingsOpen, activeWebTabId, browserPane])

  const lastReturnToSession = useRef(returnToSession)
  useEffect(() => {
    if (lastReturnToSession.current === returnToSession) return
    lastReturnToSession.current = returnToSession
    closeSubView()
  }, [returnToSession, closeSubView])

  useEffect(() => {
    if (!pendingRequest || !status.running || !status.url) return
    const { id: requestId, draft, browserTarget } = pendingRequest
    // 先挂载可见的网页分栏，再投递绑定请求，避免把一次合法的点击降级为无工具草稿。
    if (browserTarget && (browserTarget.tabId !== activeWebTabId || !browserPane?.isConnected)) return
    closeSubView()
    // 页面已加载时立即派发；若启动或重载时错过，插件挂载后自动重试。
    void window.electronAPI.dshCordis.dispatchToClient({ type: 'COPIS_DSH_NEW_SESSION', requestId, ...(draft !== undefined && { draft }), ...(browserTarget && { browserTarget }) })
      .catch((error: unknown) => console.error('[创造模式] 投递新会话请求失败:', error))
  }, [clientGeneration, pendingRequest, closeSubView, status.running, status.url, browserPane, activeWebTabId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && creationSubView) {
        e.preventDefault()
        closeSubView()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [creationSubView, closeSubView])

  // 4. 监听 DSH 服务状态
  useEffect(() => {
    if (!window.electronAPI?.dshCordis?.onStatusChange) return
    const unsubscribe = window.electronAPI.dshCordis.onStatusChange((newStatus) => {
      setStatus(newStatus)
      if (newStatus.running && newStatus.url) {
        setStartError(null)
      } else if (!newStatus.running && newStatus.error) {
        setStartError(newStatus.error)
      }
    })
    return () => unsubscribe()
  }, [setStatus])

  const ensureServiceRunning = useCallback(async () => {
    if (!window.electronAPI?.dshCordis) {
      console.warn('[CopisCreationWebView] window.electronAPI.dshCordis 未挂载')
      const errMsg = '客户端接口未完成初始化，请重试。'
      setStartError(errMsg)
      setStatus({
        running: false,
        error: errMsg,
      })
      setStarting(false)
      return
    }

    try {
      setStarting(true)
      setStartError(null)

      // 已安装的旧版 DSH 也能正常启动，因此必须在读取运行状态前主动检查更新。
      // 若安装了新版本，先完成原子激活，再停止仍使用旧目录的进程并重新启动。
      if (window.electronAPI.checkFunctionalModule && window.electronAPI.installFunctionalModule) {
        const moduleStatus = await window.electronAPI.checkFunctionalModule('dsh')
        if (shouldInstallDshModule(moduleStatus)) {
          setInstallingModule(true)
          setInstallPercentage(0)
          setInstallProgressText(moduleStatus.installed
            ? `发现创造模式 v${moduleStatus.availableVersion ?? '新版本'}，正在更新...`
            : '正在准备安装创造模式模块...')
          const installed = await window.electronAPI.installFunctionalModule({ name: 'dsh' })
          if (!installed.installed) {
            throw new Error(installed.error || '创造模式模块安装未完成，请重试。')
          }

          const previousRuntime = await window.electronAPI.dshCordis.getStatus()
          if (previousRuntime.running) await window.electronAPI.dshCordis.stop()
          setInstallProgressText('创造模式模块已更新，正在启动 Web+...')
          setInstallPercentage(100)
        }
      }

      const current = await window.electronAPI.dshCordis.getStatus()
      if (current.running && current.url) {
        setStatus(current)
        setStartError(null)
        setStarting(false)
        return
      }

      const started = await window.electronAPI.dshCordis.start()
      if (started.running && started.url) {
        setStatus(started)
        setStartError(null)
      } else {
        const errMsg = started.error || 'Copis 创造模式服务未能成功启动，请重试。'
        setStartError(errMsg)
        setStatus({
          running: false,
          error: errMsg,
        })
      }
    } catch (err) {
      console.error('[CopisCreationWebView] 启动 Cordis 服务异常:', err)
      const errMsg = err instanceof Error ? err.message : String(err)
      setStartError(errMsg)
      setStatus({
        running: false,
        error: errMsg,
      })
    } finally {
      setInstallingModule(false)
      setInstallProgressText(null)
      setStarting(false)
    }
  }, [setStatus])

  useEffect(() => {
    if (!hasAttemptedRef.current && (!status.running || !status.url)) {
      hasAttemptedRef.current = true
      void ensureServiceRunning()
    }
  }, [status.running, status.url, ensureServiceRunning])

  const handleInstallModule = useCallback(async () => {
    if (!window.electronAPI?.installFunctionalModule) {
      setStartError('当前客户端未提供模块安装接口，请在设置中查看。')
      return
    }

    try {
      setInstallingModule(true)
      setInstallPercentage(0)
      setInstallProgressText('正在准备安装创造模式模块...')
      setStartError(null)

      const moduleStatus = await window.electronAPI.installFunctionalModule({ name: 'dsh' })
      if (moduleStatus.installed) {
        setInstallProgressText('模块安装完成，正在启动创造模式...')
        setInstallPercentage(100)
        await ensureServiceRunning()
      } else {
        setStartError(moduleStatus.error || '创造模式模块安装未完成，请重试。')
      }
    } catch (err) {
      console.error('[CopisCreationWebView] 安装创造模式模块失败:', err)
      const errMsg = err instanceof Error ? err.message : String(err)
      setStartError(`安装创造模式模块失败: ${errMsg}`)
    } finally {
      setInstallingModule(false)
      setInstallProgressText(null)
    }
  }, [ensureServiceRunning])

  useEffect(() => {
    if (!installingModule || !window.electronAPI?.onFunctionalModuleProgress) return
    const unsubscribe = window.electronAPI.onFunctionalModuleProgress((payload) => {
      if (payload.name === 'dsh' && payload.phase !== 'error') {
        setInstallPercentage(Math.round(payload.progress * 100))
        if (payload.phase === 'manifest') {
          setInstallProgressText('正在获取模块更新信息...')
        } else if (payload.phase === 'download') {
          const percent = payload.totalBytes && payload.downloadedBytes !== undefined
            ? `（${Math.round(payload.downloadedBytes / payload.totalBytes * 100)}%）`
            : ''
          setInstallProgressText(`正在下载创造模式模块${percent}...`)
        } else if (payload.phase === 'verify') {
          setInstallProgressText('正在验证模块完整性...')
        } else if (payload.phase === 'install') {
          setInstallProgressText(`${payload.detail}。首次安装可能需要几分钟。`)
        } else if (payload.phase === 'activate') {
          setInstallProgressText('正在激活创造模式模块...')
        } else if (payload.phase === 'done') {
          setInstallProgressText('模块准备就绪，正在启动...')
        }
      }
    })
    return () => unsubscribe()
  }, [installingModule])

  const handleRetry = useCallback(() => {
    setStartError(null)
    setStarting(true)
    void ensureServiceRunning()
  }, [ensureServiceRunning])

  const isReady = status.running && Boolean(status.url)
  const isActualError = !isReady && !starting && !installingModule && Boolean(startError || status.error)
  const isLoading = !isReady && !isActualError
  const errorMessage = startError || status.error || ''
  const isMissingDsh = isDshModuleMissingError(errorMessage)

  return (
    <div className="flex flex-col w-full h-full bg-background select-none overflow-hidden relative">
      {/* 主视图区域：由 Electron 原生 WebContentsView 挂载承载，顶格充满主容器，彻底告别 iframe 标签 */}
      <div className="flex-1 min-h-0 relative bg-background overflow-hidden" ref={nativeHostRef}>
        {!isReady && (
          isLoading ? (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-6">
              <div className="relative">
                <div className="w-12 h-12 rounded-2xl bg-[var(--creation-ui-primary-background)] flex items-center justify-center text-[var(--creation-ui-primary)] animate-pulse">
                  <Lightbulb className="w-6 h-6" />
                </div>
                <Loader2 className="w-5 h-5 animate-spin absolute -bottom-1 -right-1 text-[var(--creation-ui-primary)]" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  {installingModule ? '正在安装创造模式模块' : '正在启动 Copis 创造模式'}
                </h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  {installingModule
                    ? installProgressText || '正在准备安装创造模式模块...'
                    : '正在启动创造模式服务...'}
                </p>
              </div>
              {installingModule && (
                <div className="flex w-full max-w-xs items-center gap-3">
                  <div
                    role="progressbar"
                    aria-label="创造模式模块安装进度"
                    aria-valuenow={installPercentage}
                    aria-valuetext={installProgressText ?? undefined}
                    className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--creation-ui-primary-background)]"
                  >
                    <div
                      className="h-full rounded-full bg-[var(--creation-ui-primary)] transition-[width] duration-200"
                      style={{ width: `${installPercentage}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{installPercentage}%</span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-6">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-destructive/10 text-destructive">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  Copis 创造模式启动失败
                </h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-md">
                  {formatCreationErrorMessage(errorMessage)}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                {isMissingDsh && (
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleInstallModule}
                    className="titlebar-no-drag bg-[var(--creation-ui-primary)] text-white hover:bg-[var(--creation-ui-primary)]/90 shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5 mr-1.5" />
                    安装创造模式模块
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleRetry}
                  className="titlebar-no-drag"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  重试启动
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void window.electronAPI?.openExternal?.(COPIS_OFFICIAL_URL)?.catch?.((error: unknown) => {
                      console.error('[CopisCreationWebView] 打开官网失败:', error)
                    })
                  }}
                  className="titlebar-no-drag"
                >
                  <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                  打开官网
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setWorkingSettingsOpen(true)}>
                  打开设置
                </Button>
              </div>
            </div>
          )
        )}

        {/* 右侧 Copis 功能视图展示区域：
            - 非设置视图：左侧露出原生 DSH 侧边栏，右侧无缝呈现对应 Copis 功能组件；
            - 设置视图：完全覆盖全屏并隐藏 DSH 原生侧边栏，呈现完整的 Copis 设置面板。 */}
        {creationSubView && (
          <div
            className={cn(
              'absolute top-0 bottom-0 right-0 z-20 flex flex-col bg-content-area shadow-2xl overflow-hidden animate-in fade-in duration-150',
              creationSubView === 'settings'
                ? 'left-0 border-l-0'
                : 'border-l border-border/60',
            )}
            style={{
              left: creationSubView === 'settings' ? 0 : clampDshSidebarWidth(dshSidebarWidth),
            }}
          >
            <div className="flex-1 min-h-0 relative">
              {creationSubView === 'planning' ? (
                <PlanningView />
              ) : creationSubView === 'automations' ? (
                automationFormOpen ? <AutomationFormView /> : <AutomationsListView />
              ) : creationSubView === 'memory' ? (
                <MemoryView />
              ) : creationSubView === 'knowledge' ? (
                <KnowledgeView />
              ) : creationSubView === 'expert-team' ? (
                <ExpertTeamView />
              ) : creationSubView === 'agent-skills' ? (
                <AgentSkillsView />
              ) : creationSubView === 'fund-stock' ? (
                <FundStockTerminalView />
              ) : creationSubView === 'group-chat' ? (
                <DshGroupChatView />
              ) : creationSubView === 'settings' ? (
                <CopisWorkingSettingsPanel onClose={closeSubView} />
              ) : null}
            </div>
          </div>
        )}
      </div>

      {externalRoomDialog && <div className="absolute inset-y-0 right-0 pointer-events-none [anchor-name:--copis-room-pane] [&_dialog]:pointer-events-auto" style={{ left: clampDshSidebarWidth(dshSidebarWidth) }}>
        <ManagedRoomDialog />
      </div>}
      <CopisWorkingFeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  )
}
