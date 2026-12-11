import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { parseHTML } from 'linkedom'
import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { CreationSidebarNavigation, CopisShellOverlayManager, apply } from './client'

const act = (React as typeof React & { act: typeof import('react-dom/test-utils').act }).act
let root: Root | null = null
let sidebar: HTMLElement
const switchMode = mock((_mode: string) => {})

beforeEach(() => {
  const { window: win } = parseHTML('<html><body><div id="root" class="hHd-Xa_root"></div></body></html>')
  Object.assign(globalThis, { window: win, document: win.document, navigator: win.navigator, Event: win.Event, IS_REACT_ACT_ENVIRONMENT: true })
  Object.assign(win, { location: { pathname: '/' }, copisBridge: { switchMode, getPinnedMenuItems: async () => ['search', 'schedule', 'automations'] } })
  win.HTMLElement.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 280, bottom: 800, width: 280, height: 800, toJSON: () => ({}) })
  sidebar = document.getElementById('root')!
  root = createRoot(sidebar)
  switchMode.mockClear()
})

afterEach(async () => {
  await act(async () => { root?.unmount() })
  root = null
})

async function renderSidebar(wide: boolean) {
  await act(async () => {
    root!.render(<><div className="logoRow">官方头部</div><CreationSidebarNavigation wide={wide} collapsed={!wide} /><div className="regionArea" /><div className="hHd-Xa_footArea"><div className="hHd-Xa_footerActions" /><div className="hHd-Xa_settingsArea"><button>更多</button></div></div></>)
    await Promise.resolve()
  })
}

test('Given DSH 侧栏 When 展开或折叠 Then 保留官方更多且不再挂载返回 Agent 入口', async () => {
  for (const wide of [true, false]) {
    await renderSidebar(wide)
    expect(sidebar.querySelector('[class*="settingsArea"]')?.textContent).toContain('更多')
    expect(sidebar.querySelector('.copis-return-agent-host, .copis-return-agent-button')).toBeNull()
    expect(sidebar.textContent).not.toContain('返回 Agent 模式')
  }
  expect(switchMode).not.toHaveBeenCalled()
})

test('Given 官方详情侧栏 When Copis 插件注册 Then 不再注入重复的自定义右上角操作项', () => {
  const slots: string[] = []
  const emptySource = { getSnapshot: () => ({}), subscribe: () => () => {} }
  apply({ effect: (fn: () => unknown) => fn(), sessions: { list: emptySource }, sidebarRight: { mounted: { ...emptySource, getSnapshot: () => undefined } }, documentPreviews: { register: () => () => {} }, slots: { inject: (name: string, register: () => void) => { slots.push(name); register() }, register: () => {} } } as any)
  expect(slots).toEqual(['sidebar.footer.action', 'shell.overlay', 'sidebar.right.tab.document'])
})

test('旧 Copis 搜索事件不挂载浮层，保留 DSH 官方搜索', async () => {
  await act(async () => { root!.render(<CopisShellOverlayManager ctx={{ uiWorkspace: { startSession: mock(() => {}) } } as any} />) })
  await act(async () => window.dispatchEvent(new window.Event('COPIS_OPEN_SEARCH_MODAL')))
  expect(document.querySelector('.copis-search-modal-card')).toBeNull()
})

test('Given 会话页启动或重载 When 就绪后重投未确认命令 Then 每条命令只新建一次且重复回执不丢失', async () => {
  const startSession = mock(() => {})
  const navigate = mock((_view: string, _tab?: string) => {})
  Object.assign(window.copisBridge!, { navigate })
  const values = new Map<string, string>()
  Object.assign(window, { sessionStorage: { getItem: (k: string) => values.get(k), setItem: (k: string, v: string) => values.set(k, v) } })
  const mount = (key: string) => act(async () => { root!.render(<CopisShellOverlayManager key={key} ctx={{ uiWorkspace: { startSession } } as any} />) })
  const send = (id: string) => act(async () => { window.dispatchEvent(Object.assign(new window.Event('message'), { data: { type: 'COPIS_DSH_NEW_SESSION', requestId: id } })) })
  await mount('初次启动')
  expect(navigate).toHaveBeenCalledWith('conversations', 'dsh-client-ready')
  await send('one'); await mount('重载'); await send('one'); await send('two')
  expect(startSession).toHaveBeenCalledTimes(2)
  expect(navigate.mock.calls.map(([, tag]) => tag)).toEqual(['dsh-client-ready', 'dsh-session-accepted:one', 'dsh-client-ready', 'dsh-session-accepted:one', 'dsh-session-accepted:two'])
  expect(switchMode).not.toHaveBeenCalled()
})

