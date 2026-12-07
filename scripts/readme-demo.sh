#!/usr/bin/env bash
# 录制并压缩 README 首屏的操作动图（docs/screenshots/demo.gif）。
#
# 依赖：Playwright 浏览器 + ffmpeg。录制用真实操作，不做剪辑拼接。
# 平时不跑；需要重新生成时执行：
#   bash scripts/readme-demo.sh
set -euo pipefail
cd "$(dirname "$0")/.."

# Playwright 只扫描 e2e/，所以临时复制过去，结束时删掉。
cp scripts/readme-demo.spec.ts e2e/readme-demo.spec.ts
trap 'rm -f e2e/readme-demo.spec.ts' EXIT

npx playwright test e2e/readme-demo.spec.ts

VIDEO=$(find test-results -name 'video.webm' | head -1)
if [[ -z "$VIDEO" ]]; then
  echo "没有找到录制的视频，检查 test-results/ 目录。" >&2
  exit 1
fi

# 剪掉开头的加载段，1.15 倍速，600px 宽、7fps、96 色调色板：
# 这样既看得清操作，又能控制在 3MB 以内，适合放在 README 首屏。
ffmpeg -v error -y -ss 3.5 -t 15 -i "$VIDEO" \
  -vf "setpts=PTS/1.15,fps=7,scale=600:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5" \
  docs/screenshots/demo.gif

ls -lh docs/screenshots/demo.gif
