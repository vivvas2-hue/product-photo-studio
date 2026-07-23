// 프리셋 + 앵글 + 장면 설계도로 프롬프트를 만든다.
//
// 참고 이미지는 항상 아래 순서로 첨부된다:
//   [제품 사진 1..N] [배경 레퍼런스 1장] [확정 공간 앵커 1장(2번째 컷부터)]
// 프롬프트에서 각 이미지가 몇 번째인지 숫자로 못박아야 모델이 역할을 헷갈리지 않는다.

const { renderSceneSpec } = require("./sceneSpec");

// 제품 사진을 여러 장 넣으면 모델이 "사진마다 다른 세트"로 오해해서 개수를 합산해버린다.
// (의자 6개짜리 세트를 각도 바꿔 3장 넣으면 결과에 의자가 10개 넘게 나오는 원인)
// 그래서 "같은 물건을 각도만 바꿔 찍은 것"임을 명시하고, 총 개수를 숫자로 확정한 뒤,
// 그리기 전에 세어보라고 지시한다.
function buildCountRules(preset, productPhotoCount) {
  const lines = [
    `- 첨부된 제품 사진 ${productPhotoCount}장은 **전부 똑같은 하나의 세트**를 카메라 각도만 바꿔서 촬영한 것이다. 서로 다른 세트가 아니다.`,
    `- 따라서 사진이 ${productPhotoCount}장이라고 해서 제품이 ${productPhotoCount}배 있는 것이 아니다. **여러 사진에 걸쳐 보이는 같은 물건을 절대 합산하지 마라.**`,
    `- 사진마다 배치가 다르게 보이더라도 그것은 같은 물건을 다른 각도에서 본 것일 뿐이다. 배치가 다르다고 개수를 늘리지 마라.`,
  ];

  if (preset.itemCounts) {
    lines.push(`- **최종 이미지에 그릴 정확한 개수: ${preset.itemCounts}** — 이 개수를 넘거나 모자라면 실패한 이미지다.`);
  }
  if (preset.quantityConstraints) {
    lines.push(`- 수량/배치 규칙: ${preset.quantityConstraints}`);
  }

  lines.push(
    `- 그리기를 마치기 전에 화면에 있는 제품 개수를 하나씩 세어라. 위에 정한 개수보다 많으면 초과분을 지우고, 적으면 채워라.`,
    `- 앵글 때문에 일부가 프레임 밖으로 나가는 것은 괜찮다. 하지만 화면 안에 보이는 것을 임의로 복제해서 늘리지 마라.`
  );

  return lines.join("\n");
}

function buildFixedProductRules(preset) {
  return [
    `- 제품 참고 이미지 속 제품과 형태·비율·색상·재질·질감·마감 디테일이 오차 없이 정확히 일치해야 한다. 눈대중으로 비슷하게 그리는 것이 아니라, 그 사진을 보고 그대로 옮겨 그린다고 생각하고 재현한다.`,
    preset.itemsDetail && `- 구성: ${preset.itemsDetail}`,
    preset.fixedDimensions && `- 치수/사이즈 규칙: ${preset.fixedDimensions}`,
    preset.materialDetails && `- 재질/디테일 규칙: ${preset.materialDetails}`,
    `- 절대 다른 디자인이나 비슷한 다른 제품으로 대체하지 않는다. 색상, 다리 굵기와 형태, 시트 재질(가죽/패브릭 등), 마감을 임의로 바꾸지 않는다.`,
  ].filter(Boolean).join("\n");
}

