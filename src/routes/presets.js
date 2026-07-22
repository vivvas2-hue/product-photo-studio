const express = require("express");
const fs = require("fs");
const path = require("path");

const router = express.Router();
const PRESETS_FILE = path.join(__dirname, "..", "..", "data", "presets.json");

function readPresets() {
  if (!fs.existsSync(PRESETS_FILE)) return [];
  return JSON.parse(fs.readFileSync(PRESETS_FILE, "utf-8"));
}

function writePresets(presets) {
  fs.writeFileSync(PRESETS_FILE, JSON.stringify(presets, null, 2));
}

router.get("/presets", (req, res) => {
  res.json(readPresets());
});

// 새 프리셋 저장 또는 기존 id 업데이트 (제품 종류가 바뀔 때마다 새로 만들어 재사용)
router.post("/presets", (req, res) => {
  const preset = req.body;
  if (!preset.id || !preset.name) {
    return res.status(400).json({ error: "id, name은 필수입니다." });
  }
  const presets = readPresets();
  const idx = presets.findIndex((p) => p.id === preset.id);
  if (idx >= 0) presets[idx] = preset;
  else presets.push(preset);
  writePresets(presets);
  res.json({ ok: true });
});

router.delete("/presets/:id", (req, res) => {
  const presets = readPresets().filter((p) => p.id !== req.params.id);
  writePresets(presets);
  res.json({ ok: true });
});

module.exports = router;
