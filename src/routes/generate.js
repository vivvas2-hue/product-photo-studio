const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const { buildPrompt } = require("../promptBuilder");
const { editImageWithMask } = require("../imageClient");
const { buildProductMask } = require("../backgroundRemoval");
const { analyzeReferenceSpace } = require("../spaceAnalyzer");
const { createJob, getJob, updateShot, setJobStatus } = require("../jobStore");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const OUTPUT_DIR = path.join(__dirname, "..", "..", "outputs");

router.post(
  "/generate",
  upload.fields([
    { name: "anglePhotos", maxCount: 20 },
    { name: "referencePhoto", maxCount: 1 },
  ]),
  (req, res) => {
    let preset;
    try {
      preset = JSON.parse(req.body.preset);
    } catch (e) {
      return res.status(400).json({ error: "preset JSON 파싱 실패" });
    }

    const angles = preset.angles && preset.angles.length ? preset.angles : [];
    if (angles.length < 1) {
      return res.status(400).json({ error: "앵글을 최소 1개 이상 지정하세요." });
    }

    const anglePhotos = (req.files.anglePhotos || []).map((f) => ({
      buffer: f.buffer,
      filename: f.originalname,
      mimetype: f.mimetype,
    }));
    const referencePhoto = (req.files.referencePhoto || [])[0];

    if (anglePhotos.length !== angles.length) {
      return res.status(400).json({
        error: `앵글(${angles.length}개)마다 실제 제품 사진이 1장씩 필요합니다. 받은 사진: ${anglePhotos.length}장`,
      });
    }
    if (!referencePhoto) {
      return res.status(400).json({ error: "레퍼런스 배경 사진을 업로드하세요." });
    }

    const jobId = createJob(angles);
    const jobDir = path.join(OUTPUT_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    res.json({ jobId });

    runJob(jobId, jobDir, preset, angles, anglePhotos, {
      buffer: referencePhoto.buffer,
      filename: referencePhoto.originalname,
      mimetype: referencePhoto.mimetype,
    });
  }
);

async function runJob(jobId, jobDir, preset, angles, anglePhotos, referencePhoto) {
  setJobStatus(jobId, "running");

  let spaceDescription;
  try {
    spaceDescription = await analyzeReferenceSpace(referencePhoto);
  } catch (err) {
    console.error("[generate] reference analysis failed:", err.message);
    angles.forEach((_, i) => updateShot(jobId, i, { status: "error", error: `레퍼런스 분석 실패: ${err.message}` }));
    setJobStatus(jobId, "error");
    return;
  }

  // 모든 앵글이 동일한 spaceDescription(고정 텍스트)만 참고하고 서로 의존하지 않으므로 완전 병렬 처리 가능
  await Promise.all(
    angles.map(async (angle, i) => {
      updateShot(jobId, i, { status: "running" });
      try {
        const photo = anglePhotos[i];
        const maskBuffer = await buildProductMask(photo.buffer, photo.mimetype);
        const prompt = buildPrompt(preset, spaceDescription, angle);

        const resultBuffer = await editImageWithMask({
          prompt,
          aspectRatio: preset.aspectRatio,
          imageBuffer: photo.buffer,
          imageFilename: photo.filename,
          imageMimetype: photo.mimetype,
          maskBuffer,
        });

        const filename = `${i + 1}.png`;
        fs.writeFileSync(path.join(jobDir, filename), resultBuffer);
        updateShot(jobId, i, { status: "done", imageUrl: `/outputs/${jobId}/${filename}` });
      } catch (err) {
        console.error(`[generate] angle ${i} failed:`, err.message);
        updateShot(jobId, i, { status: "error", error: err.message });
      }
    })
  );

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
