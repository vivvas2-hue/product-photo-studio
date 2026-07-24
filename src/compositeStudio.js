// 누끼 합성 모드 — 마스크 인페인팅 방식.
//
// [왜 이 구조인가]
// 처음에는 "빈 방을 따로 생성하고 누끼를 얹는" 방식이었는데 두 가지가 근본적으로 깨졌다.
//  1) 배경에 제품이 또 그려졌다. images.edit에 레퍼런스(식당 사진)를 넣고 "제품을 그리지 마라"고
//     해봐야 부정 지시는 입력 이미지의 시각 정보를 이기지 못한다.
//  2) 원근이 맞을 수가 없었다. 배경은 배경대로 만들고 누끼는 고정 비율로 얹으니
//     방의 시선 높이와 제품의 원근이 일치할 이유가 없다.
//
// 그래서 반대로 뒤집었다. 원본 사진을 그대로 넣고, 누끼 알파를 마스크로 씌워
// **제품 영역은 잠그고 배경만 다시 그리게** 한다.
//  - 제품 픽셀은 마스크가 보호하므로 이음새/박음질/질감이 100% 원본 그대로다.
//  - 모델이 제품을 보면서 그 주위에 방을 그리므로 원근·스케일이 자동으로 맞는다.
//  - 제품이 이미 화면에 있으니 배경에 또 그리지 않는다.
//  - 목표 비율로 캔버스를 넓혀두면 그 여백까지 이어서 그려준다(아웃페인팅).

const OpenAI = require("openai");
const sharp = require("sharp");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const { toFile } = require("openai/uploads");

const { RATIO_CONFIG } = require("./imageClient");
const { renderSceneSpec } = require("./sceneSpec");

const WORKER = path.join(__dirname, "bgRemoveWorker.js");

// ────────────────────────────────────────────────────────────
// 촬영 조건 분석
// 인페인팅이라 원근은 자동으로 맞지만, 조명은 제품에 이미 찍혀 있는 것을 배경이 따라가야 한다.
// ────────────────────────────────────────────────────────────
const SHOT_SCHEMA = {
  name: "product_shot_analysis",
  strict: true,
  schema: {
    type: "object",
    properties: {
      cameraHeight: {
        type: "string",
        enum: ["바닥 근처 로우앵글", "앉은 눈높이", "선 눈높이", "약간 높은 하이앵글", "위에서 내려다보는 탑뷰"],
      },
      lightDirection: {
        type: "string",
        enum: ["왼쪽에서", "오른쪽에서", "정면에서", "뒤에서(역광)", "위에서"],
      },
      lightQuality: { type: "string", description: "빛의 성질 (예: '부드러운 확산광', '창에서 들어오는 강한 직사광')" },
      shadowDescription: { type: "string", description: "제품이 바닥에 드리운 그림자의 방향·길이·선명도" },
      productDescription: { type: "string", description: "이 사진에서 제품이 어떤 각도로 보이는지 한 문장" },
    },
    required: ["cameraHeight", "lightDirection", "lightQuality", "shadowDescription", "productDescription"],
    additionalProperties: false,
  },
};

async function analyzeProductShot(photo, signal) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `이 제품 사진의 촬영 조건을 분석해라.
이 제품은 그대로 두고 배경만 새로 그릴 것이므로, **새 배경이 이 제품의 조명을 따라가야 한다.**
빛이 어느 방향에서 오는지, 그림자가 어떻게 지는지를 정확히 판단해라.`,
          },
          {
            type: "image_url",
            image_url: { url: `data:${photo.mimetype};base64,${photo.buffer.toString("base64")}`, detail: "low" },
          },
        ],
      },
    ],
    response_format: { type: "json_schema", json_schema: SHOT_SCHEMA },
  }, { signal });
  return JSON.parse(completion.choices[0].message.content);
}