test('Given DSH 侧栏 When 展开或折叠 Then 我的助理在知识库上方且 Copis 入口平级显示且没有分组标题', async () => {
  const openSettings = mock(() => {})
  Object.assign(window.copisBridge!, { openSettings })
  for (const wide of [true, false]) {
    await renderSidebar(wide)
    const menu = sidebar.querySelector('[data-copis-placement="before-workspaces"]')!
    expect(Array.from(menu.children, el => [el.tagName, el.getAttribute('aria-label')])).toEqual([
      ['BUTTON', '我的助理'], ['BUTTON', '知识库'], ['BUTTON', '我的投资'], ['BUTTON', 'Copis 设置'],
    ])
    expect(menu.getAttribute('aria-label')).not.toBe('Copis功能')
    expect(menu.querySelector('button[aria-expanded]')).toBeNull()
  }
  const settings = sidebar.querySelector<HTMLButtonElement>('[aria-label="Copis 设置"]')!
  await act(async () => settings.click())
  expect(openSettings).toHaveBeenCalledTimes(1)
})

test('群聊协作在工作区下方独立显示，折叠与旧固定配置都不重复入口', async () => {
  const navigate = mock(() => {})
  Object.assign(window.copisBridge!, { navigate, getPinnedMenuItems: async () => ['group-chat'] })
  for (const wide of [true, false]) {
    await act(async () => root!.render(<><div className="hHd-Xa_scrollArea"><div className="regionArea">工作区</div></div>
      <div className="hHd-Xa_footArea"><CreationSidebarNavigation wide={wide} collapsed={!wide}/></div></>))
    const entry = sidebar.querySelector<HTMLButtonElement>('button[aria-label="群聊协作"]')!
    expect(entry).toBeTruthy()
    expect(entry.closest('[data-copis-placement="before-workspaces"]')).toBeNull()
    expect(sidebar.querySelector('.regionArea')?.nextElementSibling?.contains(entry)).toBe(true)
    expect(sidebar.querySelectorAll('button[aria-label="群聊协作"]')).toHaveLength(1)
  }
  navigate.mockClear()
  await act(async () => sidebar.querySelector<HTMLButtonElement>('button[aria-label="群聊协作"]')!.click())
  expect(navigate).toHaveBeenCalledTimes(1)
})

test('Given DSH 侧栏 When 点击我的助理 Then 请求 Electron 打开整窗 Bot 界面', async () => {
  const navigate = mock((_view: string, _tab?: string) => {})
  Object.assign(window.copisBridge!, { navigate })
  await act(async () => root!.render(<>
    <div className="regionArea" />
    <div className="hHd-Xa_footArea"><CreationSidebarNavigation wide /></div>
  </>))
  const entry = sidebar.querySelector<HTMLButtonElement>('[aria-label="我的助理"]')!
  navigate.mockClear()
  await act(async () => entry.click())
  expect(navigate.mock.calls).toEqual([['bot-mode']])
})

test('展开侧栏时在我的助理菜单旁显示推荐胶囊', async () => {
  await renderSidebar(true)
  expect(sidebar.querySelector('[aria-label="我的助理"] small')?.textContent).toBe('推荐')

  await renderSidebar(false)
  expect(sidebar.querySelector('[aria-label="我的助理"] small')).toBeNull()
})

test('RC2 将工作区嵌套在滚动容器时，Copis 菜单仍在其前，卸载时不留节点', async () => {
  await act(async () => root!.render(<>
    <div className="hHd-Xa_scrollArea"><div className="regionArea" /></div>
    <div className="hHd-Xa_footArea"><CreationSidebarNavigation wide /></div>
  </>))
  const region = sidebar.querySelector('.regionArea')!
  expect(region.firstElementChild?.querySelector('[data-copis-placement="before-workspaces"]')).toBeTruthy()
  await act(async () => root!.render(<div className="hHd-Xa_scrollArea"><div className="regionArea" /></div>))
  expect(sidebar.querySelector('[data-copis-placement="before-workspaces"]')).toBeNull()
})

