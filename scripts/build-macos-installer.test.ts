import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'bun:test'

const buildScript = readFileSync(join(import.meta.dir, '..', 'build.sh'), 'utf8')
const rootPackage = JSON.parse(
  readFileSync(join(import.meta.dir, '..', 'package.json'), 'utf8'),
) as {
  scripts?: Record<string, string>
}

describe('macOS 构建脚本固定安装程序发布', () => {
  test('Given 正常构建 DMG When 打包应用 Then 助理仅打包窗口桥接', () => {
    const electronDir = join(import.meta.dir, '..', 'apps', 'electron')
    const appPackage = JSON.parse(readFileSync(join(electronDir, 'package.json'), 'utf8'))
    const builderConfig = readFileSync(join(electronDir, 'electron-builder.yml'), 'utf8')

    expect(appPackage.scripts['dist:mac']).toStartWith('bun run build && ')
    expect(appPackage.scripts.build.split(' && ')).not.toContain('bun run build:bot-mode')
    expect(builderConfig).not.toContain('  - from: dist/bot-runtime')
    expect(builderConfig).toContain('  - from: bot-mode/preload.cjs\n    to: bot-mode/preload.cjs')
  })

  test('macOS DMG 通过共享分发入口构建，并按目标架构定位应用', () => {
    expect(buildScript).toContain('bun run dist:mac --"$MAC_ARCH" --config.mac.target=dmg')
    expect(buildScript).toContain('APP_BUNDLE="$APP_DIR/out/mac/Copis.app"')
    expect(buildScript).toContain('APP_BUNDLE="$APP_DIR/out/mac-arm64/Copis.app"')
  })

  test('构建后复制为固定文件名，再调用 COS 安装包发布脚本', () => {
    expect(buildScript).toContain('cp -f "$VERSIONED_DMG" "$FIXED_DMG"')
    expect(buildScript).toContain('Copis-$MAC_ARCH.dmg')
    expect(buildScript).toContain('publish:macos-installer')
    expect(buildScript).toContain('publish:client-update')
    expect(buildScript).toContain('--platform darwin')
    expect(buildScript).toContain('--arch "$MAC_ARCH"')
    expect(buildScript).toContain('--skip-cos-upload')
    expect(rootPackage.scripts?.['publish:macos-installer']).toBeDefined()
  })

  test('当前版本带架构后缀不存在时回退到 electron-builder 默认命名', () => {
    const architecturePath = 'VERSIONED_DMG="$APP_DIR/out/Copis-$APP_VERSION-$MAC_ARCH.dmg"'
    const architectureCheck = 'if [[ ! -f "$VERSIONED_DMG" ]]'
    const defaultPath = 'VERSIONED_DMG="$APP_DIR/out/Copis-$APP_VERSION.dmg"'
    const firstCheck = buildScript.indexOf(architectureCheck)
    const secondCheck = buildScript.indexOf(architectureCheck, firstCheck + architectureCheck.length)

    expect(buildScript).toContain(architecturePath)
    expect(buildScript).toContain(defaultPath)
    expect(buildScript.indexOf(architecturePath)).toBeLessThan(buildScript.indexOf(defaultPath))
    expect(firstCheck).toBeGreaterThan(buildScript.indexOf(architecturePath))
    expect(secondCheck).toBeGreaterThan(buildScript.indexOf(defaultPath))
    expect(secondCheck).toBeGreaterThan(firstCheck)
    expect(secondCheck).toBeLessThan(buildScript.indexOf('cp -f "$VERSIONED_DMG" "$FIXED_DMG"'))
  })

  test('没有当前版本安装包时仍然终止构建，避免继续发布旧产物', () => {
    const defaultPath = 'VERSIONED_DMG="$APP_DIR/out/Copis-$APP_VERSION.dmg"'
    const defaultCheck = 'if [[ ! -f "$VERSIONED_DMG" ]]'
    const missingMessage = '未找到当前版本安装包，已检查带架构和默认命名'
    const secondCheck = buildScript.indexOf(defaultCheck, buildScript.indexOf(defaultCheck) + defaultCheck.length)
    const failureExit = buildScript.indexOf('exit 1', secondCheck)
    const copyCommand = buildScript.indexOf('cp -f "$VERSIONED_DMG" "$FIXED_DMG"')

    expect(buildScript).toContain(defaultPath)
    expect(buildScript).toContain(missingMessage)
    expect(secondCheck).toBeGreaterThan(0)
    expect(failureExit).toBeGreaterThan(secondCheck)
    expect(copyCommand).toBeGreaterThan(failureExit)
  })

  test('固定安装包上传配置在检查前加载根目录 .env', () => {
    const loadCall = buildScript.indexOf('load_dotenv "$ROOT_DIR/.env"')
    const configCheck = buildScript.indexOf('if [[ -z "${COS_PUBLIC_BASE_URL:-}" || -z "${COS_BUCKET_URL:-}" ]]')

    expect(loadCall).toBeGreaterThanOrEqual(0)
    expect(configCheck).toBeGreaterThan(loadCall)
  })

  test('固定文件名不包含版本号', () => {
    const fixedLine = buildScript.split('\n').find((line) => line.includes('FIXED_DMG='))

    expect(fixedLine).toContain('Copis-$MAC_ARCH.dmg')
    expect(fixedLine).not.toContain('$APP_VERSION')
  })

  test('帮助输出列出所有命令行参数', () => {
    expect(buildScript).toContain('show_help()')
    expect(buildScript).toContain('--new               当当前版本已满足')
    expect(buildScript).toContain('--skip-cos-upload   只构建 DMG')
    expect(buildScript).toContain('-h, --help          显示本帮助并退出。')
  })

  test('低于 Darwin 门槛时自动对齐，--new 仅在已对齐后递增 patch', () => {
    expect(buildScript).toContain('--new)')
    expect(buildScript).toContain('bump-electron-version.ts --new')
    expect(buildScript).toContain('query-functional-module-min-version.ts')
    expect(buildScript).toContain('--platform darwin --arch "$MAC_ARCH"')
    expect(buildScript).toContain('bump-electron-version.ts --set "$PLATFORM_MIN_VERSION"')
    expect(buildScript).not.toContain('请使用 --new 对齐版本')
  })

  test('版本比较通过退出码判断，避免 stdout 污染触发 Bash operand 错误', () => {
    expect(buildScript).toContain('is_client_version_below_min()')
    expect(buildScript).toContain('process.exit(comparison < 0 ? 0 : 1)')
    expect(buildScript).toContain('if is_client_version_below_min "$APP_VERSION" "$PLATFORM_MIN_VERSION"; then')
    expect(buildScript).toContain('COMPARISON_EXIT_CODE=$?')
    expect(buildScript).not.toContain('CLIENT_VERSION_COMPARISON=')
  })

  test('安装包上传成功后再更新客户端 manifest', () => {
    expect(buildScript.indexOf('publish:macos-installer')).toBeLessThan(buildScript.indexOf('publish:client-update'))
  })
})
