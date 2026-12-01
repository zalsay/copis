import { atom, type createStore } from 'jotai'
import { workingAuthLifecycleEpochAtom } from '@/atoms/working-atoms'
import type { RoomRequest } from './useSharedRoomFeed'

type Store = ReturnType<typeof createStore>
interface Receipt { read: number; scanned: number; incoming: number; checkedAt: number; notificationAfterSeq: number }
const initial: Receipt = {read:0, scanned:0, incoming:0, checkedAt:0, notificationAfterSeq:-1}
const isSeq = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const newReceiptScope = () => atom(new Map<string, Receipt>())
type Scope = ReturnType<typeof newReceiptScope>
export const roomReadScope = atom(get => { get(workingAuthLifecycleEpochAtom); return newReceiptScope() })
export const isUnread = (r?: Receipt) => !!r && r.incoming > r.read
/** 共享群未读群数量，汇总到 Copis 应用角标。 */
export const sharedRoomUnreadCountAtom = atom(get => {
  const scope = get(roomReadScope)
  return [...get(scope).values()].filter(isUnread).length
})

function advance(store: Store, scope: Scope, id: string, update: Partial<Receipt>) {
  store.set(scope, before => {
    const prev = before.get(id) ?? initial
    const next = {...prev}
    for (const key of Object.keys(update) as (keyof Receipt)[]) next[key] = Math.max(prev[key], update[key]!)
    return Object.keys(update).some(k => next[k as keyof Receipt] !== prev[k as keyof Receipt]) ? new Map(before).set(id,next) : before
  })
}
export function confirmRead(store: Store, scope: Scope, id: string, seq: number) {
  if (isSeq(seq)) advance(store,scope,id,{read:seq,scanned:seq})
}

interface RoomUnreadChange { windowFocused: boolean }

/** nextSeq 包含状态事件；首次看到的尾部只作为历史通知基线，不会清除历史红点。 */
export async function scanRoomUnread(store: Store, scope: Scope, room: {id:string; nextSeq?:number}, request: RoomRequest,
  current: () => boolean, now = Date.now()): Promise<RoomUnreadChange | undefined> {
  if (!room.nextSeq || !current()) return
  const tail = room.nextSeq - 1
  if ((store.get(scope).get(room.id)?.notificationAfterSeq ?? -1) < 0) {
    advance(store,scope,room.id,{notificationAfterSeq:tail})
  }
  let receipt = store.get(scope).get(room.id)
  if (!receipt?.checkedAt || (isUnread(receipt) && now - receipt.checkedAt > 30_000)) {
    const detail = await request({action:'detail',roomId:room.id}) as {lastReadSeq?:unknown}
    if (!current() || !isSeq(detail?.lastReadSeq)) return
    advance(store,scope,room.id,{read:detail.lastReadSeq,scanned:detail.lastReadSeq,checkedAt:now})
    receipt = store.get(scope).get(room.id)
  }
  const afterSeq = receipt?.scanned ?? 0
  if (afterSeq >= tail) return
  // 每轮每群最多读取一页无正文事件；有积压时从已扫描位置继续，不从头重放。
  const reply = await request({action:'unreadEvents',roomId:room.id,afterSeq}) as {events?:unknown; windowFocused?:unknown} | null
  if (!current() || !Array.isArray(reply?.events) || typeof reply.windowFocused !== 'boolean') return
  let scanned = afterSeq, incoming = 0
  for (const row of reply.events) {
    if (!isSeq(row?.seq) || row.seq <= scanned || typeof row.incoming !== 'boolean') return
    scanned = row.seq
    if (row.incoming) incoming = scanned
  }
  const latest = store.get(scope).get(room.id) ?? initial
  advance(store,scope,room.id,{scanned,incoming})
  if (incoming > Math.max(latest.notificationAfterSeq, latest.incoming, latest.read)) return {windowFocused:reply.windowFocused}
}
