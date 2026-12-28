#!/bin/sh
# Rebuild the sculpts. Needs Python with numpy and bpy.
cd "$(dirname "$0")/../.."; for f in "$@"; do python3 tools/sculpt/$f.py src/assets/craft & done; wait
