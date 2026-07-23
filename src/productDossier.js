// 제품 사양서(dossier) — "디테일 학습"을 실제로 가능한 형태로 구현한 것.
//
// gpt-image-1은 파인튜닝이 불가능하다. 사진을 아무리 많이 보여줘도 모델이 제품을 기억하지 못한다.
// 대신 GPT 비전으로 사진을 정밀 분석해서 구조 디테일을 **글로 확정**해두고,
// 그 텍스트를 매 생성마다 프롬프트에 넣으면 실질적으로 같은 효과를 낸다.
//
// 특히 "식탁 상판과 다리의 이음새" 처럼 말로 설명해두지 않으면 매번 다르게 그려지는
// 구조 디테일을 잡는 것이 목적이다.

const OpenAI = require("openai");

const DOSSIER_SCHEMA = {
  name: "product_dossier",
  strict: true,
  schema: {
    type: "object",
    properties: {
      overallForm: {
        type: "string",
        description: "전체 실루엣과 비율. 상판 형태(모서리 라운드 정도 포함), 전체 비례를 구체적 수치감으로",
      },
      structureJoints: {
        type: "string",
        description:
          "가장 중요. 상판과 다리, 등받이와 시트 등 부재가 만나는 이음새/조인트의 구조를 정밀 기술. " +
          "다리가 상판에 직접 박히는지, 별도 프레임/에이프런을 거치는지, 브래킷이 보이는지, " +
          "결합부가 노출인지 은폐인지, 각도는 수직인지 벌어지는지까지 관찰해서 서술",
      },
      legsBase: {
        type: "string",
        description: "다리/베이스의 형태. 단면(원형/사각/테이퍼), 굵기 변화, 벌어진 각도, 바닥 접지부 마감",
      },
      surfaceMaterial: {
        type: "string",
        description: "상판/시트의 재질과 질감. 나뭇결 방향, 무광/유광, 패브릭 직조 종류, 가죽 결",
      },
      stitchingSeams: {
        type: "string",
        description: "박음질선/스티치/봉제선/파이핑의 위치와 형태. 없으면 '없음'이라고 명시",
      },
      hardware: {
        type: "string",
        description: "금속 부속(나사, 브래킷, 캡, 발통)의 유무·색·마감. 없으면 '노출 금속 부속 없음'",
      },
      colorSpec: {
        type: "string",
        description: "각 부위별 정확한 색. 색 이름 + 명도/채도 느낌까지 (예: '다리: 무광 차콜 블랙, 살짝 그레이가 도는')",
      },
      distinctiveFeatures: {
        type: "array",
        description: "이 제품을 비슷한 다른 제품과 구별짓는 결정적 특징 3~6개. 이것만 지켜도 제품이 식별되는 요소",
        items: { type: "string" },
      },
      uncertainties: {
        type: "array",
        description: "사진만으로는 확실히 판단할 수 없어 추측을 피한 항목. 없으면 빈 배열",
        items: { type: "string" },
      },
    },
    required: [
      "overallForm",
      "structureJoints",
      "legsBase",
      "surfaceMaterial",
      "stitchingSeams",
      "hardware",
      "colorSpec",
      "distinctiveFeatures",
      "uncertainties",
    ],
    additionalProperties: false,
  },
};

