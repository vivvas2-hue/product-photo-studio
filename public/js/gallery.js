// 섹션 5: 결과 갤러리
const GalleryState = { images: [] };

const RATIO_CSS = {
  "9:16": "9 / 16",
  "3:4": "3 / 4",
  "4:5": "4 / 5",
  "1:1": "1 / 1",
  "5:4": "5 / 4",
  "4:3": "4 / 3",
  "3:2": "3 / 2",
  "16:9": "16 / 9",
};

function renderGallery(shots, aspectRatio) {
  const wrap = el("gallery");
  wrap.innerHTML = "";
  GalleryState.images = shots.filter((s) => s.status === "done").map((s) => s.imageUrl);
  const cssRatio = RATIO_CSS[aspectRatio] || "4 / 5";

  shots.forEach((shot) => {
    if (shot.status !== "done") return;
    const item = document.createElement("div");
    item.className = "gallery-item";
    const img = document.createElement("img");
    img.src = shot.imageUrl;
    img.alt = shot.angle;
    img.style.aspectRatio = cssRatio;
    img.addEventListener("click", () => openLightbox(shot.imageUrl));
    const label = document.createElement("div");
    label.className = "angle-label";
    label.textContent = shot.angle;
    item.appendChild(img);
    item.appendChild(label);
    wrap.appendChild(item);
  });
}
