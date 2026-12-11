import { expect, test } from 'bun:test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { EarlyStartupProgressPage } from './EarlyStartupProgressPage'

test('登录前检查必要组件时使用共用布局和不定进度条', () => {
  const html = renderToStaticMarkup(<EarlyStartupProgressPage progresses={{}} needsDsh />)

  expect(html).toContain('正在准备 Copis')
  expect(html).toContain('正在检查 创造模式组件')
  expect(html).toContain('系统核心模块')
  expect(html).toContain('role="progressbar"')
  expect(html).not.toContain('aria-valuenow=')
})

test('创造模式组件就绪后显示系统核心模块的下载进度', () => {
  const html = renderToStaticMarkup(<EarlyStartupProgressPage needsDsh progresses={{
    dsh: { name: 'dsh', phase: 'done', detail: '已准备好', progress: 1 },
    'rust-http-api': {
      name: 'rust-http-api', phase: 'download', detail: '', progress: 0.2,
      downloadedBytes: 15 * 1024 * 1024, totalBytes: 100 * 1024 * 1024,
    },
  }} />)

  expect(html).toContain('正在下载 系统核心模块')
  expect(html).toContain('已准备好')
  expect(html).toContain('aria-valuenow="15"')
  expect(html).toContain('15.0 MB / 100.0 MB')
})

test('开发态只显示系统核心模块', () => {
  const html = renderToStaticMarkup(<EarlyStartupProgressPage progresses={{}} needsDsh={false} />)

  expect(html).toContain('正在检查 系统核心模块')
  expect(html).not.toContain('创造模式组件')
})

test('创造模式组件失败后重新检查时清除错误和下载进度', () => {
  const failed = renderToStaticMarkup(<EarlyStartupProgressPage needsDsh progresses={{
    dsh: { name: 'dsh', phase: 'error', detail: '创造模式组件准备失败', progress: 0 },
  }} />)
  const retrying = renderToStaticMarkup(<EarlyStartupProgressPage needsDsh progresses={{
    dsh: { name: 'dsh', phase: 'manifest', detail: '正在检查创造模式组件', progress: 0 },
  }} />)

  expect(failed).toContain('创造模式组件准备失败')
  expect(failed).toContain('aria-busy="false"')
  expect(retrying).toContain('正在检查 创造模式组件')
  expect(retrying).toContain('aria-busy="true"')
  expect(retrying).not.toContain('aria-valuenow=')
})
