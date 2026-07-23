const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const { buildPrompt } = require("../promptBuilder");
const { buildSceneSpec } = require("../sceneSpec");
const { editImage } = require("../imageClient");
const { createJob, getJob, updateShot, setJobStatus, setJobMeta } = require("../jobStore");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const OUTPUT_DIR = path.join(__dirname, "..", "..", "outputs");

router.post(
  "/generate",
  upload.fields([
    { name: "productPhotos", maxCount: 20 },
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

// 한 컷을 생성해서 파일로 저장하고, 저장된 이미지 버퍼를 돌려준다.
async function renderShot({ jobId, jobDir, index, angle, preset, productPhotos, referencePhoto, sceneSpec, anchor }) {
  updateShot(jobId, index, { status: "running" });
  try {
    const prompt = buildPrompt({
      preset,
      angleLabel: angle,
      sceneSpec,
      productPhotoCount: productPhotos.length,
      hasAnchor: Boolean(anchor),
      isAnchorShot: !anchor,
    });

    // 첨부 순서가 곧 프롬프트에서 말하는 번호다: [제품 1..N][레퍼런스][앵커]
    const buffers = [...productPhotos, referencePhoto];
    if (anchor) buffers.push(anchor);

    const resultBuffer = await editImage({
      prompt,
      aspectRatio: preset.aspectRatio,
      buffers,
    });

    const filename = `${index + 1}.png`;
    fs.writeFileSync(path.join(jobDir, filename), resultBuffer);
    updateShot(jobId, index, { status: "done", imageUrl: `/outputs/${jobId}/${filename}` });
    return resultBuffer;
  } catch (err) {
    console.error(`[generate] angle ${index} failed:`, err.message);
    updateShot(jobId, index, { status: "error", error: err.message });
    return null;
  }
}

async function runJob(jobId, jobDir, preset, angles, productPhotos, referencePhoto) {
  setJobStatus(jobId, "running");

  // 1단계: 모든 컷이 공유할 장면 설계도를 한 번만 만든다.
  // 이게 있어야 소품이 구체적으로 채워지고, 컷들이 같은 공간을 말하게 된다.
  let sceneSpec = null;
  setJobMeta(jobId, { phase: "장면 설계도 작성 중" });
  try {
    sceneSpec = await buildSceneSpec(preset, referencePhoto);
    setJobMeta(jobId, { propCount: sceneSpec.props.length });
  } catch (err) {
    // 설계도가 없어도 생성 자체는 진행한다 (품질만 떨어짐)
    console.error("[generate] scene spec failed:", err.message);
    setJobMeta(jobId, { sceneSpecError: err.message });
  }

  // 2단계: 첫 컷(기준 컷)을 먼저 혼자 생성한다.
  // 이 결과 이미지를 이후 컷들에 "확정된 공간"으로 첨부해야 배경이 실제로 유지된다.
  // 병렬로 다 돌리면 각 호출이 서로의 결과를 볼 수 없어서 배경이 제각각이 된다.
  setJobMeta(jobId, { phase: "기준 컷 생성 중" });
  const anchorBuffer = await renderShot({
    jobId, jobDir, index: 0, angle: angles[0],
    preset, productPhotos, referencePhoto, sceneSpec, anchor: null,
  });

  const anchor = anchorBuffer
    ? { buffer: anchorBuffer, filename: "anchor.png", mimetype: "image/png" }
    : null;

  // 3단계: 나머지 컷은 기준 컷을 붙여서 동시에 생성한다.
  if (angles.length > 1) {
    setJobMeta(jobId, {
      phase: anchor ? "나머지 컷 생성 중 (기준 컷 기준으로 공간 유지)" : "나머지 컷 생성 중 (기준 컷 실패로 공간 유지 불가)",
    });
    await Promise.all(
      angles.slice(1).map((angle, i) =>
        renderShot({
          jobId, jobDir, index: i + 1, angle,
          preset, productPhotos, referencePhoto, sceneSpec, anchor,
        })
      )
    );
  }

  const job = getJob(jobId);
  const hasError = job.shots.some((s) => s.status === "error");
  setJobMeta(jobId, { phase: null });
  setJobStatus(jobId, hasError ? "error" : "done");
}

router.get("/generate/:jobId/status", (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) return res.status(404).json({ error: "job not found" });
  res.json(job);
});

module.exports = router;
