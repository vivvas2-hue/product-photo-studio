// 개발 모드 전용 라이브 리로드. `npm run dev`로 켤 때만 서버에 붙는다.
// 운영(=평소 실행)에서는 이 라우터 자체가 등록되지 않으므로 /api/dev/* 는 404다.
//
// [두 종류의 변경을 한 방식으로 처리한다]
//  - public/ (화면) 변경: 프로세스는 그대로다. fs.watch가 잡아서 SSE로 새로고침을 쏜다.
//  - src/, server.js (서버) 변경: node --watch가 프로세스를 재시작한다. SSE 연결이
//    끊겼다가 다시 붙을 때 bootId가 달라진 것을 브라우저가 보고 스스로 새로고침한다.
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const router = express.Router();

// 프로세스가 살아 있는 동안만 유지되는 값. 재시작하면 반드시 바뀐다.
const BOOT_ID = crypto.randomUUID();
const PUBLIC_DIR = path.join(__dirname, "..", "..", "public");

const clients = new Set();

router.get("/dev/status", (req, res) => {
  res.json({ dev: true, bootId: BOOT_ID });
});

router.get("/dev/reload", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  res.write("retry: 500\n\n"); // 서버 재시작 중에도 브라우저가 빠르게 다시 붙게 한다

  clients.add(res);
  req.on("close", () => clients.delete(res));
});

// 에디터가 한 번 저장해도 fs 이벤트는 여러 번 온다. 잠깐 모아서 한 번만 쏜다.
let debounce = null;
function notifyReload(_event, filename) {
  clearTimeout(debounce);
  debounce = setTimeout(() => {
    for (const res of clients) {
      res.write(`data: ${filename || "reload"}\n\n`);
    }
  }, 120);
}

const watcher = fs.watch(PUBLIC_DIR, { recursive: true }, notifyReload);
watcher.on("error", (err) => {
  console.error("[dev] public 폴더 감시 실패:", err.message);
});

module.exports = router;
