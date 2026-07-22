// 전체화면 라이트박스 (클릭해서 크게 보기 + 좌우 이동)
let lightboxIndex = 0;

function openLightbox(url) {
  lightboxIndex = GalleryState.images.indexOf(url);
  updateLightboxImg();
  el("lightbox").classList.remove("hidden");
}

function closeLightbox() {
  el("lightbox").classList.add("hidden");
}

function updateLightboxImg() {
  if (lightboxIndex < 0 || lightboxIndex >= GalleryState.images.length) return;
  el("lightboxImg").src = GalleryState.images[lightboxIndex];
}

function initLightbox() {
  el("lightboxClose").addEventListener("click", closeLightbox);
  el("lightbox").addEventListener("click", (e) => {
    if (e.target.id === "lightbox") closeLightbox();
  });
  el("lightboxPrev").addEventListener("click", () => {
    lightboxIndex = (lightboxIndex - 1 + GalleryState.images.length) % GalleryState.images.length;
    updateLightboxImg();
  });
  el("lightboxNext").addEventListener("click", () => {
    lightboxIndex = (lightboxIndex + 1) % GalleryState.images.length;
    updateLightboxImg();
  });
  document.addEventListener("keydown", (e) => {
    if (el("lightbox").classList.contains("hidden")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") el("lightboxPrev").click();
    if (e.key === "ArrowRight") el("lightboxNext").click();
  });
}
