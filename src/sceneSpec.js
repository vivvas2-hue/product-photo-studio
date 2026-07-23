// 한 작업(job)에서 생성되는 모든 컷이 "물리적으로 같은 공간"이 되려면,
// 각 컷이 각자 알아서 배경을 상상하게 두면 안 되고 하나의 확정된 장면 설계도를 공유해야 한다.
//
// 이 모듈은 레퍼런스 배경 사진 + 프리셋을 보고, 방의 구조/조명/색감과
// "구체적인 소품 목록(위치까지)"을 딱 한 번 텍스트로 확정한다.
// 그 텍스트를 모든 앵글의 프롬프트에 글자 그대로 똑같이 박아 넣는다.
//
// 소품이 텅 비는 문제도 여기서 해결된다. 기존 프롬프트는 "레퍼런스 소품을 복제하지 마라"는
// 금지 문장만 있고 "무엇을 얼마나 놓아라"는 지시가 없어서 모델이 빈 방을 그리는 쪽으로 기울었다.

const OpenAI = require("openai");

// 소품 밀도 프리셋. 개수를 숫자로 못박아야 모델이 실제로 그만큼 채운다.
const PROP_DENSITY = {
  minimal: { label: "미니멀", count: "4~6개", note: "꼭 필요한 것만. 여백을 살린다." },
  normal: { label: "보통", count: "10~14개", note: "생활감이 느껴질 정도." },
  rich: { label: "풍성", count: "18~24개", note: "인테리어 화보처럼 채운다. 빈 벽/빈 바닥이 남지 않게 한다." },
  veryRich: { label: "매우 풍성", count: "28~36개", note: "잡지 커버처럼 매우 밀도 높게. 근경·중경·원경 모두 채운다." },
};

const SCENE_SCHEMA = {
  name: "scene_spec",
  strict: true,
  schema: {
    type: "object",
    properties: {
      spaceType: { type: "string", description: "공간 종류와 대략적 크기 (예: '넓은 남향 거실, 약 25평')" },
      architecture: { type: "string", description: "벽/바닥/천장/창문/문의 재질·색·형태를 구체적으로. 창문 개수와 위치 포함" },
      lighting: { type: "string", description: "광원의 방향/색온도/세기. 시간대 포함" },
      palette: { type: "string", description: "공간 전체의 색 팔레트 3~5색" },
      productPlacement: { type: "string", description: "제품이 공간의 어디에 어떤 방향으로 놓여 있는지" },
      props: {
        type: "array",
        description: "배치할 소품 목록. 각 항목은 '무엇을 - 어디에' 형태로 위치까지 명시",
        items: {
          type: "object",
          properties: {
            item: { type: "string", description: "소품 이름과 색/재질 (예: '황동 프레임 아치형 플로어램프')" },
            position: { type: "string", description: "공간 내 위치 (예: '제품 왼쪽 뒤 2m, 창가')" },
            layer: { type: "string", enum: ["근경", "중경", "원경"], description: "카메라 기준 깊이" },
          },
          required: ["item", "position", "layer"],
          additionalProperties: false,
        },
      },
    },
    required: ["spaceType", "architecture", "lighting", "palette", "productPlacement", "props"],
    additionalProperties: false,
  },
};

