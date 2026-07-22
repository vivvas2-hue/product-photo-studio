const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const { buildPrompt } = require("../promptBuilder");
const { editImage } = require("../imageClient");
const { createJob, getJob, updateShot, setJobStatus } = require("../jobStore");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const OUTPUT_DIR = path.join(__dirname, "..", "..", "outputs");

router.post(
  "/generate",
  upload.fields([
    { name: "productPhotos", maxCount: 8 },
    { name: "referencePhoto", maxCount: 1 },
  ]),
  (req, res) => {
    let preset;
    try {
      preset = JSON.parse(req.body.preset);
    } catch (e) {
      return res.status(400).json({ error: "preset JSON 파싱 실패" });
    }

    const productPhotos = (req.files.productPhotos || []).map((f) => ({
      buffer: f.buffer,
      filename: f.originalname,
      mimetype: f.mimetype,
    }));
    const referencePhoto = (req.files.referencePhoto || [])[0];

    if (productPhotos.length === 0) {
      return res.status(400).json({ error: "제품 사진을 최소 1장 이상 업로드하세요." });
    }
    if (!referencePhoto) {
      return res.status(400).json({ error: "레퍼런스 배경 사진을 업로드하세요." });
    }

    const angles = preset.angles && preset.angles.length ? preset.angles : [];
    if (angles.length < 1) {
      return res.status(400).json({ error: "앵글을 최소 1개 이상 지정하세요." });
    }

    const jobId = createJob(angles);
    const jobDir = path.join(OUTPUT_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    res.json({ jobId });

    runJob(jobId, jobDir, preset, angles, productPhotos, {
      buffer: referencePhoto.buffer,
      filename: referencePhoto.originalname,
      mimetype: referencePhoto.mimetype,
    });
  }
);

const FOLLOW_UP_CONCURRENCY = 2; // 기준컷 이후 나머지 앵글을 몇 장씩 동시에 생성할지

// limit개씩 동시에 items를 처리하는 단순 워커 풀
async function runWithConcurrency(items, limit, worker) {
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const item = items[cursor++];
      await worker(item);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, next);
  await Promise.all(workers);
}

async function runJob(jobId, jobDir, preset, angles, productPhotos, referencePhoto) {
  setJobStatus(jobId, "running");
  let baseImageBuffer = null;

  async function generateShot(i) {
    const angle = angles[i];
    const isBaseShot = i === 0;
    updateShot(jobId, i, { status: "running" });
    try {
      if (!isBaseShot && !baseImageBuffer) {
        throw new Error("기준 공간 이미지 생성에 실패해 이 앵글을 진행할 수 없습니다.");
      }

      const prompt = buildPrompt(preset, angle, { isBaseShot });

      // 첫 컷: 제품 사진들 + 레퍼런스 사진으로 "기준 공간" 생성
      // 이후 컷: 제품 사진들 + 기준 공간 이미지로 각도만 변경 (서로 독립적이라 동시 생성 가능)
      const referenceBuffers = isBaseShot
        ? [...productPhotos, referencePhoto]
        : [...productPhotos, { buffer: baseImageBuffer, filename: "base-space.png", mimetype: "image/png" }];

      const resultBuffer = await editImage({
        prompt,
        aspectRatio: preset.aspectRatio,
        buffers: referenceBuffers,
      });

      if (isBaseShot) baseImageBuffer = resultBuffer;

      const filename = `${i + 1}.png`;
      fs.writeFileSync(path.join(jobDir, filename), resultBuffer);
      updateShot(jobId, i, { status: "done", imageUrl: `/outputs/${jobId}/${filename}` });
    } catch (err) {
      console.error(`[generate] angle ${i} failed:`, err.message);
      updateShot(jobId, i, { status: "error", error: err.message });
    }
  }

  // 기준컷(0번)은 나머지 컷들이 참조해야 하므로 반드시 먼저 끝낸다.
  await generateShot(0);

  const remainingIndices = angles.map((_, i) => i).slice(1);
  if (remainingIndices.length > 0) {
    await runWithConcurrency(remainingIndices, FOLLOW_UP_CONCURRENCY, generateShot);
  }

  const job = getJob(jobId);
  const hasError = job.shots.some((s) => s.status === "error");
  setJobStatus(jobId, hasError ? "error" : "done");
}

router.get("/generate/:jobId/status", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "job not found" });
  res.json(job);
});

module.exports = router;
