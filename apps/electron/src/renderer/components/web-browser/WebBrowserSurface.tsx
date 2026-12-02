import * as React from 'react'
import { useAtom, useAtomValue, useSetAtom, useStore } from 'jotai'
import { ArrowLeft, ArrowRight, ExternalLink, Glasses, Globe2, Languages, RotateCw, ShieldCheck, X } from 'lucide-react'
import {
  autocompleteWebAddress,
  normalizeWebTabUrl,
  shouldAutocompleteWebUrl,
  type WebTabsSnapshot,
} from '@copis/shared'
import { activeWebTabAtom, activeWebTabIdAtom, webTabsAtom } from '@/atoms/web-tabs'
import { cancelBrowserDshNewSessionsAtom, requestDshNewSessionAtom } from '@/atoms/dsh-navigation'
import { liveTranslateActiveAtom, liveTranslateOpenAtom } from '@/atoms/live-translate-atoms'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { CopisAgentLightLogo, CopisAgentLogo } from '@/lib/model-logo'
import { toast } from 'sonner'
import { WebBookmarksPopover } from './WebBookmarksPopover'
import { BrowserDshChatPane } from './BrowserDshChatPane'
import { createBrowserDshDraft } from './browser-dsh-draft'
import { LiveTranslatePanel, LiveSubtitleOverlay } from './index'
import { getIncognitoActionState } from './browser-incognito-ui'
import {
  activeTabPasswordPromptAtom,
  refreshActiveTabLoginsAtom,
} from '@/atoms/web-password-atoms'
import { WebPasswordPromptBanner } from './WebPasswordPromptBanner'
import { WebPasswordKeyPopover } from './WebPasswordKeyPopover'
import { WebSyncStatusButton } from './WebSyncStatusButton'

function applySnapshot(
  snapshot: WebTabsSnapshot,
  setTabs: (tabs: WebTabsSnapshot['tabs']) => void,
  setActiveTabId: (tabId: string | null) => void,
): void {
  setTabs(snapshot.tabs)
  setActiveTabId(snapshot.activeTabId)
}

