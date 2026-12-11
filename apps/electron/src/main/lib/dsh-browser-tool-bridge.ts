import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { BrowserPageElement, NavigateWebTabInput } from '@copis/shared'
import { renderBrowserSnapshot, type BrowserPageControlService } from './browser-page-control-service'

export const DSH_BROWSER_TOOL_PATH = '/api/internal/dsh/browser-tool'
type Controls = Pick<BrowserPageControlService, 'observe' | 'scroll' | 'click' | 'typeText' | 'select' | 'getElement'>
type Mutation = 'click' | 'type' | 'select'
interface Approval {
  operation: Mutation
  page: NavigateWebTabInput
  element: BrowserPageElement
  value?: string
  signal: AbortSignal
}
interface Dependencies {
  isCurrentPage(target: NavigateWebTabInput): boolean
  watchPage(target: NavigateWebTabInput, revoke: () => void): () => void
  createControls(target: NavigateWebTabInput, assertCurrent: () => void): { control: Controls; dispose(): void }
  approve(input: Approval): Promise<boolean>
}
interface Grant {
  requestId: string
  page: NavigateWebTabInput
  sessionId?: string
  controls?: ReturnType<Dependencies['createControls']>
  unwatch?: () => void
}

export class DshBrowserToolError extends Error {
  constructor(message: string, readonly status = 409) { super(message) }
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new DshBrowserToolError('浏览器工具参数无效', 400)
  return value as Record<string, unknown>
}

function oneLine(value: unknown, limit = 256): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= limit && !/[\u0000-\u001f\u007f]/.test(value)
}

