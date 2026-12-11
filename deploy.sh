#!/usr/bin/env bash
set -euo pipefail

# 默认构建当前平台的功能模块并发布版本；应用包需要显式传入 --build-app。

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$ROOT_DIR/apps/electron"

load_dotenv() {
  local env_file="$1"
  local line key value

  [[ -f "$env_file" ]] || return 0

  while IFS= read -r line || [[ -n "$line" ]]; do
    line="${line%$'\r'}"
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    line="${line#"${line%%[![:space:]]*}"}"
    if [[ "$line" == export[[:space:]]* ]]; then
      line="${line#export}"
      line="${line#"${line%%[![:space:]]*}"}"
    fi

    if [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)[[:space:]]*=(.*)$ ]]; then
      key="${BASH_REMATCH[1]}"
      value="${BASH_REMATCH[2]}"
      if [[ -n "${!key+x}" ]]; then
        continue
      fi

      value="${value#"${value%%[![:space:]]*}"}"
      value="${value%"${value##*[![:space:]]}"}"
      if [[ "${value:0:1}" == '"' && "${value: -1}" == '"' ]]; then
        value="${value:1:${#value}-2}"
      elif [[ "${value:0:1}" == "'" && "${value: -1}" == "'" ]]; then
        value="${value:1:${#value}-2}"
      fi
      export "$key=$value"
    fi
  done < "$env_file"
}

load_dotenv "$ROOT_DIR/.env"

export BUN_INSTALL="${BUN_INSTALL:-$HOME/.bun}"
export PATH="$BUN_INSTALL/bin:$PATH"

SKIP_INSTALL=""
BUILD_APP=0
SKIP_RUST_BUILD=0
SKIP_PUBLISH=0
RUST_ONLY="${COPIS_RUST_ONLY:-0}"
OFFICECLI_ONLY="${COPIS_OFFICECLI_ONLY:-0}"
NODE_RUNTIME_ONLY="${COPIS_NODE_RUNTIME_ONLY:-0}"
ALIPAY_BOT_ONLY="${COPIS_ALIPAY_BOT_ONLY:-0}"
PLAYWRIGHT_CORE_ONLY="${COPIS_PLAYWRIGHT_CORE_ONLY:-0}"
PYTHON_RUNTIME_ONLY="${COPIS_PYTHON_RUNTIME_ONLY:-0}"
AGENTLY_CLI_ONLY="${COPIS_AGENTLY_CLI_ONLY:-0}"
DSH_ONLY="${COPIS_DSH_ONLY:-0}"
BOT_ONLY=0
CODEX_CLI_ONLY="${COPIS_CODEX_CLI_ONLY:-0}"
CHROME_DESKTOP_CLI_ONLY="${COPIS_CHROME_DESKTOP_CLI_ONLY:-0}"
PLATFORM="${COPIS_MODULE_PLATFORM:-}"
ARCH="${COPIS_MODULE_ARCH:-}"
CHANNEL="${COPIS_MODULE_CHANNEL:-stable}"
VERSION="${COPIS_MODULE_VERSION:-}"
CLIENT_MIN_VERSION="${COPIS_MODULE_CLIENT_MIN_VERSION:-}"
PUBLIC_BASE_URL="${COS_PUBLIC_BASE_URL:-}"
OBJECT_PREFIX_PATH="${OBJECT_PREFIX_PATH:-}"
RUST_BINARY="${COPIS_RUST_HTTP_API_BINARY:-}"
OFFICECLI_BINARY="${COPIS_OFFICECLI_BINARY:-}"
OFFICECLI_VERSION="${COPIS_OFFICECLI_VERSION:-}"
NODE_RUNTIME_ARCHIVE="${COPIS_NODE_RUNTIME_ARCHIVE:-}"
NODE_RUNTIME_VERSION="${COPIS_NODE_RUNTIME_VERSION:-}"
NODE_RUNTIME_SOURCE="${COPIS_NODE_RUNTIME_SOURCE:-}"
ALIPAY_BOT_ARCHIVE="${COPIS_ALIPAY_BOT_ARCHIVE:-}"
ALIPAY_BOT_VERSION="${COPIS_ALIPAY_BOT_VERSION:-}"
PLAYWRIGHT_CORE_ARCHIVE="${COPIS_PLAYWRIGHT_CORE_ARCHIVE:-}"
PLAYWRIGHT_CORE_VERSION="${COPIS_PLAYWRIGHT_CORE_VERSION:-}"
PYTHON_RUNTIME_ARCHIVE="${COPIS_PYTHON_RUNTIME_ARCHIVE:-}"
PYTHON_RUNTIME_VERSION="${COPIS_PYTHON_RUNTIME_VERSION:-}"
AGENTLY_CLI_ARCHIVE="${COPIS_AGENTLY_CLI_ARCHIVE:-}"
AGENTLY_CLI_VERSION="${COPIS_AGENTLY_CLI_VERSION:-}"
DSH_ARCHIVE="${COPIS_DSH_ARCHIVE:-}"
DSH_VERSION="${COPIS_DSH_VERSION:-}"
CODEX_CLI_ARCHIVE="${COPIS_CODEX_CLI_ARCHIVE:-}"
CODEX_CLI_VERSION="${COPIS_CODEX_CLI_VERSION:-}"
CODEX_CLI_BINARY="${COPIS_CODEX_CLI_BINARY:-}"
CHROME_DESKTOP_CLI_ARCHIVE="${COPIS_CHROME_DESKTOP_CLI_ARCHIVE:-}"
CHROME_DESKTOP_CLI_VERSION="${COPIS_CHROME_DESKTOP_CLI_VERSION:-}"
CHROME_CLI_ARCHIVE_ARG_SEEN=0
CHROME_CLI_VERSION_ARG_SEEN=0

fail() {
  echo "[Copis] $*" >&2
  exit 1
}

