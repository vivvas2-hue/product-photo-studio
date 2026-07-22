require("dotenv").config();
const express = require("express");
const path = require("path");

const configRoutes = require("./src/routes/config");
const presetRoutes = require("./src/routes/presets");
const generateRoutes = require("./src/routes/generate");
const analyzeRoutes = require("./src/routes/analyze");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/outputs", express.static(path.join(__dirname, "outputs")));

app.use("/api", configRoutes);
app.use("/api", presetRoutes);
app.use("/api", generateRoutes);
app.use("/api", analyzeRoutes);

app.listen(PORT, () => {
  console.log(`제품 사진 스튜디오 실행 중: http://localhost:${PORT}`);
});
