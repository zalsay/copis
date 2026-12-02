import { join } from 'node:path'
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
    registerCopisBrowserTool(ctx, defineTool, async (payload, signal) => {
      const response = await fetch(`http://127.0.0.1:${port}/api/internal/dsh/browser-tool`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, token }),
        redirect: 'error', signal,
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || '浏览器工具调用失败')
      return body.result
    })
  } catch {
    ctx.logger.warn('[Copis] DSH 浏览器工具初始化失败；普通对话仍可使用')
  }
}
