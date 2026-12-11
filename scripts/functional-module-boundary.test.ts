import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const repoRoot = join(import.meta.dir, '..')
const rootPackage = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>
  devDependencies?: Record<string, string>
}
const electronPackage = JSON.parse(
  readFileSync(join(repoRoot, 'apps/electron/package.json'), 'utf8'),
) as {
  scripts?: Record<string, string>
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}
const electronBuilder = readFileSync(
  join(repoRoot, 'apps/electron/electron-builder.yml'),
  'utf8',
)
const buildScript = readFileSync(join(repoRoot, 'build.ps1'), 'utf8')
const buildShellScript = readFileSync(join(repoRoot, 'build.sh'), 'utf8')
const deployScript = readFileSync(join(repoRoot, 'deploy.ps1'), 'utf8')
const deployShellScript = readFileSync(join(repoRoot, 'deploy.sh'), 'utf8')
const startDevScript = readFileSync(join(repoRoot, 'start-dev.sh'), 'utf8')
const buildManifestScript = readFileSync(join(repoRoot, 'scripts/build-functional-module-manifest.ts'), 'utf8')
const prepareAlipayBotScript = readFileSync(join(repoRoot, 'scripts/prepare-alipay-bot-module.ts'), 'utf8')
const prepareAgentlyCliScript = readFileSync(join(repoRoot, 'scripts/prepare-agently-cli-module.ts'), 'utf8')