export function WebBrowserSurface(): React.ReactElement {
  const activeTab = useAtomValue(activeWebTabAtom)
  const activeTabId = useAtomValue(activeWebTabIdAtom)
  const [tabs, setTabs] = useAtom(webTabsAtom)
  const setActiveTabId = useSetAtom(activeWebTabIdAtom)
  const [liveTranslateOpen, setLiveTranslateOpen] = useAtom(liveTranslateOpenAtom)
  const liveTranslateActive = useAtomValue(liveTranslateActiveAtom)
  const addressInputRef = React.useRef<HTMLInputElement>(null)
  const hostRef = React.useRef<HTMLDivElement>(null)
  const [address, setAddress] = React.useState('')
  const [activePrompt, setActivePrompt] = useAtom(activeTabPasswordPromptAtom)
  const refreshActiveTabLogins = useSetAtom(refreshActiveTabLoginsAtom)

  React.useEffect(() => {
    if (!window.electronAPI?.webPasswords?.onPromptChanged) return
    const cleanup = window.electronAPI.webPasswords.onPromptChanged(({ tabId, prompt }) => {
      if (tabId === activeTabId) {
        setActivePrompt(prompt)
      }
    })
    return cleanup
  }, [activeTabId, setActivePrompt])

  React.useEffect(() => {
    if (!activeTab || !window.electronAPI?.webPasswords) return
    void refreshActiveTabLogins(activeTab.url)
    void window.electronAPI.webPasswords.getActivePrompt(activeTab.id).then((prompt) => {
      setActivePrompt(prompt)
    })
  }, [activeTab?.id, activeTab?.url, refreshActiveTabLogins, setActivePrompt])

  const knownTabIdsRef = React.useRef<Set<string>>(new Set())
  const shouldSelectAddressRef = React.useRef(false)

  React.useEffect(() => {
    const currentIds = new Set(tabs.map((tab) => tab.id))
    for (const id of knownTabIdsRef.current) {
      if (!currentIds.has(id)) {
        knownTabIdsRef.current.delete(id)
      }
    }
  }, [tabs])

  React.useEffect(() => {
    const tabId = activeTab?.id
    const isNewTab = tabId ? !knownTabIdsRef.current.has(tabId) : false
    if (tabId) {
      knownTabIdsRef.current.add(tabId)
    }

    setAddress(activeTab?.url ?? '')

    if (isNewTab || activeTab?.url === 'about:blank') {
      shouldSelectAddressRef.current = true
    }
  }, [activeTab?.id, activeTab?.url])

  const selectAllAddressText = React.useCallback((): void => {
    if (!addressInputRef.current) return
    addressInputRef.current.focus()
    addressInputRef.current.select()
    addressInputRef.current.setSelectionRange(0, addressInputRef.current.value.length)
    isAddressFocusedRef.current = true
  }, [])

  React.useLayoutEffect(() => {
    if (!shouldSelectAddressRef.current) return

    // 在 React commit DOM 属性 value 之后立即同步执行一次，确保选区在最新值上生效
    selectAllAddressText()

    // 随后在下一个动画帧与微延迟再次确认，彻底抵消受控组件 value 覆盖与原生 WebContentsView 挂载时的焦点竞争
    const rafId = requestAnimationFrame(() => {
      selectAllAddressText()
    })
    const timerId = setTimeout(() => {
      selectAllAddressText()
      shouldSelectAddressRef.current = false
    }, 50)

    return () => {
      cancelAnimationFrame(rafId)
      clearTimeout(timerId)
    }
  }, [address, activeTab?.id, selectAllAddressText])

  React.useLayoutEffect(() => {
    const host = hostRef.current
    if (!host || !activeTabId) return

    const updateBounds = (): void => {
      const rect = host.getBoundingClientRect()
      void window.electronAPI.webTabs.updateBounds({
        tabId: activeTabId,
        bounds: {
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        },
      }).catch((error) => {
        console.error('[网页页签] 更新视图尺寸失败:', error)
      })
    }

    updateBounds()
    const observer = new ResizeObserver(updateBounds)
    observer.observe(host)
    window.addEventListener('resize', updateBounds)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateBounds)
    }
  }, [activeTabId])

  const apply = React.useCallback((snapshot: WebTabsSnapshot): void => {
    applySnapshot(snapshot, setTabs, setActiveTabId)
  }, [setActiveTabId, setTabs])

  const isAddressFocusedRef = React.useRef(false)

  const handleAddressFocus = React.useCallback((event: React.FocusEvent<HTMLInputElement>): void => {
    event.currentTarget.select()
  }, [])

  const handleAddressMouseUp = React.useCallback((event: React.MouseEvent<HTMLInputElement>): void => {
    if (!isAddressFocusedRef.current) {
      isAddressFocusedRef.current = true
      event.currentTarget.select()
    }
  }, [])

  const handleAddressBlur = React.useCallback((): void => {
    isAddressFocusedRef.current = false
    const trimmed = address.trim()
    if (!trimmed) {
      setAddress(activeTab?.url ?? '')
      return
    }
    if (shouldAutocompleteWebUrl(trimmed)) {
      setAddress(autocompleteWebAddress(trimmed))
    }
  }, [activeTab?.url, address])

  const handleAddressKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setAddress(activeTab?.url ?? '')
      event.currentTarget.select()
    }
  }, [activeTab?.url])

  const handleAddressContainerClick = React.useCallback((event: React.MouseEvent<HTMLDivElement>): void => {
    const target = event.target as HTMLElement | null
    if (target?.closest('button, [role="button"]')) return
    if (target !== addressInputRef.current) {
      addressInputRef.current?.focus()
      addressInputRef.current?.select()
      isAddressFocusedRef.current = true
    }
  }, [])

  const handleNavigate = React.useCallback(async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!activeTabId) return
    const trimmed = address.trim()
    if (!trimmed) return

    let targetUrl: string
    try {
      targetUrl = normalizeWebTabUrl(trimmed)
    } catch (error) {
      const message = error instanceof Error ? error.message : '网页地址无效'
      toast.error(message)
      return
    }

    setAddress(targetUrl)

    try {
      apply(await window.electronAPI.webTabs.navigate({ tabId: activeTabId, url: targetUrl }))
    } catch (error) {
      const message = error instanceof Error ? error.message : '网页地址无效'
      toast.error(message)
    }
  }, [activeTabId, address, apply])

  const handleBack = React.useCallback(async (): Promise<void> => {
    if (!activeTabId || !activeTab?.canGoBack) return
    apply(await window.electronAPI.webTabs.goBack(activeTabId))
  }, [activeTab?.canGoBack, activeTabId, apply])

  const handleForward = React.useCallback(async (): Promise<void> => {
    if (!activeTabId || !activeTab?.canGoForward) return
    apply(await window.electronAPI.webTabs.goForward(activeTabId))
  }, [activeTab?.canGoForward, activeTabId, apply])

  const handleReload = React.useCallback(async (): Promise<void> => {
    if (!activeTabId) return
    setTabs((previousTabs) =>
      previousTabs.map((tab) => (tab.id === activeTabId ? { ...tab, isLoading: true } : tab))
    )
    apply(await window.electronAPI.webTabs.reload(activeTabId))
  }, [activeTabId, apply, setTabs])

  const handleStop = React.useCallback(async (): Promise<void> => {
    if (!activeTabId) return
    setTabs((previousTabs) =>
      previousTabs.map((tab) => (tab.id === activeTabId ? { ...tab, isLoading: false } : tab))
    )
    apply(await window.electronAPI.webTabs.stop(activeTabId))
  }, [activeTabId, apply, setTabs])

  const incognitoAction = React.useMemo(() => getIncognitoActionState(activeTab), [activeTab])

  const handleActivateIncognito = React.useCallback(async (): Promise<void> => {
    if (!activeTabId || incognitoAction.disabled || incognitoAction.active) return
    try {
      apply(await window.electronAPI.webTabs.activateIncognito(activeTabId))
      toast.success('已启用无痕模式')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '无法启用无痕模式')
    }
  }, [activeTabId, apply, incognitoAction.active, incognitoAction.disabled])

  const handleOpenExternal = React.useCallback((): void => {
    if (!activeTab || activeTab.url === 'about:blank') return
    void window.electronAPI.openExternal(activeTab.url).catch((error) => {
      console.error('[网页页签] 打开系统浏览器失败:', error)
    })
  }, [activeTab])

  const store = useStore()
  const [dshPage, setDshPage] = React.useState<{ tabId: string; url: string } | null>(null)
  const [readingPage, setReadingPage] = React.useState(false)
  const readPageAbort = React.useRef<AbortController | null>(null)
  const canReadPage = Boolean(activeTab && !activeTab.isIncognito && !activeTab.isLoading && /^https?:\/\//i.test(activeTab.url))
  const showDshPane = Boolean(dshPage && dshPage.tabId === activeTabId && dshPage.url === activeTab?.url && !activeTab?.isIncognito)
  React.useLayoutEffect(() => {
    setDshPage(null)
    setReadingPage(false)
    return () => {
      readPageAbort.current?.abort()
      readPageAbort.current = null
      store.set(cancelBrowserDshNewSessionsAtom)
    }
  }, [activeTabId, activeTab?.url, store])

  const closeDshPane = () => {
    setDshPage(null)
    store.set(cancelBrowserDshNewSessionsAtom)
  }

  async function handleBrowserDshChat() {
    if (showDshPane) { closeDshPane(); return }
    if (!activeTab || !canReadPage || readPageAbort.current) return
    const target = { tabId: activeTab.id, url: activeTab.url }
    const request = new AbortController()
    readPageAbort.current = request
    setReadingPage(true)
    try {
      const page = await window.electronAPI.webTabs.readConversationContext(target)
      const current = store.get(activeWebTabAtom)
      if (request.signal.aborted || current?.id !== target.tabId || current.url !== target.url || current.isIncognito) return
      // 网页正文作为引用数据进入可编辑草稿，不触发 DSH 提交或工具调用。
      store.set(requestDshNewSessionAtom, createBrowserDshDraft(page), target)
      setDshPage(target)
    } catch (error) {
      if (!request.signal.aborted) toast.error(error instanceof Error ? error.message : '无法读取当前网页正文')
    } finally {
      if (readPageAbort.current === request) { readPageAbort.current = null; setReadingPage(false) }
    }
  }

  const handleBookmarkNavigate = React.useCallback(async (url: string): Promise<void> => {
    if (!activeTabId) return
    try {
      apply(await window.electronAPI.webTabs.navigate({ tabId: activeTabId, url }))
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : '打开收藏失败'
      toast.error(message)
    }
  }, [activeTabId, apply])

  if (!activeTab) {
    return <div className="hidden" aria-hidden="true" />
  }

  return (
    <div className="absolute inset-0 flex min-h-0 flex-col overflow-hidden bg-content-area text-foreground">
      <div className="titlebar-no-drag flex h-11 shrink-0 items-center gap-1 border-b border-border/60 bg-muted px-2">
        <BrowserToolbarButton label="后退" disabled={!activeTab.canGoBack} onClick={() => void handleBack()}>
          <ArrowLeft className="size-4 text-foreground" strokeWidth={2} />
        </BrowserToolbarButton>
        <BrowserToolbarButton label="前进" disabled={!activeTab.canGoForward} onClick={() => void handleForward()}>
          <ArrowRight className="size-4 text-foreground" strokeWidth={2} />
        </BrowserToolbarButton>
        <BrowserToolbarButton
          label={activeTab.isLoading ? '停止' : '刷新'}
          showTooltip={false}
          onClick={() => void (activeTab.isLoading ? handleStop() : handleReload())}
        >
          {activeTab.isLoading ? (
            <X className="size-3 text-foreground" strokeWidth={2} />
          ) : (
            <RotateCw className="size-3 text-foreground" strokeWidth={2} />
          )}
        </BrowserToolbarButton>

        <WebBookmarksPopover activeTab={activeTab} onNavigate={handleBookmarkNavigate} />

        <form className="ml-1 flex min-w-0 flex-1 items-center" onSubmit={(event) => void handleNavigate(event)}>
          <div
            className={cn(
              'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border/70 pl-3 pr-0 shadow-xs cursor-text',
              activeTab.isIncognito ? 'bg-[var(--ui-primary-background)]' : 'bg-input-surface',
            )}
            onClick={handleAddressContainerClick}
          >
            {activeTab.url.startsWith('https://') ? (
              <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Globe2 className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <input
              ref={addressInputRef}
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              onFocus={handleAddressFocus}
              onMouseUp={handleAddressMouseUp}
              onBlur={handleAddressBlur}
              onKeyDown={handleAddressKeyDown}
              aria-label="网页地址"
              className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
              placeholder="输入网址或搜索内容"
              spellCheck={false}
            />
            <WebPasswordKeyPopover activeTab={activeTab} />
            {incognitoAction.visible ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={incognitoAction.label}
                    disabled={incognitoAction.disabled}
                    className={cn(
                      'size-7 shrink-0 rounded-sm hover:bg-transparent',
                      incognitoAction.active
                        ? 'text-[var(--ui-primary)] hover:text-[var(--ui-primary)]'
                        : 'text-muted-foreground',
                    )}
                    onClick={() => void handleActivateIncognito()}
                  >
                    <Glasses className="size-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8} avoidCollisions={false}>
                  <div>{incognitoAction.label}</div>
                  <div className="text-muted-foreground">{incognitoAction.description}</div>
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </form>

        <BrowserToolbarButton
          label={showDshPane ? '关闭网页 DSH 对话' : '使用 DSH 对话阅读当前网页'}
          showTooltip={false}
          disabled={readingPage || (!canReadPage && !showDshPane)}
          onClick={() => void handleBrowserDshChat()}
        >
          <img src={CopisAgentLightLogo} alt="" className="size-4 rounded-[25%] object-cover dark:hidden" />
          <img src={CopisAgentLogo} alt="" className="hidden size-4 rounded-[25%] object-cover dark:block" />
        </BrowserToolbarButton>

        <WebSyncStatusButton />

        <BrowserToolbarButton
          label={liveTranslateActive ? 'Gemini 实时语音同传 (运行中)' : 'Gemini 实时语音同传'}
          onClick={() => setLiveTranslateOpen((prev) => !prev)}
        >
          <div className="relative flex items-center justify-center">
            <Languages
              className={cn(
                'size-4 transition-colors',
                (liveTranslateActive || liveTranslateOpen)
                  ? 'text-[var(--ui-primary)]'
                  : 'text-foreground',
              )}
            />
            {liveTranslateActive ? (
              <span
                className="absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2 ring-muted animate-pulse"
                style={{ backgroundColor: 'var(--ui-primary)' }}
              />
            ) : null}
          </div>
        </BrowserToolbarButton>

        <BrowserToolbarButton label="在系统浏览器打开" disabled={activeTab.url === 'about:blank'} onClick={handleOpenExternal}>
          <ExternalLink className="size-4" />
        </BrowserToolbarButton>
      </div>
      {activePrompt && activePrompt.tabId === activeTab.id ? (
        <WebPasswordPromptBanner prompt={activePrompt} />
      ) : null}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div ref={hostRef} className="relative min-w-0 flex-1 bg-white dark:bg-zinc-950" />
        <LiveSubtitleOverlay />
        {liveTranslateOpen ? (
          <LiveTranslatePanel onClose={() => setLiveTranslateOpen(false)} />
        ) : null}
        {showDshPane && <BrowserDshChatPane onClose={closeDshPane} />}
      </div>
    </div>
  )
}

function BrowserToolbarButton({
  label,
  disabled = false,
  showTooltip = true,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  showTooltip?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.ReactElement {
  const button = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  )

  if (!showTooltip) return button

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {button}
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={8} avoidCollisions={false}>{label}</TooltipContent>
    </Tooltip>
  )
}
