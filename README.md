# 제품 사진 스튜디오 (로컬 · 윈도우)

제품 사진 + 레퍼런스 배경 사진을 넣으면, 제품 디테일을 그대로 유지한 채 레퍼런스 분위기를 참고한 배경 속에 배치된 다각도 컨셉 사진 5장(이상)을 생성합니다.

> 이 프로젝트는 **윈도우 전용**입니다. 원래 macOS에서 만들었고 맥용 실행 스크립트(`start.sh`, `backup.sh`, `launcher.applescript`, `.command`)가 있었지만, 윈도우 한 대만 쓰기로 하면서 제거했습니다. 필요해지면 git 히스토리(커밋 `2e78ce9` 이전)에서 되살릴 수 있습니다.

## 1. 처음 세팅 (최초 1회)

### 1-1. Node.js 설치

https://nodejs.org 에서 **LTS** 버전을 받아 설치합니다. 설치 확인:

```powershell
node -v
```

### 1-2. OpenAI API 키 발급

1. https://platform.openai.com/api-keys 접속 → 로그인/회원가입
2. **Create new secret key** → 이름 입력 → 생성
3. 표시된 키(`sk-...`)를 **즉시 복사** — 창을 닫으면 다시 볼 수 없습니다
4. https://platform.openai.com/settings/organization/billing 에서 **결제 수단 등록 + 크레딧 충전**
   → 이 단계를 건너뛰면 키가 정상이어도 `429 quota exceeded`가 납니다

> gpt-image-1 이미지 편집(합성) 기능은 유료 API 사용량에 따라 과금됩니다. 5장 생성 = API 호출 5회입니다.

### 1-3. 키를 `.env`에 등록

`.env` 파일을 **열어서 수정**합니다. (탐색기에서 새로 만들지 마세요 — 아래 주의사항 참고)

```powershell
notepad "$HOME\product-photo-studio\.env"
```

`OPENAI_API_KEY=` 뒤에 키를 붙여넣고 `Ctrl+S`:

```
OPENAI_API_KEY=sk-proj-여기에붙여넣기
PORT=3000
```

키가 화면에 보이는 게 싫다면 메모장 대신 이 방법도 됩니다 (입력값이 화면에도, 명령 기록에도 남지 않습니다):

```powershell
cd $HOME\product-photo-studio
$sec = Read-Host "OpenAI API 키 붙여넣기" -AsSecureString
$k = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
$u = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText("$PWD\.env", ([IO.File]::ReadAllText("$PWD\.env",$u) -replace '(?m)^OPENAI_API_KEY=.*', "OPENAI_API_KEY=$k"), $u)
```

**`.env` 관련 주의사항**

- **탐색기에서 만들지 마세요.** 윈도우가 확장자를 숨기고 있으면 우클릭 → 새로 만들기로 만든 파일은 실제로 `.env.txt`가 되고, 탐색기에는 `.env`로 보여서 원인을 찾기 어렵습니다. 파일이 없다면 `Copy-Item .env.example .env`로 만드세요. (`제품사진스튜디오.vbs`를 그냥 실행해도 자동으로 만들어줍니다.)
- 확장자를 항상 보이게 하려면: `Set-ItemProperty 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced' HideFileExt 0` 후 `Stop-Process -Name explorer -Force`
- **인코딩·줄바꿈은 신경 쓰지 않아도 됩니다.** 메모장의 UTF-8 BOM 유무, CRLF 줄바꿈, 키를 따옴표로 감싼 경우, 앞뒤 공백 — dotenv 16.6.1에서 전부 정상 파싱되는 것을 확인했습니다.
- **`.env`는 `.gitignore`에 있어 절대 깃허브에 올라가지 않습니다.** 저장소가 public이므로 키는 반드시 `.env`에만 두고, 코드 안에 직접 적지 마세요.

### 1-4. 의존성 설치

```powershell
cd $HOME\product-photo-studio
npm install
```

## 2. 실행하기

**`제품사진스튜디오.vbs` 를 더블클릭하세요.** 검은 창 없이 조용히 서버를 켜고 기본 브라우저로 http://localhost:3000 을 엽니다.

실행 로그를 보면서 켜고 싶으면 **`제품사진스튜디오 실행.bat`** 을 더블클릭합니다. 명령 프롬프트 창에 진행 상황이 표시됩니다.

두 파일 모두 `scripts/start.ps1`을 호출하며, 다음을 자동 처리합니다:

