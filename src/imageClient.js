const OpenAI = require("openai");
const { toFile } = require("openai/uploads");

const SIZE_BY_ASPECT = {
  "9:16": "1024x1536", // gpt-image-1이 지원하는 세로 비율 중 9:16에 가장 가까운 옵션
  "1:1": "1024x1024",
  "16:9": "1536x1024",
};

function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY가 설정되지 않았습니다. .env 파일을 확인하세요.");
  }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

// 제품 사진 1장 + 마스크(제품 영역=보존, 배경 영역=편집)로 배경만 새로 그린다.
// 마스크로 가려진(불투명) 제품 픽셀은 전혀 다시 그려지지 않으므로 디테일이 100% 그대로 유지된다.
async function editImageWithMask({ prompt, aspectRatio, imageBuffer, imageFilename, imageMimetype, maskBuffer }) {
  const client = getClient();
  const size = SIZE_BY_ASPECT[aspectRatio] || "1024x1536";

  const imageFile = await toFile(imageBuffer, imageFilename, { type: imageMimetype });
  const maskFile = await toFile(maskBuffer, "mask.png", { type: "image/png" });

  const result = await client.images.edit({
    model: "gpt-image-1",
    image: imageFile,
    mask: maskFile,
    prompt,
    size,
    quality: "high",
  });

  const b64 = result.data[0].b64_json;
  return Buffer.from(b64, "base64");
}

module.exports = { editImageWithMask, SIZE_BY_ASPECT };
