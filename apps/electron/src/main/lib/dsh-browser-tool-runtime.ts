import type { NavigateWebTabInput } from '@copis/shared'
import { createBrowserPageControlService } from './browser-page-control-service'
import type { BrowserCdpMethod, BrowserPagePort } from './browser-page-port'
import { createDshBrowserToolBridge, DshBrowserToolError } from './dsh-browser-tool-bridge'
// Host 启停只管理授权，页签管理器在真正打开工具分栏时再加载。
function webTabs(): typeof import('./web-tab-manager') { return require('./web-tab-manager') }

function isCurrentPage(page: NavigateWebTabInput): boolean {
  const { getWebTabState, getWebTabContents, listWebTabs } = webTabs()
  const tab = getWebTabState(page.tabId)
  const contents = getWebTabContents(page.tabId)
  return listWebTabs().activeTabId === page.tabId && !!tab && !tab.isIncognito && !tab.isLoading
    && /^https?:\/\//i.test(page.url) && tab.url === page.url
    && !!contents && !contents.isDestroyed() && !contents.isLoadingMainFrame() && contents.getURL() === page.url
}

export const dshBrowserToolBridge = createDshBrowserToolBridge({
  isCurrentPage,
  watchPage(page, revoke) {
    const { getWebTabContents, subscribeWebTabLifecycle } = webTabs()
    const contents = getWebTabContents(page.tabId)
    const onNavigation = (event: { isMainFrame: boolean }) => { if (event.isMainFrame) revoke() }
    contents?.on('did-start-navigation', onNavigation)
    contents?.on('render-process-gone', revoke)
    contents?.on('destroyed', revoke)
    const remove = subscribeWebTabLifecycle(event => {
      if (!isCurrentPage(page) || (event.tabId === page.tabId && ['navigated', 'recreated', 'closed'].includes(event.type))) revoke()
    })
    return () => {
      remove()
      contents?.removeListener('did-start-navigation', onNavigation)
      contents?.removeListener('render-process-gone', revoke)
      contents?.removeListener('destroyed', revoke)
    }
  },
  createControls(page, assertCurrent) {
    const { getWebTabState, acquireWebTabPagePort, readActiveWebPageConversationContext } = webTabs()
    let port: BrowserPagePort | undefined
    const notAllowed = (): never => { throw new DshBrowserToolError('不支持该浏览器操作') }
    const control = createBrowserPageControlService({
      getContext: () => ({ tabId: page.tabId }),
      getControlMode: () => 'authorized', // 上层每次批准后才调用变更方法；不读取旧会话的高级权限。
      isAdvancedAuthorizationEnabled: () => false,
      resolveUploadPaths: notAllowed,
      navigate: notAllowed,
      getTab: getWebTabState,
      async sendCommand({ tabId, method, params }) {
        assertCurrent()
        if (tabId !== page.tabId) return notAllowed()
        port ??= acquireWebTabPagePort(page.tabId, 'agent')
        return port.send(method as BrowserCdpMethod, params)
      },
    })
    return { control: {
      ...control,
      async observe(sessionId) {
        const snapshot = await control.observe(sessionId)
        assertCurrent()
        const source = await readActiveWebPageConversationContext(page, { allowEmpty: true })
        return { ...snapshot, ...source }
      },
    }, dispose() { port?.release() } }
  },
  async approve({ operation, page, element, value, signal }) {
    const { getMainWindow } = await import('../index')
    const { dialog } = await import('electron')
    const owner = getMainWindow()
    if (!owner || owner.isDestroyed() || !owner.isFocused() || signal.aborted) return false
    const label = { click: '点击', type: '输入', select: '选择' }[operation]
    const clean = (text: string, size: number) => text.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, size)
    const safeValue = value === undefined ? '' : `\n内容：${JSON.stringify(value).replace(/[\u202a-\u202e\u2066-\u2069]/g, '�')}`
    const result = await dialog.showMessageBox(owner, {
      type: 'question', title: '确认 DSH 网页操作', message: `允许 DSH ${label}这个网页元素？`,
      detail: `网站：${new URL(page.url).origin}\n元素：${clean(element.name || element.role || element.tagName, 160)}${safeValue}`,
      buttons: ['取消', '允许本次'], defaultId: 0, cancelId: 0, noLink: true, signal,
    })
    return result.response === 1 && !signal.aborted
  },
})