1. Node.js가 없으면 안내 팝업을 띄우고 종료
2. `.env`가 없으면 `.env.example`로 만들어주고 메모장을 띄운 뒤 종료 (키를 채우고 다시 실행)
3. `node_modules`가 없으면 `npm install` 자동 실행
4. `.env`의 `PORT` 값을 읽어 해당 포트가 이미 열려 있는지 확인 — 켜져 있으면 새로 켜지 않고 브라우저만 다시 엽니다
5. 서버를 숨김 실행하고, 포트가 실제로 열릴 때까지 최대 30초 대기한 뒤 브라우저 열기
6. 실패 시 팝업으로 원인과 로그 위치(`scripts/server.log`) 안내

터미널에서 직접 띄우려면:

```powershell
cd $HOME\product-photo-studio
npm start
```

### 서버 끄기 / 재시작

**`.env`를 수정하면 반드시 재시작해야 반영됩니다.** 서버는 켜질 때 `.env`를 한 번만 읽습니다.

```powershell
Get-Process node -ErrorAction SilentlyContinue | Stop-Process
```

그 다음 `제품사진스튜디오.vbs`를 다시 더블클릭.

### 키가 제대로 등록됐는지 확인

화면 상단 배지가 **"API 키 연결됨"** 이면 성공입니다. 명령으로 확인하려면:

```powershell
(Invoke-WebRequest http://localhost:3000/api/config/status -UseBasicParsing).Content
```

`{"hasApiKey":true}` 가 나와야 합니다. `false`면 `.env`에 키가 비어 있거나, 수정 후 서버를 재시작하지 않은 것입니다.

## 3. 사용 방법 (섹션별)

1. **사진 업로드 → AI 자동 분석** — 각도별로 찍어둔 실제 제품 사진들과 레퍼런스 배경 사진 1장을 올린 뒤 **"AI로 제품 정보 자동 채우기"** 버튼을 누르면, GPT Vision이 사진을 보고 제품 종류/구성·개수/재질·디테일/수량 규칙/배경 분위기를 자동으로 채워줍니다. 단, **정확한 치수(mm)는 사진만으로 알 수 없어서 추측하지 않습니다** — 치수가 있다면 "제품 스펙/설명 붙여넣기" 칸에 붙여넣어야 반영되고, 없으면 그 칸만 직접 입력하면 됩니다. 사진은 드래그앤드롭으로도 올릴 수 있습니다.
2. **제품 정보(프리셋)** — 위에서 자동 채워진 값을 확인/수정만 하면 됩니다. 자주 쓰는 제품은 저장해두고 드롭다운으로 재사용하세요. 섹션 상단에는 **최근 입력한 제품 디테일이 최대 3개까지** 자동으로 남아있어 클릭 한 번으로 다시 불러올 수 있습니다(저장 버튼 없이 AI 분석/생성 시점마다 자동 기록).
3. **촬영 앵글** — 원하는 앵글을 자유롭게 추가/삭제합니다. 특정 사진을 앵글에 지정할 필요는 없습니다 — 1번에서 올린 제품 사진 전부 + 레퍼런스 사진을 모든 앵글이 동일하게 참고합니다.
4. **생성** — 버튼을 누르면 아래 3단계로 진행됩니다. 완료된 사진은 전체를 기다리지 않고 바로바로 갤러리에 나타나고, 실패한 항목은 상태에 마우스를 올리면 원인이 보입니다.
   1. **장면 설계도 작성** — 레퍼런스 사진을 보고 방 구조·조명·소품 목록(위치까지)을 텍스트로 확정합니다. 모든 컷이 이 설계도를 글자 그대로 공유합니다.
   2. **기준 컷 생성** — 1번 앵글을 먼저 혼자 만듭니다.
   3. **나머지 컷 생성** — 기준 컷 이미지를 "확정된 공간"으로 첨부해서 나머지를 동시에 만듭니다.
5. **결과 갤러리** — 썸네일 클릭 시 전체화면으로 확대(좌우 화살표/ESC로 이동·닫기 가능).

## 3-1. 자주 만나는 오류

- **`429 quota exceeded`** — 코드 문제가 아니라 OpenAI 계정에 결제 수단/크레딧이 없는 경우입니다. https://platform.openai.com/settings/organization/billing 에서 카드 등록 후 충전하세요.
- **AI 자동 분석/이미지 생성이 전부 실패로 뜸** — 대부분 API 키 미설정 또는 위 크레딧 문제입니다. 상단 배지가 "API 키 연결됨"인지 먼저 확인하세요.
- **더블클릭했는데 브라우저가 안 열림** — `scripts\server.log`를 확인하세요: `Get-Content scripts\server.log -Tail 30`
- **포트 3000이 이미 다른 프로그램에 잡혀 있음** — `.env`의 `PORT`를 다른 값(예: 3100)으로 바꾸고 서버를 재시작하세요. 실행 스크립트가 그 값을 읽어 그대로 따라갑니다.

