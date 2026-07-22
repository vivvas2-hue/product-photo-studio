#!/bin/bash
# 더블클릭 실행 파일(.command, .app)이 공통으로 호출하는 시작 스크립트
set -euo pipefail

# Finder에서 더블클릭 실행 시 PATH가 최소 상태이므로 node/npm 위치를 직접 추가
export PATH="/usr/local/bin:/opt/homebrew/bin:$HOME/.local/bin:$PATH"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

PORT=3000
if [ -f .env ]; then
  ENV_PORT=$(grep -E '^PORT=' .env | tail -1 | cut -d '=' -f2 | tr -d '[:space:]')
  if [ -n "$ENV_PORT" ]; then PORT="$ENV_PORT"; fi
fi

if ! /usr/bin/env node -e "" >/dev/null 2>&1; then
  osascript -e 'display alert "Node.js가 필요합니다" message "node 명령을 찾을 수 없습니다. Node.js를 설치한 뒤 다시 실행해주세요."'
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "의존성 설치 중... (최초 1회)"
  npm install
fi

if ! /usr/sbin/lsof -i ":$PORT" -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo "서버 시작 중..."
  nohup npm start > scripts/server.log 2>&1 &
  disown
  sleep 2
else
  echo "서버가 이미 실행 중입니다."
fi

open "http://localhost:$PORT"
