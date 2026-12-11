<#
.SYNOPSIS
    Build and publish Copis functional modules.

.DESCRIPTION
    Builds Rust HTTP API, OfficeCLI, Node.js runtime, Alipay Bot CLI, and Agent QQ 邮箱 CLI modules for the target
    platform, then generates and publishes their manifest. Use -BuildApp to
    additionally build the Electron application.
#>
[CmdletBinding()]
param(
    [Parameter(Position = 0, ValueFromRemainingArguments = $true)]
    [string[]]$LegacyArguments,
    [switch]$SkipInstall,
    [switch]$Install,
    [switch]$BuildApp,
    [switch]$SkipRustBuild,
    [switch]$SkipPublish,
    [Alias('rust')]
    [switch]$RustOnly,
    [Alias('officecli')]
    [switch]$OfficeCliOnly,
    [Alias('node-runtime')]
    [switch]$NodeRuntimeOnly,
    [Alias('alipay-bot')]
    [switch]$AlipayBotOnly,
    [Alias('playwright-core')]
    [switch]$PlaywrightCoreOnly,
    [Alias('python-runtime')]
    [switch]$PythonRuntimeOnly,
    [Alias('agently-cli')]
    [switch]$AgentlyCliOnly,
    [Alias('dsh')]
    [switch]$DshOnly,
    [Alias('bot')]
    [switch]$BotOnly,
    [Alias('codex-cli')]
    [switch]$CodexCliOnly,
    [Alias('chrome-cli', 'chrome-desktop-cli')]
    [switch]$ChromeDesktopCliOnly,
    [Alias('ChromeCliArchive', 'chrome-cli-archive', 'chrome-desktop-cli-archive')]
    [string]$ChromeDesktopCliArchive,
    [Alias('ChromeCliVersion', 'chrome-cli-version', 'chrome-desktop-cli-version')]
    [string]$ChromeDesktopCliVersion,
    [ValidateSet('win32', 'darwin', 'linux')]
    [string]$Platform,
    [ValidateSet('x64', 'arm64')]
    [string]$Arch,
    [string]$Channel,
    [string]$Version,
    [string]$ClientMinVersion,
    [string]$PublicBaseUrl,
    [string]$ObjectPrefixPath,
    [string]$RustBinary,
    [string]$OfficeCliBinary,
    [string]$OfficeCliVersion,
    [string]$NodeRuntimeArchive,
    [string]$NodeRuntimeVersion,
    [string]$AlipayBotArchive,
    [string]$AlipayBotVersion,
    [string]$PlaywrightCoreArchive,
    [string]$PlaywrightCoreVersion,
    [string]$PythonRuntimeArchive,
    [string]$PythonRuntimeVersion,
    [string]$AgentlyCliArchive,
    [string]$AgentlyCliVersion,
    [string]$DshArchive,
    [string]$DshVersion,
    [string]$CodexCliArchive,
    [string]$CodexCliVersion,
    [string]$CodexCliBinary
)

$ErrorActionPreference = 'Stop'
$rootDir = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$appDir = Join-Path $rootDir 'apps\electron'

function Import-DotEnvFile {
    param([Parameter(Mandatory = $true)][string]$Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return }
    $processEnvironment = [System.Environment]::GetEnvironmentVariables('Process')
    foreach ($line in Get-Content -LiteralPath $Path -Encoding UTF8) {
        $entry = $line.Trim()
        if ([string]::IsNullOrWhiteSpace($entry) -or $entry.StartsWith('#')) { continue }
        $entry = $entry -replace '^export\s+', ''
        if ($entry -notmatch '^(?<name>[A-Za-z_][A-Za-z0-9_]*)\s*=\s*(?<value>.*)$') { continue }

        $key = $Matches['name']
        if ($processEnvironment.ContainsKey($key)) { continue }
        $value = $Matches['value'].Trim()
        if ($value.Length -ge 2) {
            $quote = $value[0]
            if (($quote -eq '"' -or $quote -eq "'") -and $value[$value.Length - 1] -eq $quote) {
                $value = $value.Substring(1, $value.Length - 2)
            }
        }
        [System.Environment]::SetEnvironmentVariable($key, $value, 'Process')
        $processEnvironment[$key] = $value
    }
}

function Set-FromEnvironment {
    param([string]$Current, [string]$Name, [string]$Fallback = '')

    if (-not [string]::IsNullOrWhiteSpace($Current)) { return $Current.Trim() }
    $environmentValue = [System.Environment]::GetEnvironmentVariable($Name, 'Process')
    if (-not [string]::IsNullOrWhiteSpace($environmentValue)) { return $environmentValue.Trim() }
    return $Fallback
}

function Get-LegacyValue {
    param([string[]]$Arguments, [int]$Index, [string]$Option)

    if ($Index + 1 -ge $Arguments.Count -or [string]::IsNullOrWhiteSpace($Arguments[$Index + 1])) {
        throw "$Option requires a value."
    }
    return $Arguments[$Index + 1]
}

# 显式别名可重复同值，但不能把另一个待发布版本或归档静默覆盖。
function Resolve-ChromeCliArgument {
    param([string]$Current, [bool]$Specified, [string]$Incoming, [string]$Option)

    if ($Specified -and $Current -cne $Incoming) { throw "Chrome 参数 $Option 的值存在冲突。" }
    return $Incoming
}

