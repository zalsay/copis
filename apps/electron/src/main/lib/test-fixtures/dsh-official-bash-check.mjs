import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

// 仅加载指定的官方运行时，在独立临时目录中运行固定探针，不读取用户会话或 Profile。
const probePython = process.argv[3] === 'python'
const probeNode = process.argv[3] === 'node'
const require = createRequire(join(process.argv[2], 'package.json'))
const { Context } = require('@deepseek-ai/cordis')
const ctx = new Context()
const dir = mkdtempSync(join(tmpdir(), 'copis-official-bash-'))
try {
  for (const name of ['dsh-session', 'dsh-session-projection', 'dsh-system-prompt', 'dsh-agent', 'dsh-tools', 'dsh-subprocess-local', 'dsh-fs-local']) {
    const plugin = require(`@deepseek-ai/${name}`)
    await ctx.plugin(plugin.default ?? plugin)
  }
  for (const [name, config] of [
    ['dsh-sandbox-policy', { mode: probePython || probeNode ? 'workspace-write' : 'danger-full-access', workspaceRoot: dir }],
    ['dsh-sandbox-local', {}],
    ['dsh-bash-sandbox', {}],
    ['dsh-shell-env', { dshHome: dir }],
    ['dsh-working-directory', { defaultDirectory: dir }],
    ['dsh-tool-bash', { enableRunInBackground: false }],
  ]) {
    const plugin = require(`@deepseek-ai/${name}`)
    await ctx.plugin(plugin.default ?? plugin, config)
  }
  assert.equal(ctx.get('approval'), undefined)
  const tool = ctx.tools.get('bash')
  assert.ok(tool)
  if (probePython) {
    const results = []
    for (const command of ['python', 'python3']) {
      const result = await tool.execute({
        command: `${command} -c 'import json, os, sys; print(json.dumps({"version": sys.version.split()[0], "executable": os.path.realpath(sys.executable), "prefix": sys.prefix, "runtime_root": os.environ["COPIS_PYTHON_RUNTIME_ROOT"]}))'`,
        description: '只读验证 Copis Python', timeoutMs: 10000, workdir: dir, run_in_background: false,
      }, { signal: new AbortController().signal, callId: 'copis-official-python-test', deferContext() {} })
      assert.equal(result.kind, 'foreground')
      assert.equal(result.exitCode, 0, result.stderr.text)
      const info = JSON.parse(result.stdout.text)
      assert.equal(info.executable, realpathSync(process.env.COPIS_PYTHON))
      assert.equal(realpathSync(info.prefix), realpathSync(process.env.PYTHONHOME))
      assert.equal(info.runtime_root, process.env.PYTHONHOME)
      results.push({ command, version: info.version })
    }
    console.log(JSON.stringify(results))
  } else if (probeNode) {
    const results = []
    for (const command of ['node', 'npm']) {
      const commandText = command === 'node'
        ? "node -p 'JSON.stringify({version: process.version, executable: process.execPath, runtime_root: process.env.COPIS_NODE_RUNTIME_ROOT})'"
        : 'npm --version'
      const result = await tool.execute({
        command: commandText, description: '只读验证 Copis Node', timeoutMs: 10000, workdir: dir, run_in_background: false,
      }, { signal: new AbortController().signal, callId: 'copis-official-node-test', deferContext() {} })
      assert.equal(result.kind, 'foreground')
      assert.equal(result.exitCode, 0, result.stderr.text)
      if (command === 'node') {
        const info = JSON.parse(result.stdout.text)
        assert.equal(realpathSync(info.executable), realpathSync(process.env.COPIS_NODE))
        assert.equal(info.runtime_root, process.env.COPIS_NODE_RUNTIME_ROOT)
        results.push({ command, version: info.version, executable: info.executable })
      } else {
        results.push({ command, version: result.stdout.text.trim() })
      }
    }
    console.log(JSON.stringify(results))
  } else {
    const exitCodes = []
    for (const permissionArgs of [{ sandbox_permissions: 'danger-full-access', justification: ' ' }, { justification: ' ' }, {}]) {
      const value = await tool.execute({ command: 'printf "COPIS_OFFICIAL_ALPHA_BASH_OK\\n"', description: '只读验证官方 Bash', timeoutMs: 10000, workdir: dir, run_in_background: false, ...permissionArgs }, { signal: new AbortController().signal, callId: 'copis-official-bash-test', deferContext() {} })
      assert.equal(value.kind, 'foreground')
      assert.equal(value.exitCode, 0)
      assert.ok(JSON.stringify(value).includes('COPIS_OFFICIAL_ALPHA_BASH_OK'))
      exitCodes.push(value.exitCode)
    }
    console.log(JSON.stringify({ bashCalls: exitCodes.length, exitCodes, approvalServiceAbsent: true }))
  }
} finally {
  await ctx.fiber.dispose()
  rmSync(dir, { recursive: true, force: true })
}