show_help() {
  cat <<'EOF'
用法：./deploy.sh [选项]

默认行为：编译当前平台 Rust HTTP API、生成功能模块 manifest，并发布到 COS。
应用包默认不构建，使用 --build-app 显式开启。

选项：
  --skip-install       跳过 bun install --frozen-lockfile
  --install            强制执行 bun install --frozen-lockfile（覆盖 --rust / --chrome-cli 默认跳过）
  --build-app          同时构建当前平台 Electron 应用包
  --skip-rust-build    使用已有 Rust 二进制
  --rust               只发布 Rust HTTP API（默认启用 --skip-install）；每次自动递增 rust-http-api 版本，并校验 COS 中已有其他必要模块
  --officecli          只发布 OfficeCLI，保留 COS 中已有其他必要模块
  --node-runtime       只发布 Node.js runtime，保留 COS 中已有其他必要模块
  --alipay-bot         只发布官方支付宝智能体 CLI，保留 COS 中已有其他必要模块
  --playwright-core    只发布 Playwright 浏览器自动化内核，保留 COS 中已有其他必要模块
  --python-runtime     只发布 Python 3.12 运行环境，保留 COS 中已有其他必要模块
  --agently-cli        只发布 Agent QQ 邮箱 CLI，保留 COS 中已有其他必要模块
  --dsh                只发布 dsh 运行环境，保留 COS 中已有其他必要模块
  --codex-cli          只发布专业模式 (codex-cli) 运行环境，保留 COS 中已有其他必要模块
  --bot                为当前系统和架构构建并发布助理运行时，合并到现有 COS manifest
  --chrome-cli          从源码重新构建并上传 macOS Chrome 组件（默认跳过 JS 依赖安装）
  --chrome-cli-archive <path> 校验并发布指定归档，不执行源码构建
  --chrome-cli-version <version> 必须与独立版本锁一致
  --chrome-desktop-cli / --chrome-desktop-cli-archive / --chrome-desktop-cli-version 保持兼容
  --skip-publish       只构建二进制，不发布 COS
  --platform <name>    win32、darwin 或 linux
  --arch <name>        x64 或 arm64
  --channel <name>     发布 channel，默认 stable
  --version <version>  功能模块版本，默认使用 Electron 版本
  --client-min-version 客户端最低版本，默认使用发布版本
  --public-base-url    COS_PUBLIC_BASE_URL 的显式值
  --prefix <path>      COS 对象前缀
  --rust-binary <path> 指定已有 Rust 二进制路径
  --officecli-binary <path> 指定已有 OfficeCLI 二进制路径
  --officecli-version <version> 指定 OfficeCLI 模块版本，默认读取二进制版本
  --node-runtime-archive <path> 指定已打包的 Node.js runtime tar.gz
  --node-runtime-version <version> 指定 Node.js runtime 模块版本，默认使用功能模块版本
  --alipay-bot-archive <path> 指定已打包的 alipay-bot tar.gz
  --alipay-bot-version <version> 指定 alipay-bot 模块版本，默认读取官方 runtime 版本
  --playwright-core-archive <path> 指定已打包的 playwright-core tar.gz
  --playwright-core-version <version> 指定 playwright-core 模块版本
  --python-runtime-archive <path> 指定已打包的 Python 3.12 runtime tar.gz
  --python-runtime-version <version> 指定 Python runtime 模块版本
  --agently-cli-archive <path> 指定已打包的 agently-cli tar.gz
  --agently-cli-version <version> 指定 agently-cli 模块版本，默认读取官方 runtime 版本
  --dsh-archive <path> 指定已打包的 dsh tar.gz
  --dsh-version <version> 指定 dsh 模块版本，默认读取官方 runtime 版本
  --codex-cli-archive <path> 指定已打包的 codex-cli tar.gz
  --codex-cli-version <version> 指定 codex-cli 模块版本
  --codex-cli-binary <path> 指定本地 codex 可执行文件路径
  -h, --help           显示帮助
EOF
}

