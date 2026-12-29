#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v pnpm >/dev/null 2>&1; then
  echo "Error: pnpm no está instalado o no está en PATH." >&2
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Instalando dependencias con pnpm..."
  pnpm install
fi

echo "Iniciando Aircast en modo desarrollo (Tauri)..."
exec pnpm tauri:dev "$@"
