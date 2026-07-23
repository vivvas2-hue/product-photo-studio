// 누끼 합성 모드.
//
// AI가 제품을 새로 "그리면" 이음새·박음질·질감이 반드시 뭉개진다. gpt-image-1은 파인튜닝이
// 불가능하므로 프롬프트를 아무리 정교하게 써도 근사치가 한계다.
// 그래서 제품은 실제 사진에서 누끼로 따서 픽셀을 그대로 쓰고, AI는 배경만 만들게 한다.
// 제품 디테일은 100% 원본이고, 개수도 원본 그대로라 늘어나지 않는다.

const OpenAI = require("openai");
const sharp = require("sharp");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");

const { RATIO_CONFIG } = require("./imageClient");
const { renderSceneSpec } = require("./sceneSpec");

const WORKER = path.join(__dirname, "bgRemoveWorker.js");

// 제품 사진마다 카메라 높이·광원 방향이 다르다. 배경을 그 사진에 맞춰 만들어야
// 합성했을 때 원근과 그림자가 어긋나지 않는다.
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
      horizonRatio: {
        type: "number",
        description: "지평선(시선 높이)이 이미지 위에서부터 몇 %(0~1) 지점에 있는지",
      },
      lightDirection: {
        type: "string",
        enum: ["왼쪽에서", "오른쪽에서", "정면에서", "뒤에서(역광)", "위에서"],
      },
      lightQuality: { type: "string", description: "빛의 성질 (예: '부드러운 확산광', '창에서 들어오는 강한 직사광')" },
      productDescription: { type: "string", description: "이 사진에서 제품이 어떤 각도로 보이는지 한 문장" },
    },
    required: ["cameraHeight", "horizonRatio", "lightDirection", "lightQuality", "productDescription"],
    additionalProperties: false,
  },
};

async function analyzeProductShot(photo) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const completion = await client.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: `이 제품 사진의 촬영 조건을 분석해라. 이 정보로 뒤에 합성할 배경을 같은 조건으로 만들 것이므로
카메라 높이와 광원 방향을 정확히 판단해야 한다. horizonRatio는 카메라 시선 높이가 이미지 세로 어디쯤인지 0~1로 답해라.`,
          },
          {
            type: "image_url",
            image_url: { url: `data:${photo.mimetype};base64,${photo.buffer.toString("base64")}`, detail: "low" },
          },
        ],
      },
    ],
    response_format: { type: "json_schema", json_schema: SHOT_SCHEMA },
  });
  return JSON.parse(completion.choices[0].message.content);
}

// 제품을 누끼로 따내고 투명 여백을 잘라낸다.
// 배경 제거는 libvips 충돌 때문에 반드시 별도 프로세스에서 돌린다 (bgRemoveWorker.js 주석 참고).
async function cutoutProduct(photo) {
  const tag = crypto.randomUUID();
  const inPath = path.join(os.tmpdir(), `pps-in-${tag}.png`);
  const outPath = path.join(os.tmpdir(), `pps-out-${tag}.png`);

  // 워커의 @imgly sharp가 원본 포맷을 못 읽는 경우를 막기 위해 PNG로 정규화해서 넘긴다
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

    const rgba = fs.readFileSync(outPath);
    // trim으로 투명 여백 제거 -> 이후 배치 계산이 쉬워진다
    return await sharp(rgba).trim({ threshold: 1 }).png().toBuffer();
  } finally {
    for (const p of [inPath, outPath]) {
      try { fs.unlinkSync(p); } catch (_) { /* 이미 없으면 무시 */ }
    }
  }
}