test('群聊分组可收起而不导航；子项和标题操作分别选择群、创建或加入', async () => {
  const navigate = mock(() => {})
  Object.assign(window.copisBridge!, { navigate })
  await renderSidebar(true)
  await act(async () => window.dispatchEvent(Object.assign(new window.Event('message'), {data: {
    type:'COPIS_SHARED_ROOM_SIDEBAR', rooms:[{id:'r7',name:'产品讨论'}], selected:'r7', status:'ready', busy:false,
  }})))
  const byLabel = (label: string) => sidebar.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
  expect(byLabel('产品讨论')).toBeTruthy()
  await act(async () => byLabel('产品讨论').click())
  expect(navigate).toHaveBeenLastCalledWith('group-chat','room:r7')
  const count = navigate.mock.calls.length
  await act(async () => byLabel('群聊协作').click())
  expect(byLabel('产品讨论')).toBeNull()
  expect(navigate.mock.calls.length).toBe(count)
  Object.assign(window.HTMLElement.prototype, { showPopover() {} })
  const trigger = byLabel('群聊操作')
  expect(trigger).toBeTruthy()
  expect(sidebar.querySelector('[role="menu"]')).toBeNull()
  await act(async () => trigger.click())
  expect(navigate.mock.calls.length).toBe(count)
  expect(sidebar.querySelectorAll('[role="menuitem"]')).toHaveLength(2)
  await act(async () => trigger.click())
  expect(sidebar.querySelector('[role="menu"]')).toBeNull()
  await act(async () => trigger.click())
  await act(async () => document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true })))
  expect(sidebar.querySelector('[role="menu"]')).toBeNull()
  await act(async () => trigger.click())
  await act(async () => byLabel('创建群聊').dispatchEvent(Object.assign(new window.Event('keydown', { bubbles: true }), { key: 'Escape' })))
  expect(sidebar.querySelector('[role="menu"]')).toBeNull()
  expect(navigate.mock.calls.length).toBe(count)
  await act(async () => trigger.click())
  await act(async () => byLabel('创建群聊').click())
  expect(navigate).toHaveBeenLastCalledWith('group-chat','create')
  expect(sidebar.querySelector('[role="menu"]')).toBeNull()
  await act(async () => trigger.click())
  await act(async () => byLabel('加入群聊').click())
  expect(navigate).toHaveBeenLastCalledWith('group-chat','join')
})

test('Given RC2 抽屉仍报告宽栏 When 点击 Copis 功能后原生布局收起侧栏 Then 恢复左栏交互且不重复切换', async () => {
  const frame = document.createElement('div')
  frame.className = 'pI_x6G_frame'
  sidebar.before(frame)
  const column = document.createElement('div')
  column.className = 'pI_x6G_sidebarCol'
  frame.append(column)
  column.append(sidebar)
  const toggleSidebar = mock(() => {
    frame.removeAttribute('data-sidebar-collapsed')
    column.removeAttribute('inert')
  })
  const ctx = { layout: { toggleSidebar } } as unknown as NonNullable<Parameters<typeof CreationSidebarNavigation>[0]['ctx']>
  await act(async () => root!.render(<><CreationSidebarNavigation wide ctx={ctx} /><div className="regionArea">工作区</div></>))
  await act(async () => sidebar.querySelector<HTMLButtonElement>('[data-copis-menu-id="knowledge"]')!.click())
  expect(toggleSidebar).not.toHaveBeenCalled()

  await act(async () => {
    // RC2 宿主缩至侧栏宽度后，drawer 的 wide 仍为 true，但原生栏实际被设成 inert。
    frame.setAttribute('data-sidebar-drawer', 'true')
    frame.setAttribute('data-sidebar-collapsed', 'true')
    column.setAttribute('inert', '')
  })
  expect(toggleSidebar).toHaveBeenCalledTimes(1)
  expect(column.hasAttribute('inert')).toBe(false)
  await act(async () => sidebar.querySelector<HTMLButtonElement>('[data-copis-menu-id="fund-stock"]')!.click())
  expect(toggleSidebar).toHaveBeenCalledTimes(1)
  expect(sidebar.textContent).toContain('工作区')

  await act(async () => window.dispatchEvent(Object.assign(new window.Event('message'), { data: { type: 'COPIS_SUBVIEW_CHANGE', subview: null } })))
  await act(async () => frame.setAttribute('data-sidebar-collapsed', 'true'))
  expect(toggleSidebar).toHaveBeenCalledTimes(1)
})

