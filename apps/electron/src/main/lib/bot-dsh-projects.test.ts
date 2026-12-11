import { expect, test } from 'bun:test'
import { once } from 'node:events'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'
import { createBotDshProjectReader } from './bot-dsh-projects'

test('按创造模式的工作区列表查找项目，使用登记目录并关闭订阅', async () => {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 })
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('测试服务地址不可用')
  const requests: unknown[] = []
  const sockets: WebSocket[] = []
  const closed: Promise<unknown>[] = []
  server.on('connection', (socket: WebSocket, request) => {
    sockets.push(socket)
    closed.push(once(socket, 'close'))
    socket.on('message', (data: RawData) => {
      const { streamId, ...frame } = JSON.parse(data.toString())
      requests.push([request.url, request.headers.cookie, frame])
      socket.send(JSON.stringify({ type: 'item', streamId, value: { type: 'baseline', value: { items: [
        { workspaceId: 'alpha', title: '项目甲', path: '/fixture/alpha', sessionIds: ['not-project-output'] },
        { workspaceId: 'invalid', title: '无目录', path: '' },
      ] } } }))
    })
  })

  try {
    const read = createBotDshProjectReader(async () => ({
      origin: 'http://127.0.0.1:' + address.port,
      cookie: 'fixture=owner',
    }))
    expect(await read()).toEqual({ projects: [{ project_id: 'alpha', title: '项目甲' }] })
    await expect(read('alpha')).resolves.toEqual({ work_dir: '/fixture/alpha' })
    await expect(read('/fixture/alpha')).rejects.toThrow('找不到创造模式项目')
    await Promise.all(closed)
    expect(requests).toEqual(Array(3).fill([
      '/api/remote.mux', 'fixture=owner', { type: 'open', endpoint: 'workspace/follow', payload: { args: {} } },
    ]))
  } finally {
    for (const socket of sockets) socket.terminate()
    server.close()
  }
})