function buildSceneInstruction(preset) {
  const density = PROP_DENSITY[preset.propDensity] || PROP_DENSITY.rich;

  return `너는 인테리어 화보 촬영의 아트 디렉터다.
첨부된 "레퍼런스 배경 사진" 1장의 분위기를 참고해서, 제품 촬영에 쓸 **하나의 구체적인 공간**을 설계해라.

이 설계도는 앞으로 여러 장의 사진에서 **카메라만 움직여 촬영**하는 데 쓰인다.
따라서 나중에 어느 각도에서 봐도 모순이 없도록, 방의 구조와 소품 위치를 확정적으로 적어야 한다.
"~할 수도 있다", "예를 들어" 같은 애매한 표현을 쓰지 말고 전부 단정적으로 확정해라.

[반드시 지킬 것]
1. 레퍼런스 사진의 **분위기·톤·조명·건축 스타일만** 참고한다. 사진 속 가구와 소품을 그대로 베끼지 말고 다른 것으로 새로 구성한다.
2. props 배열에 **${density.count}의 소품**을 넣어라. ${density.note}
3. 소품은 근경/중경/원경에 고루 분산시킨다. 한 레이어에 몰리면 안 된다.
4. 벽면(액자·조명·선반), 바닥(러그·화분·바스켓), 천장(펜던트 조명), 창가(커튼·식물) 등 **서로 다른 높이**를 골고루 쓴다.
5. 제품 자체(${preset.productType || "제품"})는 props에 넣지 마라. props는 배경 소품만이다.
6. 제품을 가리거나 제품 바로 앞을 막는 소품은 배치하지 마라.
7. **모든 소품은 서로 다른 물건이어야 한다.** 같은 디자인/같은 종류를 반복해서 넣지 마라.
   - 조명 기구는 특히 반복 금지다. 펜던트처럼 원래 쌍으로 다는 것만 최대 2개까지 허용하고, 그 경우 하나의 항목으로 묶어서 적어라(예: "동일 디자인 펜던트 2개 — 식탁 위 일렬").
   - 화병·화분·액자처럼 여러 개 두는 것이 자연스러운 것도, 각각 크기·색·재질을 다르게 해서 서로 구분되게 적어라.
   - "○○ 3개" 같이 동일 물건을 뭉뚱그리지 말고, 다른 물건으로 쪼개서 각각 적어라.
8. 실제 사람이 사는 집처럼 **생활감**이 있어야 한다. 너무 정돈된 쇼룸이 아니라, 살짝 흐트러진 쿠션이나 읽던 책처럼 자연스러운 흔적을 섞어라.

[제품 정보 - 이 제품이 주인공이다]
- 제품: ${preset.productType || "(미지정)"}
- 구성: ${preset.itemsDetail || "(미지정)"}
- 원하는 분위기: ${preset.moodStyle || "(레퍼런스 사진에 맞춰서 알아서)"}
${preset.propNotes ? `- 반드시 포함할 소품: ${preset.propNotes}` : ""}
${preset.extraNotes ? `- 추가 참고사항: ${preset.extraNotes}` : ""}`.trim();
}

// 레퍼런스 사진을 보고 장면 설계도를 1회 생성한다. 실패해도 생성 자체는 계속되어야 하므로
// 호출부에서 null 처리할 수 있게 예외를 그대로 던진다.
async function buildSceneSpec(preset, referencePhoto, signal) {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  const completion = await client.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buildSceneInstruction(preset) },
          {
            type: "image_url",
            image_url: {
              url: `data:${referencePhoto.mimetype};base64,${referencePhoto.buffer.toString("base64")}`,
            },
          },
        ],
      },
    ],
    response_format: { type: "json_schema", json_schema: SCENE_SCHEMA },
  }, { signal });

  return JSON.parse(completion.choices[0].message.content);
}

// 설계도를 프롬프트에 넣을 텍스트로 변환한다. 모든 앵글이 이 문자열을 글자 그대로 공유한다.
function renderSceneSpec(spec) {
  if (!spec) return "";

  const props = spec.props
    .map((p, i) => `  ${i + 1}. [${p.layer}] ${p.item} — ${p.position}`)
    .join("\n");

  return [
    `- 공간: ${spec.spaceType}`,
    `- 건축 구조: ${spec.architecture}`,
    `- 조명: ${spec.lighting}`,
    `- 색 팔레트: ${spec.palette}`,
    `- 제품 위치: ${spec.productPlacement}`,
    `- 배치할 소품 (${spec.props.length}개, 아래 목록을 전부 실제로 그린다):`,
    props,
  ].join("\n");
}

module.exports = { buildSceneSpec, renderSceneSpec, PROP_DENSITY };
