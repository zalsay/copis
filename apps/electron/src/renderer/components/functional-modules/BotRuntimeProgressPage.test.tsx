import { expect, test } from 'bun:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BotRuntimeProgressPage } from './BotRuntimeProgressPage'

test('下载我的助理组件时显示组件检查页的进度和组件卡片', () => {
  const html = renderToStaticMarkup(
    <BotRuntimeProgressPage progresses={{
      'bot-runtime': {
        name: 'bot-runtime', phase: 'download', detail: '正在下载 助理运行时', progress: 0.15,
        downloadedBytes: 15 * 1024 * 1024, totalBytes: 100 * 1024 * 1024,
      },
    }} needsNode={false} needsBot />,
  )

  expect(html).toContain('正在下载 我的助理组件')
  expect(html).toContain('aria-valuenow="15"')
  expect(html).toContain('15.0 MB / 100.0 MB')
  expect(html).toContain('aria-label="必要组件"')
  expect(html).not.toContain('助理运行时')
})

test('缺少 Node.js 时显示依赖组件的进度并保留助理组件卡片', () => {
  const html = renderToStaticMarkup(
    <BotRuntimeProgressPage progresses={{
      'node-runtime': { name: 'node-runtime', phase: 'verify', detail: '正在校验组件', progress: 0.78 },
    }} needsNode needsBot />,
  )

  expect(html).toContain('正在验证文件')
  expect(html).toContain('Node.js 运行环境')
  expect(html).toContain('我的助理组件')
  expect(html).toContain('aria-valuenow="78"')
})
