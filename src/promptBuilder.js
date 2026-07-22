// 프리셋 필드 + 앵글 정보를 받아 OpenAI 이미지 편집 프롬프트 문자열을 만든다.
// baseShot=true  : 레퍼런스 사진을 참고해 "기준 공간"을 처음 만드는 컷
// baseShot=false : 이미 만들어진 기준 공간 이미지를 그대로 유지하며 각도만 바꾸는 컷

function buildFixedProductRules(preset) {
  const lines = [
    `- ${preset.productType}의 형태, 비율, 개수, 재질, 질감, 색감 디테일을 입력된 제품 사진과 완전히 동일하게 유지한다. 절대 다른 디자인으로 바꾸지 않는다.`,
    `- ${preset.itemsDetail}`,
    `- 치수/사이즈 규칙: ${preset.fixedDimensions}`,
    `- 재질/디테일 규칙: ${preset.materialDetails}`,
    `- 수량/배치 규칙: ${preset.quantityConstraints}`,
  ];
  return lines.join("\n");
}

function buildBackgroundRules(preset) {
  return [
    `- 레퍼런스 사진은 절대적인 정답이 아니다. 분위기, 톤, 조명, 건축 구조(벽/창문/바닥/천장 형태)만 참고한다.`,
    `- 레퍼런스 사진 속 대형 소품(가구, 오브젝트 등, 제품 자체는 제외)은 그대로 복제하지 말고 반드시 다른 소품으로 새롭게 구성한다.`,
    `- 전체 분위기: ${preset.moodStyle}`,
    `- ${preset.extraNotes || ""}`.trim(),
  ].filter(Boolean).join("\n");
}

function buildBasePrompt(preset, angleLabel) {
  return `
[제품 고정 규칙 - 절대 변경 금지]
${buildFixedProductRules(preset)}

[배경 규칙]
${buildBackgroundRules(preset)}

[이번 컷 - 기준 앵글]
카메라 각도: ${angleLabel}
이 장면을 이번 세트의 "기준 공간"으로 삼는다. 이후 이어지는 컷들은 이 공간과 동일한 구조물 배치, 동일한 소품, 동일한 조명, 동일한 물리적 위치를 유지한 채 카메라 각도만 바꾼 것이어야 한다.

출력 비율: ${preset.aspectRatio}
`.trim();
}

function buildFollowUpPrompt(preset, angleLabel) {
  return `
[제품 고정 규칙 - 절대 변경 금지]
${buildFixedProductRules(preset)}

[공간 고정 규칙 - 절대 변경 금지]
- 함께 첨부된 "기준 공간 사진"과 완전히 동일한 배경 구조물, 동일한 소품, 동일한 물리적 배치, 동일한 조명을 유지한다.
- 오직 카메라 각도만 바꾼다. 소품을 추가/제거/이동하지 않는다.

[이번 컷 - 각도]
카메라 각도: ${angleLabel}

출력 비율: ${preset.aspectRatio}
`.trim();
}

function buildPrompt(preset, angleLabel, { isBaseShot }) {
  return isBaseShot ? buildBasePrompt(preset, angleLabel) : buildFollowUpPrompt(preset, angleLabel);
}

module.exports = { buildPrompt };