## 4. 디테일 재현 방식과 한계 (꼭 읽어주세요)

매 앵글마다 **업로드한 제품 사진 전부 + 레퍼런스 사진**을 함께 참고 이미지로 첨부합니다. 이때 프롬프트에서 두 종류의 이미지 역할을 명확히 구분합니다: 제품 사진들은 "제품의 형태·색상·재질만 참고하고 그 안의 배경은 완전히 무시"하도록, 레퍼런스 사진은 "분위기·구조만 참고하고 그 안의 가구는 무시"하도록 지시합니다. 이 구분이 없으면 제품 사진에 찍힌 기존 배경이 새 배경보다 더 강하게 반영되어 레퍼런스가 잘 안 먹히는 문제가 있었는데, 이 방식으로 해결했습니다. 제품 사진을 여러 각도로 올릴수록 AI가 입체적 형태를 더 정확히 파악해서 결과가 좋아집니다.

**중요한 한계**: 실제로 촬영하지 않은 새 각도는 AI가 기존 사진들을 참고해서 새로 그려내는 것이기 때문에, 어떤 방식으로도 원본과 픽셀 단위로 100% 동일하게 만들 수는 없습니다. 다리 굵기, 박음질선 같은 미세한 디테일이 아주 근소하게 달라질 수 있습니다. (반대로, 실제로 촬영한 각도와 정확히 똑같은 사진을 원한다면 애초에 이 도구로 새로 만들 이유가 없습니다 — 원본 사진을 그대로 쓰면 됩니다.)

## 4-1. 출력 비율

"제품 정보" 섹션의 "출력 비율"에서 9:16 / 3:4 / 4:5 / 1:1 / 5:4 / 4:3 / 3:2 / 16:9 중 선택할 수 있습니다. gpt-image-1은 실제로는 세 가지 크기(1024x1024, 1024x1536, 1536x1024)만 생성하지만, 그중 가장 가까운 크기로 생성한 뒤 서버에서 선택한 비율에 정확히 맞춰 센터 크롭하므로 최종 결과물은 선택한 비율과 정확히 일치합니다.

## 4-2. 여러 컷의 배경을 같은 공간으로 유지하는 방식

초기 버전은 모든 앵글을 완전히 독립된 API 호출로 병렬 생성했습니다. 각 호출이 다른 컷의 결과를 볼 수 없으니 프롬프트에 "같은 공간이라는 전제로 만든다"고 적어도 실제로는 매번 다른 방이 나왔습니다. 지금은 두 가지 장치로 해결합니다.

1. **장면 설계도 공유** (`src/sceneSpec.js`) — 생성 시작 시 `gpt-4.1-mini`가 레퍼런스 사진을 보고 방 구조·조명·색 팔레트와 **소품 목록(이름 + 위치 + 근경/중경/원경)** 을 한 번 확정합니다. 이 텍스트가 모든 앵글의 프롬프트에 동일하게 들어갑니다.
2. **기준 컷 앵커링** (`src/routes/generate.js`) — 1번 앵글을 먼저 생성한 뒤, 그 **결과 이미지 자체**를 나머지 컷의 참고 이미지로 첨부하고 "이건 참고가 아니라 사실이며, 이 방에서 카메라만 움직인 것"이라고 지시합니다.

그래서 생성 시간은 "기준 컷 1장 + 나머지 동시" 만큼, 즉 예전보다 약 2배 걸립니다. 배경 일관성과 맞바꾼 부분입니다.

여전히 픽셀 단위로 완전히 동일하지는 않습니다. 카메라가 움직인 만큼 가려졌다 드러나는 부분은 AI가 새로 그려야 하기 때문입니다. 다만 "아예 다른 방"이 나오는 문제는 사라집니다.

## 4-3. 소품이 너무 없을 때

기존 프롬프트에는 "레퍼런스 속 소품을 그대로 복제하지 마라"는 **금지 문장만** 있고 "무엇을 얼마나 놓아라"는 지시가 없어서, 모델이 빈 방을 그리는 쪽으로 기울었습니다. 지금은 "제품 정보" 섹션의 **소품 연출 강도**로 개수를 직접 정합니다.

