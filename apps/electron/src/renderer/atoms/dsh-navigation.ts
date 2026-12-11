import { atom } from 'jotai'
import type { NavigateWebTabInput } from '@copis/shared'
import { activeWebTabIdAtom } from './web-tabs'
import { activeViewAtom } from './active-view'
import { workingSettingsOpenAtom } from './working-atoms'

/** DSH 原生视图的临时分栏挂载点，视图本身仍由创造模式统一管理。 */
export const browserDshPaneHostAtom = atom<HTMLDivElement | null>(null)
export const browserDshPageTargetAtom = atom<NavigateWebTabInput | null>(null)

export const dshReturnToSessionAtom = atom(0)
/** 宿主从网页或设置返回时，同时收起原生网页，避免后续快照重新激活它。 */
export const revealDshWorkspaceAtom = atom(null, (get, set) => {
  if (get(activeWebTabIdAtom)) {
    set(activeWebTabIdAtom, null)
    void window.electronAPI.webTabs.activate(null).catch((error) => console.error('[创造模式] 退出网页页签失败:', error))
  }
  set(workingSettingsOpenAtom, false)
  set(activeViewAtom, 'conversations')
})
export const showDshConversationAtom = atom(null, (_get, set) => {
  set(revealDshWorkspaceAtom)
  set(dshReturnToSessionAtom, (n) => n + 1)
})
/** IPC 投递并不表示插件已经接收；只在收到队首请求的回执后出队。 */
export const pendingDshNewSessionsAtom = atom<Array<{ id: string; browserTarget?: NavigateWebTabInput }>>([])
export const browserDshSessionPendingAtom = atom(get => get(pendingDshNewSessionsAtom).some(request => request.browserTarget))
export const requestDshNewSessionAtom = atom(null, (_get, set, browserTarget?: NavigateWebTabInput) => {
  const id = crypto.randomUUID()
  set(pendingDshNewSessionsAtom, (queue) => [...queue, { id, browserTarget }])
})
export const cancelBrowserDshNewSessionsAtom = atom(null, (get, set) => {
  const queue = get(pendingDshNewSessionsAtom)
  if (queue.some(request => request.browserTarget)) set(pendingDshNewSessionsAtom, queue.filter(request => !request.browserTarget))
})
export const acknowledgeDshNewSessionAtom = atom(null, (_get, set, id: string) => {
  set(pendingDshNewSessionsAtom, (queue) => queue[0]?.id === id ? queue.slice(1) : queue)
})

export const rejectDshNewSessionAtom = atom(null, (get, set, id: string) => {
  const [request] = get(pendingDshNewSessionsAtom)
  if (request?.id !== id) return false
  set(acknowledgeDshNewSessionAtom, id)
  if (request.browserTarget) set(browserDshPageTargetAtom, null)
  return true
})