// 제품이 빠진 "빈 방"을 만든다. 여기에 제품 종류의 가구가 들어가면 합성 시 중복되므로
// 그것만은 확실히 막아야 한다.
function buildRoomPrompt({ preset, sceneSpec, shot, hasAnchor }) {
  const sceneText = renderSceneSpec(sceneSpec);
  const productType = preset.productType || "제품";

  const anchorBlock = hasAnchor
    ? `
[첨부 이미지 역할]
- **1번 = 배경 레퍼런스** (분위기·톤만 참고)
- **2번 = 확정된 방 (가장 중요)** — 이번 촬영에서 이미 찍어둔 같은 방의 다른 컷이다.
  벽 색과 재질, 바닥재, 창문 위치와 개수, 커튼, 조명 기구, 러그, 액자, 식물 등
  2번에 보이는 모든 요소를 **그대로 유지**한다. 방을 새로 짓지 마라.
  카메라만 위 촬영 조건으로 옮겨서 같은 방을 다른 위치에서 본 모습을 그려라.
`
    : "";

  return `
[만들 것]
실제 카메라로 촬영한 **인테리어 공간 사진**. 이 사진은 나중에 제품을 합성해 넣을 배경으로 쓰인다.
${anchorBlock}

[가장 중요한 금지 사항]
- **${productType}을(를) 절대 그리지 마라.** 화면 어디에도 ${productType}이(가) 있으면 안 된다.
- 첨부된 배경 레퍼런스 이미지에 ${productType}이(가) 보여도 무시하고 빼라.
- 화면 **중앙 하단의 바닥은 비워둬라.** 그 자리에 나중에 제품이 놓인다. 그 영역에 가구·러그 외의 물건을 두지 마라.

[촬영 조건 - 반드시 이 조건으로 찍은 것처럼]
- 카메라 높이: ${shot.cameraHeight}
- 시선(지평선) 높이: 이미지 위에서 약 ${Math.round(shot.horizonRatio * 100)}% 지점
- 주광 방향: ${shot.lightDirection}
- 빛의 성질: ${shot.lightQuality}
- 이 촬영 조건은 합성할 제품 사진과 맞춘 값이다. 어긋나면 합성이 티가 나므로 정확히 지켜라.

[사진 품질 - 실제 촬영본이어야 한다]
- 3D 렌더링이나 일러스트가 아니라 실제 카메라로 찍은 사진이다.
- 풀프레임 DSLR, 35mm 렌즈, f/4.0, ISO 200. 미세한 렌즈 비네팅과 자연스러운 필름 그레인.
- 모든 표면에 실제 재질의 미세한 불완전함(벽의 옅은 얼룩, 바닥의 미세 스크래치, 패브릭 보풀)이 있어야 한다.
- 티 없이 매끈한 표면, 그림자 없는 물체, 균일한 조명은 CG처럼 보이므로 금지.
- 모든 물체는 바닥·벽에 닿는 지점에 접지 그림자가 있어야 한다.

[공간 설계도 - 이대로 구현한다]
${sceneText || "- 첨부된 레퍼런스 이미지의 분위기·톤·조명·건축 구조를 반영해 새 공간을 구성한다."}

[소품 규칙]
- 위 설계도의 소품을 빠짐없이 그린다. 텅 빈 방은 실패다.
- **같은 디자인의 물건을 반복 배치하지 마라.** 특히 조명 기구 반복 금지 (펜던트처럼 쌍으로 다는 것만 최대 2개).
- 소품끼리 재질·크기·높이를 다르게 해서 실제 사는 집처럼 보이게 한다.
- 프레임 가장자리에 큰 물체가 어중간하게 잘린 채 걸치지 않게 한다.
${preset.propNotes ? `- 반드시 포함할 소품: ${preset.propNotes}` : ""}
${preset.moodStyle ? `- 전체 분위기: ${preset.moodStyle}` : ""}
`.trim().replace(/\n{3,}/g, "\n\n");
}

async function generateEmptyRoom({ preset, sceneSpec, shot, referencePhoto, aspectRatio, anchorRoom }) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];
  const { toFile } = require("openai/uploads");

  const files = [
    await toFile(referencePhoto.buffer, referencePhoto.filename, { type: referencePhoto.mimetype }),
  ];
  // 첫 컷의 방을 물려주면 나머지 컷이 같은 공간을 유지한다.
  if (anchorRoom) {
    files.push(await toFile(anchorRoom, "anchor-room.png", { type: "image/png" }));
  }

  const result = await client.images.edit({
    model: "gpt-image-1",
    image: files,
    prompt: buildRoomPrompt({ preset, sceneSpec, shot, hasAnchor: Boolean(anchorRoom) }),
    size: config.size,
    quality: "high",
  });

  return Buffer.from(result.data[0].b64_json, "base64");
}

