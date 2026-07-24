// 섹션 4: 생성 실행 + 진행 상황 폴링
let pollTimer = null;
let currentJobId = null;

// 생성 중에만 중단 버튼을 보여준다. 끝나면 다시 생성 버튼만 남는다.
function setRunningUi(running) {
  el("generateBtn").disabled = running;
  el("cancelBtn").hidden = !running;
  el("cancelBtn").disabled = false;
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function renderProgress(shots, job = {}) {
  const wrap = el("progressList");
  wrap.innerHTML = "";

  // 1번 컷(기준 컷)을 먼저 만들고 그 결과를 나머지 컷에 물려주기 때문에,
  // 지금 어느 단계인지 보여주지 않으면 "왜 1장만 돌아가지?"로 보인다.
  // 중단·완료된 작업은 진행 단계를 지운다. 러너가 취소 직후 phase를 한 번 더 쓸 수 있어
  // 서버 값만 믿으면 "중단됨"인데 단계는 돌아가는 것처럼 보인다.
  if (job.phase && job.status !== "cancelled" && job.status !== "done" && job.status !== "error") {
    const phase = document.createElement("div");
    phase.className = "progress-item";
    const propInfo = job.propCount ? ` · 소품 ${job.propCount}개 확정` : "";
    phase.innerHTML = `<span>진행 단계</span><span class="status running">${job.phase}${propInfo}</span>`;
    wrap.appendChild(phase);
  }

  shots.forEach((shot, i) => {
    const row = document.createElement("div");
    row.className = "progress-item";
    const labelMap = { pending: "대기", running: "생성 중...", done: "완료", error: "실패", cancelled: "중단됨" };
    const errorHint = shot.status === "error" && shot.error ? ` title="${shot.error.replace(/"/g, "'")}"` : "";
    const roleTag = i === 0 ? '<span class="tag">기준 컷</span>' : "";
    row.innerHTML = `<span>${roleTag}${i + 1}. ${shot.angle}</span><span class="status ${shot.status}"${errorHint}>${labelMap[shot.status]}${shot.status === "error" ? " (마우스 올려서 원인 확인)" : ""}</span>`;
    wrap.appendChild(row);
  });
}

async function pollJob(jobId, aspectRatio) {
  stopPolling();
  pollTimer = setInterval(async () => {
    const job = await Api.getJobStatus(jobId);
    renderProgress(job.shots, job);
    renderGallery(job.shots, aspectRatio); // 완료된 사진은 전체를 기다리지 않고 바로바로 갤러리에 표시
    if (job.status === "done" || job.status === "error" || job.status === "cancelled") {
      stopPolling();
      setRunningUi(false);
      // 중단해도 그때까지 완성된 컷은 갤러리에 그대로 남는다.
      if (job.status === "cancelled") toast("생성을 중단했습니다.", "info");
    }
  }, 1500);
}

function initGenerateSection() {
  el("generateBtn").addEventListener("click", async () => {
    if (UploadState.productFiles.length === 0) return toast("제품 사진을 업로드하세요.", "error");
    if (!UploadState.referenceFile) return toast("레퍼런스 배경 사진을 업로드하세요.", "error");

    const preset = collectPresetFromForm();
    // 합성 모드는 업로드한 사진 1장이 곧 결과 1컷이라 앵글 목록을 쓰지 않는다.
    if (preset.mode !== "composite" && AppState.angles.length === 0) {
      return toast("AI 생성 모드에서는 앵글을 최소 1개 이상 추가하세요.", "error");
    }
    saveRecentSnapshot(preset);

    const formData = new FormData();
    formData.append("preset", JSON.stringify(preset));
    UploadState.productFiles.forEach((f) => formData.append("productPhotos", f));
    formData.append("referencePhoto", UploadState.referenceFile);

    setRunningUi(true);
    el("gallery").innerHTML = "";

    try {
      const { jobId } = await Api.startGenerate(formData);
      currentJobId = jobId;
      const labels =
        preset.mode === "composite"
          ? UploadState.productFiles.map((f, i) => `사진 ${i + 1} 기준 (${f.name})`)
          : AppState.angles;
      renderProgress(labels.map((angle) => ({ angle, status: "pending" })));
      pollJob(jobId, preset.aspectRatio);
    } catch (err) {
      toast(err.message, "error");
      setRunningUi(false);
    }
  });

  el("cancelBtn").addEventListener("click", async () => {
    if (!currentJobId) return;
    if (!confirm("생성을 중단할까요?\n이미 완성된 컷은 그대로 남습니다.")) return;

    // 서버가 진행 중인 OpenAI 요청까지 끊는다. 응답이 올 때까지 두 번 눌리지 않게 잠근다.
    el("cancelBtn").disabled = true;
    try {
      await Api.cancelJob(currentJobId);
      // 상태 반영은 폴링이 받아서 처리한다 (setRunningUi(false)도 거기서).
    } catch (err) {
      toast(err.message, "error");
      el("cancelBtn").disabled = false;
    }
  });
}
