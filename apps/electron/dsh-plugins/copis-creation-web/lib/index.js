import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { registerCopisBrowserTool } from './browser-tool.js'

export const inject = ['agents', 'tools']

// 凭据仅由 Copis 启动器传入 Host，随后从环境中移除，不进入客户端或子命令环境。
const token = process.env.COPIS_DSH_BROWSER_TOOL_TOKEN
delete process.env.COPIS_DSH_BROWSER_TOOL_TOKEN
const port = Number(process.env.COPIS_DSH_BROWSER_TOOL_PORT)
const runtime = process.env.COPIS_DSH_BROWSER_TOOL_RUNTIME

export async function apply(ctx) {
  if (!token || !runtime || !Number.isInteger(port) || port < 1 || port > 65535) return
  try {
    // 插件位于 profile 目录，使用被 Copis 启动的 DSH SDK，不携带第二套 Tool Registry。
    const sdk = pathToFileURL(join(runtime, 'node_modules', '@deepseek-ai', 'dsh-tools', 'lib', 'index.js'))
    const { defineTool } = await import(sdk.href)
    const registrationId = randomUUID()
    const request = async (payload, signal) => {
      const response = await fetch(`http://127.0.0.1:${port}/api/internal/dsh/browser-tool`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, token, registrationId }),
        redirect: 'error', signal,
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || '浏览器工具调用失败')
      return body.result
    }
    registerCopisBrowserTool(ctx, defineTool, request)
    const scope = new AbortController()
    ctx.effect(() => () => {
      scope.abort()
      void request({ operation: 'unready' }, AbortSignal.timeout(1_000)).catch(() => {})
    })
    // 实际工具注册成功后才向 Main 报告就绪；为同时启动的 Rust 服务留出短暂重试时间。
    for (const wait of [0, 200, 400, 800, 1_600]) {
      try {
        if (wait) await delay(wait, undefined, { signal: scope.signal })
        const signal = AbortSignal.any([scope.signal, AbortSignal.timeout(1_000)])
        if (await request({ operation: 'ready' }, signal) === true) return
      } catch {
        if (scope.signal.aborted) return
      }
    }
    ctx.logger.warn('[Copis] DSH 浏览器工具桥接未就绪；普通对话仍可使用')
  } catch {
    ctx.logger.warn('[Copis] DSH 浏览器工具初始化失败；普通对话仍可使用')
  }
}
