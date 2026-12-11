import { expect, mock, test } from 'bun:test'
import { createDshBrowserToolBridge } from './dsh-browser-tool-bridge'

async function fixture() {
  const target = { tabId: 'tab-a', url: 'https://example.test/one' }
  let tab = target.tabId
  let navigated = () => {}
  const click = mock(async () => ({ ok: true }))
  const scroll = mock(async () => ({ ok: true }))
  const typeText = mock(async () => ({ ok: true }))
  const select = mock(async () => ({ ok: true }))
  const approve = mock(async (_input: { signal: AbortSignal }) => true)
  const getElement = mock(() => ({ ref: 'e1', name: '确认', tagName: 'button', enabled: true, sensitiveReason: undefined }))
  const bridge = createDshBrowserToolBridge({
    isCurrentPage: page => tab === page.tabId && page.url === target.url,
    watchPage: (_page, revoke) => { navigated = revoke; return () => {} },
    createControls: () => ({ control: { observe: async () => ({ elements: [], text: '页面正文', url: target.url, title: '页面' }), getElement, scroll, click, typeText, select } as never, dispose() {} }),
    approve,
  })
  const token = bridge.startHost()
  const registrationId = 'host-registration'
  const register = (operation: 'ready' | 'unready', id = registrationId) => bridge.invoke({ token, registrationId: id, operation })
  bridge.setPaneVisible(true)
  expect(bridge.stage('request-a', target)).toBe(false)
  expect(await register('ready')).toBe(true)
  expect(bridge.stage('request-a', target)).toBe(true)
  expect(bridge.bind('request-a', 'session-a')).toBe(true)
  const invoke = (operation: string, args = {}, sessionId = 'session-a', value = token) => bridge.invoke({ token: value, registrationId, sessionId, callId: 'call-a', operation, args })
  return { bridge, invoke, register, click, scroll, typeText, select, approve, getElement, changePage: () => { tab = 'tab-b'; navigated() }, navigate: () => navigated() }
}

test('只有当前网页会话能观察和滚动，不能访问其他会话、其他操作或无效凭据', async () => {
  const f = await fixture()
  expect(await f.invoke('status')).toBe(true)
  expect(await f.invoke('status', {}, 'other')).toBe(false)
  await expect(f.invoke('observe', {}, 'other')).rejects.toThrow('授权')
  await expect(f.invoke('observe', {}, 'session-a', 'wrong')).rejects.toThrow('未授权')
  await expect(f.invoke('upload')).rejects.toThrow('不支持')
  await expect(f.invoke('scroll', { deltaY: 200, tabId: 'other' })).rejects.toThrow('参数')
  expect(await f.invoke('observe')).toContain('页面正文')
  await f.invoke('scroll', { deltaY: 200 })
  expect(f.scroll).toHaveBeenCalledTimes(1)
  expect(f.approve).not.toHaveBeenCalled()
})

test('点击逐次审批；拒绝、敏感元素、关闭分栏和审批期间切页不执行', async () => {
  const f = await fixture()
  f.approve.mockResolvedValueOnce(false)
  await expect(f.invoke('click', { ref: 'e1' })).rejects.toThrow('拒绝')
  expect(f.click).not.toHaveBeenCalled()
  f.getElement.mockReturnValueOnce({ ref: 'e1', name: '密码', enabled: true, sensitiveReason: 'password' } as never)
  await expect(f.invoke('click', { ref: 'e1' })).rejects.toThrow('敏感')
  expect(f.approve).toHaveBeenCalledTimes(1)
  await f.invoke('click', { ref: 'e1' })
  expect(f.approve).toHaveBeenCalledTimes(2)
  expect(f.click).toHaveBeenCalledTimes(1)
  f.approve.mockImplementationOnce(async () => { f.changePage(); return true })
  await expect(f.invoke('click', { ref: 'e1' })).rejects.toThrow('授权')
  expect(f.click).toHaveBeenCalledTimes(1)
  f.bridge.setPaneVisible(false)
  expect(await f.invoke('status')).toBe(false)
})


test('输入和选择分别逐次批准，同一处理中的调用可以撤销', async () => {
  const f = await fixture()
  f.getElement.mockReturnValue({ ref: 'e1', name: '公开文本', tagName: 'textarea', enabled: true, sensitiveReason: undefined })
  f.getElement.mockReturnValueOnce({ ref: 'e1', name: '公开选项', tagName: 'select', enabled: true, sensitiveReason: undefined })
  await f.invoke('select', { ref: 'e1', value: '公开选项' })
  await f.invoke('type', { ref: 'e1', text: '公开文本' })
  expect(f.approve).toHaveBeenCalledTimes(2)
  expect(f.typeText).toHaveBeenCalledWith('session-a', 'e1', '公开文本')
  expect(f.select).toHaveBeenCalledWith('session-a', 'e1', '公开选项')
  f.approve.mockImplementationOnce(async ({ signal }: { signal: AbortSignal }) => {
    await new Promise<void>(resolve => signal.addEventListener('abort', () => resolve(), { once: true }))
    return true
  })
  const pending = f.invoke('type', { ref: 'e1', text: '不应执行' })
  await f.invoke('cancel')
  await expect(pending).rejects.toThrow('取消')
  expect(f.typeText).toHaveBeenCalledTimes(1)
  f.navigate()
  expect(await f.invoke('status')).toBe(false)
})


test('旧 Host 工具卸载或被替换后，已有网页会话授权即失效', async () => {
  const f = await fixture()
  await f.register('unready', 'unknown-previous-plugin')
  expect(await f.invoke('status')).toBe(true)
  await f.register('unready')
  expect(await f.invoke('status')).toBe(false)
  await expect(f.invoke('observe')).rejects.toThrow('授权')
})
