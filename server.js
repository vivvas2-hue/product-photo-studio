require("dotenv").config();
const express = require("express");
const path = require("path");

const configRoutes = require("./src/routes/config");
const presetRoutes = require("./src/routes/presets");
const generateRoutes = require("./src/routes/generate");
const analyzeRoutes = require("./src/routes/analyze");

const app = express();
const PORT = process.env.PORT || 3000;

// 개발 모드(npm run dev)에서만 라이브 리로드를 붙인다. 평소 실행에는 영향이 없다.
const DEV = process.argv.includes("--dev") || process.env.DEV === "1";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/outputs", express.static(path.join(__dirname, "outputs")));

app.use("/api", configRoutes);
app.use("/api", presetRoutes);
app.use("/api", generateRoutes);
app.use("/api", analyzeRoutes);

if (DEV) app.use("/api", require("./src/routes/dev"));

app.listen(PORT, () => {
  console.log(`제품 사진 스튜디오 실행 중: http://localhost:${PORT}`);
  if (DEV) console.log("개발 모드: 파일을 저장하면 브라우저가 자동으로 새로고침됩니다.");
});