describe('功能模块发布边界', () => {
  test('移除旧聊天室后 COS SDK 仅保留在仓库发布工具中', () => {
    expect(electronPackage.dependencies?.['cos-nodejs-sdk-v5']).toBeUndefined()
    expect(electronPackage.devDependencies?.['cos-nodejs-sdk-v5']).toBeUndefined()
    expect(electronPackage.scripts?.['publish:functional-modules']).toBeUndefined()
    expect(rootPackage.devDependencies?.['cos-nodejs-sdk-v5']).toBe('3.0.0')
    expect(rootPackage.scripts?.['publish:functional-modules']).toBeDefined()
    expect(existsSync(join(repoRoot, 'apps/electron/scripts/publish-functional-modules.ts'))).toBe(false)
    expect(existsSync(join(repoRoot, 'scripts/publish-functional-modules.ts'))).toBe(true)
    expect(electronBuilder).not.toContain('!node_modules/cos-nodejs-sdk-v5/**')
    expect(electronBuilder).toContain('node_modules/**/*')
    expect(electronBuilder).not.toMatch(/COS_SECRET_(?:ID|KEY)/)
  })

  test('默认构建不编译 Rust 或执行 COS 发布', () => {
    expect(electronPackage.scripts?.build).not.toContain('build:http-api-server')
    expect(buildScript).not.toContain('build:http-api-server')
    expect(buildScript).not.toContain('publish:functional-modules')
    expect(buildScript).toContain('publish:windows-installer')
    expect(buildShellScript).toContain('bun run dist:mac')
    expect(buildShellScript).not.toContain('build:http-api-server')
    expect(buildShellScript).not.toContain('publish:functional-modules')
    expect(deployScript).toContain('build:http-api-server')
    expect(deployScript).toContain('publish:functional-modules')
    expect(deployShellScript).toContain('build:http-api-server')
    expect(deployShellScript).toContain('publish:functional-modules')
    expect(deployShellScript).toContain('--build-app')
  })

  test('部署入口在读取发布配置前加载根目录 .env', () => {
    expect(deployShellScript).toContain('load_dotenv "$ROOT_DIR/.env"')
    expect(deployShellScript).toContain('if [[ -n "${!key+x}" ]]')
    expect(deployShellScript).toContain('PUBLIC_BASE_URL="${COS_PUBLIC_BASE_URL:-}"')
    expect(deployScript).toContain('Import-DotEnvFile')
    expect(deployScript).toContain("Join-Path $rootDir '.env'")
  })

  test('PowerShell 部署入口先解析 Bun 再读取 Electron 平台版本', () => {
    expect(deployScript.indexOf('$bunPath = Resolve-BunPath')).toBeLessThan(
      deployScript.indexOf('$appVersion = (& $bunPath'),
    )
  })

  test('Rust-only 部署入口不要求本地 OfficeCLI', () => {
    expect(buildManifestScript).toContain('--rust')
    expect(deployShellScript).toContain('--rust')
    expect(deployScript).toContain('[switch]$RustOnly')
    expect(deployScript).toContain("'--rust'")
  })

  test('--rust 默认跳过依赖安装，并支持 --install 显式指定', () => {
    expect(deployShellScript).toContain('--install')
    expect(deployShellScript).toContain('SKIP_INSTALL=""')
    expect(deployShellScript).toMatch(/if \[\[ -z "\$SKIP_INSTALL" \]\]; then[\s\S]*if \[\[ "\$RUST_ONLY" == '1' \]\]; then[\s\S]*SKIP_INSTALL=1/)
  })

  test('部署完成日志从最终 manifest 读取实际发布的模块版本', () => {
    expect(deployShellScript).toContain('MANIFEST_OUTPUT="$APP_DIR/dist/functional-modules/manifest.json"')
    expect(deployShellScript).toContain('--manifest-output "$MANIFEST_OUTPUT"')
    expect(deployShellScript).toContain('PUBLISHED_MODULE_VERSIONS=')
    expect(deployShellScript).toContain('功能模块发布完成：$PLATFORM/$ARCH $PUBLISHED_MODULE_VERSIONS')
    expect(deployScript).toContain("@('--manifest-output', $manifestPath)")
    expect(deployScript).toContain('实际模块版本：')
  })

  test('Windows 发布后的 manifest 按 UTF-8 解析', () => {
    expect(deployScript).toContain(
      '$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json',
    )
  })

  test('OfficeCLI-only 部署入口不要求本地 Rust API', () => {
    expect(buildManifestScript).toContain('--officecli')
    expect(deployShellScript).toContain('--officecli')
    expect(deployScript).toContain('[switch]$OfficeCliOnly')
    expect(deployScript).toContain("'--officecli'")
  })

  test('Shell 默认部署会准备官方支付宝智能体 CLI，并只允许当前平台本机构建', () => {
    expect(rootPackage.scripts?.['prepare:alipay-bot-module']).toBeDefined()
    expect(deployShellScript).toContain('--alipay-bot')
    expect(deployShellScript).toContain('prepare:alipay-bot-module')
    expect(deployShellScript).toContain('--alipay-bot-archive')
    expect(deployShellScript).toContain('支付宝智能体 CLI 必须在目标平台和架构准备')
    expect(deployShellScript).toContain('read_alipay_bot_version')
    expect(deployShellScript).toContain('COPIS_REFRESH_ALIPAY_BOT_CLI')
    expect(buildManifestScript).toContain('--alipay-bot')
    expect(deployScript).toContain('[switch]$AlipayBotOnly')
    expect(deployScript).toContain("'--alipay-bot'")
  })

  test('部署入口支持准备和单独发布 Agent QQ 邮箱 CLI', () => {
    expect(rootPackage.scripts?.['prepare:agently-cli-module']).toBeDefined()
    expect(deployShellScript).toContain('--agently-cli')
    expect(deployShellScript).toContain('prepare:agently-cli-module')
    expect(deployShellScript).toContain('--agently-cli-archive')
    expect(deployShellScript).toContain('Agent QQ 邮箱 CLI 必须在目标平台和架构准备')
    expect(deployShellScript).toContain('read_agently_cli_version')
    expect(buildManifestScript).toContain('--agently-cli')
    expect(deployScript).toContain('[switch]$AgentlyCliOnly')
    expect(deployScript).toContain("'--agently-cli'")
    expect(prepareAgentlyCliScript).toContain("AGENTLY_CLI_PACKAGE = '@tencent-qqmail/agently-cli'")
    expect(prepareAgentlyCliScript).toContain('verifyOfficialPackage')
    expect(prepareAgentlyCliScript).toContain('COPIS_AGENTLY_CLI_NODE')
  })

  test('start-dev 会准备隔离的支付宝智能体 CLI 并传入开发 Rust API', () => {
    expect(startDevScript).toContain('prepare:alipay-bot-module')
    expect(startDevScript).toContain('COPIS_DEV_ALIPAY_BOT_DIR')
    expect(startDevScript).toContain('COPIS_ALIPAY_BOT_CLI')
    expect(startDevScript).toContain('COPIS_ALIPAY_BOT_NODE')
  })

  test('官方支付宝安装器有超时和有限重试，避免部署流程无限阻塞', () => {
    expect(prepareAlipayBotScript).toContain('OFFICIAL_INSTALLER_ATTEMPTS = 3')
    expect(prepareAlipayBotScript).toContain('DEFAULT_OFFICIAL_INSTALLER_TIMEOUT_MS = 180_000')
    expect(prepareAlipayBotScript).toContain('COPIS_ALIPAY_BOT_INSTALL_TIMEOUT_MS')
    expect(prepareAlipayBotScript).toContain('官方安装器第 ${attempt} 次失败，正在重试')
    expect(prepareAlipayBotScript).toContain("'.openclaw-autoclaw', 'alipay-bot-cli', 'runtime'")
  })

  test('Shell 部署入口允许单独指定 Node.js runtime 模块版本', () => {
    expect(deployShellScript).toMatch(
      /--node-runtime-version\)\s+require_value "\$1" "\$\{2:-\}"\s+NODE_RUNTIME_VERSION="\$2"/s,
    )
  })

  test('Shell 默认部署会准备官方 OfficeCLI 并自动解析 Node.js 24 构建源', () => {
    expect(rootPackage.scripts?.['prepare:officecli-module']).toBeDefined()
    expect(deployShellScript).toContain('prepare:officecli-module')
    expect(deployShellScript).toContain('--officecli-version "$OFFICECLI_VERSION"')
    expect(deployShellScript).toContain('--public-manifest-url "$OFFICECLI_PUBLIC_MANIFEST_URL"')
    expect(deployShellScript).toContain('resolve_node_runtime_source')
    expect(deployShellScript).toContain('v24.*')
    expect(deployShellScript).toContain('--source "$NODE_RUNTIME_SOURCE"')
  })

  test('PowerShell 部署支持单独准备和发布 Python 3.12 runtime', () => {
    expect(rootPackage.scripts?.['prepare:python-runtime-module']).toBeDefined()
    expect(deployScript).toContain('[switch]$PythonRuntimeOnly')
    expect(deployScript).toContain('[string]$PythonRuntimeArchive')
    expect(deployScript).toContain('[string]$PythonRuntimeVersion')
    expect(deployScript).toContain('prepare:python-runtime-module')
    expect(deployScript).toContain('--python-runtime-archive')
    expect(deployScript).toContain('--python-runtime-version')
    expect(deployScript).toContain("$releaseArguments += '--python-runtime'")
  })

  test('部署入口支持准备和单独发布 DeepSeek Harness (dsh)', () => {
    const prepareDshScript = readFileSync(join(repoRoot, 'scripts/prepare-dsh-module.ts'), 'utf8')
    expect(rootPackage.scripts?.['prepare:dsh-module']).toBeDefined()
    expect(deployShellScript).toContain('--dsh')
    expect(deployShellScript).toContain('prepare:dsh-module')
    expect(deployShellScript).toContain('--dsh-archive')
    expect(deployShellScript).toContain('DeepSeek Harness (dsh) 必须在目标平台和架构准备')
    expect(deployShellScript).toContain('read_dsh_version')
    expect(buildManifestScript).toContain('--dsh')
    expect(deployScript).toContain('[switch]$DshOnly')
    expect(deployScript).toContain("'--dsh'")
    expect(prepareDshScript).toContain("DSH_PACKAGE = '@deepseek-ai/dsh'")
    expect(prepareDshScript).toContain('verifyOfficialPackage')
    expect(prepareDshScript).toContain('COPIS_DSH_NODE')
  })

  test('部署入口按目标平台准备助理归档并单独发布 bot-runtime', () => {
    expect(deployShellScript).toContain('--bot)')
    expect(deployShellScript).toContain('run prepare:bot-runtime-module -- --platform "$PLATFORM" --arch "$ARCH"')
    expect(deployShellScript).toContain('RELEASE_ARGS+=(--bot-runtime)')
    expect(deployScript).toContain('[switch]$BotOnly')
    expect(deployScript).toContain("'--bot' { $BotOnly = $true }")
    expect(deployScript).toContain("'prepare:bot-runtime-module', '--', '--platform', $Platform, '--arch', $Arch")
    expect(deployScript).toContain("$releaseArguments += '--bot-runtime'")
  })

  test('部署入口支持准备和单独发布专业模式核心组件 (codex-cli)', () => {
    const prepareCodexCliScript = readFileSync(join(repoRoot, 'scripts/prepare-codex-cli-module.ts'), 'utf8')
    expect(rootPackage.scripts?.['prepare:codex-cli-module']).toBeDefined()
    expect(deployShellScript).toContain('--codex-cli')
    expect(deployShellScript).toContain('prepare:codex-cli-module')
    expect(deployShellScript).toContain('--codex-cli-archive')
    expect(deployShellScript).toContain('--codex-cli-binary')
    expect(deployShellScript).toContain('CODEX_CLI_ONLY="${COPIS_CODEX_CLI_ONLY:-0}"')
    expect(deployShellScript).toContain('CODEX_CLI_ARCHIVE="${COPIS_CODEX_CLI_ARCHIVE:-}"')
    expect(deployShellScript).toContain('专业模式核心组件 (codex-cli) 功能模块准备失败')
    expect(buildManifestScript).toContain('--codex-cli')
    expect(deployScript).toContain('[switch]$CodexCliOnly')
    expect(deployScript).toContain("'--codex-cli'")
    expect(prepareCodexCliScript).toContain('resolveSourceCodexBinary')
    expect(prepareCodexCliScript).toContain('CODEX_CLI_VERSION')
  })
})

test('桌面安装包不携带 DSH 归档，正式启动先准备独立 DSH，再启动 Rust 服务', () => {
  expect(electronBuilder).not.toMatch(/(?:from:|to:)\s*(?:resources\/dsh(?:\/|\s)|bundled-dsh)/)
  expect(electronBuilder).not.toContain('bundle-dsh-after-pack')
  const main = readFileSync(join(repoRoot,'apps/electron/src/main/index.ts'),'utf8')
  const startup = main.slice(main.indexOf('async function bootstrap()'))
  expect(startup.indexOf('await ensureDshStartupRuntime(')).toBeGreaterThan(0)
  expect(startup.indexOf('await ensureDshStartupRuntime(')).toBeLessThan(startup.indexOf('await ensureRustHttpApiServerReady()'))
})
