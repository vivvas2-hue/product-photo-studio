# 더블클릭 실행 파일(.bat, .vbs)이 공통으로 호출하는 시작 스크립트 (윈도우용)
# macOS의 scripts/start.sh와 같은 역할을 합니다.
$ErrorActionPreference = 'Stop'

function Show-Alert($message) {
    (New-Object -ComObject WScript.Shell).Popup($message, 0, '제품사진스튜디오', 48) | Out-Null
}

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

# Node.js 확인
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Show-Alert "Node.js가 필요합니다.`n`nnode 명령을 찾을 수 없습니다. https://nodejs.org 에서 설치한 뒤 다시 실행해주세요."
    exit 1
}

# .env 확인 (없으면 예시 파일로 만들고 안내)
if (-not (Test-Path $EnvPath)) {
    Copy-Item (Join-Path $ProjectDir '.env.example') $EnvPath
    Show-Alert ".env 파일이 없어서 새로 만들었습니다.`n`n$EnvPath`n`n이 파일을 열어 OPENAI_API_KEY=sk-... 를 채운 뒤 다시 실행해주세요."
    Start-Process notepad.exe $EnvPath
    exit 1
}

# 최초 1회 의존성 설치
if (-not (Test-Path (Join-Path $ProjectDir 'node_modules'))) {
    Write-Host '의존성 설치 중... (최초 1회)'
    & npm install
    if ($LASTEXITCODE -ne 0) {
        Show-Alert '의존성 설치(npm install)에 실패했습니다.'
        exit 1
    }
}

function Test-PortListening($p) {
    $null -ne (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue)
}

if (Test-PortListening $Port) {
    Write-Host "서버가 이미 실행 중입니다. (포트 $Port)"
} else {
    Write-Host '서버 시작 중...'
    $LogPath = Join-Path $ProjectDir 'scripts\server.log'
    Start-Process -FilePath 'cmd.exe' `
        -ArgumentList '/c', "npm start > `"$LogPath`" 2>&1" `
        -WorkingDirectory $ProjectDir -WindowStyle Hidden

    # 포트가 실제로 열릴 때까지 최대 30초 대기
    $Waited = 0
    while (-not (Test-PortListening $Port) -and $Waited -lt 30) {
        Start-Sleep -Milliseconds 500
        $Waited += 0.5
    }
    if (-not (Test-PortListening $Port)) {
        Show-Alert "서버가 시작되지 않았습니다.`n`n로그를 확인해주세요:`n$LogPath"
        exit 1
    }
}

Start-Process "http://localhost:$Port"