function Show-Help {
    @'
用法：deploy.ps1 [选项]

默认行为：构建当前平台功能模块、生成 manifest 并发布到 COS；应用包需要显式传入 -BuildApp。

选项：
  -SkipInstall / --skip-install       跳过 bun install --frozen-lockfile
  -Install / --install                 强制执行 bun install --frozen-lockfile（覆盖 -RustOnly / --chrome-cli 默认跳过）
  -BuildApp / --build-app              同时构建当前平台 Electron 应用包
  -SkipRustBuild / --skip-rust-build   使用已有 Rust 二进制
  -RustOnly / --rust                   只发布 Rust HTTP API；每次自动递增 rust-http-api 版本
  -OfficeCliOnly / --officecli         只发布 OfficeCLI
  -NodeRuntimeOnly / --node-runtime    只发布 Node.js runtime
  -AlipayBotOnly / --alipay-bot        只发布支付宝智能体 CLI
  -PlaywrightCoreOnly / --playwright-core 只发布 Playwright Core
  -PythonRuntimeOnly / --python-runtime 只发布 Python runtime
  -AgentlyCliOnly / --agently-cli        只发布 Agent QQ 邮箱 CLI
  -DshOnly / --dsh                     只发布 DeepSeek Harness (dsh)
  -CodexCliOnly / --codex-cli          只发布专业模式 (codex-cli)
  -BotOnly / --bot                     为当前系统和架构构建并发布助理运行时，合并到现有 COS manifest
  -SkipPublish / --skip-publish        只构建，不发布 COS
  -Platform <name> / --platform <name> 目标平台
  -Arch <name> / --arch <name>         目标架构
  -Channel <name> / --channel <name>   发布 channel
  -Version <version> / --version <version> 功能模块版本
  -PublicBaseUrl <url> / --public-base-url <url> COS 公共地址
  -AgentlyCliArchive <path> / --agently-cli-archive Agent QQ 邮箱 CLI tar.gz 归档路径
  -AgentlyCliVersion <version> / --agently-cli-version Agent QQ 邮箱 CLI 模块版本
  -DshArchive <path> / --dsh-archive   DeepSeek Harness (dsh) tar.gz 归档路径
  -DshVersion <version> / --dsh-version DeepSeek Harness (dsh) 模块版本
  -CodexCliArchive <path> / --codex-cli-archive 专业模式 codex-cli tar.gz 归档路径
  -CodexCliVersion <version> / --codex-cli-version 专业模式 codex-cli 模块版本
  -CodexCliBinary <path> / --codex-cli-binary 专业模式 codex 本地二进制路径
  --chrome-cli / -ChromeDesktopCliOnly 从源码重新构建并上传 macOS Chrome 组件，默认跳过 JS 依赖安装
  --chrome-cli-archive <path> 校验并发布已有组件归档
  --chrome-cli-version <version> 独立版本锁版本
  --chrome-desktop-cli / --chrome-desktop-cli-archive / --chrome-desktop-cli-version 保持兼容
  -h, --help                           显示帮助
'@ | Write-Host
}

Import-DotEnvFile -Path (Join-Path $rootDir '.env')

if ($env:COPIS_RUST_ONLY -eq '1') { $RustOnly = $true }
if ($env:COPIS_OFFICECLI_ONLY -eq '1') { $OfficeCliOnly = $true }
if ($env:COPIS_NODE_RUNTIME_ONLY -eq '1') { $NodeRuntimeOnly = $true }
if ($env:COPIS_ALIPAY_BOT_ONLY -eq '1') { $AlipayBotOnly = $true }
if ($env:COPIS_PLAYWRIGHT_CORE_ONLY -eq '1') { $PlaywrightCoreOnly = $true }
if ($env:COPIS_PYTHON_RUNTIME_ONLY -eq '1') { $PythonRuntimeOnly = $true }
if ($env:COPIS_AGENTLY_CLI_ONLY -eq '1') { $AgentlyCliOnly = $true }
if ($env:COPIS_DSH_ONLY -eq '1') { $DshOnly = $true }
if ($env:COPIS_CHROME_DESKTOP_CLI_ONLY -eq '1') { $ChromeDesktopCliOnly = $true }
if ($env:COPIS_CODEX_CLI_ONLY -eq '1') { $CodexCliOnly = $true }

$chromeCliArchiveExplicit = $PSBoundParameters.ContainsKey('ChromeDesktopCliArchive')
$chromeCliVersionExplicit = $PSBoundParameters.ContainsKey('ChromeDesktopCliVersion')

