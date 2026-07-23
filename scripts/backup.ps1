# 프로젝트 코드(대화/수정사항 반영본)를 주기적으로 GitHub에 백업한다. (윈도우용)
# 생성된 사진(outputs/, uploads/)과 .env는 .gitignore로 제외되어 절대 올라가지 않는다.
# macOS의 scripts/backup.sh와 같은 역할을 합니다.
$ErrorActionPreference = 'Stop'

$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

$LogPath = Join-Path $PSScriptRoot 'backup.log'

function Write-Log($message) {
    $Line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $message"
    Write-Host $Line
    Add-Content -Path $LogPath -Value $Line -Encoding UTF8
}

& git add -A

& git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Log '변경사항 없음, 백업 건너뜀'
    exit 0
}

& git commit -m "auto backup: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
if ($LASTEXITCODE -ne 0) { Write-Log '커밋 실패'; exit 1 }

& git push
if ($LASTEXITCODE -ne 0) { Write-Log '푸시 실패 (네트워크/인증 확인 필요)'; exit 1 }

Write-Log '백업 완료'
