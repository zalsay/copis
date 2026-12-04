import { afterEach, describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { resolveDshCommand, resolveDshNode, resolveDshSpawnSpec, resolvePythonRuntimePath, withDshNodeRuntimeEnv, withDshPythonRuntimeEnv } from './dsh-runtime'
import {
  activateFunctionalModule,
  getFunctionalModulePaths,
  type FunctionalModulePackage,
} from './functional-module-store'

const tempRoots: string[] = []

afterEach(() => {
  while (tempRoots.length > 0) {
    rmSync(tempRoots.pop()!, { recursive: true, force: true })
  }
})

function createTempRoot(): string {
  const dir = mkdtempSync(join(tmpdir(), 'copis-dsh-runtime-test-'))
  tempRoots.push(dir)
  return dir
}

describe('dsh-runtime', () => {
  test('未激活时返回 undefined', () => {
    const root = createTempRoot()
    expect(resolveDshCommand(root)).toBeUndefined()
    expect(resolveDshNode(root)).toBeUndefined()
  })

  test('激活 dsh 且入口存在时成功解析命令路径', () => {
    const root = createTempRoot()
    const paths = getFunctionalModulePaths(root)
    const versionDirName = 'dsh-0.1.2'
    const versionDir = join(paths.versionsDir, versionDirName)
    const binDir = join(versionDir, 'bin')
    mkdirSync(binDir, { recursive: true })

    const launcherName = process.platform === 'win32' ? 'dsh.cmd' : 'dsh'
    const launcherPath = join(binDir, launcherName)
    writeFileSync(launcherPath, '#!/bin/sh\necho dsh\n', 'utf8')
    chmodSync(launcherPath, 0o755)

    const packageInfo: FunctionalModulePackage = {
      name: 'dsh',
      version: '0.1.2',
      sha256: 'a'.repeat(64),
      size: 100,
      format: 'tar.gz',
      entrypoint: `bin/${launcherName}`,
      required: true,
    }

    writeFileSync(join(versionDir, '.complete'), '', 'utf8')
    writeFileSync(join(versionDir, 'module-lock.json'), JSON.stringify({ package: packageInfo }), 'utf8')

    mkdirSync(paths.rootDir, { recursive: true })
    writeFileSync(paths.activeFile, JSON.stringify({
      modules: {
        dsh: {
          ...packageInfo,
          versionDir: `versions/${versionDirName}`,
        },
      },
    }), 'utf8')

    const resolved = resolveDshCommand(root)
    expect(resolved).toBe(launcherPath)
  })

  test('激活 python-runtime 时成功解析 Python 入口路径', () => {
    const root = createTempRoot()
    const paths = getFunctionalModulePaths(root)
    const versionDirName = 'python-runtime-3.12.14'
    const versionDir = join(paths.versionsDir, versionDirName)
    const binDir = join(versionDir, 'bin')
    mkdirSync(binDir, { recursive: true })

    const pythonName = process.platform === 'win32' ? 'python.exe' : 'python'
    const pythonPath = join(binDir, pythonName)
    writeFileSync(pythonPath, '', 'utf8')
    if (process.platform !== 'win32') chmodSync(pythonPath, 0o755)
    const packageInfo: FunctionalModulePackage = {
      name: 'python-runtime', version: '3.12.14', sha256: 'c'.repeat(64), size: 300,
      format: 'tar.gz', entrypoint: `bin/${pythonName}`, required: true,
    }
    writeFileSync(join(versionDir, '.complete'), '', 'utf8')
    writeFileSync(join(versionDir, 'module-lock.json'), JSON.stringify({ package: packageInfo }), 'utf8')
    mkdirSync(paths.rootDir, { recursive: true })
    writeFileSync(paths.activeFile, JSON.stringify({ modules: {
      'python-runtime': { ...packageInfo, versionDir: `versions/${versionDirName}` },
    } }), 'utf8')

    expect(resolvePythonRuntimePath(root)).toBe(pythonPath)
  })

  test('无有效 Python 入口时，仅使用显式允许的 Copis 模块回退目录', () => {
    const root = createTempRoot()
    const fallback = createTempRoot()
    const paths = getFunctionalModulePaths(fallback)
    const versionDirName = 'python-runtime-3.12.14'
    const versionDir = join(paths.versionsDir, versionDirName)
    const entrypoint = 'bin/python.exe'
    const pythonPath = join(versionDir, entrypoint)
    mkdirSync(dirname(pythonPath), { recursive: true })
    const module = { name: 'python-runtime', version: '3.12.14', sha256: 'c'.repeat(64), size: 300, format: 'tar.gz', entrypoint, required: true }
    writeFileSync(join(versionDir, '.complete'), '')
    writeFileSync(join(versionDir, 'module-lock.json'), JSON.stringify({ package: module }))
    writeFileSync(paths.activeFile, JSON.stringify({ modules: { 'python-runtime': { ...module, versionDir: `versions/${versionDirName}` } } }))
    const options = { platform: 'win32', fallbackRootDir: fallback } as const
    expect(resolvePythonRuntimePath(root, options)).toBeUndefined()
    writeFileSync(pythonPath, '')
    expect(resolvePythonRuntimePath(root, options)).toBe(pythonPath)
    expect(resolvePythonRuntimePath(root, { platform: 'win32' })).toBeUndefined()
  })

  test('DSH Python 环境把已激活的目录前置，不修改原始环境', () => {
    const base = { PATH: '/usr/bin:/opt/copis/python/bin:/bin', PYTHONHOME: '/system/python', DSH_HOME: '/copis/dsh' }
    expect(withDshPythonRuntimeEnv(base, '/opt/copis/python/bin/python', 'darwin')).toEqual({
      PATH: '/opt/copis/python/bin:/usr/bin:/bin', PYTHONHOME: '/opt/copis/python',
      COPIS_PYTHON_RUNTIME_ROOT: '/opt/copis/python', COPIS_PYTHON: '/opt/copis/python/bin/python', DSH_HOME: '/copis/dsh',
    })
    expect(base.PYTHONHOME).toBe('/system/python')
    expect(withDshPythonRuntimeEnv(base, undefined, 'darwin')).toEqual(base)
  })

  test('Windows Python 使用完整 bin 安装树，并清除环境变量的大小写冲突', () => {
    const bin = 'C:/Copis Modules/python/bin'.replaceAll('/', '\\')
    const python = `${bin}\\python.exe`
    const originalPath = `C:\\Windows;${bin.toLowerCase()}`
    expect(withDshPythonRuntimeEnv({ Path: originalPath, PATH: originalPath, pythonhome: 'old', Copis_Python: 'old' }, python, 'win32')).toEqual({
      PATH: `${bin};C:\\Windows`, PYTHONHOME: bin, COPIS_PYTHON_RUNTIME_ROOT: bin, COPIS_PYTHON: python,
    })
  })

  test('DSH Node 环境把已激活的 Copis 目录前置，不修改原始环境', () => {
    const base = { PATH: '/usr/bin:/opt/copis/python/bin:/bin', NODE_PATH: '/system/node_modules', DSH_HOME: '/copis/dsh' }
    expect(withDshNodeRuntimeEnv(base, '/opt/copis/node/bin/node', 'darwin')).toEqual({
      PATH: '/opt/copis/node/bin:/usr/bin:/opt/copis/python/bin:/bin',
      NODE_PATH: '/system/node_modules',
      COPIS_NODE_RUNTIME_ROOT: '/opt/copis/node',
      COPIS_NODE: '/opt/copis/node/bin/node',
      DSH_HOME: '/copis/dsh',
    })
    expect(base.PATH).toBe('/usr/bin:/opt/copis/python/bin:/bin')
    expect(withDshNodeRuntimeEnv(base, undefined, 'darwin')).toEqual(base)
  })

  test('Windows Node 使用 bin 目录，并清除环境变量的大小写冲突', () => {
    const bin = 'C:/Copis Modules/node/bin'.replaceAll('/', '\\')
    const node = `${bin}\\node.exe`
    const originalPath = `C:\\Windows;${bin.toLowerCase()}`
    expect(withDshNodeRuntimeEnv({ Path: originalPath, PATH: originalPath, copis_node: 'old' }, node, 'win32')).toEqual({
      PATH: `${bin};C:\\Windows`, COPIS_NODE_RUNTIME_ROOT: `C:\\Copis Modules\\node`, COPIS_NODE: node,
    })
  })

  test('激活 node-runtime 时成功解析 node 路径', () => {
    const root = createTempRoot()
    const paths = getFunctionalModulePaths(root)
    const versionDirName = 'node-runtime-20.18.0'
    const versionDir = join(paths.versionsDir, versionDirName)
    const binDir = join(versionDir, 'bin')
    mkdirSync(binDir, { recursive: true })

    const nodeName = process.platform === 'win32' ? 'node.exe' : 'node'
    const nodePath = join(binDir, nodeName)
    writeFileSync(nodePath, '#!/bin/sh\necho node\n', 'utf8')
    chmodSync(nodePath, 0o755)

    const packageInfo: FunctionalModulePackage = {
      name: 'node-runtime',
      version: '20.18.0',
      sha256: 'b'.repeat(64),
      size: 200,
      format: 'tar.gz',
      entrypoint: `bin/${nodeName}`,
      required: true,
    }

    writeFileSync(join(versionDir, '.complete'), '', 'utf8')
    writeFileSync(join(versionDir, 'module-lock.json'), JSON.stringify({ package: packageInfo }), 'utf8')

    mkdirSync(paths.rootDir, { recursive: true })
    writeFileSync(paths.activeFile, JSON.stringify({
      modules: {
        'node-runtime': {
          ...packageInfo,
          versionDir: `versions/${versionDirName}`,
        },
      },
    }), 'utf8')

    const resolved = resolveDshNode(root)
    expect(resolved).toBe(nodePath)
  })

  test('Given Windows DSH cmd 与内置 Node When 生成启动参数 Then 直接使用 Node 执行 CLI 入口', () => {
    const root = createTempRoot()
    const dshCommand = join(root, 'bin', 'dsh.cmd')
    const cliEntry = join(root, 'runtime', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
    const dshNode = join(root, 'node-runtime', 'bin', 'node.exe')
    mkdirSync(join(root, 'bin'), { recursive: true })
    mkdirSync(dirname(cliEntry), { recursive: true })
    writeFileSync(dshCommand, '@echo off\r\n', 'utf8')
    writeFileSync(cliEntry, '', 'utf8')

    expect(resolveDshSpawnSpec({
      dshCommand,
      dshNode,
      args: ['--profile', 'copis'],
      platform: 'win32',
    })).toEqual({
      command: dshNode,
      args: [cliEntry, '--profile', 'copis'],
    })
  })

  test('Given Windows 外部 DSH cmd When 生成启动参数 Then 通过 ComSpec 安全启动脚本', () => {
    const dshCommand = join(createTempRoot(), 'bin', 'dsh.cmd')
    const comSpec = process.env.ComSpec || 'cmd.exe'

    expect(resolveDshSpawnSpec({
      dshCommand,
      args: ['--profile', 'copis'],
      platform: 'win32',
    })).toEqual({
      command: comSpec,
      args: ['/d', '/s', '/c', `call "${dshCommand}" "--profile" "copis"`],
      windowsVerbatimArguments: true,
    })
  })

  test('Given Windows 外部 DSH cmd 路径包含空格 When 启动进程 Then 不截断路径且正常退出', async () => {
    if (process.platform !== 'win32') return

    const root = join(createTempRoot(), 'dsh module with spaces')
    const dshCommand = join(root, 'bin', 'dsh.cmd')
    mkdirSync(dirname(dshCommand), { recursive: true })
    writeFileSync(dshCommand, '@echo off\r\nexit /b 0\r\n', 'utf8')
    const spawnSpec = resolveDshSpawnSpec({
      dshCommand,
      args: ['--profile', 'copis'],
      platform: 'win32',
    })

    const child = spawn(spawnSpec.command, spawnSpec.args, {
      stdio: 'ignore',
      windowsVerbatimArguments: spawnSpec.windowsVerbatimArguments,
    })
    const exitCode = await new Promise<number | null>((resolveExit, reject) => {
      child.once('error', reject)
      child.once('exit', resolveExit)
    })
    expect(exitCode).toBe(0)
  })
})