test('网页对话打开一次空白 DSH 会话，只绑定页签，不预填提示词', async () => {
  const values = new Map<string, string>()
  Object.assign(window, { sessionStorage: { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) } })
  const navigate = mock(() => {})
  const startSession = mock(() => {})
  const openSession = mock(() => {})
  const create = mock(async () => 'browser-dsh-session')
  const bindBrowserTool = mock(async () => true)
  Object.assign(window.copisBridge!, { navigate, bindBrowserTool })
  const ctx = { uiWorkspace: { startSession, openSession }, sessions: { create } }
  await act(async () => root!.render(<CopisShellOverlayManager ctx={ctx as any} />))
  const request = { type: 'COPIS_DSH_NEW_SESSION', requestId: 'browser-session', bindBrowserTool: true }
  const deliver = () => window.dispatchEvent(Object.assign(new window.Event('message'), { data: request }))
  await act(async () => { deliver(); deliver() })
  await act(async () => { deliver() })
  expect(create.mock.calls).toEqual([[]])
  expect(startSession).not.toHaveBeenCalled()
  expect(openSession).toHaveBeenCalledWith('browser-dsh-session')
  expect(bindBrowserTool).toHaveBeenCalledTimes(1)
  expect(bindBrowserTool).toHaveBeenCalledWith('browser-session', 'browser-dsh-session')
  expect(navigate).toHaveBeenCalledWith('conversations', 'dsh-session-accepted:browser-session')
})

test('未获得页签授权时，网页入口直接失败，不打开未绑定的普通会话', async () => {
  const values = new Map<string, string>()
  Object.assign(window, { sessionStorage: { getItem: (key: string) => values.get(key), setItem: (key: string, value: string) => values.set(key, value) } })
  const openSession = mock(() => {})
  const bindBrowserTool = mock(async () => true)
  const create = mock(async () => 'without-grant')
  const navigate = mock(() => {})
  Object.assign(window.copisBridge!, { bindBrowserTool, navigate })
  const ctx = { uiWorkspace: { startSession: mock(() => {}), openSession }, sessions: { create } }
  await act(async () => root!.render(<CopisShellOverlayManager ctx={ctx as any} />))
  await act(async () => window.dispatchEvent(Object.assign(new window.Event('message'), { data: {
    type: 'COPIS_DSH_NEW_SESSION', requestId: 'browser-without-grant', bindBrowserTool: false,
  } })))
  expect(openSession).not.toHaveBeenCalled()
  expect(create).not.toHaveBeenCalled()
  expect(ctx.uiWorkspace.startSession).not.toHaveBeenCalled()
  expect(bindBrowserTool).not.toHaveBeenCalled()
  expect(navigate).toHaveBeenCalledWith('conversations', 'dsh-session-failed:browser-without-grant')
})

test('DSH 无法打开网页会话时报告失败，且不回落到普通会话', async () => {
  const navigate = mock(() => {})
  const startSession = mock(() => {})
  const openSession = mock(() => {})
  const create = mock(async () => { throw new Error('DSH 暂不可用') })
  Object.assign(window, { sessionStorage: { getItem: () => null } })
  Object.assign(window.copisBridge!, { navigate })
  await act(async () => root!.render(<CopisShellOverlayManager ctx={{ uiWorkspace: { startSession, openSession }, sessions: { create } } as any} />))
  await act(async () => window.dispatchEvent(Object.assign(new window.Event('message'), { data: {
    type: 'COPIS_DSH_NEW_SESSION', requestId: 'browser-failure', bindBrowserTool: true,
  } })))
  expect(navigate).toHaveBeenCalledWith('conversations', 'dsh-session-failed:browser-failure')
  expect(startSession).not.toHaveBeenCalled()
  expect(openSession).not.toHaveBeenCalled()
})


test('工具绑定回执被拒绝时不显示新会话', async () => {
  Object.assign(window, { sessionStorage: { getItem: () => null } })
  const openSession = mock(() => {})
  const navigate = mock(() => {})
  const bindBrowserTool = mock(async () => false)
  Object.assign(window.copisBridge!, { navigate, bindBrowserTool })
  const ctx = { uiWorkspace: { startSession: mock(() => {}), openSession }, sessions: { create: async () => 'session-lost-grant' } }
  await act(async () => root!.render(<CopisShellOverlayManager ctx={ctx as any} />))
  await act(async () => window.dispatchEvent(Object.assign(new window.Event('message'), { data: {
    type: 'COPIS_DSH_NEW_SESSION', requestId: 'browser-lost-grant', bindBrowserTool: true,
  } })))
  expect(bindBrowserTool).toHaveBeenCalledWith('browser-lost-grant', 'session-lost-grant')
  expect(openSession).not.toHaveBeenCalled()
  expect(navigate).toHaveBeenCalledWith('conversations', 'dsh-session-failed:browser-lost-grant')
})
