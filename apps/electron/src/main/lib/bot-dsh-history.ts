import { randomUUID } from 'node:crypto'

export type DshConnection = { origin: string; cookie: string }
type DshSession = {
  sessionId: string
  updatedAt: number
  cwd?: string
  blank?: boolean
  origin?: 'subagent'
  projections?: { values?: { title?: string } }
}
type DshEventsPage = {
  cursor: number
  hasMore: boolean
  records: { event: {
    type: string
    seq: number
    data: { message?: { content?: { type: string; text?: string }[] } }
  } }[]
}
type HistoryCursor = { before_seq: number; through_seq: number; text_end?: number }

const TEXT_BUDGET = 12_000

function integer(value: unknown, field: string, min: number, max = Number.MAX_SAFE_INTEGER): number | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${field} 必须是 ${min} 到 ${max} 之间的整数`)
  }
  return value
}

export function createBotDshHistoryReader(
  connect: () => Promise<DshConnection>,
  request: (url: string, init: RequestInit) => Promise<Response> = fetch,
) {
  async function call<T>(method: 'session/list' | 'session/events', args: object): Promise<T> {
    const { origin, cookie } = await connect()
    const rpcId = randomUUID()
    const response = await request(`${origin}/api/${method}`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId, method, payload: { args } }),
      signal: AbortSignal.timeout(20_000),
      redirect: 'error',
    })
    if (!response.ok) throw new Error(`DSH 对话服务请求失败（HTTP ${response.status}）`)
    const envelope = await response.json() as {
      type?: string; rpcId?: string; result?: { ok: true; value: T } | { ok: false; error: { code?: string } }
    }
    if (envelope.type !== 'server-response' || envelope.rpcId !== rpcId || !envelope.result) {
      throw new Error('DSH 对话服务响应无效')
    }
    if (!envelope.result.ok) {
      throw new Error(`DSH 无法读取对话（${envelope.result.error.code ?? 'unknown'}）`)
    }
    return envelope.result.value
  }

  return async (input: Record<string, unknown>) => {
    if (input.action === 'list') {
      const limit = integer(input.limit, 'limit', 1, 50) ?? 20
      const offset = integer(input.offset, 'offset', 0) ?? 0
      const { items } = await call<{ items: DshSession[] }>('session/list', { _request: {} })
      const conversations = items.filter(item => !item.blank && item.origin !== 'subagent')
      const sessions = conversations.slice(offset, offset + limit).map(item => ({
        session_id: item.sessionId,
        title: (item.projections?.values?.title ?? item.sessionId).slice(0, 240),
        workspace: item.cwd,
        updated_at: item.updatedAt,
      }))
      return { sessions, total: conversations.length, next: offset + limit < conversations.length ? { offset: offset + limit } : undefined }
    }
    if (input.action !== 'read') throw new Error('action 必须为 list 或 read')
    const id = input.session_id
    if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) throw new Error('请提供会话列表中的 session_id')
    const limit = integer(input.limit, 'limit', 1, 20) ?? 10
    const beforeSeq = integer(input.before_seq, 'before_seq', 1)
    const throughSeq = integer(input.through_seq, 'through_seq', 0)
    const textEnd = integer(input.text_end, 'text_end', 1)
    if (textEnd !== undefined && beforeSeq === undefined) throw new Error('请同时传入 next 中的 before_seq')

    const page = await call<DshEventsPage>('session/events', {
      request: { address: { kind: 'session', sessionId: id }, maxMessages: limit, beforeSeq, throughSeq },
    })
    const messages: { role: 'user' | 'assistant'; seq: number; text: string }[] = []
    let remaining = TEXT_BUDGET
    let next: HistoryCursor | undefined
    const firstSeq = page.records[0]?.event.seq
    for (const { event } of page.records.reverse()) {
      if (event.type !== 'user/message' && event.type !== 'assistant/message') continue
      const body = event.data.message?.content?.filter(part => part.type === 'text').map(part => part.text).join('\n')
      if (!body) continue
      const end = event.seq === (beforeSeq ?? 0) - 1 ? Math.min(textEnd ?? body.length, body.length) : body.length
      let start = Math.max(0, end - remaining)
      // 分片边界不拆开代理对。
      if (start > 0 && /[\uDC00-\uDFFF]/.test(body[start] ?? '')) start++
      if (end > start) {
        messages.push({ role: event.type === 'user/message' ? 'user' : 'assistant', seq: event.seq, text: body.slice(start, end) })
        remaining -= end - start
      }
      if (start > 0) {
        next = { before_seq: event.seq + 1, through_seq: throughSeq ?? page.cursor, text_end: start }
        break
      }
    }
    if (!next && page.hasMore && firstSeq !== undefined && firstSeq > 0) {
      next = { before_seq: firstSeq, through_seq: throughSeq ?? page.cursor }
    }
    return { session_id: id, messages: messages.reverse(), next }
  }
}
