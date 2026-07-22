// 최근에 입력한 제품 디테일을 최대 3개까지 브라우저에 자동 저장해뒀다가 다시 불러오는 기능
// (저장 버튼을 눌러야 남는 "프리셋"과 달리, AI 분석/생성 시점마다 자동으로 쌓인다)
const RECENT_KEY = "pps_recentProductDetails";
const RECENT_MAX = 3;

function getRecentList() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
  } catch {
    return [];
  }
}

function saveRecentSnapshot(fields) {
  if (!fields.productType && !fields.itemsDetail) return; // 빈 값은 저장하지 않음
  const list = getRecentList();
  const snapshot = { ...fields, savedAt: Date.now() };
  const filtered = list.filter(
    (s) => !(s.productType === snapshot.productType && s.itemsDetail === snapshot.itemsDetail)
  );
  filtered.unshift(snapshot);
  localStorage.setItem(RECENT_KEY, JSON.stringify(filtered.slice(0, RECENT_MAX)));
  renderRecentList();
}

function renderRecentList() {
  const wrap = el("recentList");
  if (!wrap) return;
  const list = getRecentList();
  wrap.innerHTML = "";
  if (list.length === 0) {
    wrap.innerHTML = `<span class="hint">최근 입력 내역이 아직 없습니다.</span>`;
    return;
  }
  list.forEach((snapshot) => {
    const btn = document.createElement("button");
    btn.type = "button";
    const time = new Date(snapshot.savedAt).toLocaleString("ko-KR", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    btn.textContent = `${snapshot.productType || "(제품 종류 없음)"} · ${time}`;
    btn.addEventListener("click", () => {
      AppState.currentPresetId = null;
      fillForm(snapshot);
    });
    wrap.appendChild(btn);
  });
}

function initRecentHistory() {
  renderRecentList();
}
