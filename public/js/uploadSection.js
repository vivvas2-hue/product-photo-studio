// 섹션 3: 사진 업로드 + 미리보기
const UploadState = {
  productFiles: [],
  referenceFile: null,
};

function renderUploadPreview() {
  const wrap = el("uploadPreview");
  wrap.innerHTML = "";

  UploadState.productFiles.forEach((file) => {
    const img = document.createElement("img");
    img.src = URL.createObjectURL(file);
    img.title = `제품 사진: ${file.name}`;
    wrap.appendChild(img);
  });

  if (UploadState.referenceFile) {
    const img = document.createElement("img");
    img.src = URL.createObjectURL(UploadState.referenceFile);
    img.title = "레퍼런스 배경";
    img.style.outline = "3px solid #2563eb";
    wrap.appendChild(img);
  }
}

function initUploadSection() {
  el("productPhotosInput").addEventListener("change", (e) => {
    UploadState.productFiles = Array.from(e.target.files);
    renderUploadPreview();
  });

  el("referencePhotoInput").addEventListener("change", (e) => {
    UploadState.referenceFile = e.target.files[0] || null;
    renderUploadPreview();
  });
}
