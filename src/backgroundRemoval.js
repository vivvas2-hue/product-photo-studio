const { removeBackground } = require("@imgly/background-removal-node");
const sharp = require("sharp");

// 제품 사진에서 배경을 제거해 OpenAI edit API용 마스크를 만든다.
// (제품 영역 = 불투명 → 그대로 보존, 배경 영역 = 투명 → 새로 그려짐)
// removeBackground()는 내부 모델 처리 해상도로 결과를 반환하므로, OpenAI가 요구하는
// "마스크는 원본 이미지와 크기가 완전히 같아야 함" 조건을 맞추기 위해 원본 크기로 리사이즈한다.
async function buildProductMask(buffer, mimetype) {
  const { width, height } = await sharp(buffer).metadata();

  const blob = new Blob([buffer], { type: mimetype || "image/png" });
  const resultBlob = await removeBackground(blob);
  const rawMask = Buffer.from(await resultBlob.arrayBuffer());

  return sharp(rawMask)
    .resize(width, height, { fit: "fill" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

module.exports = { buildProductMask };
