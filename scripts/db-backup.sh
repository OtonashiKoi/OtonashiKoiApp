#!/bin/sh
# Encrypted manual snapshot. No game history maintenance.
set -eu
PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$PROJECT_DIR"
exec node scripts/run-vault-backup.js --now
