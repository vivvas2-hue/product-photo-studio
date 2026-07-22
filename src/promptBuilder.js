// 프리셋 필드 + 앵글 정보로 프롬프트를 만든다.
// 제품 사진들 + 레퍼런스 사진이 매 앵글마다 함께 참고 이미지로 첨부되므로,
// 이 프롬프트는 "그 이미지들을 어떻게 취급할지"에 대한 규칙에 집중한다.

function buildFixedProductRules(preset) {
  return [
    `- 첨부된 제품 사진들과 형태·비율·색상·재질·질감·마감 디테일을 최대한 동일하게, 마치 그 사진에서 오려 붙인 것처럼 정확하게 재현한다.`,
    `- ${preset.itemsDetail}`,
    `- 치수/사이즈 규칙: ${preset.fixedDimensions}`,
    `- 재질/디테일 규칙: ${preset.materialDetails}`,
    `- 수량/배치 규칙: ${preset.quantityConstraints}`,
    `- 절대 다른 디자인이나 비슷한 다른 제품으로 대체하지 않는다.`,
  ].filter(Boolean).join("\n");
}

function buildBackgroundRules(preset) {
  return [
    `- 레퍼런스 사진은 분위기, 톤, 조명, 건축 구조(벽/창문/바닥/천장 형태)를 참고하는 용도다.`,
    `- 레퍼런스 사진 속 대형 소품(가구, 오브젝트 등, 제품 자체는 제외)은 그대로 복제하지 말고 반드시 다른 소품으로 새롭게 구성한다.`,
    `- 전체 분위기: ${preset.moodStyle}`,
    `- ${preset.extraNotes || ""}`.trim(),
  ].filter(Boolean).join("\n");
}

function buildPrompt(preset, angleLabel) {
  return `
[제품 - 절대 변경 금지]
${buildFixedProductRules(preset)}

[배경 규칙]
${buildBackgroundRules(preset)}

[이번 컷의 카메라 앵글]
${angleLabel}
이 사진은 같은 세트의 다른 컷들과 "완전히 동일한 공간"이라는 전제로 만든다. 소품·톤·구조는 그대로 유지하고 카메라 각도만 이번 앵글에 맞게 바꾼다.

출력 비율: ${preset.aspectRatio}
`.trim();
}

module.exports = { buildPrompt };