function buildDossierInstruction(preset, specText, hasDetailImages) {
  return `너는 가구 제조 도면을 그리는 엔지니어다.
첨부된 제품 사진들을 **확대해서 들여다보듯이** 정밀 관찰하고, 이 제품을 처음 보는 사람이
사진 없이 글만 읽고도 똑같이 만들 수 있을 정도로 구조 디테일을 기술해라.

이 사양서는 앞으로 AI 이미지 생성에 매번 투입된다. 여기 적히지 않은 디테일은 매번 다르게 그려져서 뭉개진다.
따라서 **눈에 보이는 구조를 최대한 구체적으로** 적어야 한다.

[반드시 지킬 것]
1. **structureJoints(이음새) 항목에 가장 공을 들여라.** 상판과 다리가 어떻게 만나는지가 이 제품의 핵심이다.
   - 다리가 상판 밑면에 직접 결합되는가, 아니면 가로 프레임(에이프런)을 거치는가?
   - 결합부가 밖에서 보이는가, 가려져 있는가?
   - 다리가 상판 모서리에 딱 붙는가, 안쪽으로 들어가 있는가? 들어가 있다면 얼마나?
   - 다리가 수직인가, 바깥/안쪽으로 벌어지는가? 벌어진다면 어느 방향으로?
2. 여러 사진에 같은 부위가 보이면 **가장 선명하게 보이는 사진을 기준**으로 판단해라.
3. 사진에 안 보이거나 확실하지 않은 것은 **절대 지어내지 마라.** uncertainties 배열에 넣어라.
4. "고급스러운", "모던한" 같은 주관적 형용사는 쓰지 마라. **형태와 구조만** 객관적으로 기술해라.
5. 한국어로 작성해라.
${hasDetailImages ? "6. 뒤쪽에 첨부된 상세페이지 이미지들에는 확대 디테일 컷이 포함되어 있다. 이음새와 재질 판단에 적극 활용해라." : ""}

[알려진 제품 정보]
- 제품: ${preset.productType || "(미지정)"}
- 구성: ${preset.itemsDetail || "(미지정)"}
${preset.criticalDetails ? `- **사용자가 특히 중요하다고 지정한 부분: ${preset.criticalDetails}** — 이 부분은 다른 어떤 항목보다 정밀하게 관찰해서 기술해라.` : ""}

[제품 스펙 텍스트 (있으면 참고, 치수는 여기 있는 것만 신뢰)]
"""${specText || "(없음)"}"""`.trim();
}

async function buildProductDossier({ preset, productPhotos, detailImages = [], specText, signal }) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const toContent = (img) => ({
    type: "image_url",
    image_url: {
      url: `data:${img.mimetype};base64,${img.buffer.toString("base64")}`,
      detail: "high", // 확대 관찰이 목적이므로 저해상도 요약을 쓰지 않는다
    },
  });

  const completion = await client.chat.completions.create({
    // 구조 디테일 관찰은 mini로는 뭉개진다. 제품당 1회만 도는 단계라 상위 모델을 쓴다.
    model: "gpt-4.1",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buildDossierInstruction(preset, specText, detailImages.length > 0) },
          ...productPhotos.map(toContent),
          ...detailImages.map(toContent),
        ],
      },
    ],
    response_format: { type: "json_schema", json_schema: DOSSIER_SCHEMA },
  }, { signal });

  return JSON.parse(completion.choices[0].message.content);
}

// 사양서를 프롬프트에 넣을 텍스트로 변환한다.
function renderDossier(dossier) {
  if (!dossier) return "";

  const lines = [
    `- 전체 형태: ${dossier.overallForm}`,
    `- **이음새/결합부 구조 (이 부분이 특히 중요하다): ${dossier.structureJoints}**`,
    `- 다리/베이스: ${dossier.legsBase}`,
    `- 표면 재질: ${dossier.surfaceMaterial}`,
    `- 박음질/봉제선: ${dossier.stitchingSeams}`,
    `- 금속 부속: ${dossier.hardware}`,
    `- 색상: ${dossier.colorSpec}`,
  ];

  if (dossier.distinctiveFeatures && dossier.distinctiveFeatures.length) {
    lines.push(`- 이 제품의 결정적 특징 (하나라도 어긋나면 다른 제품이 된다):`);
    dossier.distinctiveFeatures.forEach((f, i) => lines.push(`  ${i + 1}. ${f}`));
  }

  return lines.join("\n");
}

module.exports = { buildProductDossier, renderDossier };
