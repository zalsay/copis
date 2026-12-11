import { expect, test } from 'bun:test'
import { createStore } from 'jotai'
import { browserDshPageTargetAtom, browserDshSessionPendingAtom, rejectDshNewSessionAtom, cancelBrowserDshNewSessionsAtom, pendingDshNewSessionsAtom, requestDshNewSessionAtom, acknowledgeDshNewSessionAtom } from './dsh-navigation'

test('冷启动或重载不丢请求，仅匹配队首的客户端回执才能消费一次', () => {
  const store = createStore()
  store.set(requestDshNewSessionAtom); store.set(requestDshNewSessionAtom)
  const [first, second] = store.get(pendingDshNewSessionsAtom)
  expect(first).toBeTruthy(); expect(second).not.toBe(first)
  store.set(acknowledgeDshNewSessionAtom, second!.id)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([first!, second!])
  store.set(acknowledgeDshNewSessionAtom, first!.id); store.set(acknowledgeDshNewSessionAtom, first!.id)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([second!])
  store.set(acknowledgeDshNewSessionAtom, second!.id)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([])
})

test('网页空白会话只携带页签目标，普通新会话不变', () => {
  const store = createStore()
  const target = { tabId: 'tab', url: 'https://example.test' }
  store.set(requestDshNewSessionAtom)
  store.set(requestDshNewSessionAtom, target)
  const [first, second] = store.get(pendingDshNewSessionsAtom)
  expect(first?.browserTarget).toBeUndefined()
  expect(second!).toEqual({ id: second!.id, browserTarget: target })
  store.set(acknowledgeDshNewSessionAtom, first!.id)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([second!])
})

test('关闭网页分栏只取消等待绑定的网页会话，不丢正常的新会话', () => {
  const store = createStore()
  store.set(requestDshNewSessionAtom, { tabId: 'tab', url: 'https://example.test' })
  store.set(requestDshNewSessionAtom)
  const [, normal] = store.get(pendingDshNewSessionsAtom)
  store.set(cancelBrowserDshNewSessionsAtom)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([normal!])
})

test('等待工具绑定时保持准备状态，失败只关闭匹配请求的网页分栏', () => {
  const store = createStore()
  const target = { tabId: 'tab', url: 'https://example.test' }
  store.set(browserDshPageTargetAtom, target)
  store.set(requestDshNewSessionAtom, target)
  const [browser] = store.get(pendingDshNewSessionsAtom)
  expect(store.get(browserDshSessionPendingAtom)).toBe(true)
  expect(store.set(rejectDshNewSessionAtom, 'stale')).toBe(false)
  expect(store.get(browserDshPageTargetAtom)).toEqual(target)
  expect(store.set(rejectDshNewSessionAtom, browser!.id)).toBe(true)
  expect(store.get(browserDshPageTargetAtom)).toBeNull()
  expect(store.get(browserDshSessionPendingAtom)).toBe(false)
})
