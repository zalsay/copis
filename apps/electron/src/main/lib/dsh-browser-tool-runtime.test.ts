import { expect, test } from 'bun:test'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const runtimeRoot = process.env.COPIS_DSH_TEST_RUNTIME_ROOT

test.skipIf(!runtimeRoot)('实际 DSH SDK 注册浏览器工具，仅绑定用户轮次获声明，所有五项走固定本地 API', async () => {
  const require = createRequire(join(runtimeRoot!, 'package.json'))
  const { Context } = require('@deepseek-ai/cordis')
  const { SessionId } = require('@deepseek-ai/dsh-session')
  const { createUserMessage } = require('@deepseek-ai/dsh-llm')
  const ctx = new Context()
  const validSessionId = 'browser-test-bound'
  const calls: Array<Record<string, unknown>> = []
  const token = 'a'.repeat(64)
  const server = Bun.serve({ hostname: '127.0.0.1', port: 0, async fetch(request) {
    if (new URL(request.url).pathname !== '/api/internal/dsh/browser-tool' || request.method !== 'POST') return new Response(null, { status: 404 })
    const { token: capability, ...payload } = await request.json() as Record<string, unknown>
    if (capability !== token) return Response.json({ error: '未授权' }, { status: 403 })
    calls.push(payload)
    return Response.json({ result: payload.operation === 'status' ? payload.sessionId === validSessionId : payload.operation === 'ready' || payload.operation === 'unready' ? true : '测试返回' })
  } })
  try {
    for (const name of ['dsh-session', 'dsh-session-projection', 'dsh-system-prompt', 'dsh-agent', 'dsh-tools']) {
      await ctx.plugin(require(`@deepseek-ai/${name}`).default)
    }
    process.env.COPIS_DSH_BROWSER_TOOL_TOKEN = token
    process.env.COPIS_DSH_BROWSER_TOOL_PORT = String(server.port)
    process.env.COPIS_DSH_BROWSER_TOOL_RUNTIME = runtimeRoot
    const plugin = await import(pathToFileURL(join(import.meta.dir, '../../../dsh-plugins/copis-creation-web/lib/index.js')).href)
    await ctx.plugin(plugin)
    expect(process.env.COPIS_DSH_BROWSER_TOOL_TOKEN).toBeUndefined()
    expect(calls[0]).toMatchObject({ operation: 'ready', registrationId: expect.any(String) })
    const makeAgent = async (id: string, kind: string) => {
      const session = ctx.sessions.create(SessionId(id))
      const agent = { id: session.id, session, ctx, status: 'running', options: {}, model: {}, inbox: {}, send() {}, followup() {}, steer() {}, inject() {}, cancel() {}, whenIdle: async () => {} }
      await ctx.agents.register(agent)
      session.append('turn/start', { turn: 1 })
      session.append('user/message', createUserMessage({ content: [{ type: 'text', text: '操作当前网页' }], source: { kind } }), { surfaceOp: 'append' })
      return agent
    }
    const signal = new AbortController().signal
    const resolve = (agent: unknown) => ctx.tools.resolve({ agent, modelSelection: {}, signal })
    const transferred = await makeAgent(validSessionId, 'user')
    const other = await makeAgent('browser-test-unbound', 'user')
    const automatic = await makeAgent('browser-test-automatic', 'goal')
    const visible = await resolve(transferred)
    const tool = visible.view(transferred).get('copis_browser')
    expect(tool).toBeDefined()
    expect((await resolve(other)).view(other).has('copis_browser')).toBe(false)
    expect((await resolve(automatic)).view(automatic).has('copis_browser')).toBe(false)
    const execute = (parameters: unknown) => ctx.agents.withInitiator(transferred, () => tool.execute(parameters, { agent: transferred, callId: 'browser-test-call', signal }))
    for (const [operation, args] of [
      ['observe', {}], ['scroll', { deltaY: 100 }], ['click', { ref: 'e1' }],
      ['type', { ref: 'e2', text: '测试' }], ['select', { ref: 'e3', value: 'a' }],
    ] as const) {
      expect(await execute({ operation, ...args })).toBe('测试返回')
      expect(calls.at(-1)).toMatchObject({ sessionId: validSessionId, operation, args })
    }
    await expect(execute({ operation: 'observe', sessionId: 'other' })).rejects.toThrow()
    visible.dispose()
  } finally {
    server.stop(true)
    delete process.env.COPIS_DSH_BROWSER_TOOL_TOKEN
    delete process.env.COPIS_DSH_BROWSER_TOOL_PORT
    delete process.env.COPIS_DSH_BROWSER_TOOL_RUNTIME
    await ctx.fiber.dispose()
  }
})