// ────────────────────────────────────────────────────────────
// 레퍼런스 색감 추출
// "레퍼런스와 색감이 절대적으로 비슷해야 한다"는 요구는 말로만 지시하면 매번 어긋난다.
// 실제 픽셀에서 지배 색상을 뽑아 hex로 박아 넣어야 재현된다.
// ────────────────────────────────────────────────────────────
async function extractPalette(photo) {
  const SIZE = 32;
  const { data } = await sharp(photo.buffer)
    .resize(SIZE, SIZE, { fit: "cover" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  // 색을 거칠게 양자화해서 빈도를 센다 (채널당 6단계)
  const bucket = new Map();
  let rSum = 0, gSum = 0, bSum = 0;
  for (let i = 0; i < data.length; i += 3) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    rSum += r; gSum += g; bSum += b;
    const key = `${Math.round(r / 51)},${Math.round(g / 51)},${Math.round(b / 51)}`;
    const cur = bucket.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    cur.n++; cur.r += r; cur.g += g; cur.b += b;
    bucket.set(key, cur);
  }

  const total = data.length / 3;
  const hex = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");

  const dominant = [...bucket.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 6)
    .map((c) => ({
      hex: `#${hex(c.r / c.n)}${hex(c.g / c.n)}${hex(c.b / c.n)}`,
      share: Math.round((c.n / total) * 100),
    }));

  const avgR = rSum / total, avgG = gSum / total, avgB = bSum / total;
  const brightness = Math.round(((avgR + avgG + avgB) / 3 / 255) * 100);
  const warmth = avgR - avgB; // 양수면 따뜻한 톤

  return {
    dominant,
    brightness,
    toneWord:
      warmth > 18 ? "따뜻한 웜톤" : warmth < -18 ? "차가운 쿨톤" : "중성 톤",
    brightWord: brightness > 62 ? "밝은" : brightness < 38 ? "어두운" : "중간 밝기의",
  };
}

function renderPalette(palette) {
  if (!palette) return "";
  const list = palette.dominant.map((c) => `${c.hex}(약 ${c.share}%)`).join(", ");
  return [
    `- 레퍼런스 사진의 지배 색상: ${list}`,
    `- 전체 톤: ${palette.brightWord} ${palette.toneWord} (평균 밝기 ${palette.brightness}%)`,
    `- **위 색상들이 최종 이미지의 주된 색이 되어야 한다.** 벽·바닥·소품 색을 이 팔레트 안에서 골라라.`,
    `- 레퍼런스보다 밝거나 어둡게, 또는 더 채도 높게 만들지 마라. 색감이 눈에 띄게 다르면 실패한 이미지다.`,
  ].join("\n");
}

// ────────────────────────────────────────────────────────────
// 누끼
// ────────────────────────────────────────────────────────────
// 배경 제거는 libvips 충돌 때문에 반드시 별도 프로세스에서 돌린다 (bgRemoveWorker.js 주석 참고).
// 마스크로 쓰려면 원본과 좌표가 정확히 일치해야 하므로 trim하지 않고 원본 크기 그대로 반환한다.
async function cutoutProduct(photo) {
  const tag = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `pps-in-${tag}.png`);
  const outPath = path.join(os.tmpdir(), `pps-out-${tag}.png`);

  await sharp(photo.buffer).png().toFile(inPath);

  try {
    await new Promise((resolve, reject) => {
      execFile(
        process.execPath,
        [WORKER, inPath, outPath],
        { timeout: 180000, maxBuffer: 1024 * 1024 },
        (err, stdout, stderr) => {
          if (err) return reject(new Error(`배경 제거 실패: ${stderr || err.message}`));
          resolve();
        }
      );
    });
    return fs.readFileSync(outPath);
  } finally {
    for (const p of [inPath, outPath]) {
      try { fs.unlinkSync(p); } catch (_) { /* 이미 없으면 무시 */ }
    }
  }
}

