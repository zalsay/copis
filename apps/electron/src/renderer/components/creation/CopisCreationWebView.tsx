/**
 * 创造模式全功能 Web 工作台。
 *
 * 架构重构为 Electron 原生 WebContentsView 承载，彻底去除 <iframe> 标签：
 * - 由主进程单例 WebContentsView 直接渲染原生 Chromium 网页，无沙箱与层级割裂；
 * - 尺寸矩形 Bounds 实时对齐，保证生命周期完全独立于 React 渲染，零重载、长连接不中断；
 * - 创造模式下左侧保持 DSH Web 原生侧边栏，点击 Copis 功能（知识库/我的投资）时，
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
  ExternalLink,
} from 'lucide-react'
import { COPIS_OFFICIAL_URL } from '@/components/functional-modules/functional-module-startup-ui'
import { dshCordisStatusAtom, setAppModeAndRuntimeAtom } from '@/atoms/app-mode'
import { activeViewAtom } from '@/atoms/active-view'
import { acknowledgeDshNewSessionAtom, browserDshPaneHostAtom, browserDshSessionPendingAtom, dshReturnToSessionAtom, pendingDshNewSessionsAtom, rejectDshNewSessionAtom, revealDshWorkspaceAtom } from '@/atoms/dsh-navigation'
import { workingSettingsOpenAtom } from '@/atoms/working-atoms'
import { activeWebTabIdAtom } from '@/atoms/web-tabs'
import { resolvedThemeAtom, agentThemeColorAtom, creationThemeColorAtom } from '@/atoms/theme'
import { CopisWorkingFeedbackDialog } from '@/components/app-shell/CopisWorkingFeedbackDialog'
import { Button } from '@/components/ui/button'
import { KnowledgeView } from '@/components/knowledge/KnowledgeView'
import { FundStockTerminalView } from '@/components/trading/FundStockTerminalView'
import { ManagedRoomDialog } from '../dsh-group-chat/ManagedRoomDialog'
import { roomDirectoryAtom, useRoomSidebarBridge } from '../dsh-group-chat/shared-room-directory'
import { DshGroupChatView } from '@/components/dsh-group-chat/DshGroupChatView'
import { CopisWorkingSettingsPanel } from '@/components/app-shell/CopisWorkingSettingsPanel'
import { cn } from '@/lib/utils'
import { isDshExpandedSidebarWidth, type DshClientEvent } from '@copis/shared'

type CreationSubView =
  | 'knowledge'
  | 'fund-stock'
  | 'group-chat'
  | 'settings'
  | null

import { clampDshSidebarWidth, dshViewportWidth, formatCreationErrorMessage, isDshModuleMissingError } from './creation-dsh-helper'
export { clampDshSidebarWidth, isDshModuleMissingError }


export function CopisCreationWebView(): React.ReactElement {
  const [status, setStatus] = useAtom(dshCordisStatusAtom)
  const setAppModeAndRuntime = useSetAtom(setAppModeAndRuntimeAtom)
  const setWorkingSettingsOpen = useSetAtom(workingSettingsOpenAtom)
  const workingSettingsOpen = useAtomValue(workingSettingsOpenAtom)
  const activeWebTabId = useAtomValue(activeWebTabIdAtom)
  const setActiveView = useSetAtom(activeViewAtom)
  const [clientGeneration, setClientGeneration] = useState(0)
  const [pendingRequest] = useAtomValue(pendingDshNewSessionsAtom)
  const browserPane = useAtomValue(browserDshPaneHostAtom)
  const preparingBrowserSession = useAtomValue(browserDshSessionPendingAtom)
  const rejectNewSession = useSetAtom(rejectDshNewSessionAtom)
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
  const [creationSubView, setCreationSubView] = useState<CreationSubView>(null)
  const showRoom = useCallback(() => {
    setCreationSubView('group-chat')
    void window.electronAPI?.dshCordis?.dispatchToClient?.({ type: 'COPIS_SUBVIEW_CHANGE', subview: 'group-chat' })
      .catch(error => console.warn('[群聊通知] 同步侧栏失败', error))
  }, [])
  const roomSidebarIntent = useRoomSidebarBridge(status.running && Boolean(status.url), clientGeneration, showRoom)
  const externalRoomDialog = !!useAtomValue(roomDirectoryAtom).management && creationSubView !== 'group-chat'
  const [nativeSettingsOpen, setNativeSettingsOpen] = useState(false)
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
        visible: !preparingBrowserSession && width > 0 && height > 0, browserPane: true,
      }, status.url)
      return
    }

    const rect = nativeHostRef.current.getBoundingClientRect()
    // 若当前打开了 Copis 功能视图，则原生视图保持展开左侧 DSH 侧边栏（宽度与原生会话侧栏一致），右侧腾出空间渲染 React 视图；
    // 设置页面则完全隐藏原生 DSH 侧边栏与网页内容，由 Copis 设置面板全屏覆盖呈现。
    const isSettings = creationSubView === 'settings'
    const effectiveWidth = dshViewportWidth(rect.width, dshSidebarWidth, creationSubView, nativeSettingsOpen, externalRoomDialog)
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
  }, [status.running, status.url, creationSubView, nativeSettingsOpen, externalRoomDialog, dshSidebarWidth, workingSettingsOpen, activeWebTabId, browserPane, preparingBrowserSession])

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
          if (rejectNewSession(e.tab.slice('dsh-session-failed:'.length))) {
            toast.error('未能接入 copis_browser，网页对话未开启，请重试')
          }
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
        } else if (e.view === 'knowledge' || e.view === 'fund-stock') {
          if (browserPane) revealDshWorkspace()
          const nextView = e.view
          setCreationSubView(nextView)
          void window.electronAPI?.dshCordis?.dispatchToClient?.({
            type: 'COPIS_SUBVIEW_CHANGE',
            subview: nextView,
          })
        }
      } else if (e.type === 'COPIS_DSH_NATIVE_SETTINGS') {
        setNativeSettingsOpen(e.open)
      } else if (e.type === 'COPIS_DSH_SIDEBAR_INFO') {
        if (isDshExpandedSidebarWidth(e.width)) {
          setDshSidebarWidth(clampDshSidebarWidth(e.width))
        }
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
      if (event.data?.type === 'COPIS_DSH_NATIVE_SETTINGS' || (event.data?.type === 'COPIS_NAVIGATE' && event.data.view === 'group-chat')) return
      if (event.data && typeof event.data === 'object' && 'type' in event.data) {
        handleClientEvent(event.data as DshClientEvent)
      }
    }
    window.addEventListener('message', onMsg)

    return () => {
      unsubIpc?.()
      window.removeEventListener('message', onMsg)
    }
  }, [roomSidebarIntent, showRoom, setAppModeAndRuntime, setActiveView, acknowledgeNewSession, rejectNewSession, setWorkingSettingsOpen, status.url, workingSettingsOpen, activeWebTabId, browserPane, revealDshWorkspace])

  // 同步背景侧栏宽度；宿主重新挂载时也补取仍存活的原生设置面板状态。
  useEffect(() => {
    if (status.running && status.url) void window.electronAPI?.dshCordis?.dispatchToClient?.({
      type: 'COPIS_DSH_SYNC_NATIVE_SETTINGS',
      sidebarWidth: clampDshSidebarWidth(dshSidebarWidth),
    })
    else setNativeSettingsOpen(false)
  }, [status.running, status.url, dshSidebarWidth, clientGeneration])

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
    const { id: requestId, browserTarget } = pendingRequest
    // 先挂载可见的网页分栏，再投递绑定请求，避免把一次合法的点击降级为无工具草稿。
    if (browserTarget && (browserTarget.tabId !== activeWebTabId || !browserPane?.isConnected)) return
    closeSubView()
    // 页面已加载时立即派发；若启动或重载时错过，插件挂载后自动重试。
    void window.electronAPI.dshCordis.dispatchToClient({ type: 'COPIS_DSH_NEW_SESSION', requestId, ...(browserTarget && { browserTarget }) })
      .catch((error: unknown) => console.error('[创造模式] 投递新会话请求失败:', error))
  }, [clientGeneration, pendingRequest, closeSubView, status.running, status.url, browserPane, activeWebTabId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && creationSubView && !nativeSettingsOpen) {
        e.preventDefault()
        closeSubView()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [creationSubView, closeSubView, nativeSettingsOpen])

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
      setStarting(false)
    }
  }, [setStatus])

  useEffect(() => {
    if (!hasAttemptedRef.current && (!status.running || !status.url)) {
      hasAttemptedRef.current = true
      void ensureServiceRunning()
    }
  }, [status.running, status.url, ensureServiceRunning])

  const handleRetry = useCallback(() => {
    setStartError(null)
    setStarting(true)
    void ensureServiceRunning()
  }, [ensureServiceRunning])

  const isReady = status.running && Boolean(status.url)
  const isActualError = !isReady && !starting && Boolean(startError || status.error)
  const isLoading = !isReady && !isActualError
  const errorMessage = startError || status.error || ''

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
                  正在启动 Copis 创造模式
                </h3>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  正在启动创造模式服务...
                </p>
              </div>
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
            aria-hidden={nativeSettingsOpen && creationSubView !== 'settings'}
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
              {creationSubView === 'knowledge' && <KnowledgeView />}
              {creationSubView === 'fund-stock' && <FundStockTerminalView />}
              {creationSubView === 'group-chat' && <DshGroupChatView />}
              {creationSubView === 'settings' && <CopisWorkingSettingsPanel onClose={closeSubView} />}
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
