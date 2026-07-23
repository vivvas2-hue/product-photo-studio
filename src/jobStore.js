// 서버 메모리에만 저장되는 단순 작업 상태 저장소 (단일 사용자 로컬 도구이므로 DB 불필요)
const crypto = require("crypto");

const jobs = new Map();

// 컷 하나만 다시 생성하려면 원본 사진/누끼/설계도가 남아 있어야 한다.
// 다만 이미지 버퍼라 메모리를 크게 먹으므로 최근 몇 개 작업만 들고 있는다.
const MAX_JOBS_WITH_ASSETS = 3;

function createJob(labels) {
  const id = crypto.randomUUID();
  jobs.set(id, {
    id,
    status: "pending", // pending | running | done | error | cancelled
    error: null,
    shots: labels.map((angle) => ({ angle, status: "pending", imageUrl: null })),
    createdAt: Date.now(),
    phase: null,
    cancelled: false,
    // 아래 두 개는 응답 JSON에서 제외한다 (버퍼라 직렬화하면 안 됨)
    assets: null,
    controller: new AbortController(),
  });
  pruneAssets();
  return id;
}

// 오래된 작업의 이미지 버퍼를 비워 메모리를 회수한다. 상태 자체는 남겨둔다.
function pruneAssets() {
  const withAssets = [...jobs.values()]
    .filter((j) => j.assets)
    .sort((a, b) => b.createdAt - a.createdAt);
  withAssets.slice(MAX_JOBS_WITH_ASSETS).forEach((j) => {
    j.assets = null;
  });
}

function getJob(id) {
  return jobs.get(id);
}

// 클라이언트로 내보낼 수 있는 형태 (버퍼/컨트롤러 제외)
function getJobPublic(id) {
  const job = jobs.get(id);
  if (!job) return null;
  const { assets, controller, ...rest } = job;
  return { ...rest, hasAssets: Boolean(assets) };
}

function setAssets(id, assets) {
  const job = jobs.get(id);
  if (!job) return;
  job.assets = assets;
  pruneAssets();
}

function getAssets(id) {
  const job = jobs.get(id);
  return job ? job.assets : null;
}

function updateShot(id, index, patch) {
  const job = jobs.get(id);
  if (!job) return;
  job.shots[index] = { ...job.shots[index], ...patch };
}

function setJobStatus(id, status, error = null) {
  const job = jobs.get(id);
  if (!job) return;
  job.status = status;
  if (error) job.error = error;
}

// 진행 단계(설계도 -> 누끼 -> 배경 -> 합성)를 화면에 보여주기 위한 부가 정보
function setJobMeta(id, patch) {
  const job = jobs.get(id);
  if (!job) return;
  Object.assign(job, patch);
}

// 중단: 플래그를 세우고, 진행 중인 OpenAI 요청도 실제로 끊는다.
// 플래그만 세우면 이미 떠 있는 이미지 생성(30~60초)이 끝날 때까지 안 멈춘다.
function cancelJob(id) {
  const job = jobs.get(id);
  if (!job) return false;
  job.cancelled = true;
  try {
    job.controller.abort();
  } catch (_) { /* 이미 abort된 경우 무시 */ }
  job.shots = job.shots.map((s) =>
    s.status === "running" || s.status === "pending"
      ? { ...s, status: "cancelled", error: null }
      : s
  );
  job.phase = null;
  job.status = "cancelled";
  return true;
}

function isCancelled(id) {
  const job = jobs.get(id);
  return !job || job.cancelled;
}

// 재생성 시작 시 새 AbortController를 달아준다 (이전 것은 이미 abort됨).
function resetCancel(id) {
  const job = jobs.get(id);
  if (!job) return;
  job.cancelled = false;
  job.controller = new AbortController();
}

function getSignal(id) {
  const job = jobs.get(id);
  return job ? job.controller.signal : undefined;
}

module.exports = {
  createJob,
  getJob,
  getJobPublic,
  updateShot,
  setJobStatus,
  setJobMeta,
  setAssets,
  getAssets,
  cancelJob,
  isCancelled,
  resetCancel,
  getSignal,
};
