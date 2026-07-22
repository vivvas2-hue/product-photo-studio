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

function setupDropzone(zoneId, inputId, onFiles) {
  const zone = el(zoneId);
  const input = el(inputId);

  zone.addEventListener("click", () => input.click());

  ["dragenter", "dragover"].forEach((evt) => {
    zone.addEventListener(evt, (e) => {
      e.preventDefault();
      zone.classList.add("dragover");
    });
  });

  ["dragleave", "dragend"].forEach((evt) => {
    zone.addEventListener(evt, () => zone.classList.remove("dragover"));
  });

  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("dragover");
    const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
    if (files.length) onFiles(files);
  });
}

function initUploadSection() {
  el("productPhotosInput").addEventListener("change", (e) => {
    UploadState.productFiles = Array.from(e.target.files);
    el("productDropzone").classList.toggle("has-files", UploadState.productFiles.length > 0);
    renderUploadPreview();
    renderAngleList();
  });

  el("referencePhotoInput").addEventListener("change", (e) => {
    UploadState.referenceFile = e.target.files[0] || null;
    el("referenceDropzone").classList.toggle("has-files", Boolean(UploadState.referenceFile));
    renderUploadPreview();
  });

  setupDropzone("productDropzone", "productPhotosInput", (files) => {
    UploadState.productFiles = [...UploadState.productFiles, ...files].slice(0, 20);
    el("productDropzone").classList.add("has-files");
    renderUploadPreview();
    renderAngleList();
  });

  setupDropzone("referenceDropzone", "referencePhotoInput", (files) => {
    UploadState.referenceFile = files[0];
    el("referenceDropzone").classList.add("has-files");
    renderUploadPreview();
  });

  el("analyzeBtn").addEventListener("click", async () => {
    if (UploadState.productFiles.length === 0) {
      return toast("먼저 제품 사진을 업로드하세요.", "error");
    }
    const status = el("analyzeStatus");
    const btn = el("analyzeBtn");
    btn.disabled = true;
    status.textContent = "제품 사진 분석 중...";

    const formData = new FormData();
    UploadState.productFiles.forEach((f) => formData.append("productPhotos", f));
    formData.append("specText", el("specTextInput").value.trim());

    try {
      const fields = await Api.analyzeProduct(formData);
      applyAnalyzedFields(fields);
      saveRecentSnapshot(collectPresetFromForm());
      status.textContent = fields.fixedDimensions
        ? "완료. 아래 내용을 확인해주세요."
        : "완료. 치수는 사진만으로 알 수 없어 비어있습니다 — 직접 입력해주세요.";
    } catch (err) {
      status.textContent = "";
      toast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });
}
