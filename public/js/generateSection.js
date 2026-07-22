// 섹션 4: 생성 실행 + 진행 상황 폴링
let pollTimer = null;

function renderProgress(shots) {
  const wrap = el("progressList");
  wrap.innerHTML = "";
  shots.forEach((shot, i) => {
    const row = document.createElement("div");
    row.className = "progress-item";
    const labelMap = { pending: "대기", running: "생성 중...", done: "완료", error: "실패" };
    const errorHint = shot.status === "error" && shot.error ? ` title="${shot.error.replace(/"/g, "'")}"` : "";
    row.innerHTML = `<span>${i + 1}. ${shot.angle}</span><span class="status ${shot.status}"${errorHint}>${labelMap[shot.status]}${shot.status === "error" ? " (마우스 올려서 원인 확인)" : ""}</span>`;
    wrap.appendChild(row);
  });
}

async function pollJob(jobId) {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    const job = await Api.getJobStatus(jobId);
    renderProgress(job.shots);
    if (job.status === "done" || job.status === "error") {
      clearInterval(pollTimer);
      el("generateBtn").disabled = false;
      renderGallery(job.shots);
    }
  }, 2000);
}

function initGenerateSection() {
  el("generateBtn").addEventListener("click", async () => {
    if (UploadState.productFiles.length === 0) return alert("제품 사진을 업로드하세요.");
    if (!UploadState.referenceFile) return alert("레퍼런스 배경 사진을 업로드하세요.");
    if (AppState.angles.length === 0) return alert("앵글을 최소 1개 이상 추가하세요.");

    const preset = collectPresetFromForm();
    saveRecentSnapshot(preset);

    const formData = new FormData();
    formData.append("preset", JSON.stringify(preset));
    UploadState.productFiles.forEach((f) => formData.append("productPhotos", f));
    formData.append("referencePhoto", UploadState.referenceFile);

    el("generateBtn").disabled = true;
    el("gallery").innerHTML = "";

    try {
      const { jobId } = await Api.startGenerate(formData);
      renderProgress(AppState.angles.map((angle) => ({ angle, status: "pending" })));
      pollJob(jobId);
    } catch (err) {
      alert(err.message);
      el("generateBtn").disabled = false;
    }
  });
}