for ($index = 0; $index -lt $LegacyArguments.Count; $index++) {
    $argument = $LegacyArguments[$index]
    switch ($argument) {
        '-h' { Show-Help; exit 0 }
        '--help' { Show-Help; exit 0 }
        '--rust' { $RustOnly = $true }
        '--officecli' { $OfficeCliOnly = $true }
        '--node-runtime' { $NodeRuntimeOnly = $true }
        '--alipay-bot' { $AlipayBotOnly = $true }
        '--playwright-core' { $PlaywrightCoreOnly = $true }
        '--python-runtime' { $PythonRuntimeOnly = $true }
        '--agently-cli' { $AgentlyCliOnly = $true }
        '--dsh' { $DshOnly = $true }
        '--chrome-cli' { $ChromeDesktopCliOnly = $true }
        '--chrome-desktop-cli' { $ChromeDesktopCliOnly = $true }
        '--chrome-cli-archive' {
            $ChromeDesktopCliArchive = Resolve-ChromeCliArgument $ChromeDesktopCliArchive $chromeCliArchiveExplicit (Get-LegacyValue $LegacyArguments $index $argument) $argument
            $chromeCliArchiveExplicit = $true
            $index++
        }
        '--chrome-desktop-cli-archive' {
            $ChromeDesktopCliArchive = Resolve-ChromeCliArgument $ChromeDesktopCliArchive $chromeCliArchiveExplicit (Get-LegacyValue $LegacyArguments $index $argument) $argument
            $chromeCliArchiveExplicit = $true
            $index++
        }
        '--chrome-cli-version' {
            $ChromeDesktopCliVersion = Resolve-ChromeCliArgument $ChromeDesktopCliVersion $chromeCliVersionExplicit (Get-LegacyValue $LegacyArguments $index $argument) $argument
            $chromeCliVersionExplicit = $true
            $index++
        }
        '--chrome-desktop-cli-version' {
            $ChromeDesktopCliVersion = Resolve-ChromeCliArgument $ChromeDesktopCliVersion $chromeCliVersionExplicit (Get-LegacyValue $LegacyArguments $index $argument) $argument
            $chromeCliVersionExplicit = $true
            $index++
        }
        '--codex-cli' { $CodexCliOnly = $true }
        '--bot' { $BotOnly = $true }
        '--build-app' { $BuildApp = $true }
        '--skip-install' { $SkipInstall = $true }
        '--install' { $Install = $true }
        '--skip-rust-build' { $SkipRustBuild = $true }
        '--skip-publish' { $SkipPublish = $true }
        '--platform' { $Platform = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--arch' { $Arch = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--channel' { $Channel = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--version' { $Version = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--client-min-version' { $ClientMinVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--public-base-url' { $PublicBaseUrl = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--prefix' { $ObjectPrefixPath = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--rust-binary' { $RustBinary = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--officecli-binary' { $OfficeCliBinary = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--officecli-version' { $OfficeCliVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--node-runtime-archive' { $NodeRuntimeArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--node-runtime-version' { $NodeRuntimeVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--alipay-bot-archive' { $AlipayBotArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--alipay-bot-version' { $AlipayBotVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--playwright-core-archive' { $PlaywrightCoreArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--playwright-core-version' { $PlaywrightCoreVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--python-runtime-archive' { $PythonRuntimeArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--python-runtime-version' { $PythonRuntimeVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--agently-cli-archive' { $AgentlyCliArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--agently-cli-version' { $AgentlyCliVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--dsh-archive' { $DshArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--dsh-version' { $DshVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--codex-cli-archive' { $CodexCliArchive = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--codex-cli-version' { $CodexCliVersion = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        '--codex-cli-binary' { $CodexCliBinary = Get-LegacyValue $LegacyArguments $index $argument; $index++ }
        default { throw "Unsupported argument: $argument. Use PowerShell parameters such as -RustOnly." }
    }
}

$hasExplicitInstall = $PSBoundParameters.ContainsKey('Install') -or ($LegacyArguments -contains '--install')
$hasExplicitSkipInstall = $PSBoundParameters.ContainsKey('SkipInstall') -or ($LegacyArguments -contains '--skip-install')

if ($hasExplicitInstall) {
    $SkipInstall = $false
} elseif (-not $hasExplicitSkipInstall -and $RustOnly) {
    $SkipInstall = $true
} elseif (-not $hasExplicitSkipInstall -and $ChromeDesktopCliOnly) {
    $SkipInstall = $true
}

if ((@($RustOnly, $OfficeCliOnly, $NodeRuntimeOnly, $AlipayBotOnly, $PlaywrightCoreOnly, $PythonRuntimeOnly, $AgentlyCliOnly, $DshOnly, $CodexCliOnly, $ChromeDesktopCliOnly, $BotOnly) | Where-Object { $_ }).Count -gt 1) {
    throw '功能模块单独发布选项不能同时使用。'
}
if (-not (Test-Path -LiteralPath (Join-Path $rootDir 'package.json') -PathType Leaf) -or
    -not (Test-Path -LiteralPath (Join-Path $appDir 'package.json') -PathType Leaf)) {
    throw "Incomplete project package metadata: $rootDir"
}

$currentPlatform = 'win32'
$nativeArchitecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$currentArch = if ($nativeArchitecture -eq 'ARM64') { 'arm64' } else { 'x64' }
$Platform = Set-FromEnvironment $Platform 'COPIS_MODULE_PLATFORM' $currentPlatform
if ($ChromeDesktopCliOnly -and $Platform -ne 'darwin') { throw 'chrome-desktop-cli 仅支持 macOS (darwin)，Windows/Linux 不支持该单模块发布。' }
$ChromeDesktopCliArchive = Set-FromEnvironment $ChromeDesktopCliArchive 'COPIS_CHROME_DESKTOP_CLI_ARCHIVE'
$ChromeDesktopCliVersion = Set-FromEnvironment $ChromeDesktopCliVersion 'COPIS_CHROME_DESKTOP_CLI_VERSION'
$Arch = Set-FromEnvironment $Arch 'COPIS_MODULE_ARCH' $currentArch
if ($BotOnly -and ($Platform -ne $currentPlatform -or $Arch -ne $currentArch)) {
    throw '助理运行时必须在目标系统和架构构建，请在对应系统运行 deploy --bot。'
}
$Channel = Set-FromEnvironment $Channel 'COPIS_MODULE_CHANNEL' 'stable'
$Version = Set-FromEnvironment $Version 'COPIS_MODULE_VERSION'
$ClientMinVersion = Set-FromEnvironment $ClientMinVersion 'COPIS_MODULE_CLIENT_MIN_VERSION'
$publicBaseUrlFromEnvironment = $env:COS_PUBLIC_BASE_URL
$PublicBaseUrl = Set-FromEnvironment $PublicBaseUrl 'COS_PUBLIC_BASE_URL' $publicBaseUrlFromEnvironment
$ObjectPrefixPath = Set-FromEnvironment $ObjectPrefixPath 'OBJECT_PREFIX_PATH'
$RustBinary = Set-FromEnvironment $RustBinary 'COPIS_RUST_HTTP_API_BINARY'
$OfficeCliBinary = Set-FromEnvironment $OfficeCliBinary 'COPIS_OFFICECLI_BINARY'
$OfficeCliVersion = Set-FromEnvironment $OfficeCliVersion 'COPIS_OFFICECLI_VERSION'
$NodeRuntimeArchive = Set-FromEnvironment $NodeRuntimeArchive 'COPIS_NODE_RUNTIME_ARCHIVE'
$NodeRuntimeVersion = Set-FromEnvironment $NodeRuntimeVersion 'COPIS_NODE_RUNTIME_VERSION'
$AlipayBotArchive = Set-FromEnvironment $AlipayBotArchive 'COPIS_ALIPAY_BOT_ARCHIVE'
$AlipayBotVersion = Set-FromEnvironment $AlipayBotVersion 'COPIS_ALIPAY_BOT_VERSION'
$PlaywrightCoreArchive = Set-FromEnvironment $PlaywrightCoreArchive 'COPIS_PLAYWRIGHT_CORE_ARCHIVE'
$PlaywrightCoreVersion = Set-FromEnvironment $PlaywrightCoreVersion 'COPIS_PLAYWRIGHT_CORE_VERSION'
$PythonRuntimeArchive = Set-FromEnvironment $PythonRuntimeArchive 'COPIS_PYTHON_RUNTIME_ARCHIVE'
$PythonRuntimeVersion = Set-FromEnvironment $PythonRuntimeVersion 'COPIS_PYTHON_RUNTIME_VERSION'
$AgentlyCliArchive = Set-FromEnvironment $AgentlyCliArchive 'COPIS_AGENTLY_CLI_ARCHIVE'
$AgentlyCliVersion = Set-FromEnvironment $AgentlyCliVersion 'COPIS_AGENTLY_CLI_VERSION'
$DshArchive = Set-FromEnvironment $DshArchive 'COPIS_DSH_ARCHIVE'
$DshVersion = Set-FromEnvironment $DshVersion 'COPIS_DSH_VERSION'
$CodexCliArchive = Set-FromEnvironment $CodexCliArchive 'COPIS_CODEX_CLI_ARCHIVE'
$CodexCliVersion = Set-FromEnvironment $CodexCliVersion 'COPIS_CODEX_CLI_VERSION'
$CodexCliBinary = Set-FromEnvironment $CodexCliBinary 'COPIS_CODEX_CLI_BINARY'
$nodeRuntimeSource = [System.Environment]::GetEnvironmentVariable('COPIS_NODE_RUNTIME_SOURCE', 'Process')

if ($Platform -notin @('win32', 'darwin', 'linux')) { throw "Unsupported functional module platform: $Platform" }
if ($Arch -notin @('x64', 'arm64')) { throw "Unsupported functional module architecture: $Arch" }
if ([string]::IsNullOrWhiteSpace($Channel)) { throw 'Release channel cannot be empty.' }

function Resolve-BunPath {
    $command = Get-Command bun -ErrorAction SilentlyContinue
    if ($command) { return $command.Path }

    $candidates = @()
    if ($env:BUN_INSTALL) { $candidates += Join-Path $env:BUN_INSTALL 'bin\bun.exe' }
    if ($env:USERPROFILE) { $candidates += Join-Path $env:USERPROFILE '.bun\bin\bun.exe' }
    return $candidates | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}

function Invoke-BunCommand {
    param(
        [Parameter(Mandatory = $true)][string]$WorkingDirectory,
        [Parameter(Mandatory = $true)][string[]]$Arguments,
        [Parameter(Mandatory = $true)][string]$FailureMessage
    )

    Push-Location $WorkingDirectory
    try {
        & $bunPath @Arguments
        if ($LASTEXITCODE -ne 0) { throw "$FailureMessage (exit code: $LASTEXITCODE)" }
    } finally {
        Pop-Location
    }
}

function Resolve-PathFromRoot {
    param([string]$Path)

    if ([string]::IsNullOrWhiteSpace($Path)) { return $null }
    if ([System.IO.Path]::IsPathRooted($Path)) { return $Path }
    return Join-Path $rootDir $Path
}

function Resolve-FunctionalModuleManifestUrl {
    param(
        [string]$BaseUrl,
        [string]$Prefix,
        [Parameter(Mandatory = $true)][string]$Channel
    )

    if ([string]::IsNullOrWhiteSpace($BaseUrl)) { return $null }
    $normalizedPrefix = if ([string]::IsNullOrWhiteSpace($Prefix)) { 'copis/modules' } else { $Prefix.Trim('/') }
    return "$($BaseUrl.TrimEnd('/'))/$normalizedPrefix/$Channel/manifest.json"
}

function Get-NodePathFromRoot {
    param([Parameter(Mandatory = $true)][string]$Root)

    foreach ($candidate in @((Join-Path $Root 'bin\node.exe'), (Join-Path $Root 'node.exe'))) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            return (Resolve-Path -LiteralPath $candidate).Path
        }
    }
    throw "Node.js runtime source has no node.exe: $Root"
}

function Test-Node24 {
    param([string]$Path)

    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { return $false }
    try {
        $nodeVersion = (& $Path '--version' 2>$null).Trim()
    } catch {
        return $false
    }
    return $nodeVersion -match '^v?24\.'
}

function Resolve-NodeRuntimeSource {
    if (-not [string]::IsNullOrWhiteSpace($nodeRuntimeSource)) {
        $configuredRoot = Resolve-PathFromRoot $nodeRuntimeSource.Trim()
        $configuredNode = Get-NodePathFromRoot $configuredRoot
        if (-not (Test-Node24 $configuredNode)) { throw "Node.js runtime must use Node.js 24: $configuredRoot" }
        return $configuredRoot
    }

    $systemNode = try { (& node '-p' 'process.execPath' 2>$null).Trim() } catch { '' }
    if ($systemNode -and (Test-Node24 $systemNode)) { return Split-Path -Parent $systemNode }

    $candidates = @()
    if ($env:NVM_HOME) {
        $candidates += Get-ChildItem -LiteralPath $env:NVM_HOME -Directory -ErrorAction SilentlyContinue |
            Where-Object Name -like 'v24.*' | ForEach-Object FullName
    }
    if ($env:NVM_SYMLINK) { $candidates += $env:NVM_SYMLINK }
    $candidates += 'C:\Program Files\nodejs'
    foreach ($candidate in $candidates) {
        if (Test-Node24 (Join-Path $candidate 'node.exe')) { return $candidate }
    }
    throw 'Node.js 24 runtime was not found. Install Node.js 24 or set COPIS_NODE_RUNTIME_SOURCE.'
}

function Read-NodeRuntimeVersion {
    param([Parameter(Mandatory = $true)][string]$Source)

    $nodePath = Get-NodePathFromRoot $Source
    if (-not (Test-Node24 $nodePath)) { throw "Node.js runtime source is not Node.js 24: $Source" }
    return ((& $nodePath '--version').Trim() -replace '^v', '')
}

function Read-OfficeCliVersion {
    param([Parameter(Mandatory = $true)][string]$Binary)

    $output = try { (& $Binary '--version' 2>$null | Out-String).Trim() } catch { '' }
    $match = [regex]::Match($output, '\b\d+\.\d+\.\d+\b')
    if (-not $match.Success) { throw "Cannot read OfficeCLI version: $Binary" }
    return $match.Value
}

function Read-AlipayBotVersion {
    param([Parameter(Mandatory = $true)][string]$Archive)

    $runtimeMetadata = try { (& tar.exe '-xOf' $Archive './runtime/package.json' 2>$null | Out-String).Trim() } catch { '' }
    if ([string]::IsNullOrWhiteSpace($runtimeMetadata)) {
        throw "Cannot read Alipay Bot CLI archive version: $Archive"
    }

    try {
        $metadata = $runtimeMetadata | ConvertFrom-Json
    } catch {
        throw "Alipay Bot CLI archive has invalid runtime/package.json: $Archive"
    }
    if ($metadata.version -isnot [string] -or $metadata.version -notmatch '^\d+\.\d+\.\d+') {
        throw "Alipay Bot CLI runtime/package.json has no valid version: $Archive"
    }
    return [string]$metadata.version
}

function Read-AgentlyCliVersion {
    param([Parameter(Mandatory = $true)][string]$Archive)

    $runtimeMetadata = try { (& tar.exe '-xOf' $Archive './runtime/node_modules/@tencent-qqmail/agently-cli/package.json' 2>$null | Out-String).Trim() } catch { '' }
    if ([string]::IsNullOrWhiteSpace($runtimeMetadata)) {
        throw "无法读取 Agent QQ 邮箱 CLI 归档版本：$Archive"
    }
    try {
        $metadata = $runtimeMetadata | ConvertFrom-Json
    } catch {
        throw "Agent QQ 邮箱 CLI 归档 package.json 无效：$Archive"
    }
    if ($metadata.version -isnot [string] -or $metadata.version -notmatch '^\d+\.\d+\.\d+') {
        throw "Agent QQ 邮箱 CLI package.json 缺少合法版本：$Archive"
    }
    return [string]$metadata.version
}

function Read-DshVersion {
    param([Parameter(Mandatory = $true)][string]$Archive)

    $runtimeMetadata = try { (& tar.exe '-xOf' $Archive './runtime/node_modules/@deepseek-ai/dsh/package.json' 2>$null | Out-String).Trim() } catch { '' }
    if ([string]::IsNullOrWhiteSpace($runtimeMetadata)) {
        throw "无法读取 DeepSeek Harness (dsh) 归档版本：$Archive"
    }
    try {
        $metadata = $runtimeMetadata | ConvertFrom-Json
    } catch {
        throw "DeepSeek Harness (dsh) 归档 package.json 无效：$Archive"
    }
    if ($metadata.version -isnot [string] -or $metadata.version -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$') {
        throw "DeepSeek Harness (dsh) package.json 缺少合法版本：$Archive"
    }
    return [string]$metadata.version
}

$bunPath = Resolve-BunPath
if (-not $bunPath) { throw 'Bun was not found in PATH, BUN_INSTALL, or the current user profile.' }
$env:PATH = "$(Split-Path -Parent $bunPath)$([System.IO.Path]::PathSeparator)$env:PATH"
$electronPackagePath = Join-Path $appDir 'package.json'
$appVersion = (& $bunPath (Join-Path $rootDir 'scripts\bump-electron-version.ts') '--get' '--platform' $Platform '--arch' $Arch | Out-String).Trim()
if ([string]::IsNullOrWhiteSpace($appVersion)) { throw "Cannot read Electron version: $electronPackagePath" }
$releaseVersion = if ([string]::IsNullOrWhiteSpace($Version)) { $appVersion } else { $Version.Trim() }
$minimumClientVersion = if ([string]::IsNullOrWhiteSpace($ClientMinVersion)) { $releaseVersion } else { $ClientMinVersion.Trim() }
Write-Host "Using Bun: $bunPath"
Write-Host "Release version: $releaseVersion; target: $Platform/$Arch; channel: $Channel"

if (-not $SkipInstall) {
    Write-Host 'Installing dependencies from bun.lock...'
    Invoke-BunCommand $rootDir @('install', '--frozen-lockfile') 'Bun dependency installation failed'
}

if ($BotOnly) {
    Invoke-BunCommand $rootDir @('run', 'prepare:bot-runtime-module', '--', '--platform', $Platform, '--arch', $Arch) '助理运行时构建失败'
}

$rustBinaryPath = $null
if (-not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $rustFileName = if ($Platform -eq 'win32') { 'copis-http-api-server.exe' } else { 'copis-http-api-server' }
    $defaultRustBinary = Join-Path $rootDir "native\http-api-server\target\release\$rustFileName"
    if (-not $SkipRustBuild) {
        if ($Platform -ne $currentPlatform -or $Arch -ne $currentArch) {
            throw 'Rust API can only be built for the current platform and architecture. Use -SkipRustBuild with -RustBinary for cross-platform artifacts.'
        }
        Write-Host 'Building Rust HTTP API binary...'
        Invoke-BunCommand $appDir @('run', 'build:http-api-server') 'Rust HTTP API build failed'
    }

    $rustInput = if ([string]::IsNullOrWhiteSpace($RustBinary)) { $defaultRustBinary } else { $RustBinary }
    $rustBinaryPath = Resolve-PathFromRoot $rustInput
    if (-not (Test-Path -LiteralPath $rustBinaryPath -PathType Leaf)) { throw "Rust HTTP API binary was not found: $rustBinaryPath" }
    $rustBinaryPath = (Resolve-Path -LiteralPath $rustBinaryPath).Path
}

$officeCliBinaryPath = $null
$officeCliVersionValue = $null
if (-not $RustOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $officeCliBinaryPath = Resolve-PathFromRoot $OfficeCliBinary
    $officeCliFileName = if ($Platform -eq 'win32') { 'officecli.exe' } else { 'officecli' }
    if (-not $officeCliBinaryPath) { $officeCliBinaryPath = Join-Path $appDir "resources\bin\$officeCliFileName" }
    if (-not (Test-Path -LiteralPath $officeCliBinaryPath -PathType Leaf) -or $env:COPIS_REFRESH_OFFICECLI -eq '1') {
        Write-Host 'Checking the OfficeCLI functional module version from COS...'
        $prepareArguments = @('run', 'prepare:officecli-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $officeCliBinaryPath)
        if (-not [string]::IsNullOrWhiteSpace($OfficeCliVersion)) {
            $prepareArguments += @('--version', $OfficeCliVersion.Trim())
        }
        $publicManifestUrl = Resolve-FunctionalModuleManifestUrl -BaseUrl $PublicBaseUrl -Prefix $ObjectPrefixPath -Channel $Channel
        if (-not [string]::IsNullOrWhiteSpace($publicManifestUrl)) {
            $prepareArguments += @('--public-manifest-url', $publicManifestUrl)
        }
        Invoke-BunCommand $rootDir $prepareArguments 'OfficeCLI module preparation failed'
    }
    if (-not (Test-Path -LiteralPath $officeCliBinaryPath -PathType Leaf)) { throw "OfficeCLI binary was not found: $officeCliBinaryPath" }
    $officeCliBinaryPath = (Resolve-Path -LiteralPath $officeCliBinaryPath).Path
    $officeCliVersionValue = if ([string]::IsNullOrWhiteSpace($OfficeCliVersion)) { Read-OfficeCliVersion $officeCliBinaryPath } else { $OfficeCliVersion.Trim() }
}

$nodeRuntimeArchivePath = $null
$nodeRuntimeVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $nodeRuntimeArchivePath = Resolve-PathFromRoot $NodeRuntimeArchive
    if (-not $nodeRuntimeArchivePath) { $nodeRuntimeArchivePath = Join-Path $appDir "resources\node-runtime\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $nodeRuntimeArchivePath -PathType Leaf)) {
        if ($Platform -ne $currentPlatform -or $Arch -ne $currentArch) {
            throw 'Node.js runtime must be built on the target platform and architecture. Provide -NodeRuntimeArchive for cross-platform artifacts.'
        }
        $nodeSource = Resolve-NodeRuntimeSource
        Write-Host 'Packaging Node.js runtime module...'
        Invoke-BunCommand $rootDir @('run', 'build:node-runtime-module', '--', '--source', $nodeSource, '--output', $nodeRuntimeArchivePath) 'Node.js runtime module build failed'
        if ([string]::IsNullOrWhiteSpace($NodeRuntimeVersion)) { $NodeRuntimeVersion = Read-NodeRuntimeVersion $nodeSource }
    }
    if (-not (Test-Path -LiteralPath $nodeRuntimeArchivePath -PathType Leaf)) { throw "Node.js runtime archive was not found: $nodeRuntimeArchivePath" }
    $nodeRuntimeArchivePath = (Resolve-Path -LiteralPath $nodeRuntimeArchivePath).Path
    $nodeRuntimeVersionValue = if ([string]::IsNullOrWhiteSpace($NodeRuntimeVersion)) { $releaseVersion } else { $NodeRuntimeVersion.Trim() }
}

$alipayBotArchivePath = $null
$alipayBotVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $alipayBotArchivePath = Resolve-PathFromRoot $AlipayBotArchive
    if (-not $alipayBotArchivePath) { $alipayBotArchivePath = Join-Path $appDir "resources\alipay-bot\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $alipayBotArchivePath -PathType Leaf) -or $env:COPIS_REFRESH_ALIPAY_BOT_CLI -eq '1') {
        if ($Platform -ne $currentPlatform -or $Arch -ne $currentArch) {
            throw 'Alipay Bot CLI must be prepared on the target platform and architecture. Provide -AlipayBotArchive for cross-platform artifacts.'
        }
        $metadataPath = Join-Path ([System.IO.Path]::GetTempPath()) "copis-alipay-bot-$([Guid]::NewGuid().ToString('N')).json"
        try {
            Write-Host 'Preparing Alipay Bot CLI module from the official installer...'
            Invoke-BunCommand $rootDir @('run', 'prepare:alipay-bot-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $alipayBotArchivePath, '--metadata', $metadataPath) 'Alipay Bot CLI module preparation failed'
            if ([string]::IsNullOrWhiteSpace($AlipayBotVersion)) {
                $AlipayBotVersion = [string](Get-Content -LiteralPath $metadataPath -Raw -Encoding UTF8 | ConvertFrom-Json).version
            }
        } finally {
            if (Test-Path -LiteralPath $metadataPath -PathType Leaf) { Remove-Item -LiteralPath $metadataPath -Force }
        }
    }
    if (-not (Test-Path -LiteralPath $alipayBotArchivePath -PathType Leaf)) { throw "Alipay Bot CLI archive was not found: $alipayBotArchivePath" }
    $alipayBotArchivePath = (Resolve-Path -LiteralPath $alipayBotArchivePath).Path
    $alipayBotVersionValue = if ([string]::IsNullOrWhiteSpace($AlipayBotVersion)) { Read-AlipayBotVersion $alipayBotArchivePath } else { $AlipayBotVersion.Trim() }
}

$playwrightCoreArchivePath = $null
$playwrightCoreVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $playwrightCoreArchivePath = Resolve-PathFromRoot $PlaywrightCoreArchive
    if (-not $playwrightCoreArchivePath) { $playwrightCoreArchivePath = Join-Path $appDir 'resources\playwright-core\playwright-core.tar.gz' }
    if (-not (Test-Path -LiteralPath $playwrightCoreArchivePath -PathType Leaf)) {
        Write-Host 'Packaging Playwright Core module (without downloading browsers)...'
        Invoke-BunCommand $rootDir @('run', 'build:playwright-core-module', '--', '--output', $playwrightCoreArchivePath) 'Playwright Core module build failed'
    }
    if (-not (Test-Path -LiteralPath $playwrightCoreArchivePath -PathType Leaf)) { throw "Playwright Core archive was not found: $playwrightCoreArchivePath" }
    $playwrightCoreArchivePath = (Resolve-Path -LiteralPath $playwrightCoreArchivePath).Path
    $playwrightCoreVersionValue = if ([string]::IsNullOrWhiteSpace($PlaywrightCoreVersion)) { '1.62.1' } else { $PlaywrightCoreVersion.Trim() }
}

$pythonRuntimeArchivePath = $null
$pythonRuntimeVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $pythonRuntimeArchivePath = Resolve-PathFromRoot $PythonRuntimeArchive
    if (-not $pythonRuntimeArchivePath) { $pythonRuntimeArchivePath = Join-Path $appDir "resources\python-runtime\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $pythonRuntimeArchivePath -PathType Leaf)) {
        Write-Host 'Packaging Python 3.12 runtime module...'
        Invoke-BunCommand $rootDir @('run', 'prepare:python-runtime-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $pythonRuntimeArchivePath) 'Python 3.12 runtime module preparation failed'
    }
    if (-not (Test-Path -LiteralPath $pythonRuntimeArchivePath -PathType Leaf)) { throw "Python 3.12 runtime archive was not found: $pythonRuntimeArchivePath" }
    $pythonRuntimeArchivePath = (Resolve-Path -LiteralPath $pythonRuntimeArchivePath).Path
    $pythonRuntimeVersionValue = if ([string]::IsNullOrWhiteSpace($PythonRuntimeVersion)) { '3.12.14' } else { $PythonRuntimeVersion.Trim() }
}

$agentlyCliArchivePath = $null
$agentlyCliVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $agentlyCliArchivePath = Resolve-PathFromRoot $AgentlyCliArchive
    if (-not $agentlyCliArchivePath) { $agentlyCliArchivePath = Join-Path $appDir "resources\agently-cli\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $agentlyCliArchivePath -PathType Leaf) -or $env:COPIS_REFRESH_AGENTLY_CLI -eq '1') {
        if ($Platform -ne $currentPlatform -or $Arch -ne $currentArch) {
            throw 'Agent QQ Mail CLI must be prepared on the target platform and architecture. Provide -AgentlyCliArchive for cross-platform artifacts.'
        }
        $metadataPath = Join-Path ([System.IO.Path]::GetTempPath()) "copis-agently-cli-$([Guid]::NewGuid().ToString('N')).json"
        try {
            Write-Host 'Preparing official Agent QQ Mail CLI module...'
            Invoke-BunCommand $rootDir @('run', 'prepare:agently-cli-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $agentlyCliArchivePath, '--metadata', $metadataPath) 'Agent QQ Mail CLI module preparation failed'
            if ([string]::IsNullOrWhiteSpace($AgentlyCliVersion)) {
                $AgentlyCliVersion = [string](Get-Content -LiteralPath $metadataPath -Raw -Encoding UTF8 | ConvertFrom-Json).version
            }
        } finally {
            if (Test-Path -LiteralPath $metadataPath -PathType Leaf) { Remove-Item -LiteralPath $metadataPath -Force }
        }
    }
    if (-not (Test-Path -LiteralPath $agentlyCliArchivePath -PathType Leaf)) { throw "Agent QQ Mail CLI archive was not found: $agentlyCliArchivePath" }
    $agentlyCliArchivePath = (Resolve-Path -LiteralPath $agentlyCliArchivePath).Path
    $agentlyCliVersionValue = if ([string]::IsNullOrWhiteSpace($AgentlyCliVersion)) { Read-AgentlyCliVersion $agentlyCliArchivePath } else { $AgentlyCliVersion.Trim() }
}

$dshArchivePath = $null
$dshVersionValue = $null
if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) {
    $dshArchivePath = Resolve-PathFromRoot $DshArchive
    if (-not $dshArchivePath) { $dshArchivePath = Join-Path $appDir "resources\dsh\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $dshArchivePath -PathType Leaf) -or $env:COPIS_REFRESH_DSH -eq '1') {
        if ($Platform -ne $currentPlatform -or $Arch -ne $currentArch) {
            throw 'DeepSeek Harness (dsh) must be prepared on the target platform and architecture. Provide -DshArchive for cross-platform artifacts.'
        }
        $metadataPath = Join-Path ([System.IO.Path]::GetTempPath()) "copis-dsh-$([Guid]::NewGuid().ToString('N')).json"
        try {
            Write-Host 'Preparing official DeepSeek Harness (dsh) module...'
            Invoke-BunCommand $rootDir @('run', 'prepare:dsh-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $dshArchivePath, '--metadata', $metadataPath) 'DeepSeek Harness (dsh) module preparation failed'
            if ([string]::IsNullOrWhiteSpace($DshVersion)) {
                $DshVersion = [string](Get-Content -LiteralPath $metadataPath -Raw -Encoding UTF8 | ConvertFrom-Json).version
            }
        } finally {
            if (Test-Path -LiteralPath $metadataPath -PathType Leaf) { Remove-Item -LiteralPath $metadataPath -Force }
        }
    }
    if (-not (Test-Path -LiteralPath $dshArchivePath -PathType Leaf)) { throw "DeepSeek Harness (dsh) archive was not found: $dshArchivePath" }
    $dshArchivePath = (Resolve-Path -LiteralPath $dshArchivePath).Path
    $dshVersionValue = Read-DshVersion $dshArchivePath
    if (-not [string]::IsNullOrWhiteSpace($DshVersion) -and $DshVersion.Trim() -cne $dshVersionValue) {
        throw "DSH 归档版本 $dshVersionValue 与指定版本 $DshVersion 不一致：$dshArchivePath"
    }
}

$codexCliArchivePath = $null
$codexCliVersionValue = $null
if ($CodexCliOnly) {
    $codexCliArchivePath = Resolve-PathFromRoot $CodexCliArchive
    if (-not $codexCliArchivePath) { $codexCliArchivePath = Join-Path $appDir "resources\codex-cli\$Platform-$Arch.tar.gz" }
    if (-not (Test-Path -LiteralPath $codexCliArchivePath -PathType Leaf) -or $env:COPIS_REFRESH_CODEX_CLI -eq '1') {
        $metadataPath = Join-Path ([System.IO.Path]::GetTempPath()) "copis-codex-cli-$([Guid]::NewGuid().ToString('N')).json"
        $prepareArguments = @('run', 'prepare:codex-cli-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $codexCliArchivePath, '--metadata', $metadataPath)
        if (-not [string]::IsNullOrWhiteSpace($CodexCliBinary)) {
            $prepareArguments += @('--binary', (Resolve-PathFromRoot $CodexCliBinary))
        }
        try {
            Write-Host 'Preparing Codex CLI module...'
            Invoke-BunCommand $rootDir $prepareArguments 'Codex CLI module preparation failed'
            if ([string]::IsNullOrWhiteSpace($CodexCliVersion) -and (Test-Path -LiteralPath $metadataPath -PathType Leaf)) {
                $CodexCliVersion = [string](Get-Content -LiteralPath $metadataPath -Raw -Encoding UTF8 | ConvertFrom-Json).version
            }
        } finally {
            if (Test-Path -LiteralPath $metadataPath -PathType Leaf) { Remove-Item -LiteralPath $metadataPath -Force }
        }
    }
    if (-not (Test-Path -LiteralPath $codexCliArchivePath -PathType Leaf)) { throw "Codex CLI archive was not found: $codexCliArchivePath" }
    $codexCliArchivePath = (Resolve-Path -LiteralPath $codexCliArchivePath).Path
    $codexCliVersionValue = if ([string]::IsNullOrWhiteSpace($CodexCliVersion)) { '0.154.0' } else { $CodexCliVersion.Trim() }
}

if ($Platform -eq 'darwin' -and -not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $BotOnly) {
    $chromeModuleOutput = Join-Path $appDir "resources/chrome-desktop-cli/$Platform-$Arch.tar.gz"
    $chromePrepareArguments = @('run', 'prepare:chrome-desktop-cli-module', '--', '--platform', $Platform, '--arch', $Arch, '--output', $chromeModuleOutput)
    if (-not [string]::IsNullOrWhiteSpace($ChromeDesktopCliArchive)) {
        $chromePrepareArguments += @('--archive', (Resolve-PathFromRoot $ChromeDesktopCliArchive))
    } elseif ($currentPlatform -ne 'darwin' -or $Arch -ne $currentArch) {
        throw 'Chrome 组件只能在本机 macOS 平台和架构构建，请提供 --chrome-desktop-cli-archive。'
    }
    if (-not [string]::IsNullOrWhiteSpace($ChromeDesktopCliVersion)) { $chromePrepareArguments += @('--version', $ChromeDesktopCliVersion) }
    Invoke-BunCommand $rootDir $chromePrepareArguments 'Chrome 桌面控制功能模块准备失败'
    $ChromeDesktopCliArchive = $chromeModuleOutput
}

if ($BuildApp) {
    if ($Platform -ne $currentPlatform) { throw '-BuildApp can only build the current platform Electron application.' }
    Write-Host 'Building Electron application...'
    Invoke-BunCommand $appDir @('run', 'build') 'Electron application build failed'
    Invoke-BunCommand $appDir @('run', 'sync:runtime-deps') 'Runtime dependency sync failed'
    Invoke-BunCommand $appDir @('x', 'electron-builder', '--win') 'Windows Electron packaging failed'
}

if (-not $SkipPublish) {
    if ([string]::IsNullOrWhiteSpace($PublicBaseUrl)) { throw 'COS_PUBLIC_BASE_URL or -PublicBaseUrl is required to publish functional modules.' }
    $releaseArguments = @('--platform', $Platform, '--arch', $Arch, '--channel', $Channel, '--version', $releaseVersion, '--client-min-version', $minimumClientVersion, '--public-base-url', $PublicBaseUrl)
    if (-not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--rust-binary', $rustBinaryPath) }
    if (-not $RustOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--officecli-binary', $officeCliBinaryPath, '--officecli-version', $officeCliVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--node-runtime-archive', $nodeRuntimeArchivePath, '--node-runtime-version', $nodeRuntimeVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--alipay-bot-archive', $alipayBotArchivePath, '--alipay-bot-version', $alipayBotVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--playwright-core-archive', $playwrightCoreArchivePath, '--playwright-core-version', $playwrightCoreVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--python-runtime-archive', $pythonRuntimeArchivePath, '--python-runtime-version', $pythonRuntimeVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--agently-cli-archive', $agentlyCliArchivePath, '--agently-cli-version', $agentlyCliVersionValue) }
    if (-not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $CodexCliOnly -and -not $ChromeDesktopCliOnly -and -not $BotOnly) { $releaseArguments += @('--dsh-archive', $dshArchivePath, '--dsh-version', $dshVersionValue) }
    if ($CodexCliOnly) { $releaseArguments += @('--codex-cli-archive', $codexCliArchivePath, '--codex-cli-version', $codexCliVersionValue) }
    if (-not [string]::IsNullOrWhiteSpace($ObjectPrefixPath)) { $releaseArguments += @('--prefix', $ObjectPrefixPath.Trim()) }
    if ($Platform -eq 'darwin' -and -not $RustOnly -and -not $OfficeCliOnly -and -not $NodeRuntimeOnly -and -not $AlipayBotOnly -and -not $PlaywrightCoreOnly -and -not $PythonRuntimeOnly -and -not $AgentlyCliOnly -and -not $DshOnly -and -not $CodexCliOnly -and -not $BotOnly) {
        $releaseArguments += @('--chrome-desktop-cli-archive', $ChromeDesktopCliArchive)
        if (-not [string]::IsNullOrWhiteSpace($ChromeDesktopCliVersion)) { $releaseArguments += @('--chrome-desktop-cli-version', $ChromeDesktopCliVersion) }
    }
    if ($ChromeDesktopCliOnly) { $releaseArguments += '--chrome-desktop-cli' }
    if ($RustOnly) { $releaseArguments += '--rust' }
    if ($OfficeCliOnly) { $releaseArguments += '--officecli' }
    if ($NodeRuntimeOnly) { $releaseArguments += '--node-runtime' }
    if ($AlipayBotOnly) { $releaseArguments += '--alipay-bot' }
    if ($PlaywrightCoreOnly) { $releaseArguments += '--playwright-core' }
    if ($PythonRuntimeOnly) { $releaseArguments += '--python-runtime' }
    if ($AgentlyCliOnly) { $releaseArguments += '--agently-cli' }
    if ($DshOnly) { $releaseArguments += '--dsh' }
    if ($CodexCliOnly) { $releaseArguments += '--codex-cli' }
    if ($BotOnly) { $releaseArguments += '--bot-runtime' }

    $manifestPath = Join-Path $appDir 'dist\functional-modules\manifest.json'
    Write-Host 'Generating functional module manifest...'
    Invoke-BunCommand $rootDir (@('run', 'build:functional-module-manifest', '--') + $releaseArguments + @('--output', $manifestPath)) 'Functional module manifest build failed'
    Write-Host 'Publishing functional modules and manifest to COS...'
    Invoke-BunCommand $rootDir (@('run', 'publish:functional-modules', '--') + $releaseArguments + @('--manifest-output', $manifestPath)) 'Functional module COS publish failed'

    $manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $platformProperty = $manifest.platforms.PSObject.Properties["$Platform-$Arch"]
    if ($null -eq $platformProperty -or $null -eq $platformProperty.Value.modules) { throw "Published manifest lacks platform: $Platform-$Arch" }
    $versions = @($platformProperty.Value.modules.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value.version)" } | Sort-Object)
    if ($versions.Count -eq 0) { throw "Published manifest lacks modules: $Platform-$Arch" }
    Write-Host "Functional modules published: $Platform/$Arch $($versions -join ', ')"
    Write-Host "实际模块版本：$($versions -join ', ')"
} else {
    Write-Host 'Skipping COS publication (-SkipPublish).'
}

Write-Host 'Deployment completed.'