| 설정 | 소품 개수 |
|---|---|
| 미니멀 | 4~6개 |
| 보통 | 10~14개 |
| **풍성** (기본값) | 18~24개 |
| 매우 풍성 | 28~36개 |

**반드시 넣을 소품** 칸에 특정 소품(예: "큰 관엽식물, 아치형 플로어램프")을 적으면 설계도에 강제로 포함됩니다. 그래도 허전하면 강도를 한 단계 올리세요.

## 4-4. 제품 개수가 늘어나는 문제 (의자 6개인데 10개로 나옴)

제품 사진을 여러 장 올리면 모델이 **"사진마다 다른 세트"로 오해해서 개수를 합산**하는 문제가 있었습니다. 같은 의자 6개를 배치만 바꿔 3장 찍어 올리면 결과물에 의자가 10개 넘게 나오는 식입니다.

- 프롬프트에서 "첨부된 제품 사진 N장은 전부 똑같은 하나의 세트를 각도만 바꿔 찍은 것이며, 절대 합산하지 마라"를 명시합니다.
- "제품 정보" 섹션의 **정확한 개수** 칸(예: `식탁 1개, 의자 6개`)에 적은 값이 최종 개수로 강제됩니다. 그리기 전에 세어보고 초과분을 지우라고 지시합니다.
- AI 자동 분석도 같은 실수를 하므로, 분석 프롬프트에도 합산 금지 규칙을 넣었습니다.

**이 칸이 비어 있으면 개수 강제가 약해집니다.** 개수가 틀어지면 여기부터 채우세요.

## 5. 코드 자동 백업 — 사진은 백업하지 않음

- `outputs/`(생성된 사진), `uploads/`, `.env`는 `.gitignore`에 포함되어 있어 **자동 백업 대상이 아닙니다.** 필요한 사진은 직접 골라서 따로 보관하세요.
- `scripts/backup.ps1`이 프로젝트 코드 변경사항만 감지해 커밋/푸시하며, 변경이 없으면 아무것도 하지 않습니다.
- **작업 스케줄러**에 `ProductPhotoStudioBackup` 작업으로 **1시간마다** 실행되도록 등록되어 있습니다.

```powershell
Start-ScheduledTask ProductPhotoStudioBackup                   # 즉시 한 번 백업
Get-ScheduledTaskInfo ProductPhotoStudioBackup                 # 마지막 실행 결과 / 다음 실행 시각
Get-Content scripts\backup.log -Tail 20                        # 백업 로그
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1    # 스케줄러 없이 수동 실행
Unregister-ScheduledTask ProductPhotoStudioBackup -Confirm:$false   # 자동 백업 끄기
```

### 다른 PC에서 이 프로젝트를 복원하려면

```powershell
cd $HOME
gh repo clone vivvas2-hue/product-photo-studio
cd product-photo-studio
npm install
Copy-Item .env.example .env
notepad .env      # OPENAI_API_KEY 채우기 (키는 깃에 없으므로 다시 입력해야 합니다)
```

자동 백업을 다시 걸려면 (PowerShell):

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
src/sceneSpec.js          장면 설계도 생성 (소품 목록 + 방 구조 확정, 소품 밀도 프리셋)
src/imageClient.js        OpenAI 이미지 편집(다중 참고 이미지) API 호출
src/jobStore.js           생성 작업 진행상황 저장(메모리)
data/presets.json         저장된 제품 프리셋 목록
public/index.html         화면 섹션 구성
public/js/*.js            섹션별 프론트엔드 로직 (파일당 한 섹션)
scripts/start.ps1         더블클릭 실행 파일들이 공통으로 호출하는 서버 기동 스크립트
scripts/backup.ps1        깃허브 자동 백업 스크립트
제품사진스튜디오.vbs      조용히 백그라운드로 실행할 때 더블클릭
제품사진스튜디오 실행.bat  명령 프롬프트 창에서 로그 보면서 실행할 때 더블클릭
```

> **`.ps1` 파일을 수정할 때 주의** — Windows PowerShell 5.1은 BOM이 없는 파일을 시스템 ANSI 코드페이지로 읽기 때문에, UTF-8 BOM 없이 저장하면 스크립트 안의 한글이 깨집니다. VS Code 우하단 인코딩을 **"UTF-8 with BOM"** 으로 맞춰 저장하세요. (`.bat`, `.vbs`는 반대로 BOM이 있으면 안 되므로 내용을 전부 영문으로 두었고, 한글 안내 메시지는 `.ps1`이 출력합니다.)
