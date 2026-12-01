import { expect, test } from 'bun:test'
import { createStore } from 'jotai'
import { scanRoomUnread, roomReadScope, confirmRead, isUnread, sharedRoomUnreadCountAtom } from './shared-room-unread'

const page = (events: Array<{seq: number; incoming: boolean}>, windowFocused = false) => ({events,windowFocused})

const setup = () => {
  const store = createStore(), scope = store.get(roomReadScope)
  return {store,scope,scan:(nextSeq:number, request:Parameters<typeof scanRoomUnread>[3],now=1000) => scanRoomUnread(store,scope,{id:'r',nextSeq},request,()=>true,now),
    unread:() => isUnread(store.get(scope).get('r'))}
}
test('只扫描读游标之后有变化的群；自己的消息和状态不点亮红点', async () => {
  const f = setup(), calls:string[]=[]
  await f.scan(7, async c => {calls.push(c.action);return c.action==='detail' ? {lastReadSeq:4} : page([{seq:5,incoming:false},{seq:6,incoming:false}])})
  expect(f.unread()).toBe(false); expect(calls).toEqual(['detail','unreadEvents'])
  await f.scan(7, async () => {throw Error('未变化的群不应重新请求')})
  const result = await f.scan(9, async c => {expect(c).toEqual({action:'unreadEvents',roomId:'r',afterSeq:6}); return page([{seq:7,incoming:true},{seq:8,incoming:false}], true)})
  expect(result).toEqual({windowFocused:true}); expect(f.unread()).toBe(true)
  expect(f.store.get(sharedRoomUnreadCountAtom)).toBe(1)
  confirmRead(f.store,f.scope,'r',6); expect(f.unread()).toBe(true)
  confirmRead(f.store,f.scope,'r',8); expect(f.unread()).toBe(false); expect(f.store.get(sharedRoomUnreadCountAtom)).toBe(0)
})
test('迟到的未读响应不覆盖较新的已读位置', async () => {
  const f = setup()
  await f.scan(5, async () => ({lastReadSeq:4}))
  const result = await f.scan(6, async c => {
    if(c.action==='detail') return {lastReadSeq:2}
    confirmRead(f.store,f.scope,'r',5)
    return page([{seq:5,incoming:true}])
  })
  expect(f.unread()).toBe(false); expect(result).toBeUndefined()
})

test('跨多页历史未读只点亮列表，扫描到新消息才通知，重复扫描不再通知', async () => {
  const f = setup()
  const first = await f.scan(7, async c => c.action === 'detail' ? {lastReadSeq:4} : page([{seq:5,incoming:true}]))
  expect(first).toBeUndefined(); expect(f.unread()).toBe(true)
  const history = await f.scan(7, async () => page([{seq:6,incoming:true}]))
  expect(history).toBeUndefined()
  const next = await f.scan(8, async () => page([{seq:7,incoming:true}]))
  expect(next).toEqual({windowFocused:false})
  expect(await f.scan(8, async () => { throw Error('已扫描的消息不得重放') })).toBeUndefined()
})
