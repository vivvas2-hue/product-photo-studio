const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");

const { buildPrompt } = require("../promptBuilder");
const { buildSceneSpec } = require("../sceneSpec");
const { buildProductDossier } = require("../productDossier");
const { editImage } = require("../imageClient");
const {
  analyzeProductShot,
  cutoutProduct,
  extractPalette,
  inpaintBackground,
} = require("../compositeStudio");
const {
  createJob,
  getJob,
  getJobPublic,
  updateShot,
  setJobStatus,
  setJobMeta,
  cancelJob,
  isCancelled,
  getSignal,
} = require("../jobStore");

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

    // 합성 모드는 업로드한 사진 1장이 곧 결과 1컷이다 (제품을 새로 그리지 않으므로 앵글 지정이 무의미).
    // AI 생성 모드만 앵글 목록을 쓴다.
    const isComposite = (preset.mode || "composite") === "composite";
    const labels = isComposite
      ? productPhotos.map((p, i) => `사진 ${i + 1} 기준 (${p.filename})`)
      : preset.angles && preset.angles.length
        ? preset.angles
        : [];

    if (labels.length < 1) {
      return res.status(400).json({ error: "앵글을 최소 1개 이상 지정하세요." });
    }

    const jobId = createJob(labels);
    const jobDir = path.join(OUTPUT_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    res.json({ jobId });

    const runner = isComposite ? runCompositeJob : runAiJob;
    runner(jobId, jobDir, preset, labels, productPhotos, {
      buffer: referencePhoto.buffer,
      filename: referencePhoto.originalname,
      mimetype: referencePhoto.mimetype,
    }).catch((err) => {
      console.error("[generate] job failed:", err);
      setJobStatus(jobId, "error", err.message);
    });
  }
);

function saveShot(jobDir, jobId, index, buffer) {
  const filename = `${index + 1}.png`;
  fs.writeFileSync(path.join(jobDir, filename), buffer);
  updateShot(jobId, index, { status: "done", imageUrl: `/outputs/${jobId}/${filename}` });
}

// 공통 1단계: 모든 컷이 공유할 장면 설계도. 실패해도 생성은 계속한다(품질만 떨어짐).
async function prepareScene(jobId, preset, referencePhoto) {
  setJobMeta(jobId, { phase: "장면 설계도 작성 중" });
  try {
    const spec = await buildSceneSpec(preset, referencePhoto, getSignal(jobId));
    setJobMeta(jobId, { propCount: spec.props.length });
    return spec;
  } catch (err) {
    console.error("[generate] scene spec failed:", err.message);
    setJobMeta(jobId, { sceneSpecError: err.message });
    return null;
  }
}

// ────────────────────────────────────────────────────────────
// 합성 모드: 원본 사진을 그대로 넣고 제품 실루엣을 마스크로 잠근 뒤 배경만 인페인팅한다.
// 제품 픽셀이 보존되므로 이음새/박음질/질감이 원본 그대로이고, 모델이 제품을 보면서
// 그 주위를 그리므로 원근·스케일도 자동으로 맞는다 (compositeStudio.js 헤더 주석 참고).
// ────────────────────────────────────────────────────────────
async function runCompositeJob(jobId, jobDir, preset, labels, productPhotos, referencePhoto) {
  setJobStatus(jobId, "running");
  const signal = getSignal(jobId);
  const sceneSpec = await prepareScene(jobId, preset, referencePhoto);

  // 색감은 말로 지시하면 매번 어긋나므로 레퍼런스 픽셀에서 직접 뽑아 프롬프트에 박는다.
  let palette = null;
  try {
    palette = await extractPalette(referencePhoto);
  } catch (err) {
    console.error("[composite] palette failed:", err.message);
  }

  // 누끼는 로컬 연산이라 빠르다. 먼저 전부 따놓는다.
  setJobMeta(jobId, { phase: "제품 누끼 따는 중" });
  const cutouts = [];
  for (let i = 0; i < productPhotos.length; i++) {
    if (isCancelled(jobId)) return;
    try {
      cutouts[i] = await cutoutProduct(productPhotos[i]);
    } catch (err) {
      console.error(`[composite] cutout ${i} failed:`, err.message);
      cutouts[i] = null;
      updateShot(jobId, i, { status: "error", error: `누끼 실패: ${err.message}` });
    }
  }

  // 인페인팅이라 원근은 자동으로 맞지만, 조명은 제품에 이미 찍혀 있는 것을 배경이 따라가야 한다.
  setJobMeta(jobId, { phase: "촬영 조건 분석 중" });
  const shots = await Promise.all(
    productPhotos.map(async (p, i) => {
      if (!cutouts[i]) return null;
      try {
        return await analyzeProductShot(p, signal);
      } catch (err) {
        console.error(`[composite] shot analysis ${i} failed:`, err.message);
        // 분석 실패해도 기본값으로 진행 (프롬프트가 쓰는 필드는 모두 채워야 한다)
        return {
          cameraHeight: "선 눈높이",
          lightDirection: "왼쪽에서",
          lightQuality: "부드러운 확산광",
          shadowDescription: "제품 아래에 짧고 부드러운 접지 그림자",
          productDescription: "",
        };
      }
    })
  );

  // 첫 컷을 앵커로 삼아 나머지 컷에 참고 이미지로 물려서 같은 방을 유지한다.
  let anchorRoom = null;
  const firstIdx = cutouts.findIndex((c) => c);

  for (let i = 0; i < productPhotos.length; i++) {
    if (!cutouts[i]) continue;
    if (isCancelled(jobId)) return;
    updateShot(jobId, i, { status: "running" });
    setJobMeta(jobId, {
      phase: i === firstIdx ? "기준 배경 생성 중" : `배경 생성 중 (${i + 1}/${productPhotos.length})`,
    });

    try {
      const composed = await inpaintBackground({
        photo: productPhotos[i],
        cutoutRgba: cutouts[i],
        preset,
        sceneSpec,
        shot: shots[i],
        palette,
        anchorRoom,
        aspectRatio: preset.aspectRatio,
        signal,
      });

      // 앵커는 완성된 컷 자체다. 그 안에 이미 방이 다 들어 있다.
      if (!anchorRoom) anchorRoom = composed;

      saveShot(jobDir, jobId, i, composed);
    } catch (err) {
      if (isCancelled(jobId)) return;
      console.error(`[composite] shot ${i} failed:`, err.message);
      updateShot(jobId, i, { status: "error", error: err.message });
    }
  }

  finishJob(jobId);
}