// 누끼 아래에 접지 그림자를 만든다. 이게 없으면 제품이 공중에 뜬 것처럼 보여서
// 아무리 잘 합성해도 즉시 합성 티가 난다.
async function buildContactShadow(cutout, lightDirection) {
  const { width, height } = await sharp(cutout).metadata();

  // 제품 밑단 근처의 실루엣만 그림자로 쓴다. 전체 실루엣을 쓰면 의자 등받이까지
  // 바닥에 깔려서 부자연스럽다.
  const bandH = Math.max(1, Math.round(height * 0.28));
  const shadowH = Math.max(8, Math.round(height * 0.10));

  // 그레이스케일 실루엣을 만든 뒤, 이것을 "알파 채널"로 붙여야 한다.
  // blend:"dest-in"에 그레이스케일을 넣으면 알파가 없는 불투명 이미지로 취급돼서
  // 검은 사각형이 그대로 남는다.
  const silhouette = await sharp(cutout)
    .extract({ left: 0, top: height - bandH, width, height: bandH })
    .extractChannel("alpha")
    .resize(width, shadowH, { fit: "fill" })
    .blur(Math.max(3, Math.round(width * 0.02)))
    .linear(0.42, 0) // 진하기를 낮춰 부드러운 접지 그림자로
    .raw()
    .toBuffer();

  const shadow = await sharp({
    create: { width, height: shadowH, channels: 3, background: { r: 22, g: 20, b: 18 } },
  })
    .joinChannel(silhouette, { raw: { width, height: shadowH, channels: 1 } })
    .png()
    .toBuffer();

  // 광원 반대쪽으로 그림자를 밀어준다
  const offsetMap = { "왼쪽에서": 1, "오른쪽에서": -1, "정면에서": 0, "뒤에서(역광)": 0, "위에서": 0 };
  const dir = offsetMap[lightDirection] ?? 0;
  const offsetX = Math.round(width * 0.025 * dir);

  return { shadow, shadowH, offsetX };
}

// 배경 + 그림자 + 제품을 합쳐 최종 컷을 만든다.
async function composeShot({ background, cutout, aspectRatio, shot, placement = {} }) {
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];

  // 배경을 최종 비율로 센터 크롭
  const bgMeta = await sharp(background).metadata();
  let cropW = bgMeta.width;
  let cropH = Math.round(cropW / config.ratio);
  if (cropH > bgMeta.height) {
    cropH = bgMeta.height;
    cropW = Math.round(cropH * config.ratio);
  }
  const canvas = await sharp(background)
    .extract({
      left: Math.round((bgMeta.width - cropW) / 2),
      top: Math.round((bgMeta.height - cropH) / 2),
      width: cropW,
      height: cropH,
    })
    .png()
    .toBuffer();

  // 제품을 캔버스 가로의 widthRatio 만큼 차지하도록 스케일
  const widthRatio = placement.widthRatio || 0.86;
  const bottomRatio = placement.bottomRatio || 0.88; // 제품 밑단이 캔버스 세로 어디에 닿을지

  const cutMeta = await sharp(cutout).metadata();
  let targetW = Math.round(cropW * widthRatio);
  let targetH = Math.round((cutMeta.height / cutMeta.width) * targetW);

  // 너무 커서 세로가 넘치면 세로 기준으로 다시 맞춘다
  const maxH = Math.round(cropH * 0.72);
  if (targetH > maxH) {
    targetH = maxH;
    targetW = Math.round((cutMeta.width / cutMeta.height) * targetH);
  }

  const scaled = await sharp(cutout).resize(targetW, targetH, { fit: "fill" }).png().toBuffer();

  const left = Math.round((cropW - targetW) / 2);
  const top = Math.round(cropH * bottomRatio) - targetH;

  const { shadow, shadowH, offsetX } = await buildContactShadow(scaled, shot.lightDirection);

  // 그림자는 제품 밑단에 걸치도록 살짝 위로 올려 배치한다
  const baseY = Math.round(cropH * bottomRatio);
  const layers = [
    {
      input: shadow,
      left: Math.max(0, left + offsetX),
      top: Math.max(0, baseY - Math.round(shadowH * 0.62)),
    },
    { input: scaled, left, top: Math.max(0, top) },
  ];

  return sharp(canvas).composite(layers).png().toBuffer();
}

module.exports = {
  analyzeProductShot,
  cutoutProduct,
  generateEmptyRoom,
  composeShot,
};
