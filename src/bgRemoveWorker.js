// 배경 제거 전용 워커 프로세스.
//
// @imgly/background-removal-node는 자체 sharp(libvips)를 번들한다. 프로젝트의 sharp와
// 서로 다른 libvips 두 개가 한 프로세스에 로드되면 GLib 타입 시스템이 깨져서
// 이후 모든 sharp 호출이 조용히 망가진다 (GLib-GObject-CRITICAL).
// 그래서 배경 제거만 이 별도 프로세스에서 돌리고, 결과는 파일로 주고받는다.
//
// 사용법: node src/bgRemoveWorker.js <입력파일> <출력파일>

const fs = require("fs");

async function main() {
  const [, , inPath, outPath] = process.argv;
  if (!inPath || !outPath) {
    console.error("usage: node bgRemoveWorker.js <in> <out>");
    process.exit(2);
  }

  const { removeBackground } = require("@imgly/background-removal-node");

  const src = fs.readFileSync(inPath);
  const result = await removeBackground(new Blob([src], { type: "image/png" }));
  const rgba = Buffer.from(await result.arrayBuffer());
  fs.writeFileSync(outPath, rgba);
}

main().catch((err) => {
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
});