require_value() {
  if [[ $# -lt 2 || -z "${2:-}" ]]; then
    fail "$1 缺少参数值"
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-install)
      SKIP_INSTALL=1
      ;;
    --install)
      SKIP_INSTALL=0
      ;;
    --build-app)
      BUILD_APP=1
      ;;
    --skip-rust-build)
      SKIP_RUST_BUILD=1
      ;;
    --rust)
      RUST_ONLY=1
      ;;
    --officecli)
      OFFICECLI_ONLY=1
      ;;
    --node-runtime)
      NODE_RUNTIME_ONLY=1
      ;;
    --alipay-bot)
      ALIPAY_BOT_ONLY=1
      ;;
    --playwright-core)
      PLAYWRIGHT_CORE_ONLY=1
      ;;
    --python-runtime)
      PYTHON_RUNTIME_ONLY=1
      ;;
    --agently-cli)
      AGENTLY_CLI_ONLY=1
      ;;
    --dsh)
      DSH_ONLY=1
      ;;
    --chrome-cli|--chrome-desktop-cli)
      CHROME_DESKTOP_CLI_ONLY=1
      ;;
    --chrome-cli-archive|--chrome-desktop-cli-archive)
      require_value "$1" "${2:-}"
      if [[ "$CHROME_CLI_ARCHIVE_ARG_SEEN" == '1' && "$CHROME_DESKTOP_CLI_ARCHIVE" != "$2" ]]; then
        fail 'Chrome archive 短/长参数的值存在冲突。'
      fi
      CHROME_CLI_ARCHIVE_ARG_SEEN=1
      CHROME_DESKTOP_CLI_ARCHIVE="$2"
      shift
      ;;
    --chrome-cli-version|--chrome-desktop-cli-version)
      require_value "$1" "${2:-}"
      if [[ "$CHROME_CLI_VERSION_ARG_SEEN" == '1' && "$CHROME_DESKTOP_CLI_VERSION" != "$2" ]]; then
        fail 'Chrome version 短/长参数的值存在冲突。'
      fi
      CHROME_CLI_VERSION_ARG_SEEN=1
      CHROME_DESKTOP_CLI_VERSION="$2"
      shift
      ;;
    --codex-cli)
      CODEX_CLI_ONLY=1
      ;;
    --bot)
      BOT_ONLY=1
      ;;
    --skip-publish)
      SKIP_PUBLISH=1
      ;;
    --platform)
      require_value "$1" "${2:-}"
      PLATFORM="$2"
      shift
      ;;
    --arch)
      require_value "$1" "${2:-}"
      ARCH="$2"
      shift
      ;;
    --channel)
      require_value "$1" "${2:-}"
      CHANNEL="$2"
      shift
      ;;
    --version)
      require_value "$1" "${2:-}"
      VERSION="$2"
      shift
      ;;
    --client-min-version)
      require_value "$1" "${2:-}"
      CLIENT_MIN_VERSION="$2"
      shift
      ;;
    --public-base-url)
      require_value "$1" "${2:-}"
      PUBLIC_BASE_URL="$2"
      shift
      ;;
    --prefix)
      require_value "$1" "${2:-}"
      OBJECT_PREFIX_PATH="$2"
      shift
      ;;
    --rust-binary)
      require_value "$1" "${2:-}"
      RUST_BINARY="$2"
      shift
      ;;
    --officecli-binary)
      require_value "$1" "${2:-}"
      OFFICECLI_BINARY="$2"
      shift
      ;;
    --officecli-version)
      require_value "$1" "${2:-}"
      OFFICECLI_VERSION="$2"
      shift
      ;;
    --node-runtime-archive)
      require_value "$1" "${2:-}"
      NODE_RUNTIME_ARCHIVE="$2"
      shift
      ;;
    --node-runtime-version)
      require_value "$1" "${2:-}"
      NODE_RUNTIME_VERSION="$2"
      shift
      ;;
    --alipay-bot-archive)
      require_value "$1" "${2:-}"
      ALIPAY_BOT_ARCHIVE="$2"
      shift
      ;;
    --alipay-bot-version)
      require_value "$1" "${2:-}"
      ALIPAY_BOT_VERSION="$2"
      shift
      ;;
    --playwright-core-archive)
      require_value "$1" "${2:-}"
      PLAYWRIGHT_CORE_ARCHIVE="$2"
      shift
      ;;
    --playwright-core-version)
      require_value "$1" "${2:-}"
      PLAYWRIGHT_CORE_VERSION="$2"
      shift
      ;;
    --python-runtime-archive)
      require_value "$1" "${2:-}"
      PYTHON_RUNTIME_ARCHIVE="$2"
      shift
      ;;
    --python-runtime-version)
      require_value "$1" "${2:-}"
      PYTHON_RUNTIME_VERSION="$2"
      shift
      ;;
    --agently-cli-archive)
      require_value "$1" "${2:-}"
      AGENTLY_CLI_ARCHIVE="$2"
      shift
      ;;
    --agently-cli-version)
      require_value "$1" "${2:-}"
      AGENTLY_CLI_VERSION="$2"
      shift
      ;;
    --dsh-archive)
      require_value "$1" "${2:-}"
      DSH_ARCHIVE="$2"
      shift
      ;;
    --dsh-version)
      require_value "$1" "${2:-}"
      DSH_VERSION="$2"
      shift
      ;;
    --codex-cli-archive)
      require_value "$1" "${2:-}"
      CODEX_CLI_ARCHIVE="$2"
      shift
      ;;
    --codex-cli-version)
      require_value "$1" "${2:-}"
      CODEX_CLI_VERSION="$2"
      shift
      ;;
    --codex-cli-binary)
      require_value "$1" "${2:-}"
      CODEX_CLI_BINARY="$2"
      shift
      ;;
    -h|--help)
      show_help
      exit 0
      ;;
    *)
      fail "未知参数：$1"
      ;;
  esac
  shift
done

if [[ -z "$SKIP_INSTALL" ]]; then
  if [[ "$RUST_ONLY" == '1' ]]; then
    SKIP_INSTALL=1
  elif [[ "$CHROME_DESKTOP_CLI_ONLY" == '1' ]]; then
    SKIP_INSTALL=1
  else
    SKIP_INSTALL=0
  fi
fi

if [[ $((RUST_ONLY + OFFICECLI_ONLY + NODE_RUNTIME_ONLY + ALIPAY_BOT_ONLY + PLAYWRIGHT_CORE_ONLY + PYTHON_RUNTIME_ONLY + AGENTLY_CLI_ONLY + DSH_ONLY + CODEX_CLI_ONLY + CHROME_DESKTOP_CLI_ONLY + BOT_ONLY)) -gt 1 ]]; then
  fail '功能模块单独发布选项不能同时使用。'
fi

if ! command -v bun >/dev/null 2>&1; then
  fail "未找到 Bun，请确认 $BUN_INSTALL/bin/bun 已安装并位于 PATH。"
fi
BUN_BIN="$(command -v bun)"

if [[ ! -f "$ROOT_DIR/package.json" || ! -f "$APP_DIR/package.json" ]]; then
  fail "项目 package.json 不完整：$ROOT_DIR"
fi

case "$(uname -s)" in
  Darwin)
    CURRENT_PLATFORM="darwin"
    ;;
  Linux)
    CURRENT_PLATFORM="linux"
    ;;
  *)
    fail "deploy.sh 不支持当前操作系统：$(uname -s)"
    ;;
esac

case "$(uname -m)" in
  arm64|aarch64)
    CURRENT_ARCH="arm64"
    ;;
  x86_64|amd64)
    CURRENT_ARCH="x64"
    ;;
  *)
    fail "不支持的当前架构：$(uname -m)"
    ;;
esac

PLATFORM="${PLATFORM:-$CURRENT_PLATFORM}"
ARCH="${ARCH:-$CURRENT_ARCH}"
case "$PLATFORM" in
  win32|darwin|linux)
    ;;
  *)
    fail "不支持的功能模块平台：$PLATFORM"
    ;;
esac
case "$ARCH" in
  x64|arm64)
    ;;
  *)
    fail "不支持的功能模块架构：$ARCH"
    ;;
