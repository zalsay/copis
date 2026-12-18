import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

test('bot-mode 目录仅保留 OK 手势与星形图案且使用主题强调色', () => {
  const svg = readFileSync(resolve(import.meta.dir, 'mais-icon.svg'), 'utf8')
  expect(svg).toContain('<svg')
  expect(svg).toContain('viewBox="40 30 204 204"')
  expect(svg).toContain('stroke="#6567CE"')
  expect(svg).toContain('fill="#6567CE"')
  expect(svg).toContain('mais-sparkle')
  expect(svg).toContain('<circle cx="122" cy="148" r="15"/>')
  expect(svg).not.toContain('<rect')
  expect(svg).not.toContain('<text')
  expect(svg).not.toContain('Mais')
  expect(svg).not.toContain('<linearGradient')
  expect(svg).not.toContain('<radialGradient')
})

test('ds-bot-team.patch 将主 Bot 默认与品牌图标接入 Mais SVG', () => {
  const patch = readFileSync(resolve(import.meta.dir, 'ds-bot-team.patch'), 'utf8')
  expect(patch).toContain('MAIN_BOT_ICON')
  expect(patch).toContain('MAIN_LOOK')
  expect(patch).toContain('data-copis-main-icon')
  expect(patch).toContain('builtInMainIcon')
  expect(patch).toContain('migrateMainAssistantIcon')
})

test('prepare-bot-runtime 将 mais-icon.svg 纳入缓存哈希并生成共享图标模块', () => {
  const script = readFileSync(resolve(import.meta.dir, '../scripts/prepare-bot-runtime.ts'), 'utf8')
  expect(script).toContain('mais-icon.svg')
  expect(script).toContain('copis-mais-icon.mjs')
  expect(script).toContain('export const MAIN_BOT_ICON')
})

test('mais-theme.css 为主 Bot 图标禁用圆形裁切与双边框', () => {
  const css = readFileSync(resolve(import.meta.dir, 'mais-theme.css'), 'utf8')
  expect(css).toContain('.bt-mark[data-copis-main-icon] .bt-mark-img')
  expect(css).toContain('border-radius: 0;')
  expect(css).toContain('object-fit: contain;')
  expect(css).toContain('box-shadow: none;')
  expect(css).toContain('.bt-mark .bt-badge')
  expect(css).toContain('.bt-side .bt-dot')
  expect(css).toContain('.bt-side .bt-ib-badge')
  expect(css).toContain('.bt-side .bt-sec-status[data-kind=working]')
  expect(css).toContain('.bt-side .bt-mark-img')
  expect(css).toContain('border: none;')
  expect(css).toContain('.bt-mark .bt-badge-main path')
  expect(css).toContain('stroke: none;')
  expect(css).toContain('stroke-width: 0;')
})
