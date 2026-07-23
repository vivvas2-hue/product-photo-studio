// 서버 메모리에만 저장되는 단순 작업 상태 저장소 (단일 사용자 로컬 도구이므로 DB 불필요)
const crypto = require("crypto");

const jobs = new Map();

function createJob(angles) {
  const id = crypto.randomUUID();
  jobs.set(id, {
    id,
    status: "pending", // pending | running | done | error
    error: null,
    shots: angles.map((angle) => ({ angle, status: "pending", imageUrl: null })),
    createdAt: Date.now(),
  });
  return id;
}

function getJob(id) {
  return jobs.get(id);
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

// 진행 단계(장면 설계도 작성 -> 기준 컷 -> 나머지 컷)를 화면에 보여주기 위한 부가 정보
function setJobMeta(id, patch) {
  const job = jobs.get(id);
  if (!job) return;
  Object.assign(job, patch);
}

module.exports = { createJob, getJob, updateShot, setJobStatus, setJobMeta };
