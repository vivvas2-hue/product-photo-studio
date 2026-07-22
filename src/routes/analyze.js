const express = require("express");
const multer = require("multer");
const OpenAI = require("openai");

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

const JSON_SCHEMA = {
  name: "product_preset_fields",
  strict: true,
  schema: {
    type: "object",
    properties: {
      productType: { type: "string" },
      itemsDetail: { type: "string" },
      materialDetails: { type: "string" },
      quantityConstraints: { type: "string" },
      moodStyle: { type: "string" },
      fixedDimensions: { type: "string" },
    },
    required: [
      "productType",
      "itemsDetail",
      "materialDetails",
      "quantityConstraints",
      "moodStyle",
      "fixedDimensions",
    ],
    additionalProperties: false,
  },
};

function buildInstruction(specText) {
  return `첨부된 제품 사진들을 분석해서 아래 항목을 한국어로 채워줘.

- productType: 제품 종류 (예: "식탁과 의자")
- itemsDetail: 구성/개수 디테일. 사진에서 실제로 보이는 개수를 세어 정확히 기술 (예: "6인용 식탁 세트 (식탁 1개 + 의자 6개)")
- materialDetails: 재질/질감/색감/마감 디테일(박음질, 스티치, 표면 처리 등)을 관찰해서 묘사하고, "제품 사진과 완전히 동일하게 유지한다" 같은 절대 유지 규칙 문장으로 작성
- quantityConstraints: 수량/배치를 고정값으로 명시 (예: "의자 6개 고정, 배치 그대로 유지")
- moodStyle: 제품 사진의 톤/스타일에 어울릴 만한 배경 분위기를 제안 (미드톤/미니멀리즘 등). 확신이 없으면 무난한 일반적 제안으로 채움
- fixedDimensions: 실제 정확한 치수는 사진만으로 알 수 없다. 아래 "추가 스펙 텍스트"에 치수가 적혀 있으면 그 값을 그대로 사용하고, 없으면 절대 추측하지 말고 빈 문자열("")로 남긴다.

추가 스펙 텍스트 (있으면 참고, 없으면 무시):
"""${specText || ""}"""`;
}

router.post("/analyze-product", upload.array("productPhotos", 20), async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(400).json({ error: "OPENAI_API_KEY가 설정되지 않았습니다." });
    }
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: "제품 사진을 먼저 업로드하세요." });
    }

    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const imageContents = files.map((f) => ({
      type: "image_url",
      image_url: { url: `data:${f.mimetype};base64,${f.buffer.toString("base64")}` },
    }));

    const completion = await client.chat.completions.create({
      model: "gpt-4.1-mini",
      messages: [
        {
          role: "user",
          content: [{ type: "text", text: buildInstruction(req.body.specText) }, ...imageContents],
        },
      ],
      response_format: { type: "json_schema", json_schema: JSON_SCHEMA },
    });

    const parsed = JSON.parse(completion.choices[0].message.content);
    res.json(parsed);
  } catch (err) {
    console.error("[analyze-product] failed:", err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
