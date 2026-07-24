# 개발 모드로 실행한다. 파일을 저장하면 브라우저가 자동으로 새로고침된다.
# 평소 실행(start.ps1)과 달리 창을 띄운 채로 돌아가고, Ctrl+C로 끄면 서버도 같이 꺼진다.
# 워크트리에서 이 스크립트를 쓰면 그 워크트리의 코드가 뜬다 (자기 폴더 기준으로 동작).
$ErrorActionPreference = 'Stop'

$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

# .env에서 PORT 읽기 (없으면 3000)
$Port = 3000
$EnvPath = Join-Path $ProjectDir '.env'
if (Test-Path $EnvPath) {
    $PortLine = Select-String -Path $EnvPath -Pattern '^PORT=' | Select-Object -Last 1
    if ($PortLine) {
        $Value = ($PortLine.Line -split '=', 2)[1].Trim()
        if ($Value -match '^\d+$') { $Port = [int]$Value }
    }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host 'Node.js가 필요합니다. https://nodejs.org 에서 설치한 뒤 다시 실행해주세요.'
    exit 1
}

# .env 확인 (워크트리에는 .env가 안 따라오므로 여기서 걸리는 경우가 많다)
if (-not (Test-Path $EnvPath)) {
    Copy-Item (Join-Path $ProjectDir '.env.example') $EnvPath
    Write-Host ''
    Write-Host '.env 파일이 없어서 새로 만들었습니다.'
    Write-Host "  $EnvPath"
    Write-Host '이 파일을 열어 OPENAI_API_KEY=sk-... 를 채운 뒤 다시 실행해주세요.'
    Write-Host '(원래 폴더의 .env를 그대로 복사해 와도 됩니다.)'
    Start-Process notepad.exe $EnvPath
    exit 1
}

if (-not (Test-Path (Join-Path $ProjectDir 'node_modules'))) {
    Write-Host '의존성 설치 중... (최초 1회, 몇 분 걸릴 수 있습니다)'
    & npm install
    if ($LASTEXITCODE -ne 0) { Write-Host '의존성 설치(npm install)에 실패했습니다.'; exit 1 }
}

$InUse = $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
if ($InUse) {
    Write-Host ''
    Write-Host "포트 $Port 를 이미 다른 서버가 쓰고 있습니다."
    Write-Host '원래 폴더의 서버가 켜져 있으면 그 화면이 보여서 헷갈립니다.'
    Write-Host "이 폴더의 .env에 PORT=3001 처럼 다른 번호를 넣고 다시 실행해주세요."
    exit 1
}

# 서버가 실제로 뜨면 브라우저를 연다 (npm run dev는 아래에서 이 창을 붙잡고 돌기 때문에 따로 띄운다)
Start-Process powershell -ArgumentList @(
    '-NoProfile', '-WindowStyle', 'Hidden', '-Command',
    "while (-not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { Start-Sleep -Milliseconds 300 }; Start-Process 'http://localhost:$Port'"
)

Write-Host ''
Write-Host "개발 모드로 시작합니다: http://localhost:$Port"
Write-Host '파일을 저장하면 브라우저가 자동으로 새로고침됩니다. 끄려면 이 창에서 Ctrl+C 를 누르세요.'
Write-Host ''

& npm run dev
