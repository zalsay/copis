import { expect, test } from 'bun:test'
import { createStore } from 'jotai'
import { cancelBrowserDshNewSessionsAtom, pendingDshNewSessionsAtom, requestDshNewSessionAtom, acknowledgeDshNewSessionAtom } from './dsh-navigation'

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

test('网页草稿与普通新会话共用队列，且只随其自身请求投递', () => {
  const store = createStore()
  store.set(requestDshNewSessionAtom)
  store.set(requestDshNewSessionAtom, '网页上下文')
  const [first, second] = store.get(pendingDshNewSessionsAtom)
  expect(first?.draft).toBeUndefined()
  expect(second?.draft).toBe('网页上下文')
  store.set(acknowledgeDshNewSessionAtom, first!.id)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([second!])
})


test('关闭网页分栏只取消等待投递的网页草稿，不丢正常的新会话', () => {
  const store = createStore()
  store.set(requestDshNewSessionAtom, '网页草稿', { tabId: 'tab', url: 'https://example.test' })
  store.set(requestDshNewSessionAtom)
  const [, normal] = store.get(pendingDshNewSessionsAtom)
  store.set(cancelBrowserDshNewSessionsAtom)
  expect(store.get(pendingDshNewSessionsAtom)).toEqual([normal!])
})
