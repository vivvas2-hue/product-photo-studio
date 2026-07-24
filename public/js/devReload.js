// 파일을 저장하면 브라우저가 알아서 새로고침되게 한다.
// 개발 모드(npm run dev)에서만 동작한다. 평소 실행에서는 /api/dev/status가 404라
// 아무것도 하지 않고 조용히 끝난다.
(async () => {
  let bootId;
  try {
    const r = await fetch("/api/dev/status");
    if (!r.ok) return; // 개발 모드가 아님
    bootId = (await r.json()).bootId;
  } catch {
    return;
  }

  console.log("[dev] 라이브 리로드 켜짐 - 파일을 저장하면 자동으로 새로고침됩니다.");

  const source = new EventSource("/api/dev/reload");

  // public/ 변경: 서버가 직접 새로고침 신호를 보낸다.
  source.onmessage = () => location.reload();

  // src/ 변경: node --watch가 서버를 재시작 -> 연결이 끊겼다가 다시 붙는다.
  // 다시 붙었을 때 bootId가 달라졌으면 그 사이에 서버가 새로 뜬 것이므로 새로고침한다.
  source.addEventListener("open", async () => {
    try {
      const r = await fetch("/api/dev/status");
      if (!r.ok) return;
      const { bootId: current } = await r.json();
      if (current !== bootId) location.reload();
    } catch {
      /* 재시작 중이면 다음 재연결 때 다시 확인한다 */
    }
  });
})();
