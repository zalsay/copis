import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Script } from 'node:vm'
import { patchDshRunningStatusRuntime, patchDshRunningStatusSource } from './dsh-running-status-patch'

const officialChatClientSource = `
const REST_PATH = "M8.844 13.742";
function RunningWhaleTail(){return(0,react_jsx_runtime.jsxs)(\`span\`,{className:ChatView_module_css_default.runningIcon,"aria-hidden":\`true\`,children:[(0,react_jsx_runtime.jsx)(\`span\`,{className:ChatView_module_css_default.runningWhaleAnimated}),(0,react_jsx_runtime.jsx)(\`svg\`,{className:ChatView_module_css_default.runningWhaleStill,width:\`100%\`,height:\`100%\`,viewBox:\`0 0 16 16\`,fill:\`none\`,children:(0,react_jsx_runtime.jsx)(\`path\`,{d:REST_PATH,stroke:\`currentColor\`,strokeWidth:1})})]})}
const zh = {"chat.deepDiving":\`深度求索中\`,"chat.deepDivingFor":\`深度求索中，用时 {duration} ···\`};
const en = {"chat.deepDiving":\`Deep diving\`,"chat.deepDivingFor":\`Deep diving for {duration} ···\`};
`

describe('dsh-running-status-patch', () => {
  test('Given DSH RC2 原生 dsh-client-ui-chat 源码 When 执行 patchDshRunningStatusSource Then 替换为 Copis Logo 与正在思考文案且语法合法', () => {
    const patched = patchDshRunningStatusSource(officialChatClientSource)

    expect(patched).toContain('className: "copis-running-logo"')
    expect(patched).toContain('"data-copis-running-logo": ""')
    expect(patched).toContain('M 725.5 791.5 L 738.5 790.1')
    expect(patched).toContain('M 563.5 803.5 L 579.5 801.3')
    expect(patched).toContain('fill: "currentColor"')
    expect(patched).not.toContain('runningWhaleAnimated')
    expect(patched).not.toContain('runningWhaleStill')

    expect(patched).toContain('`正在思考`')
    expect(patched).toContain('`正在思考，用时 {duration} ···`')
    expect(patched).toContain('`Thinking`')
    expect(patched).toContain('`Thinking for {duration} ···`')
    expect(patched).not.toContain('深度求索中')
    expect(patched).not.toContain('Deep diving')

    expect(() => new Script(patched)).not.toThrow()
  })

  test('Given 已修补的源码 When 重复执行 patchDshRunningStatusSource Then 保持幂等不产生变化', () => {
    const patched = patchDshRunningStatusSource(officialChatClientSource)
    expect(patchDshRunningStatusSource(patched)).toBe(patched)
  })

  test('Given 结构不匹配的未知源码 When 执行 patchDshRunningStatusSource Then 抛出明确异常', () => {
    expect(() => patchDshRunningStatusSource('const unknown = 123')).toThrow('DSH 创造模式 RunningWhaleTail 组件未找到匹配结构')
  })

  test('Given 临时 runtime 目录 When 执行 patchDshRunningStatusRuntime Then 修改落盘且缺失入口时返回 false', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'copis-running-status-'))
    try {
      expect(patchDshRunningStatusRuntime(tempDir)).toBe(false)

      const entry = join(tempDir, 'node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js')
      mkdirSync(join(entry, '..'), { recursive: true })
      writeFileSync(entry, officialChatClientSource, 'utf8')

      expect(patchDshRunningStatusRuntime(tempDir)).toBe(true)
      const saved = readFileSync(entry, 'utf8')
      expect(saved).toContain('正在思考')
      expect(saved).toContain('copis-running-logo')
      expect(() => new Script(saved)).not.toThrow()
    } finally {
      rmSync(tempDir, { recursive: true, force: true })
    }
  })
})