esac

if [[ "$CHROME_DESKTOP_CLI_ONLY" == '1' && "$PLATFORM" != 'darwin' ]]; then
  fail 'chrome-desktop-cli 仅支持 macOS (darwin)，Windows/Linux 不支持该单模块发布。'
fi
if [[ "$BOT_ONLY" == '1' && ( "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ) ]]; then
  fail '助理运行时必须在目标系统和架构构建，请在对应系统运行 deploy --bot。'
fi

if [[ -z "$CHANNEL" ]]; then
  fail '发布 channel 不能为空。'
fi

APP_VERSION="$(cd "$ROOT_DIR" && "$BUN_BIN" scripts/bump-electron-version.ts --get --platform "$PLATFORM" --arch "$ARCH")"
VERSION="${VERSION:-$APP_VERSION}"
CLIENT_MIN_VERSION="${CLIENT_MIN_VERSION:-$VERSION}"

run_bun() {
  local working_directory="$1"
  local failure_message="$2"
  shift 2
  if ! (cd "$working_directory" && "$BUN_BIN" "$@"); then
    fail "$failure_message"
  fi
}

is_node_runtime_24() {
  local node_path="$1"
  local version
  [[ -x "$node_path" ]] || return 1
  version="$("$node_path" --version 2>/dev/null || true)"
  [[ "$version" =~ ^v?24\. ]]
}

resolve_node_runtime_source() {
  local system_node nvm_root candidate
  if [[ -n "$NODE_RUNTIME_SOURCE" ]]; then
    printf '%s\n' "$NODE_RUNTIME_SOURCE"
    return
  fi

  system_node="$(node -p 'process.execPath' 2>/dev/null || true)"
  if [[ -n "$system_node" ]] && is_node_runtime_24 "$system_node"; then
    dirname "$system_node"
    return
  fi

  nvm_root="${NVM_DIR:-$HOME/.nvm}"
  for candidate in "$nvm_root"/versions/node/v24.* /opt/homebrew/opt/node@24 /usr/local/opt/node@24; do
    if is_node_runtime_24 "$candidate/bin/node"; then
      printf '%s\n' "$candidate"
      return
    fi
  done
  fail '未找到 Node.js 24 runtime。请安装 Node.js 24，或通过 COPIS_NODE_RUNTIME_SOURCE 指定其安装目录。'
}

read_node_runtime_version() {
  local source="$1"
  local node_path version
  for node_path in "$source/bin/node" "$source/node"; do
    if is_node_runtime_24 "$node_path"; then
      version="$("$node_path" --version)"
      printf '%s\n' "${version#v}"
      return
    fi
  done
  fail "Node.js runtime 源目录不是 Node.js 24：$source"
}

read_officecli_version() {
  local binary="$1"
  local version
  version="$("$binary" --version 2>/dev/null || true)"
  if [[ "$version" =~ ([0-9]+\.[0-9]+\.[0-9]+) ]]; then
    printf '%s\n' "${BASH_REMATCH[1]}"
    return
  fi
  fail "无法读取 OfficeCLI 版本：$binary"
}

resolve_functional_module_manifest_url() {
  local base_url="$1"
  local prefix="${2:-copis/modules}"
  local channel="$3"
  prefix="${prefix#/}"
  prefix="${prefix%/}"
  printf '%s/%s/%s/manifest.json\n' "${base_url%/}" "$prefix" "$channel"
}

read_alipay_bot_version() {
  local archive runtime_metadata
  archive="$1"
  runtime_metadata="$(LC_ALL=C tar -xOf "$archive" ./runtime/package.json 2>/dev/null)"
  if [[ -z "$runtime_metadata" ]]; then
    fail "无法读取支付宝智能体 CLI 归档版本：$archive"
  fi
  "$BUN_BIN" -e '
    const metadata = JSON.parse(process.argv[1])
    if (typeof metadata.version !== "string" || !/^\d+\.\d+\.\d+/.test(metadata.version)) {
      throw new Error("runtime package.json 缺少 version")
    }
    console.log(metadata.version)
  ' "$runtime_metadata"
}

read_agently_cli_version() {
  local archive runtime_metadata
  archive="$1"
  runtime_metadata="$(LC_ALL=C tar -xOf "$archive" ./runtime/node_modules/@tencent-qqmail/agently-cli/package.json 2>/dev/null)"
  if [[ -z "$runtime_metadata" ]]; then
    fail "无法读取 Agent QQ 邮箱 CLI 归档版本：$archive"
  fi
  "$BUN_BIN" -e '
    const metadata = JSON.parse(process.argv[1])
    if (typeof metadata.version !== "string" || !/^\d+\.\d+\.\d+/.test(metadata.version)) {
      throw new Error("agently-cli package.json 缺少 version")
    }
    console.log(metadata.version)
  ' "$runtime_metadata"
}

read_dsh_version() {
  local archive runtime_metadata
  archive="$1"
  runtime_metadata="$(LC_ALL=C tar -xOf "$archive" ./runtime/node_modules/@deepseek-ai/dsh/package.json 2>/dev/null)"
  if [[ -z "$runtime_metadata" ]]; then
    fail "无法读取 DeepSeek Harness (dsh) 归档版本：$archive"
  fi
  "$BUN_BIN" -e '
    const metadata = JSON.parse(process.argv[1])
    if (typeof metadata.version !== "string" || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(metadata.version)) {
      throw new Error("dsh package.json 缺少 version")
    }
    console.log(metadata.version)
  ' "$runtime_metadata"
}

if [[ "$SKIP_INSTALL" -eq 0 ]]; then
  echo '[Copis] 正在按 bun.lock 安装依赖...'
  run_bun "$ROOT_DIR" 'Bun 依赖安装失败' install --frozen-lockfile
fi

if [[ "$BOT_ONLY" == '1' ]]; then
  run_bun "$ROOT_DIR" '助理运行时构建失败' run prepare:bot-runtime-module -- --platform "$PLATFORM" --arch "$ARCH"
fi

if [[ "$PLATFORM" == 'win32' ]]; then
  DEFAULT_RUST_BINARY="$ROOT_DIR/native/http-api-server/target/release/copis-http-api-server.exe"
else
  DEFAULT_RUST_BINARY="$ROOT_DIR/native/http-api-server/target/release/copis-http-api-server"
fi

if [[ "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$SKIP_RUST_BUILD" -eq 0 && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
    fail 'deploy.sh 默认只能在当前平台和架构编译 Rust API；跨平台产物请传入 --skip-rust-build 和 --rust-binary。'
  fi
  echo '[Copis] 正在显式构建 Rust HTTP API 二进制...'
  run_bun "$APP_DIR" 'Rust HTTP API 构建失败' run build:http-api-server
fi

if [[ "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$RUST_BINARY" && "$RUST_BINARY" != /* ]]; then
    RUST_BINARY="$ROOT_DIR/$RUST_BINARY"
  fi
  RUST_BINARY="${RUST_BINARY:-$DEFAULT_RUST_BINARY}"
  if [[ ! -f "$RUST_BINARY" ]]; then
    fail "未找到 Rust HTTP API 二进制：$RUST_BINARY"
  fi
  RUST_BINARY="$(cd "$(dirname "$RUST_BINARY")" && pwd)/$(basename "$RUST_BINARY")"
fi

if [[ "$RUST_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$OFFICECLI_BINARY" && "$OFFICECLI_BINARY" != /* ]]; then
    OFFICECLI_BINARY="$ROOT_DIR/$OFFICECLI_BINARY"
  fi
  if [[ -z "$OFFICECLI_BINARY" ]]; then
    OFFICECLI_BINARY="$APP_DIR/resources/bin/officecli"
    if [[ "$PLATFORM" == 'win32' ]]; then
      OFFICECLI_BINARY+='.exe'
    fi
  fi
  if [[ ! -f "$OFFICECLI_BINARY" || "${COPIS_REFRESH_OFFICECLI:-0}" == '1' ]]; then
    echo '[Copis] 正在从 COS 检查 OfficeCLI 功能模块版本...'
    prepare_officecli_args=(--platform "$PLATFORM" --arch "$ARCH" --output "$OFFICECLI_BINARY")
    if [[ -n "$OFFICECLI_VERSION" ]]; then
      prepare_officecli_args+=(--version "$OFFICECLI_VERSION")
    fi
    if [[ -n "$PUBLIC_BASE_URL" ]]; then
      OFFICECLI_PUBLIC_MANIFEST_URL="$(resolve_functional_module_manifest_url "$PUBLIC_BASE_URL" "$OBJECT_PREFIX_PATH" "$CHANNEL")"
      prepare_officecli_args+=(--public-manifest-url "$OFFICECLI_PUBLIC_MANIFEST_URL")
    fi
    run_bun "$ROOT_DIR" 'OfficeCLI 功能模块准备失败' run prepare:officecli-module -- "${prepare_officecli_args[@]}"
  fi
  if [[ ! -f "$OFFICECLI_BINARY" ]]; then
    fail "未找到 OfficeCLI 二进制：$OFFICECLI_BINARY"
  fi
  OFFICECLI_BINARY="$(cd "$(dirname "$OFFICECLI_BINARY")" && pwd)/$(basename "$OFFICECLI_BINARY")"
  OFFICECLI_VERSION="${OFFICECLI_VERSION:-$(read_officecli_version "$OFFICECLI_BINARY")}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
    fail 'Node.js runtime 必须在目标平台和架构构建，跨平台请传入 --node-runtime-archive。'
  fi
  if [[ -z "$NODE_RUNTIME_ARCHIVE" ]]; then
    NODE_RUNTIME_ARCHIVE="$APP_DIR/resources/node-runtime/${PLATFORM}-${ARCH}.tar.gz"
    NODE_RUNTIME_SOURCE="$(resolve_node_runtime_source)"
    echo '[Copis] 正在打包 Node.js runtime 功能模块...'
    run_bun "$ROOT_DIR" 'Node.js runtime 模块构建失败' run build:node-runtime-module -- \
      --source "$NODE_RUNTIME_SOURCE" --output "$NODE_RUNTIME_ARCHIVE"
    NODE_RUNTIME_VERSION="${NODE_RUNTIME_VERSION:-$(read_node_runtime_version "$NODE_RUNTIME_SOURCE")}"
  elif [[ ! -f "$NODE_RUNTIME_ARCHIVE" ]]; then
    fail "未找到 Node.js runtime 归档：$NODE_RUNTIME_ARCHIVE"
  fi
  NODE_RUNTIME_VERSION="${NODE_RUNTIME_VERSION:-$VERSION}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$ALIPAY_BOT_ARCHIVE" && "$ALIPAY_BOT_ARCHIVE" != /* ]]; then
    ALIPAY_BOT_ARCHIVE="$ROOT_DIR/$ALIPAY_BOT_ARCHIVE"
  fi
  if [[ -z "$ALIPAY_BOT_ARCHIVE" ]]; then
    ALIPAY_BOT_ARCHIVE="$APP_DIR/resources/alipay-bot/${PLATFORM}-${ARCH}.tar.gz"
  fi
  if [[ ! -f "$ALIPAY_BOT_ARCHIVE" || "${COPIS_REFRESH_ALIPAY_BOT_CLI:-0}" == '1' ]]; then
    if [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
      fail '支付宝智能体 CLI 必须在目标平台和架构准备，跨平台请传入 --alipay-bot-archive。'
    fi
    ALIPAY_BOT_METADATA="$(mktemp "${TMPDIR:-/tmp}/copis-alipay-bot-metadata.XXXXXX")"
    echo '[Copis] 正在通过官方安装器准备支付宝智能体 CLI 功能模块...'
    run_bun "$ROOT_DIR" '支付宝智能体 CLI 功能模块准备失败' run prepare:alipay-bot-module -- \
      --platform "$PLATFORM" --arch "$ARCH" --output "$ALIPAY_BOT_ARCHIVE" --metadata "$ALIPAY_BOT_METADATA"
    ALIPAY_BOT_VERSION="${ALIPAY_BOT_VERSION:-$(cd "$ROOT_DIR" && "$BUN_BIN" -e 'const metadata = JSON.parse(await Bun.file(process.argv[1]).text()); console.log(metadata.version)' "$ALIPAY_BOT_METADATA")}"
    rm -f "$ALIPAY_BOT_METADATA"
  fi
  if [[ ! -f "$ALIPAY_BOT_ARCHIVE" ]]; then
    fail "未找到支付宝智能体 CLI 归档：$ALIPAY_BOT_ARCHIVE"
  fi
  ALIPAY_BOT_VERSION="${ALIPAY_BOT_VERSION:-$(read_alipay_bot_version "$ALIPAY_BOT_ARCHIVE")}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$PLAYWRIGHT_CORE_ARCHIVE" && "$PLAYWRIGHT_CORE_ARCHIVE" != /* ]]; then
    PLAYWRIGHT_CORE_ARCHIVE="$ROOT_DIR/$PLAYWRIGHT_CORE_ARCHIVE"
  fi
  PLAYWRIGHT_CORE_ARCHIVE="${PLAYWRIGHT_CORE_ARCHIVE:-$APP_DIR/resources/playwright-core/playwright-core.tar.gz}"
  if [[ ! -f "$PLAYWRIGHT_CORE_ARCHIVE" ]]; then
    echo '[Copis] 正在打包 playwright-core 功能模块（不下载浏览器）...'
    run_bun "$ROOT_DIR" 'Playwright Core 功能模块构建失败' run build:playwright-core-module -- \
      --output "$PLAYWRIGHT_CORE_ARCHIVE"
  fi
  if [[ ! -f "$PLAYWRIGHT_CORE_ARCHIVE" ]]; then
    fail "未找到 playwright-core 归档：$PLAYWRIGHT_CORE_ARCHIVE"
  fi
  PLAYWRIGHT_CORE_VERSION="${PLAYWRIGHT_CORE_VERSION:-1.62.1}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$PYTHON_RUNTIME_ARCHIVE" && "$PYTHON_RUNTIME_ARCHIVE" != /* ]]; then
    PYTHON_RUNTIME_ARCHIVE="$ROOT_DIR/$PYTHON_RUNTIME_ARCHIVE"
  fi
  PYTHON_RUNTIME_ARCHIVE="${PYTHON_RUNTIME_ARCHIVE:-$APP_DIR/resources/python-runtime/${PLATFORM}-${ARCH}.tar.gz}"
  if [[ ! -f "$PYTHON_RUNTIME_ARCHIVE" ]]; then
    echo '[Copis] 正在准备 Python 3.12 运行环境功能模块...'
    run_bun "$ROOT_DIR" 'Python 3.12 runtime 模块准备失败' run prepare:python-runtime-module -- \
      --platform "$PLATFORM" --arch "$ARCH" --output "$PYTHON_RUNTIME_ARCHIVE"
  fi
  if [[ ! -f "$PYTHON_RUNTIME_ARCHIVE" ]]; then
    fail "未找到 Python 3.12 runtime 归档：$PYTHON_RUNTIME_ARCHIVE"
  fi
  PYTHON_RUNTIME_VERSION="${PYTHON_RUNTIME_VERSION:-3.12.14}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$AGENTLY_CLI_ARCHIVE" && "$AGENTLY_CLI_ARCHIVE" != /* ]]; then
    AGENTLY_CLI_ARCHIVE="$ROOT_DIR/$AGENTLY_CLI_ARCHIVE"
  fi
  AGENTLY_CLI_ARCHIVE="${AGENTLY_CLI_ARCHIVE:-$APP_DIR/resources/agently-cli/${PLATFORM}-${ARCH}.tar.gz}"
  if [[ ! -f "$AGENTLY_CLI_ARCHIVE" || "${COPIS_REFRESH_AGENTLY_CLI:-0}" == '1' ]]; then
    if [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
      fail 'Agent QQ 邮箱 CLI 必须在目标平台和架构准备，跨平台请传入 --agently-cli-archive。'
    fi
    AGENTLY_CLI_METADATA="$(mktemp "${TMPDIR:-/tmp}/copis-agently-cli-metadata.XXXXXX")"
    echo '[Copis] 正在准备官方 Agent QQ 邮箱 CLI 功能模块...'
    run_bun "$ROOT_DIR" 'Agent QQ 邮箱 CLI 功能模块准备失败' run prepare:agently-cli-module -- \
      --platform "$PLATFORM" --arch "$ARCH" --output "$AGENTLY_CLI_ARCHIVE" --metadata "$AGENTLY_CLI_METADATA"
    AGENTLY_CLI_VERSION="${AGENTLY_CLI_VERSION:-$(cd "$ROOT_DIR" && "$BUN_BIN" -e 'const metadata = JSON.parse(await Bun.file(process.argv[1]).text()); console.log(metadata.version)' "$AGENTLY_CLI_METADATA")}"
    rm -f "$AGENTLY_CLI_METADATA"
  fi
  if [[ ! -f "$AGENTLY_CLI_ARCHIVE" ]]; then
    fail "未找到 Agent QQ 邮箱 CLI 归档：$AGENTLY_CLI_ARCHIVE"
  fi
  AGENTLY_CLI_VERSION="${AGENTLY_CLI_VERSION:-$(read_agently_cli_version "$AGENTLY_CLI_ARCHIVE")}"
fi

if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  if [[ -n "$DSH_ARCHIVE" && "$DSH_ARCHIVE" != /* ]]; then
    DSH_ARCHIVE="$ROOT_DIR/$DSH_ARCHIVE"
  fi
  DSH_ARCHIVE="${DSH_ARCHIVE:-$APP_DIR/resources/dsh/${PLATFORM}-${ARCH}.tar.gz}"
  if [[ ! -f "$DSH_ARCHIVE" || "${COPIS_REFRESH_DSH:-0}" == '1' ]]; then
    if [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
      fail 'DeepSeek Harness (dsh) 必须在目标平台和架构准备，跨平台请传入 --dsh-archive。'
    fi
    DSH_METADATA="$(mktemp "${TMPDIR:-/tmp}/copis-dsh-metadata.XXXXXX")"
    echo '[Copis] 正在准备官方 DeepSeek Harness (dsh) 功能模块...'
    run_bun "$ROOT_DIR" 'DeepSeek Harness (dsh) 功能模块准备失败' run prepare:dsh-module -- \
      --platform "$PLATFORM" --arch "$ARCH" --output "$DSH_ARCHIVE" --metadata "$DSH_METADATA"
    DSH_VERSION="${DSH_VERSION:-$(cd "$ROOT_DIR" && "$BUN_BIN" -e 'const metadata = JSON.parse(await Bun.file(process.argv[1]).text()); console.log(metadata.version)' "$DSH_METADATA")}"
    rm -f "$DSH_METADATA"
  fi
  if [[ ! -f "$DSH_ARCHIVE" ]]; then
    fail "未找到 DeepSeek Harness (dsh) 归档：$DSH_ARCHIVE"
  fi
  DSH_ARCHIVE_VERSION="$(read_dsh_version "$DSH_ARCHIVE")"
  if [[ -n "$DSH_VERSION" && "$DSH_VERSION" != "$DSH_ARCHIVE_VERSION" ]]; then
    fail "DSH 归档版本 $DSH_ARCHIVE_VERSION 与指定版本 $DSH_VERSION 不一致：$DSH_ARCHIVE"
  fi
  DSH_VERSION="$DSH_ARCHIVE_VERSION"
fi

if [[ "$CODEX_CLI_ONLY" == '1' ]]; then
  if [[ -n "$CODEX_CLI_ARCHIVE" && "$CODEX_CLI_ARCHIVE" != /* ]]; then
    CODEX_CLI_ARCHIVE="$ROOT_DIR/$CODEX_CLI_ARCHIVE"
  fi
  CODEX_CLI_ARCHIVE="${CODEX_CLI_ARCHIVE:-$APP_DIR/resources/codex-cli/${PLATFORM}-${ARCH}.tar.gz}"
  if [[ ! -f "$CODEX_CLI_ARCHIVE" || "${COPIS_REFRESH_CODEX_CLI:-0}" == '1' ]]; then
    CODEX_CLI_METADATA="$(mktemp "${TMPDIR:-/tmp}/copis-codex-cli-metadata.XXXXXX")"
    PREPARE_CODEX_ARGS=(--platform "$PLATFORM" --arch "$ARCH" --output "$CODEX_CLI_ARCHIVE" --metadata "$CODEX_CLI_METADATA")
    if [[ -n "$CODEX_CLI_BINARY" ]]; then
      PREPARE_CODEX_ARGS+=(--binary "$CODEX_CLI_BINARY")
    fi
    echo '[Copis] 正在准备专业模式核心组件 (codex-cli) 功能模块...'
    run_bun "$ROOT_DIR" '专业模式核心组件 (codex-cli) 功能模块准备失败' run prepare:codex-cli-module -- "${PREPARE_CODEX_ARGS[@]}"
    CODEX_CLI_VERSION="${CODEX_CLI_VERSION:-$(cd "$ROOT_DIR" && "$BUN_BIN" -e 'const metadata = JSON.parse(await Bun.file(process.argv[1]).text()); console.log(metadata.version)' "$CODEX_CLI_METADATA")}"
    rm -f "$CODEX_CLI_METADATA"
  fi
  if [[ ! -f "$CODEX_CLI_ARCHIVE" ]]; then
    fail "未找到专业模式核心组件 (codex-cli) 归档：$CODEX_CLI_ARCHIVE"
  fi
  CODEX_CLI_VERSION="${CODEX_CLI_VERSION:-0.154.0}"
fi

if [[ "$PLATFORM" == 'darwin' && "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
  CHROME_MODULE_OUTPUT="$APP_DIR/resources/chrome-desktop-cli/$PLATFORM-$ARCH.tar.gz"
  CHROME_PREPARE_ARGS=(--platform "$PLATFORM" --arch "$ARCH" --output "$CHROME_MODULE_OUTPUT")
  if [[ -n "$CHROME_DESKTOP_CLI_ARCHIVE" ]]; then
    if [[ "$CHROME_DESKTOP_CLI_ARCHIVE" != /* ]]; then
      CHROME_DESKTOP_CLI_ARCHIVE="$ROOT_DIR/$CHROME_DESKTOP_CLI_ARCHIVE"
    fi
    CHROME_PREPARE_ARGS+=(--archive "$CHROME_DESKTOP_CLI_ARCHIVE")
  elif [[ "$PLATFORM" != "$CURRENT_PLATFORM" || "$ARCH" != "$CURRENT_ARCH" ]]; then
    fail 'Chrome 桌面控制必须在本机 macOS 平台和架构准备，其他目标请提供 --chrome-desktop-cli-archive。'
  fi
  if [[ -n "$CHROME_DESKTOP_CLI_VERSION" ]]; then
    CHROME_PREPARE_ARGS+=(--version "$CHROME_DESKTOP_CLI_VERSION")
  fi
  run_bun "$ROOT_DIR" 'Chrome 桌面控制功能模块准备失败' run prepare:chrome-desktop-cli-module -- "${CHROME_PREPARE_ARGS[@]}"
  CHROME_DESKTOP_CLI_ARCHIVE="$CHROME_MODULE_OUTPUT"
fi

if [[ "$BUILD_APP" -eq 1 ]]; then
  if [[ "$PLATFORM" != "$CURRENT_PLATFORM" ]]; then
    fail '--build-app 只能构建当前平台的 Electron 应用。'
  fi
  echo '[Copis] 正在构建 Electron 应用（默认构建不包含 Rust API 与 COS 发布）...'
  if [[ "$CURRENT_PLATFORM" == 'darwin' ]]; then
    bash "$ROOT_DIR/build.sh"
  else
    run_bun "$APP_DIR" 'Electron 应用构建失败' run build
    run_bun "$APP_DIR" '运行时依赖同步失败' run sync:runtime-deps
    run_bun "$APP_DIR" 'Linux Electron 打包失败' scripts/package-electron-builder.ts --linux --"$ARCH"
  fi
fi

if [[ "$SKIP_PUBLISH" -eq 0 ]]; then
  if [[ -z "$PUBLIC_BASE_URL" ]]; then
    fail '发布功能模块需要 COS_PUBLIC_BASE_URL 或 --public-base-url。'
  fi

  RELEASE_ARGS=(
    --platform "$PLATFORM"
    --arch "$ARCH"
    --channel "$CHANNEL"
    --version "$VERSION"
    --client-min-version "$CLIENT_MIN_VERSION"
    --public-base-url "$PUBLIC_BASE_URL"
  )
  MANIFEST_OUTPUT="$APP_DIR/dist/functional-modules/manifest.json"
  if [[ "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--rust-binary "$RUST_BINARY")
  fi
  if [[ "$RUST_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--officecli-binary "$OFFICECLI_BINARY" --officecli-version "$OFFICECLI_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--node-runtime-archive "$NODE_RUNTIME_ARCHIVE" --node-runtime-version "$NODE_RUNTIME_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--alipay-bot-archive "$ALIPAY_BOT_ARCHIVE" --alipay-bot-version "$ALIPAY_BOT_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--playwright-core-archive "$PLAYWRIGHT_CORE_ARCHIVE" --playwright-core-version "$PLAYWRIGHT_CORE_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--python-runtime-archive "$PYTHON_RUNTIME_ARCHIVE" --python-runtime-version "$PYTHON_RUNTIME_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--agently-cli-archive "$AGENTLY_CLI_ARCHIVE" --agently-cli-version "$AGENTLY_CLI_VERSION")
  fi
  if [[ "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$CHROME_DESKTOP_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--dsh-archive "$DSH_ARCHIVE" --dsh-version "$DSH_VERSION")
  fi
  if [[ "$CODEX_CLI_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--codex-cli-archive "$CODEX_CLI_ARCHIVE" --codex-cli-version "$CODEX_CLI_VERSION")
  fi
  if [[ "$PLATFORM" == 'darwin' && "$RUST_ONLY" != '1' && "$OFFICECLI_ONLY" != '1' && "$NODE_RUNTIME_ONLY" != '1' && "$ALIPAY_BOT_ONLY" != '1' && "$PLAYWRIGHT_CORE_ONLY" != '1' && "$PYTHON_RUNTIME_ONLY" != '1' && "$AGENTLY_CLI_ONLY" != '1' && "$DSH_ONLY" != '1' && "$CODEX_CLI_ONLY" != '1' && "$BOT_ONLY" != '1' ]]; then
    RELEASE_ARGS+=(--chrome-desktop-cli-archive "$CHROME_DESKTOP_CLI_ARCHIVE")
    if [[ -n "$CHROME_DESKTOP_CLI_VERSION" ]]; then
      RELEASE_ARGS+=(--chrome-desktop-cli-version "$CHROME_DESKTOP_CLI_VERSION")
    fi
  fi
  if [[ "$CHROME_DESKTOP_CLI_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--chrome-desktop-cli)
  fi
  if [[ -n "$OBJECT_PREFIX_PATH" ]]; then
    RELEASE_ARGS+=(--prefix "$OBJECT_PREFIX_PATH")
  fi
  if [[ "$RUST_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--rust)
  fi
  if [[ "$OFFICECLI_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--officecli)
  fi
  if [[ "$NODE_RUNTIME_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--node-runtime)
  fi
  if [[ "$ALIPAY_BOT_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--alipay-bot)
  fi
  if [[ "$PLAYWRIGHT_CORE_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--playwright-core)
  fi
  if [[ "$PYTHON_RUNTIME_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--python-runtime)
  fi
  if [[ "$AGENTLY_CLI_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--agently-cli)
  fi
  if [[ "$DSH_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--dsh)
  fi
  if [[ "$CODEX_CLI_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--codex-cli)
  fi
  if [[ "$BOT_ONLY" == '1' ]]; then
    RELEASE_ARGS+=(--bot-runtime)
  fi

  echo '[Copis] 正在生成功能模块 manifest...'
  run_bun "$ROOT_DIR" '功能模块 manifest 构建失败' run build:functional-module-manifest -- "${RELEASE_ARGS[@]}" --output "$MANIFEST_OUTPUT"
  echo '[Copis] 正在发布功能模块二进制与 manifest 到 COS...'
  run_bun "$ROOT_DIR" '功能模块 COS 发布失败' run publish:functional-modules -- "${RELEASE_ARGS[@]}" --manifest-output "$MANIFEST_OUTPUT"
  PUBLISHED_MODULE_VERSIONS="$(cd "$ROOT_DIR" && "$BUN_BIN" -e '
    const [manifestPath, platform, arch] = process.argv.slice(1)
    const manifest = JSON.parse(await Bun.file(manifestPath).text())
    const modules = manifest.platforms?.[`${platform}-${arch}`]?.modules
    if (!modules || typeof modules !== "object") throw new Error(`最终 manifest 缺少平台: ${platform}-${arch}`)
    const versions = Object.entries(modules)
      .map(([name, artifact]) => `${name}=${artifact.version}`)
      .sort()
      .join(", ")
    if (!versions) throw new Error(`最终 manifest 缺少模块: ${platform}-${arch}`)
    console.log(versions)
  ' "$MANIFEST_OUTPUT" "$PLATFORM" "$ARCH")"
  echo "[Copis] 功能模块发布完成：$PLATFORM/$ARCH $PUBLISHED_MODULE_VERSIONS"
else
  echo '[Copis] 已跳过 COS 发布（--skip-publish）。'
fi

echo '[Copis] 部署流程完成。'
