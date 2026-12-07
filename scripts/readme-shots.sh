#!/usr/bin/env bash
# 重新生成 README / 文档里的静态截图。
#
# 依赖：Playwright 浏览器。截图写进 docs/screenshots/，请逐张过目后再提交。
set -euo pipefail
cd "$(dirname "$0")/.."

# Playwright 只扫描 e2e/，所以临时复制过去，结束时删掉。
cp scripts/readme-shots.spec.ts e2e/readme-shots.spec.ts
trap 'rm -f e2e/readme-shots.spec.ts' EXIT

npx playwright test e2e/readme-shots.spec.ts
ls -lh docs/screenshots/
