const { removeBackground } = require("@imgly/background-removal-node");

// 제품 사진에서 배경을 제거해 OpenAI edit API용 마스크를 만든다.
// (제품 영역 = 불투명 → 그대로 보존, 배경 영역 = 투명 → 새로 그려짐)
async function buildProductMask(buffer, mimetype) {
  const blob = new Blob([buffer], { type: mimetype || "image/png" });
  const resultBlob = await removeBackground(blob);
  return Buffer.from(await resultBlob.arrayBuffer());
}

module.exports = { buildProductMask };
