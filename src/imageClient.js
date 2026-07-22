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

// buffers: [{ buffer, filename, mimetype }, ...] 순서대로 참조 이미지로 전달
async function editImage({ prompt, aspectRatio, buffers }) {
  const client = getClient();
  const size = SIZE_BY_ASPECT[aspectRatio] || "1024x1536";

  const imageFiles = await Promise.all(
    buffers.map((b) => toFile(b.buffer, b.filename, { type: b.mimetype }))
  );

  const result = await client.images.edit({
    model: "gpt-image-1",
    image: imageFiles,
    prompt,
    size,
    quality: "high",
    input_fidelity: "high", // 입력 제품 사진의 디테일을 최대한 보존
  });

  const b64 = result.data[0].b64_json;
  return Buffer.from(b64, "base64");
}

module.exports = { editImage, SIZE_BY_ASPECT };
