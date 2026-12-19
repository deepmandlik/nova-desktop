#!/bin/zsh
# Run the whole Nova app from source (Electron + engine) to try changes before a release.
#   ./dev.sh           normal run, hot reload for the UI
#   ./dev.sh --finder  same, but with the bare PATH an app gets when opened from Finder,
#                      so bugs like "Claude Code is not installed" show up here first
set -e
cd "$(dirname "$0")"
[ -x engine/.venv/bin/python ] || (cd engine && python3 -m venv .venv && .venv/bin/pip install -q -e ".[dev]")
[ -d apps/desktop/node_modules ] || (cd apps/desktop && npm install)
cd apps/desktop
if [ "$1" = "--finder" ]; then
  NODE_DIR="$(dirname "$(command -v node)")"
  exec env -i HOME="$HOME" USER="$USER" TERM="$TERM" PATH="/usr/bin:/bin:/usr/sbin:/sbin:$NODE_DIR" npm run dev
fi
exec npm run dev