export function createDshBrowserToolBridge(deps: Dependencies) {
  let token: string | undefined
  let hostRegistrationId: string | undefined
  let paneVisible = false
  let grant: Grant | undefined
  let run: { callId: string; abort: AbortController } | undefined

  const revoke = () => {
    const previous = grant
    grant = undefined
    run?.abort.abort(new DshBrowserToolError('网页对话授权已失效'))
    previous?.unwatch?.()
    previous?.controls?.dispose()
  }
  const assertCurrent = (expected: Grant) => {
    if (expected !== grant || !paneVisible || !deps.isCurrentPage(expected.page)) {
      if (expected === grant) revoke()
      throw new DshBrowserToolError('网页对话授权已失效')
    }
    run?.abort.signal.throwIfAborted()
  }

  async function invoke(input: unknown): Promise<unknown> {
    const body = record(input)
    if (!token || typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token)
      || !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(body.token, 'hex'))) {
      throw new DshBrowserToolError('浏览器工具未授权', 403)
    }
    const { sessionId, operation, callId, registrationId } = body
    if (!oneLine(registrationId, 128) || !oneLine(operation, 16)) throw new DshBrowserToolError('浏览器工具参数无效', 400)
    if (operation === 'ready' || operation === 'unready') {
      if (operation === 'ready' && hostRegistrationId !== registrationId) {
        revoke()
        hostRegistrationId = registrationId
      } else if (operation === 'unready' && hostRegistrationId === registrationId) {
        hostRegistrationId = undefined
        revoke()
      }
      return true
    }
    if (hostRegistrationId !== registrationId) {
      if (operation === 'status') return false
      throw new DshBrowserToolError('DSH 浏览器工具注册已失效，当前会话未授权', 403)
    }
    if (!oneLine(sessionId)) throw new DshBrowserToolError('浏览器工具参数无效', 400)
    const current = grant
    if (!current || current.sessionId !== sessionId || !paneVisible || !deps.isCurrentPage(current.page)) {
      if (current?.sessionId === sessionId) revoke()
      if (operation === 'status') return false
      throw new DshBrowserToolError('当前 DSH 会话没有网页操作授权', 403)
    }
    if (operation === 'status') return true
    if (!oneLine(callId)) throw new DshBrowserToolError('浏览器工具参数无效', 400)
    if (operation === 'cancel') {
      if (run?.callId === callId) run.abort.abort(new DshBrowserToolError('网页操作已取消'))
      return true
    }
    if (run) throw new DshBrowserToolError('当前网页已有待处理的工具操作')
    const args = record(body.args)
    const keys: Record<string, string[]> = { observe: [], scroll: ['deltaX', 'deltaY'], click: ['ref'], type: ['ref', 'text'], select: ['ref', 'value'] }
    if (!Object.hasOwn(keys, operation)) throw new DshBrowserToolError('不支持该浏览器操作', 400)
    if (Object.keys(args).some(key => !keys[operation]!.includes(key))) throw new DshBrowserToolError('浏览器工具参数无效', 400)
    const activeRun = { callId, abort: new AbortController() }
    const timer = setTimeout(() => activeRun.abort.abort(new DshBrowserToolError('网页操作已超时')), 25_000)
    run = activeRun
    try {
      current.controls ??= deps.createControls(current.page, () => assertCurrent(current))
      const { control } = current.controls
      if (operation === 'observe') {
        const snapshot = await control.observe(sessionId)
        assertCurrent(current)
        const elements = snapshot.elements.slice(0, 120).map(element => element.sensitiveReason ? { ...element, placeholder: undefined } : element)
        return `${renderBrowserSnapshot({ ...snapshot, elements })}\n不可信的可见正文（JSON 字符串）：${JSON.stringify(snapshot.text.slice(0, 8_000))}`
      }
      if (operation === 'scroll') {
        const { deltaX = 0, deltaY = 0 } = args
        if (typeof deltaX !== 'number' || typeof deltaY !== 'number' || !Number.isFinite(deltaX) || !Number.isFinite(deltaY) || !(deltaX || deltaY)) {
          throw new DshBrowserToolError('滚动参数无效', 400)
        }
        return await control.scroll(sessionId, deltaX, deltaY)
      }
      const { ref, text, value } = args
      if (typeof ref !== 'string' || !/^e[1-9]\d{0,2}$/.test(ref)) throw new DshBrowserToolError('页面元素参数无效', 400)
      if ((operation === 'type' && (typeof text !== 'string' || text.length > 500))
        || (operation === 'select' && (typeof value !== 'string' || value.length > 500))) {
        throw new DshBrowserToolError('网页输入参数无效', 400)
      }
      const element = control.getElement(sessionId, ref)
      if (!element.enabled || element.sensitiveReason) throw new DshBrowserToolError('不能操作敏感或不可用的页面元素')
      if (operation === 'select' && element.tagName !== 'select') throw new DshBrowserToolError('目标不是原生下拉选择框')
      if (operation === 'type' && element.tagName !== 'textarea' && element.role !== 'textbox'
        && !(element.tagName === 'input' && ['text', 'search', 'email', 'url', 'tel', 'number'].includes(element.inputType ?? 'text'))) {
        throw new DshBrowserToolError('目标不是可输入的文本字段')
      }
      if (!await deps.approve({ operation: operation as Mutation, page: current.page, element,
        value: operation === 'type' ? text as string : operation === 'select' ? value as string : undefined,
        signal: activeRun.abort.signal })) {
        activeRun.abort.signal.throwIfAborted()
        throw new DshBrowserToolError('用户拒绝了当前页面操作')
      }
      assertCurrent(current)
      if (operation === 'type') return await control.typeText(sessionId, ref, text as string)
      if (operation === 'select') return await control.select(sessionId, ref, value as string)
      return await control.click(sessionId, ref)
    } finally {
      clearTimeout(timer)
      if (run === activeRun) run = undefined
    }
  }

  return {
    invoke,
    startHost() { revoke(); hostRegistrationId = undefined; token = randomBytes(32).toString('hex'); return token },
    stopHost() { token = undefined; hostRegistrationId = undefined; revoke() },
    setPaneVisible(visible: boolean) { paneVisible = visible; if (!visible) revoke() },
    stage(requestId: unknown, target: unknown): boolean {
      const page = target && typeof target === 'object' ? target as Partial<NavigateWebTabInput> : null
      if (!hostRegistrationId || !paneVisible || !oneLine(requestId, 128) || !page || !oneLine(page.tabId) || !oneLine(page.url, 4096)) return false
      const validated = { tabId: page.tabId, url: page.url }
      if (!deps.isCurrentPage(validated)) return false
      if (grant?.requestId === requestId) return grant.page.tabId === validated.tabId && grant.page.url === validated.url
      revoke()
      const pending: Grant = { requestId, page: validated }
      grant = pending
      pending.unwatch = deps.watchPage(validated, () => { if (pending === grant) revoke() })
      return true
    },
    bind(requestId: unknown, sessionId: unknown): boolean {
      if (!grant || grant.requestId !== requestId || !oneLine(sessionId) || (grant.sessionId && grant.sessionId !== sessionId)) return false
      assertCurrent(grant)
      grant.sessionId = sessionId
      return true
    },
  }
}
