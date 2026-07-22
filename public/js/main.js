// 진입점: 각 섹션 초기화
async function initApiKeyBadge() {
  const badge = el("apiKeyStatus");
  try {
    const { hasApiKey } = await Api.getConfigStatus();
    if (hasApiKey) {
      badge.textContent = "API 키 연결됨";
      badge.className = "badge ok";
    } else {
      badge.textContent = "API 키 없음 (.env 확인)";
      badge.className = "badge bad";
    }
  } catch {
    badge.textContent = "서버 연결 실패";
    badge.className = "badge bad";
  }
}

window.addEventListener("DOMContentLoaded", () => {
  initApiKeyBadge();
  initProductForm();
  initRecentHistory();
  initUploadSection();
  initGenerateSection();
  initLightbox();
});
