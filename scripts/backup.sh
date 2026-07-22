#!/bin/bash
# 프로젝트 코드(대화/수정사항 반영본)를 주기적으로 GitHub에 백업한다.
# 생성된 사진(outputs/, uploads/)과 .env는 .gitignore로 제외되어 절대 올라가지 않는다.
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GIT="/usr/bin/git"

cd "$PROJECT_DIR"

"$GIT" add -A

if "$GIT" diff --cached --quiet; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 변경사항 없음, 백업 건너뜀"
  exit 0
fi

"$GIT" commit -m "auto backup: $(date '+%Y-%m-%d %H:%M:%S')"
"$GIT" push
echo "[$(date '+%Y-%m-%d %H:%M:%S')] 백업 완료"
