// 섹션 5: 결과 갤러리
const GalleryState = { images: [] };

function renderGallery(shots) {
  const wrap = el("gallery");
  wrap.innerHTML = "";
  GalleryState.images = shots.filter((s) => s.status === "done").map((s) => s.imageUrl);

  shots.forEach((shot) => {
    if (shot.status !== "done") return;
    const item = document.createElement("div");
    item.className = "gallery-item";
    const img = document.createElement("img");
    img.src = shot.imageUrl;
    img.alt = shot.angle;
    img.addEventListener("click", () => openLightbox(shot.imageUrl));
    const label = document.createElement("div");
    label.className = "angle-label";
    label.textContent = shot.angle;
    item.appendChild(img);
    item.appendChild(label);
    wrap.appendChild(item);
  });
}
