#!/usr/bin/env bash
# 构建 macOS 版必须在 macOS 主机上运行：
# electron-builder 会直接拒绝在 Linux / Windows 上构建 macOS 目标，
# DMG、代码签名和公证也都依赖 macOS 工具链。
set -euo pipefail
cd "$(dirname "$0")/.."

npm ci
npm run build

# 没有开发者证书时产出未签名包；有证书时 electron-builder 会自动签名。
npx electron-builder --mac dmg zip --x64 --arm64

echo
echo "产物在 release/：GameNote-Studio-<version>-x64.dmg / -arm64.dmg 等。"
echo "未签名的包在 macOS 上首次打开需要右键 → 打开，或到「隐私与安全性」里允许。"
