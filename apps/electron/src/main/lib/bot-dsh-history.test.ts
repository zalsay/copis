import { expect, test } from 'bun:test'
import { createBotDshHistoryReader } from './bot-dsh-history'

function fixture(handler: (method: string, args: Record<string, unknown>) => unknown) {
  return createBotDshHistoryReader(async () => ({
    origin: 'http://127.0.0.1:53080',
    cookie: 'fixture-cookie',
  }), async (url, init) => {
    const { method, rpcId, payload } = JSON.parse(String(init.body))
    expect(url).toBe('http://127.0.0.1:53080/api/' + method)
    expect(new Headers(init.headers).get('cookie')).toBe('fixture-cookie')
    return Response.json({ type: 'server-response', rpcId, result: { ok: true, value: handler(method, payload.args) } })
  })
}

test('Bot 能跨工作区分页列出 DSH 会话', async () => {
  const read = fixture((method, args) => {
    expect(method).toBe('session/list')
    expect(args).toEqual({ _request: {} })
    return { items: [
      { sessionId: 'one', cwd: '/fixture/a', projections: { values: { title: '会话一' } } },
      { sessionId: 'two', cwd: '/fixture/b', projections: { values: { title: '会话二' } } },
    ] }
  })
  expect(await read({ action: 'list', limit: 1 })).toMatchObject({
    sessions: [{ session_id: 'one', title: '会话一', workspace: '/fixture/a' }], next: { offset: 1 },
  })
  expect(await read({ action: 'list', limit: 1, offset: 1 })).toMatchObject({
    sessions: [{ session_id: 'two', title: '会话二', workspace: '/fixture/b' }],
  })
})

test('读取更早一页时沿用首次读取的历史上界', async () => {
  const read = fixture((_method, args) => {
    const request = args.request as { beforeSeq?: number }
    const seq = request.beforeSeq === undefined ? 7 : 2
    if (seq === 2) expect(request).toMatchObject({ beforeSeq: 7, throughSeq: 9, maxMessages: 1 })
    return { cursor: 9, hasMore: seq === 7, records: [{ event: {
      type: 'user/message', seq, data: { message: { content: [{ type: 'text', text: `消息 ${seq}` }] } },
    } }] }
  })
  const latest = await read({ action: 'read', session_id: 'one', limit: 1 })
  expect(latest.next).toEqual({ before_seq: 7, through_seq: 9 })
  const older = await read({ action: 'read', session_id: 'one', limit: 1, ...latest.next })
  expect(older.messages).toEqual([{ role: 'user', seq: 2, text: '消息 2' }])
  expect(older.next).toBeUndefined()
})

test('读取只返回用户和助手正文，超长消息可以续读', async () => {
  const long = '甲'.repeat(18_000) + '乙'
  const records = [
    { type: 'user/message', seq: 3, data: { message: { content: [{ type: 'text', text: '你好' }] } } },
    { type: 'tool/result', seq: 4, data: { message: { content: [{ type: 'text', text: '内部工具输出' }] } } },
    { type: 'assistant/message', seq: 5, data: { message: { content: [
      { type: 'reasoning', text: '内部推理' }, { type: 'text', text: long },
    ] } } },
  ].map(event => ({ type: 'event', event }))
  const read = fixture((method, args) => {
    expect(method).toBe('session/events')
    expect(args.request).toMatchObject({ address: { kind: 'session', sessionId: 'one' } })
    if ((args.request as { beforeSeq?: number }).beforeSeq !== undefined) {
      expect(args.request).toMatchObject({ beforeSeq: 6, throughSeq: 6 })
    }
    return { records, cursor: 6, hasMore: false }
  })
  const latest = await read({ action: 'read', session_id: 'one' })
  if (!latest.messages || !latest.next) throw new Error('缺少正文续读位置')
  expect(latest.messages).toHaveLength(1)
  expect(latest.messages[0]).toMatchObject({ role: 'assistant', seq: 5 })
  const older = await read({ action: 'read', session_id: 'one', ...latest.next })
  expect(older.messages?.map(message => message.role)).toEqual(['user', 'assistant'])
  expect((older.messages?.[1]?.text ?? '') + (latest.messages[0]?.text ?? '')).toBe(long)
})

test('拒绝非列表或读取操作，也拒绝文件路径形式的会话 ID', async () => {
  const read = fixture(() => { throw new Error('不应请求 DSH') })
  await expect(read({ action: 'delete', session_id: 'one' })).rejects.toThrow()
  await expect(read({ action: 'read', session_id: '../secret' })).rejects.toThrow()
})
