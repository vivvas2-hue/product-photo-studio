// 섹션 1, 2: 제품 프리셋 폼 + 앵글 목록 관리
const AppState = {
  presets: [],
  angles: [],
  anglePhotoIndex: [], // angles[i]에 대응하는 UploadState.productFiles의 인덱스 (사진은 프리셋에 저장되지 않음)
  currentPresetId: null,
};

const el = (id) => document.getElementById(id);

function collectPresetFromForm() {
  return {
    id: AppState.currentPresetId || `preset-${Date.now()}`,
    name: el("f_name").value.trim(),
    productType: el("f_productType").value.trim(),
    itemsDetail: el("f_itemsDetail").value.trim(),
    fixedDimensions: el("f_fixedDimensions").value.trim(),
    materialDetails: el("f_materialDetails").value.trim(),
    quantityConstraints: el("f_quantityConstraints").value.trim(),
    moodStyle: el("f_moodStyle").value.trim(),
    extraNotes: el("f_extraNotes").value.trim(),
    aspectRatio: el("f_aspectRatio").value,
    angles: [...AppState.angles],
    numImages: AppState.angles.length,
  };
}

function fillForm(preset) {
  el("f_name").value = preset.name || "";
  el("f_productType").value = preset.productType || "";
  el("f_itemsDetail").value = preset.itemsDetail || "";
  el("f_fixedDimensions").value = preset.fixedDimensions || "";
  el("f_materialDetails").value = preset.materialDetails || "";
  el("f_quantityConstraints").value = preset.quantityConstraints || "";
  el("f_moodStyle").value = preset.moodStyle || "";
  el("f_extraNotes").value = preset.extraNotes || "";
  el("f_aspectRatio").value = preset.aspectRatio || "9:16";
  AppState.angles = preset.angles ? [...preset.angles] : [];
  AppState.anglePhotoIndex = AppState.angles.map(() => null); // 사진은 세션마다 새로 지정
  AppState.currentPresetId = preset.id || null;
  renderAngleList();
}

// AI 분석 결과로 프리셋 필드만 채운다 (이름/앵글/비율은 건드리지 않음, 기존 값은 필요시 직접 수정)
function applyAnalyzedFields(fields) {
  if (fields.productType) el("f_productType").value = fields.productType;
  if (fields.itemsDetail) el("f_itemsDetail").value = fields.itemsDetail;
  if (fields.materialDetails) el("f_materialDetails").value = fields.materialDetails;
  if (fields.quantityConstraints) el("f_quantityConstraints").value = fields.quantityConstraints;
  if (fields.moodStyle) el("f_moodStyle").value = fields.moodStyle;
  if (fields.fixedDimensions) el("f_fixedDimensions").value = fields.fixedDimensions;
}

function clearForm() {
  fillForm({
    name: "",
    productType: "",
    itemsDetail: "",
    fixedDimensions: "",
    materialDetails: "",
    quantityConstraints: "",
    moodStyle: "",
    extraNotes: "",
    aspectRatio: "9:16",
    angles: [
      "정면 (Front)",
      "측면 45도 (Side 45°)",
      "반대측 45도 (Opposite Side 45°)",
      "탑뷰/하이앵글 (Top-down)",
      "로우앵글 클로즈업 (Close-up)",
    ],
  });
  AppState.currentPresetId = null;
}

function renderAngleList() {
  const ul = el("angleList");
  ul.innerHTML = "";
  const files = (typeof UploadState !== "undefined" && UploadState.productFiles) || [];

  AppState.angles.forEach((angle, i) => {
    const li = document.createElement("li");
    li.innerHTML = `<span><span class="tag">#${i + 1}</span>${angle}</span>`;

    const photoSelect = document.createElement("select");
    photoSelect.className = "angle-photo-select";
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = files.length ? "이 앵글의 실제 제품 사진 선택" : "먼저 사진을 업로드하세요";
    photoSelect.appendChild(emptyOpt);
    files.forEach((f, fi) => {
      const opt = document.createElement("option");
      opt.value = String(fi);
      opt.textContent = f.name;
      photoSelect.appendChild(opt);
    });
    const current = AppState.anglePhotoIndex[i];
    photoSelect.value = current === null || current === undefined ? "" : String(current);
    photoSelect.onchange = (e) => {
      AppState.anglePhotoIndex[i] = e.target.value === "" ? null : Number(e.target.value);
    };

    const removeBtn = document.createElement("button");
    removeBtn.textContent = "삭제";
    removeBtn.type = "button";
    removeBtn.onclick = () => {
      AppState.angles.splice(i, 1);
      AppState.anglePhotoIndex.splice(i, 1);
      renderAngleList();
    };

    li.appendChild(photoSelect);
    li.appendChild(removeBtn);
    ul.appendChild(li);
  });
}

async function loadPresetsIntoSelect(selectId = null) {
  AppState.presets = await Api.listPresets();
  const select = el("presetSelect");
  select.innerHTML = "";
  AppState.presets.forEach((p) => {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.name;
    select.appendChild(opt);
  });
  const target = selectId || (AppState.presets[0] && AppState.presets[0].id);
  if (target) {
    select.value = target;
    const preset = AppState.presets.find((p) => p.id === target);
    if (preset) fillForm(preset);
  } else {
    clearForm();
  }
}

function initProductForm() {
  el("presetSelect").addEventListener("change", (e) => {
    const preset = AppState.presets.find((p) => p.id === e.target.value);
    if (preset) fillForm(preset);
  });

  el("newPresetBtn").addEventListener("click", () => clearForm());

  el("savePresetBtn").addEventListener("click", async () => {
    const preset = collectPresetFromForm();
    if (!preset.name) return toast("프리셋 이름을 입력하세요.", "error");
    await Api.savePreset(preset);
    await loadPresetsIntoSelect(preset.id);
    toast("저장되었습니다.", "success");
  });

  el("deletePresetBtn").addEventListener("click", async () => {
    if (!AppState.currentPresetId) return;
    if (!confirm("이 프리셋을 삭제할까요?")) return;
    await Api.deletePreset(AppState.currentPresetId);
    await loadPresetsIntoSelect();
  });

  el("addAngleBtn").addEventListener("click", () => {
    const input = el("newAngleInput");
    const val = input.value.trim();
    if (!val) return;
    AppState.angles.push(val);
    AppState.anglePhotoIndex.push(null);
    input.value = "";
    renderAngleList();
  });

  loadPresetsIntoSelect();
}
