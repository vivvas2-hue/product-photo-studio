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

```bash
cd ~/product-photo-studio
cp .env.example .env
# .env 파일을 열어 OPENAI_API_KEY=sk-... 를 채워넣기

npm install
npm start
```

브라우저에서 http://localhost:3000 접속.

## 2-1. 더블클릭으로 실행하기 (매번 터미널 명령 없이)

프로젝트 폴더 안에 두 가지 실행 파일이 있습니다. 최초 1회 `.env`에 API 키를 넣은 뒤에는 이 파일들만 더블클릭하면 됩니다.

- **`제품사진스튜디오.app`** — Finder에서 더블클릭하면 터미널 창 없이 조용히 서버를 켜고 기본 브라우저로 바로 접속합니다. (Finder에서 처음 열 때 "확인되지 않은 개발자" 경고가 뜨면 아이콘 우클릭 → 열기)
- **`제품사진스튜디오 실행.command`** — 터미널 창을 띄운 채 실행 로그를 보면서 켜고 싶을 때 사용합니다.

두 파일 모두 서버가 이미 켜져 있으면 새로 켜지 않고 브라우저만 다시 엽니다. `제품사진스튜디오.app`은 빌드 산출물이라 git에는 올라가지 않습니다(`scripts/launcher.applescript`가 원본). 다른 컴퓨터에서 다시 만들려면:

```bash
cd ~/product-photo-studio
osacompile -o "제품사진스튜디오.app" scripts/launcher.applescript
```

## 3. 사용 방법 (섹션별)

1. **사진 업로드 → AI 자동 분석** — 제품 사진(여러 각도 권장, 최대 8장)과 레퍼런스 배경 사진 1장을 올린 뒤 **"AI로 제품 정보 자동 채우기"** 버튼을 누르면, GPT Vision이 사진을 보고 제품 종류/구성·개수/재질·디테일/수량 규칙/배경 분위기를 자동으로 채워줍니다. 단, **정확한 치수(mm)는 사진만으로 알 수 없어서 추측하지 않습니다** — 치수가 있다면 "제품 스펙/설명 붙여넣기" 칸에 붙여넣어야 반영되고, 없으면 그 칸만 직접 입력하면 됩니다.
2. **제품 정보(프리셋)** — 위에서 자동 채워진 값을 확인/수정만 하면 됩니다. 자주 쓰는 제품은 저장해두고 드롭다운으로 재사용하세요.
3. **촬영 앵글** — 기본 5개(정면/측면45/반대측45/탑뷰/클로즈업)가 채워져 있고, 자유롭게 추가/삭제 가능합니다. 첫 번째 앵글이 "기준 공간"이 되고 나머지는 그 공간을 그대로 유지한 채 각도만 바뀝니다.
4. **생성** — 버튼을 누르면 순차적으로 5장을 생성하며 진행 상황이 표시됩니다.
5. **결과 갤러리** — 썸네일 클릭 시 전체화면으로 확대(좌우 화살표/ESC로 이동·닫기 가능).

## 4. 왜 5장이 "같은 공간"처럼 보이는가

첫 번째 앵글은 제품 사진 + 레퍼런스 사진을 함께 참고해 "기준 공간"을 만듭니다. 이후 앵글들은 레퍼런스 사진을 다시 참고하지 않고, **방금 생성된 기준 공간 이미지**와 제품 사진을 함께 참고해 "이 공간을 그대로 유지하고 카메라 각도만 바꿔라"라고 지시합니다. 그래서 5장 모두 같은 소품·배치를 공유하게 됩니다.

레퍼런스 사진은 분위기/톤/건축 구조만 참고하고, 그 안의 대형 소품은 프롬프트 규칙상 그대로 복제하지 않고 새로 구성하도록 강제합니다.

## 5. 코드(대화 반영본) 자동 백업 — 사진은 백업하지 않음

- `outputs/`(생성된 사진), `uploads/`, `.env`는 `.gitignore`에 포함되어 있어 **자동 백업 대상이 아닙니다.** 필요한 사진은 직접 골라서 따로 보관하세요.
- `scripts/backup.sh`가 프로젝트 코드 변경사항만 감지해 커밋/푸시합니다.
- macOS `launchd`로 1시간마다 자동 실행되도록 등록되어 있습니다 (`~/Library/LaunchAgents/com.jiwon.product-photo-studio.backup.plist`).
- 수동 실행: `bash scripts/backup.sh`
- 백업 로그 확인: `cat ~/product-photo-studio/scripts/backup.log`

## 6. 폴더 구조 (섹션별로 나뉘어 있어 수정이 쉬움)

```
server.js                 서버 진입점
src/routes/config.js      API 키 상태 확인
src/routes/presets.js     제품 프리셋 저장/조회
src/routes/generate.js    생성 작업 시작/진행상황 조회
src/routes/analyze.js     제품 사진을 GPT Vision으로 분석해 프리셋 필드 자동 채우기
src/promptBuilder.js      프롬프트 템플릿 (여기만 수정하면 문구 전체 조정 가능)
src/imageClient.js        OpenAI 이미지 편집 API 호출
src/jobStore.js           생성 작업 진행상황 저장(메모리)
data/presets.json         저장된 제품 프리셋 목록
public/index.html         화면 섹션 구성
public/js/*.js            섹션별 프론트엔드 로직 (파일당 한 섹션)
scripts/backup.sh         깃허브 자동 백업 스크립트
scripts/start.sh          더블클릭 실행 파일들이 공통으로 호출하는 서버 기동 스크립트
scripts/launcher.applescript  제품사진스튜디오.app의 원본 소스 (osacompile로 빌드)
제품사진스튜디오 실행.command  터미널에서 로그 보면서 실행할 때 더블클릭
제품사진스튜디오.app       조용히 백그라운드로 실행할 때 더블클릭 (git에는 미포함, 위 소스로 재생성)
```
