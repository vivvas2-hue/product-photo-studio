// 프리셋 필드 + 공간 묘사(레퍼런스 분석 결과) + 앵글 정보로 배경 인페인팅 프롬프트를 만든다.
// 제품 영역은 마스크로 보존되므로, 이 프롬프트는 "배경을 어떻게 채울지"에만 집중한다.

function buildFixedProductRules(preset) {
  return [
    `- 마스크로 가려지지 않은(불투명) 제품 영역은 절대 다시 그리지 말고 원본 그대로 둔다.`,
    `- ${preset.itemsDetail}`,
    `- 치수/사이즈 규칙: ${preset.fixedDimensions}`,
    `- 재질/디테일 규칙: ${preset.materialDetails}`,
    `- 수량/배치 규칙: ${preset.quantityConstraints}`,
  ].filter(Boolean).join("\n");
}

function buildPrompt(preset, spaceDescription, angleLabel) {
  return `
[제품 - 절대 변경 금지, 마스크로 보존됨]
${buildFixedProductRules(preset)}

[배경 - 마스크의 투명(편집) 영역에만 그려넣을 내용]
${spaceDescription}

전체 분위기 보충: ${preset.moodStyle}
${preset.extraNotes || ""}

[이번 컷의 카메라 앵글]
${angleLabel}
이 사진은 같은 세트의 다른 컷들과 "완전히 동일한 공간"이라는 전제로 만든다. 위 공간 묘사에 나온 소품·톤·구조를 그대로 재현하고, 카메라 각도만 이번 앵글에 맞게 표현한다.

출력 비율: ${preset.aspectRatio}
`.trim();
}

module.exports = { buildPrompt };
