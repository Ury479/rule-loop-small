#!/bin/zsh
set -eu
export PATH="/opt/homebrew/bin:/opt/homebrew/opt/postgresql@17/bin:/usr/local/bin:$PATH"
SCRIPT_DIRECTORY="$(cd -- "$(dirname -- "$0")" && pwd)"
cd "$SCRIPT_DIRECTORY/.."
node scripts/local-presentation.mjs