function buildImageRoleSection(productPhotoCount, hasAnchor) {
  const refIndex = productPhotoCount + 1;
  const anchorIndex = productPhotoCount + 2;

  const lines = [
    `첨부된 이미지는 순서가 정해져 있다. 순서대로 역할이 다르니 절대 혼동하지 마라.`,
    ``,
    `- **1번 ~ ${productPhotoCount}번 = 제품 참고 이미지**`,
    `  이 ${productPhotoCount}장은 똑같은 하나의 제품 세트를 각도만 바꿔 찍은 것이다.`,
    `  여기서는 제품의 **형태·비율·색상·재질·질감만** 가져온다.`,
    `  이 사진들 속의 배경·벽·바닥·조명·소품은 **완전히 무시**한다. 결과물에 절대 반영하지 마라.`,
    ``,
    `- **${refIndex}번 = 배경 레퍼런스 이미지**`,
    `  이 이미지의 **분위기·톤·조명의 느낌만** 참고한다.`,
    `  이 사진 속 가구/제품/소품을 그대로 베끼지 마라. 아래 [장면 설계도]가 실제로 그릴 내용이다.`,
  ];

  if (hasAnchor) {
    lines.push(
      ``,
      `- **${anchorIndex}번 = 확정된 공간 (가장 중요)**`,
      `  이것은 이번 촬영에서 이미 찍어놓은 **같은 방의 다른 컷**이다. 참고가 아니라 **사실**이다.`,
      `  이번 컷은 이 방 안에서 **카메라만 움직여서** 찍는 것이다. 방을 새로 짓지 마라.`,
      `  벽 색과 재질, 바닥재, 창문의 위치와 개수, 커튼, 조명 기구, 러그, 액자, 식물 등`,
      `  ${anchorIndex}번에 보이는 모든 요소를 **그대로 유지**한다.`,
      `  ${anchorIndex}번에서 보이던 소품이 이번 앵글에서도 보이는 위치라면 반드시 같은 모습으로 다시 그려야 한다.`,
      `  단, 카메라가 움직였으므로 그 요소들이 보이는 **각도와 원근은 이번 앵글에 맞게** 바뀌어야 한다.`,
      `  ${anchorIndex}번을 그대로 복사하라는 뜻이 아니다 — 같은 방을 다른 위치에서 본 모습을 그려라.`
    );
  }

  return lines.join("\n");
}

function buildPrompt({ preset, angleLabel, sceneSpec, productPhotoCount, hasAnchor, isAnchorShot }) {
  const sceneText = renderSceneSpec(sceneSpec);

  const consistencyNote = hasAnchor
    ? `이번 컷은 앞 컷과 **물리적으로 완전히 동일한 방**에서 카메라만 옮겨 찍은 것이다.\n방 구조와 소품은 하나도 바뀌지 않았고, 오직 카메라 위치와 각도만 달라졌다.`
    : isAnchorShot
      ? `이 컷이 이번 촬영의 **기준 컷**이다. 이후 모든 컷이 이 공간을 그대로 따라가므로,\n[장면 설계도]의 소품을 빠짐없이 실제로 그려서 공간을 확실하게 완성해라.`
      : `[장면 설계도]에 적힌 공간을 그대로 구현한다.`;

  return `
[첨부된 참고 이미지 역할 구분 - 반드시 지킬 것]
${buildImageRoleSection(productPhotoCount, hasAnchor)}

최종 결과물은 "[장면 설계도]의 공간 안에, 제품 참고 이미지와 똑같은 제품이 놓여 있는 사진"이어야 한다.

[제품 개수 - 가장 자주 틀리는 부분이니 특히 주의]
${buildCountRules(preset, productPhotoCount)}

[제품 - 절대 변경 금지]
${buildFixedProductRules(preset)}

[장면 설계도 - 이 공간을 그대로 구현한다]
${sceneText || "- 배경 레퍼런스 이미지의 분위기·톤·조명·건축 구조를 반영해 새 공간을 구성한다."}

[소품 - 비워두지 마라]
- 위 [장면 설계도]의 소품 목록은 **참고 예시가 아니라 실제로 그려야 할 목록**이다. 하나도 빠뜨리지 말고 전부 그려라.
- 제품만 덩그러니 있고 주변이 텅 빈 이미지는 실패한 결과물이다. 실제 사람이 사는 공간처럼 채워라.
- 근경(카메라 가까이), 중경, 원경에 모두 소품이 있어야 깊이감이 생긴다. 한 레이어라도 비면 안 된다.
- 빈 벽면과 빈 바닥을 남기지 마라. 벽에는 액자/조명/선반을, 바닥에는 러그/화분/바스켓을 배치한다.
${preset.propNotes ? `- 반드시 포함할 소품: ${preset.propNotes}` : ""}
${preset.moodStyle ? `- 전체 분위기: ${preset.moodStyle}` : ""}
${preset.extraNotes ? `- 추가 참고사항: ${preset.extraNotes}` : ""}

[이번 컷의 카메라 앵글]
${angleLabel}
${consistencyNote}
`.trim().replace(/\n{3,}/g, "\n\n");
}

module.exports = { buildPrompt };
