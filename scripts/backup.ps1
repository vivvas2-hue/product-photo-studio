# 프로젝트 코드(대화/수정사항 반영본)를 주기적으로 GitHub에 백업한다. (윈도우용)
# 생성된 사진(outputs/, uploads/)과 .env는 .gitignore로 제외되어 절대 올라가지 않는다.
#
# [워크트리]
# 예약 작업은 이 스크립트 하나만 부르지만, git worktree list로 워크트리 전체를 매번
# 조회해서 각각 커밋·푸시한다. 그래서 새 워크트리를 만들어도 예약 작업을 새로 등록할
# 필요가 없다. 워크트리마다 브랜치가 다르므로 각자 자기 브랜치로 올라간다.
$ErrorActionPreference = 'Stop'

$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

$LogPath = Join-Path $PSScriptRoot 'backup.log'

function Write-Log($message) {
    $Line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $message"
    Write-Host $Line
    Add-Content -Path $LogPath -Value $Line -Encoding UTF8
}

# git worktree list --porcelain 출력에서 'worktree <경로>' 줄만 뽑는다.
# 첫 줄은 항상 메인 워크트리다.
$Worktrees = @()
foreach ($Line in (& git worktree list --porcelain)) {
    if ($Line -like 'worktree *') {
        $Worktrees += $Line.Substring('worktree '.Length)
    }
}

if ($Worktrees.Count -eq 0) {
    Write-Log '워크트리를 찾지 못했습니다. git 저장소가 맞는지 확인하세요.'
    exit 1
}

$Stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
$Failed = 0

foreach ($Worktree in $Worktrees) {
    $Name = Split-Path -Leaf $Worktree

    if (-not (Test-Path $Worktree)) {
        Write-Log "$Name : 폴더가 없어 건너뜁니다 (git worktree prune 필요할 수 있음)"
        continue
    }

    # 브랜치 없이 특정 커밋만 꺼내둔 상태(detached HEAD)면 올릴 곳이 없다.
    $Branch = (& git -C $Worktree rev-parse --abbrev-ref HEAD).Trim()
    if ($Branch -eq 'HEAD') {
        Write-Log "$Name : 브랜치가 아닌 상태(detached HEAD)라 건너뜁니다"
        continue
    }

    & git -C $Worktree add -A

    & git -C $Worktree diff --cached --quiet
    if ($LASTEXITCODE -eq 0) {
        Write-Log "$Name ($Branch) : 변경사항 없음, 백업 건너뜀"
        continue
    }

    & git -C $Worktree commit -m "auto backup: $Stamp"
    if ($LASTEXITCODE -ne 0) {
        Write-Log "$Name ($Branch) : 커밋 실패"
        $Failed++
        continue
    }

    & git -C $Worktree push
    if ($LASTEXITCODE -ne 0) {
        # 새로 만든 브랜치는 아직 원격에 짝이 없어서 그냥 push가 실패한다. 이때만 -u로 만들어준다.
        & git -C $Worktree push -u origin $Branch
        if ($LASTEXITCODE -ne 0) {
            Write-Log "$Name ($Branch) : 푸시 실패 (네트워크/인증 확인 필요) - 커밋은 로컬에 남아 있습니다"
            $Failed++
            continue
        }
    }

    Write-Log "$Name ($Branch) : 백업 완료"
}

if ($Failed -gt 0) { exit 1 }
