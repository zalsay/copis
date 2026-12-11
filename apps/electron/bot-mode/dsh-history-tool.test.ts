import { expect, mock, test } from 'bun:test'
import { createCopisDshHistoryTool, canReadCopisDshHistory, createCopisDshProjectsTool, resolveCopisDshProject } from './dsh-history-tool.mjs'

test('Bot 私聊可执行历史查询，群聊、任务和普通 DSH 会话无法执行', async () => {
  const rt = {
    isBotSession: (id: string) => ['private', 'group', 'task'].includes(id),
    groupOwners: new Map([['group', {}]]),
    taskOwners: new Map([['task', {}]]),
  }
  const request = mock(async () => ({ sessions: [{ session_id: 'fixture' }] }))
  const tool = createCopisDshHistoryTool(rt, request)
  const signal = AbortSignal.timeout(1000)
  expect(tool.name).toBe('copis_dsh_history')
  expect(canReadCopisDshHistory(rt, 'private')).toBe(true)
  const value = await tool.execute({ action: 'list' }, { agent: { session: { id: 'private' } }, signal })
  expect(JSON.parse(value)).toEqual({ sessions: [{ session_id: 'fixture' }] })
  for (const id of ['group', 'task', 'classic']) {
    expect(canReadCopisDshHistory(rt, id)).toBe(false)
    await expect(tool.execute({ action: 'list' }, { agent: { id }, signal })).rejects.toThrow('助理私聊')
  }
  expect(request).toHaveBeenCalledTimes(1)
})

test('只有主管私聊可列项目或将项目 ID 转成创建助理的目录', async () => {
  const rt = {
    isBotSession: (id: string) => ['chief', 'worker', 'task', 'group'].includes(id),
    selfOf: (id: string) => id === 'worker' ? 'worker' : 'chief',
    isMain: (id: string) => id === 'chief',
    groupOwners: new Map([['group', {}]]),
    taskOwners: new Map([['task', {}]]),
  }
  const request = mock(async (args: { project_id?: string }) => args.project_id
    ? { work_dir: '/fixture/alpha' }
    : { projects: [{ project_id: 'alpha', title: '项目甲' }] })
  const tool = createCopisDshProjectsTool(rt, request)
  const chief = { agent: { session: { id: 'chief' } } }
  expect(JSON.parse(await tool.execute({}, chief))).toEqual({ projects: [{ project_id: 'alpha', title: '项目甲' }] })
  await expect(resolveCopisDshProject(rt, { project_id: 'alpha' }, chief, request)).resolves.toBe('/fixture/alpha')
  await expect(resolveCopisDshProject(rt, { project_id: 'alpha', work_dir: '/other' }, chief, request)).rejects.toThrow('work_dir')
  for (const id of ['worker', 'task', 'group', 'classic']) {
    const exec = { agent: { id } }
    await expect(tool.execute({}, exec)).rejects.toThrow('主管私聊')
    await expect(resolveCopisDshProject(rt, { project_id: 'alpha' }, exec, request)).rejects.toThrow('主管私聊')
  }
  expect(request).toHaveBeenCalledTimes(2)
})
