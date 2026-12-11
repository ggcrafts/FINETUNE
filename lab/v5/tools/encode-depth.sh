#!/usr/bin/env bash
# FineTune V5 lab — phase 4: pack the Blender color + depth sequences into ONE web video.
# Top half = color, bottom half = depth (gray, white = near), so the two can never drift apart in the browser.
#
#   bash lab/v5/tools/encode-depth.sh [first] [last]      (defaults: 101 190, the full 3 s loop)
#
# Source: lab/v5/source/depth-scene/{color/NNNN.png, depth/depthNNNN.png}  (see notas.txt there)
# Output: lab/v5/media/relief-loop.webm   (960×1080 VP9, 30 fps, no audio)
set -euo pipefail
cd "$(dirname "$0")/.."
FIRST=${1:-101}
LAST=${2:-190}
N=$((LAST - FIRST + 1))
SRC=source/depth-scene
W=960; H=540

ffmpeg -v error -y \
  -framerate 30 -start_number "$FIRST" -i "$SRC/color/%04d.png" \
  -framerate 30 -start_number "$FIRST" -i "$SRC/depth/depth%04d.png" \
  -filter_complex "[0:v]scale=${W}:${H}:flags=lanczos,format=yuv420p[c];[1:v]scale=${W}:${H}:flags=area,format=gray,format=yuv420p[d];[c][d]vstack=2,trim=end_frame=${N}[v]" \
  -map "[v]" -an -c:v libvpx-vp9 -crf 30 -b:v 0 -row-mt 1 -deadline good -cpu-used 2 \
  -g "$N" -pix_fmt yuv420p media/relief-loop.webm

ls -l media/relief-loop.webm
echo "frames $FIRST–$LAST ($N)"