// ────────────────────────────────────────────────────────────
// 인페인팅 입력 만들기
// 원본 사진과 마스크를 목표 비율 캔버스에 "완전히 같은 변환"으로 배치해야 한다.
// 좌표가 1px이라도 어긋나면 제품 가장자리가 잘리거나 배경이 제품 위에 그려진다.
// ────────────────────────────────────────────────────────────
async function buildInpaintInputs({ photo, cutoutRgba, aspectRatio }) {
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];
  const [W, H] = config.size.split("x").map(Number);

  const meta = await sharp(photo.buffer).metadata();

  // 원본을 캔버스 안에 contain으로 넣되, 여백이 너무 커지지 않게 살짝 키운다.
  const scale = Math.min(W / meta.width, H / meta.height);
  const drawW = Math.round(meta.width * scale);
  const drawH = Math.round(meta.height * scale);
  const left = Math.round((W - drawW) / 2);
  const top = Math.round((H - drawH) / 2);

  // 베이스 이미지: 원본을 배치하고 남는 여백은 중립 회색.
  // 여백은 마스크에서 "편집 가능"으로 표시되므로 모델이 장면을 이어 그린다.
  const resizedPhoto = await sharp(photo.buffer).resize(drawW, drawH, { fit: "fill" }).png().toBuffer();
  const baseImage = await sharp({
    create: { width: W, height: H, channels: 3, background: { r: 128, g: 128, b: 128 } },
  })
    .composite([{ input: resizedPhoto, left, top }])
    .png()
    .toBuffer();

  // 마스크: 제품 실루엣만 불투명(=보존), 나머지는 완전 투명(=재생성).
  // OpenAI 규약상 알파가 0인 영역이 편집 대상이다.
  const alphaResized = await sharp(cutoutRgba)
    .resize(drawW, drawH, { fit: "fill" })
    .extractChannel("alpha")
    .toBuffer();

  // 제품 경계에 배경이 미세하게 침범하지 않도록 실루엣을 1~2px 넓힌다.
  const alphaGrown = await sharp(alphaResized, { raw: undefined })
    .blur(1.2)
    .linear(2.2, 0) // 흐려진 경계를 다시 단단하게 (넓어진 상태로)
    .toBuffer();

  // sharp의 create는 3~4채널만 허용한다(1채널은 예외를 던진다).
  // 그래서 검은 3채널 캔버스에 실루엣을 얹은 뒤 한 채널만 뽑아 1채널 raw로 쓴다.
  const maskAlphaFull = await sharp({
    create: { width: W, height: H, channels: 3, background: { r: 0, g: 0, b: 0 } },
  })
    .composite([{ input: alphaGrown, left, top }])
    .extractChannel(0)
    .raw()
    .toBuffer();

  const maskImage = await sharp({
    create: { width: W, height: H, channels: 3, background: { r: 255, g: 255, b: 255 } },
  })
    .joinChannel(maskAlphaFull, { raw: { width: W, height: H, channels: 1 } })
    .png()
    .toBuffer();

  return { baseImage, maskImage, size: config.size };
}

