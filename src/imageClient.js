const OpenAI = require("openai");
const { toFile } = require("openai/uploads");
const sharp = require("sharp");

// gpt-image-1은 1024x1024 / 1024x1536 / 1536x1024 세 가지 크기만 지원한다.
// 요청받은 비율에 가장 가까운 네이티브 크기로 생성한 뒤, 결과물을 정확히 그 비율로
// 센터 크롭해서 사용자가 고른 비율이 실제로 정확히 나오도록 맞춘다.
const RATIO_CONFIG = {
  "9:16": { size: "1024x1536", ratio: 9 / 16 },
  "3:4": { size: "1024x1536", ratio: 3 / 4 },
  "4:5": { size: "1024x1536", ratio: 4 / 5 },
  "1:1": { size: "1024x1024", ratio: 1 },
  "5:4": { size: "1536x1024", ratio: 5 / 4 },
  "4:3": { size: "1536x1024", ratio: 4 / 3 },
  "3:2": { size: "1536x1024", ratio: 3 / 2 },
  "16:9": { size: "1536x1024", ratio: 16 / 9 },
};

function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY가 설정되지 않았습니다. .env 파일을 확인하세요.");
  }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

function computeCropBox(nativeW, nativeH, targetRatio) {
  let cropW = nativeW;
  let cropH = Math.round(cropW / targetRatio);
  if (cropH > nativeH) {
    cropH = nativeH;
    cropW = Math.round(cropH * targetRatio);
  }
  return {
    left: Math.round((nativeW - cropW) / 2),
    top: Math.round((nativeH - cropH) / 2),
    width: cropW,
    height: cropH,
  };
}

async function cropToRatio(buffer, aspectRatio) {
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];
  const { width, height } = await sharp(buffer).metadata();
  const box = computeCropBox(width, height, config.ratio);
  return sharp(buffer).extract(box).png().toBuffer();
}

// 제품 사진들 + 레퍼런스 사진을 함께 참고 이미지로 넣어 새 앵글의 컷을 만든다.
async function editImage({ prompt, aspectRatio, buffers, signal }) {
  const client = getClient();
  const config = RATIO_CONFIG[aspectRatio] || RATIO_CONFIG["9:16"];

  const imageFiles = await Promise.all(
    buffers.map((b) => toFile(b.buffer, b.filename, { type: b.mimetype }))
  );

  const result = await client.images.edit({
    model: "gpt-image-1",
    image: imageFiles,
    prompt,
    size: config.size,
    quality: "high",
    // 입력 이미지의 디테일(박음질, 이음새, 재질 질감)을 최대한 보존한다.
    // 기본값 "low"에서는 제품을 "비슷하게 다시 그리는" 쪽으로 기울어 디테일이 뭉개진다.
    // SDK 4.x 타입 정의에는 없지만 body가 그대로 multipart로 전달되므로 동작한다.
    input_fidelity: "high",
  }, { signal });

  const rawBuffer = Buffer.from(result.data[0].b64_json, "base64");
  return cropToRatio(rawBuffer, aspectRatio);
}

module.exports = { editImage, RATIO_CONFIG };