// ────────────────────────────────────────────────────────────
// AI 생성 모드: 찍지 않은 각도가 필요할 때 사용. 제품 사양서로 디테일을 최대한 붙든다.
// ────────────────────────────────────────────────────────────
async function runAiJob(jobId, jobDir, preset, angles, productPhotos, referencePhoto) {
  setJobStatus(jobId, "running");
  const signal = getSignal(jobId);

  // 제품 사양서: 이음새/박음질 같은 구조 디테일을 글로 확정해 매 컷에 투입한다.
  setJobMeta(jobId, { phase: "제품 사양서 작성 중" });
  let dossier = null;
  try {
    dossier = await buildProductDossier({ preset, productPhotos, specText: preset.specText, signal });
    setJobMeta(jobId, { dossierReady: true });
  } catch (err) {
    console.error("[generate] dossier failed:", err.message);
    setJobMeta(jobId, { dossierError: err.message });
  }

  const sceneSpec = await prepareScene(jobId, preset, referencePhoto);

  const renderShot = async (index, angle, anchor) => {
    if (isCancelled(jobId)) return null;
    updateShot(jobId, index, { status: "running" });
    try {
      const prompt = buildPrompt({
        preset,
        angleLabel: angle,
        sceneSpec,
        dossier,
        productPhotoCount: productPhotos.length,
        hasAnchor: Boolean(anchor),
        isAnchorShot: !anchor,
      });

      const buffers = [...productPhotos, referencePhoto];
      if (anchor) buffers.push(anchor);

      const result = await editImage({ prompt, aspectRatio: preset.aspectRatio, buffers, signal });
      saveShot(jobDir, jobId, index, result);
      return result;
    } catch (err) {
      if (isCancelled(jobId)) return null;
      console.error(`[generate] angle ${index} failed:`, err.message);
      updateShot(jobId, index, { status: "error", error: err.message });
      return null;
    }
  };

  setJobMeta(jobId, { phase: "기준 컷 생성 중" });
  const anchorBuffer = await renderShot(0, angles[0], null);
  const anchor = anchorBuffer
    ? { buffer: anchorBuffer, filename: "anchor.png", mimetype: "image/png" }
    : null;

  if (angles.length > 1) {
    setJobMeta(jobId, {
      phase: anchor ? "나머지 컷 생성 중 (기준 컷 기준으로 공간 유지)" : "나머지 컷 생성 중 (기준 컷 실패)",
    });
    await Promise.all(angles.slice(1).map((angle, i) => renderShot(i + 1, angle, anchor)));
  }

  finishJob(jobId);
}

function finishJob(jobId) {
  const job = getJob(jobId);
  if (!job || job.cancelled) return; // 중단된 작업의 상태를 done/error로 덮어쓰지 않는다
  const hasError = job.shots.some((s) => s.status === "error");
  const allFailed = job.shots.every((s) => s.status === "error");
  setJobMeta(jobId, { phase: null });
  setJobStatus(jobId, allFailed ? "error" : hasError ? "error" : "done");
}

// 응답에는 이미지 버퍼(assets)와 AbortController가 절대 섞이면 안 되므로 공개용 형태로 내보낸다.
router.get("/generate/:jobId/status", (req, res) => {
  const job = getJobPublic(req.params.jobId);
  if (!job) return res.status(404).json({ error: "job not found" });
  res.json(job);
});

// 중단: 플래그만 세우면 이미 떠 있는 이미지 생성(30~60초)이 끝날 때까지 안 멈추므로
// jobStore가 진행 중인 OpenAI 요청까지 abort한다.
router.post("/generate/:jobId/cancel", (req, res) => {
  if (!cancelJob(req.params.jobId)) {
    return res.status(404).json({ error: "job not found" });
  }
  res.json({ ok: true });
});

module.exports = router;