// ────────────────────────────────────────────────────────────
// 배경 인페인팅 프롬프트
// ────────────────────────────────────────────────────────────
function buildInpaintPrompt({ preset, sceneSpec, shot, palette, hasAnchor }) {
  const sceneText = renderSceneSpec(sceneSpec);
  const paletteText = renderPalette(palette);
  const productType = preset.productType || "제품";

  const anchorBlock = hasAnchor
    ? `
[같은 공간 유지 - 매우 중요]
- 첨부된 두 번째 이미지는 **이번 촬영에서 이미 완성한 같은 방의 다른 컷**이다.
- 벽 색과 재질, 바닥재, 창문 위치, 커튼, 조명 기구, 러그, 액자, 식물 등 그 이미지에 보이는 요소를
  **그대로 유지**한다. 방을 새로 짓지 마라. 카메라만 옮긴 것이다.
`
    : "";

  return `
[작업 내용]
이 사진에서 **${productType}은(는) 그대로 두고, 그 주변 배경만 완전히 새로 그려라.**
마스크로 보호된 영역(${productType})은 절대 건드리지 마라.
회색으로 비어 있는 여백까지 장면을 자연스럽게 이어서 채워라.
${anchorBlock}
[가장 중요한 금지 사항]
- **${productType}을(를) 배경에 새로 그리지 마라.** 제품은 이미 화면에 있다.
  배경에 또 다른 식탁/의자/같은 종류의 가구를 추가하면 실패한 이미지다.
- 화면에 보이는 ${productType}의 개수를 늘리지 마라.

[레퍼런스 색감 - 반드시 맞출 것]
${paletteText}

[조명 - 제품에 이미 찍혀 있는 빛을 따라가야 한다]
- 주광 방향: ${shot.lightDirection}
- 빛의 성질: ${shot.lightQuality}
- 제품의 그림자: ${shot.shadowDescription}
- 새로 그리는 배경의 모든 물체가 **위와 같은 방향·같은 색온도**의 그림자를 가져야 한다.
- 제품이 이미 만들고 있는 그림자와 배경의 그림자가 어긋나면 즉시 합성 티가 난다.
- 카메라 높이(${shot.cameraHeight})에 맞춰 바닥선과 원근을 제품에 정확히 맞춰라.
  제품이 바닥에 실제로 닿아 있는 것처럼 접지 그림자를 넣어라.

[사진 품질 - 실제 촬영본이어야 한다]
- 3D 렌더링이나 일러스트가 아니라 실제 카메라로 찍은 인테리어 사진이다.
- 풀프레임 DSLR, 35mm 렌즈, f/4.0, ISO 200. 미세한 렌즈 비네팅과 자연스러운 필름 그레인.
- 모든 표면에 실제 재질의 미세한 불완전함(벽의 옅은 얼룩, 바닥의 미세 스크래치, 패브릭 보풀)이 있어야 한다.
- 티 없이 매끈한 표면, 그림자 없는 물체, 균일한 조명은 CG처럼 보이므로 금지.
- 새로 그린 배경의 노이즈/선명도/화이트밸런스가 **제품 부분과 이질감 없이 이어져야** 한다.

[공간 설계도 - 이대로 구현한다]
${sceneText || "- 레퍼런스 색감에 맞는 자연스러운 실내 공간을 구성한다."}

[소품 규칙]
- 위 설계도의 소품을 빠짐없이 그린다. 텅 빈 방은 실패다.
- **같은 디자인의 물건을 반복 배치하지 마라.** 특히 조명 기구 반복 금지 (펜던트처럼 쌍으로 다는 것만 최대 2개).
- 소품끼리 재질·크기·높이를 다르게 해서 실제 사는 집처럼 보이게 한다.
- 프레임 가장자리에 큰 물체가 어중간하게 잘린 채 걸치지 않게 한다.
- 소품이 제품을 가리지 않게 한다.
${preset.propNotes ? `- 반드시 포함할 소품: ${preset.propNotes}` : ""}
${preset.moodStyle ? `- 전체 분위기: ${preset.moodStyle}` : ""}
${preset.extraNotes ? `- 추가 참고사항: ${preset.extraNotes}` : ""}
`.trim().replace(/\n{3,}/g, "\n\n");
}

// 원본 사진의 배경만 새로 그린다. 제품 픽셀은 마스크가 보호한다.
async function inpaintBackground({
  photo, cutoutRgba, preset, sceneSpec, shot, palette, anchorRoom, aspectRatio, signal,
}) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const { baseImage, maskImage, size } = await buildInpaintInputs({ photo, cutoutRgba, aspectRatio });

  const images = [await toFile(baseImage, "base.png", { type: "image/png" })];
  if (anchorRoom) {
    images.push(await toFile(anchorRoom, "anchor-room.png", { type: "image/png" }));
  }

  const result = await client.images.edit({
    model: "gpt-image-1",
    image: images,
    mask: await toFile(maskImage, "mask.png", { type: "image/png" }),
    prompt: buildInpaintPrompt({ preset, sceneSpec, shot, palette, hasAnchor: Boolean(anchorRoom) }),
    size,
    quality: "high",
    input_fidelity: "high",
  }, { signal });

  const raw = Buffer.from(result.data[0].b64_json, "base64");
  return cropToRatio(raw, aspectRatio);
}

// 생성 결과를 정확한 목표 비율로 센터 크롭한다.
async function cropToRatio(buffer, aspectRatio) {
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];
  const { width, height } = await sharp(buffer).metadata();
  let cropW = width;
  let cropH = Math.round(cropW / config.ratio);
  if (cropH > height) {
    cropH = height;
    cropW = Math.round(cropH * config.ratio);
  }
  return sharp(buffer)
    .extract({
      left: Math.round((width - cropW) / 2),
      top: Math.round((height - cropH) / 2),
      width: cropW,
      height: cropH,
    })
    .png()
    .toBuffer();
}

module.exports = {
  analyzeProductShot,
  cutoutProduct,
  extractPalette,
  inpaintBackground,
  buildInpaintInputs,
};
