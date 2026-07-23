# 제품 사진 스튜디오 (로컬)

제품 사진 + 레퍼런스 배경 사진을 넣으면, 제품 디테일을 그대로 유지한 채 레퍼런스 분위기를 참고한 배경 속에 배치된 다각도 컨셉 사진 5장(이상)을 생성합니다.

## 1. OpenAI API 키 발급 방법

1. https://platform.openai.com 접속 후 로그인/회원가입
2. 우측 상단 프로필 → **API keys** 메뉴 진입 (또는 https://platform.openai.com/api-keys)
3. **Create new secret key** 클릭 → 이름 입력 후 생성 → 표시되는 키(`sk-...`)를 즉시 복사 (다시 볼 수 없음)
4. **Billing** 메뉴에서 결제 수단을 등록하고 최소 크레딧을 충전해야 이미지 생성 API가 동작합니다 (https://platform.openai.com/settings/organization/billing)
5. 이 프로젝트 루트의 `.env` 파일(아래 2번 참고)에 키를 붙여넣습니다.

> gpt-image-1 이미지 편집(합성) 기능은 유료 API 사용량에 따라 과금됩니다. 5장 생성 = API 호출 5회입니다.

## 2. 로컬 실행

서버 코드(`server.js`, `src/`)는 순수 Node.js라 macOS/윈도우 모두 수정 없이 동일하게 동작합니다. 실행 방법만 OS별로 다릅니다.

**macOS**

```bash
cd ~/product-photo-studio
cp .env.example .env
# .env 파일을 열어 OPENAI_API_KEY=sk-... 를 채워넣기

npm install
npm start
```

**윈도우** (PowerShell)

```powershell
cd $HOME\product-photo-studio
Copy-Item .env.example .env
notepad .env   # OPENAI_API_KEY=sk-... 를 채워넣고 저장

npm install
npm start
```

브라우저에서 http://localhost:3000 접속.

## 2-1. 더블클릭으로 실행하기 (매번 터미널 명령 없이)

최초 1회 `.env`에 API 키를 넣은 뒤에는 아래 파일만 더블클릭하면 됩니다. 어느 것이든 서버가 이미 켜져 있으면 새로 켜지 않고 브라우저만 다시 엽니다.

**macOS**

- **`제품사진스튜디오.app`** — Finder에서 더블클릭하면 터미널 창 없이 조용히 서버를 켜고 기본 브라우저로 바로 접속합니다. (Finder에서 처음 열 때 "확인되지 않은 개발자" 경고가 뜨면 아이콘 우클릭 → 열기)
- **`제품사진스튜디오 실행.command`** — 터미널 창을 띄운 채 실행 로그를 보면서 켜고 싶을 때 사용합니다.

`제품사진스튜디오.app`은 빌드 산출물이라 git에는 올라가지 않습니다(`scripts/launcher.applescript`가 원본). 다른 맥에서 다시 만들려면:

```bash
cd ~/product-photo-studio
osacompile -o "제품사진스튜디오.app" scripts/launcher.applescript
```

**윈도우**

- **`제품사진스튜디오.vbs`** — 더블클릭하면 검은 창 없이 조용히 서버를 켜고 기본 브라우저로 바로 접속합니다. (맥의 `.app`에 해당)
- **`제품사진스튜디오 실행.bat`** — 명령 프롬프트 창을 띄운 채 실행 로그를 보면서 켜고 싶을 때 사용합니다. (맥의 `.command`에 해당)

둘 다 `scripts/start.ps1`을 호출하며, 빌드 과정 없이 git에 그대로 포함되어 있습니다. `start.ps1`은 다음을 자동 처리합니다:

1. `.env`가 없으면 `.env.example`로 만들어주고 메모장을 띄운 뒤 종료 (키를 채우고 다시 실행)
2. `node_modules`가 없으면 `npm install` 자동 실행
3. `.env`의 `PORT` 값을 읽어 해당 포트가 이미 열려 있는지 확인
4. 서버를 숨김 실행하고, 포트가 실제로 열릴 때까지 최대 30초 대기한 뒤 브라우저 열기
5. 실패 시 팝업으로 원인과 로그 위치(`scripts/server.log`) 안내

> Node.js가 설치되어 있지 않으면 안내 팝업이 뜹니다. https://nodejs.org 에서 LTS 버전을 설치하세요.

## 3. 사용 방법 (섹션별)

1. **사진 업로드 → AI 자동 분석** — 각도별로 찍어둔 실제 제품 사진들과 레퍼런스 배경 사진 1장을 올린 뒤 **"AI로 제품 정보 자동 채우기"** 버튼을 누르면, GPT Vision이 사진을 보고 제품 종류/구성·개수/재질·디테일/수량 규칙/배경 분위기를 자동으로 채워줍니다. 단, **정확한 치수(mm)는 사진만으로 알 수 없어서 추측하지 않습니다** — 치수가 있다면 "제품 스펙/설명 붙여넣기" 칸에 붙여넣어야 반영되고, 없으면 그 칸만 직접 입력하면 됩니다. 사진은 드래그앤드롭으로도 올릴 수 있습니다.
2. **제품 정보(프리셋)** — 위에서 자동 채워진 값을 확인/수정만 하면 됩니다. 자주 쓰는 제품은 저장해두고 드롭다운으로 재사용하세요. 섹션 상단에는 **최근 입력한 제품 디테일이 최대 3개까지** 자동으로 남아있어 클릭 한 번으로 다시 불러올 수 있습니다(저장 버튼 없이 AI 분석/생성 시점마다 자동 기록).
3. **촬영 앵글** — 원하는 앵글을 자유롭게 추가/삭제합니다. 특정 사진을 앵글에 지정할 필요는 없습니다 — 1번에서 올린 제품 사진 전부 + 레퍼런스 사진을 모든 앵글이 동일하게 참고합니다.
4. **생성** — 버튼을 누르면 모든 앵글을 **동시에(완전 병렬로)** 생성합니다. 완료된 사진은 전체를 기다리지 않고 바로바로 갤러리에 나타납니다. 실패한 항목은 상태에 마우스를 올리면 원인이 보입니다.
5. **결과 갤러리** — 썸네일 클릭 시 전체화면으로 확대(좌우 화살표/ESC로 이동·닫기 가능).

## 3-1. 자주 만나는 오류

- **`429 quota exceeded`** — 코드 문제가 아니라 OpenAI 계정에 결제 수단/크레딧이 없는 경우입니다. https://platform.openai.com/settings/organization/billing 에서 카드 등록 후 충전하세요.
- **AI 자동 분석/이미지 생성이 전부 실패로 뜸** — 대부분 API 키 미설정 또는 위 크레딧 문제입니다. 상단 배지가 "API 키 연결됨"인지 먼저 확인하세요.

## 4. 디테일 재현 방식과 한계 (꼭 읽어주세요)

매 앵글마다 **업로드한 제품 사진 전부 + 레퍼런스 사진**을 함께 참고 이미지로 첨부합니다. 이때 프롬프트에서 두 종류의 이미지 역할을 명확히 구분합니다: 제품 사진들은 "제품의 형태·색상·재질만 참고하고 그 안의 배경은 완전히 무시"하도록, 레퍼런스 사진은 "분위기·구조만 참고하고 그 안의 가구는 무시"하도록 지시합니다. 이 구분이 없으면 제품 사진에 찍힌 기존 배경이 새 배경보다 더 강하게 반영되어 레퍼런스가 잘 안 먹히는 문제가 있었는데, 이 방식으로 해결했습니다. 제품 사진을 여러 각도로 올릴수록 AI가 입체적 형태를 더 정확히 파악해서 결과가 좋아집니다.

**중요한 한계**: 실제로 촬영하지 않은 새 각도는 AI가 기존 사진들을 참고해서 새로 그려내는 것이기 때문에, 어떤 방식으로도 원본과 픽셀 단위로 100% 동일하게 만들 수는 없습니다. 다리 굵기, 박음질선 같은 미세한 디테일이 아주 근소하게 달라질 수 있습니다. (반대로, 실제로 촬영한 각도와 정확히 똑같은 사진을 원한다면 애초에 이 도구로 새로 만들 이유가 없습니다 — 원본 사진을 그대로 쓰면 됩니다.)

## 4-1. 출력 비율

"제품 정보" 섹션의 "출력 비율"에서 9:16 / 3:4 / 4:5 / 1:1 / 5:4 / 4:3 / 3:2 / 16:9 중 선택할 수 있습니다. gpt-image-1은 실제로는 세 가지 크기(1024x1024, 1024x1536, 1536x1024)만 생성하지만, 그중 가장 가까운 크기로 생성한 뒤 서버에서 선택한 비율에 정확히 맞춰 센터 크롭하므로 최종 결과물은 선택한 비율과 정확히 일치합니다.

레퍼런스 사진 속 대형 소품(가구 등, 제품 자체는 제외)은 프롬프트 규칙상 그대로 복제하지 않고 다른 소품으로 새로 구성하도록 지시합니다. 5장은 서로 독립적으로 병렬 생성되므로 배경이 매우 비슷한 톤으로는 나오지만 완전히 동일한 픽셀은 아닙니다.

## 5. 코드(대화 반영본) 자동 백업 — 사진은 백업하지 않음

- `outputs/`(생성된 사진), `uploads/`, `.env`는 `.gitignore`에 포함되어 있어 **자동 백업 대상이 아닙니다.** 필요한 사진은 직접 골라서 따로 보관하세요.
- 백업 스크립트는 프로젝트 코드 변경사항만 감지해 커밋/푸시하며, 변경이 없으면 아무것도 하지 않습니다.

**macOS** — `scripts/backup.sh`

- `launchd`로 1시간마다 자동 실행되도록 등록되어 있습니다 (`~/Library/LaunchAgents/com.jiwon.product-photo-studio.backup.plist`).
- 수동 실행: `bash scripts/backup.sh`
- 백업 로그 확인: `cat ~/product-photo-studio/scripts/backup.log`

**윈도우** — `scripts/backup.ps1`

- 작업 스케줄러에 `ProductPhotoStudioBackup` 작업으로 1시간마다 실행되도록 등록되어 있습니다.
- 수동 실행: `powershell -ExecutionPolicy Bypass -File scripts\backup.ps1`
- 백업 로그 확인: `Get-Content scripts\backup.log -Tail 20`
- 등록 상태 확인: `Get-ScheduledTask ProductPhotoStudioBackup`
- 즉시 한 번 실행: `Start-ScheduledTask ProductPhotoStudioBackup`
- 등록 해제: `Unregister-ScheduledTask ProductPhotoStudioBackup -Confirm:$false`

다른 윈도우 PC에서 새로 등록하려면 (PowerShell):

```powershell
$Script = "$HOME\product-photo-studio\scripts\backup.ps1"
$Action = New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$Script`"" `
    -WorkingDirectory (Split-Path -Parent (Split-Path -Parent $Script))
$Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) `
    -RepetitionInterval (New-TimeSpan -Hours 1) -RepetitionDuration (New-TimeSpan -Days 3650)
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'ProductPhotoStudioBackup' -Action $Action -Trigger $Trigger `
    -Settings $Settings -Principal $Principal -Description '제품사진스튜디오 코드 자동 백업 (1시간마다)'
```

> `-RepetitionDuration`에 `[TimeSpan]::MaxValue`를 넣으면 "값이 범위를 벗어남" 오류가 납니다. 위처럼 충분히 긴 유한 기간(3650일)을 쓰세요.

## 6. 폴더 구조 (섹션별로 나뉘어 있어 수정이 쉬움)

```
server.js                 서버 진입점
src/routes/config.js      API 키 상태 확인
src/routes/presets.js     제품 프리셋 저장/조회
src/routes/generate.js    생성 작업 시작/진행상황 조회
src/routes/analyze.js     제품 사진을 GPT Vision으로 분석해 프리셋 필드 자동 채우기
src/promptBuilder.js      프롬프트 템플릿 (여기만 수정하면 문구 전체 조정 가능)
src/imageClient.js        OpenAI 이미지 편집(다중 참고 이미지) API 호출
src/jobStore.js           생성 작업 진행상황 저장(메모리)
data/presets.json         저장된 제품 프리셋 목록
public/index.html         화면 섹션 구성
public/js/*.js            섹션별 프론트엔드 로직 (파일당 한 섹션)

[macOS 전용]
scripts/backup.sh         깃허브 자동 백업 스크립트
scripts/start.sh          더블클릭 실행 파일들이 공통으로 호출하는 서버 기동 스크립트
scripts/launcher.applescript  제품사진스튜디오.app의 원본 소스 (osacompile로 빌드)
제품사진스튜디오 실행.command  터미널에서 로그 보면서 실행할 때 더블클릭
제품사진스튜디오.app       조용히 백그라운드로 실행할 때 더블클릭 (git에는 미포함, 위 소스로 재생성)

[윈도우 전용]
scripts/backup.ps1        깃허브 자동 백업 스크립트 (backup.sh와 동일 역할)
scripts/start.ps1         더블클릭 실행 파일들이 공통으로 호출하는 서버 기동 스크립트 (start.sh와 동일 역할)
제품사진스튜디오 실행.bat  명령 프롬프트 창에서 로그 보면서 실행할 때 더블클릭
제품사진스튜디오.vbs      조용히 백그라운드로 실행할 때 더블클릭
```

> **`.ps1` 파일을 수정할 때 주의** — Windows PowerShell 5.1은 BOM이 없는 파일을 시스템 ANSI 코드페이지로 읽기 때문에, UTF-8 BOM 없이 저장하면 스크립트 안의 한글이 깨집니다. 메모장/VS Code에서 "UTF-8 with BOM"으로 저장하세요.
