// 서버 API 호출을 모아둔 최소 래퍼
const Api = {
  async getConfigStatus() {
    const r = await fetch("/api/config/status");
    return r.json();
  },
  async listPresets() {
    const r = await fetch("/api/presets");
    return r.json();
  },
  async savePreset(preset) {
    const r = await fetch("/api/presets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(preset),
    });
    return r.json();
  },
  async deletePreset(id) {
    const r = await fetch(`/api/presets/${id}`, { method: "DELETE" });
    return r.json();
  },
  async startGenerate(formData) {
    const r = await fetch("/api/generate", { method: "POST", body: formData });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ error: "생성 요청 실패" }));
      throw new Error(err.error || "생성 요청 실패");
    }
    return r.json();
  },
  async getJobStatus(jobId) {
    const r = await fetch(`/api/generate/${jobId}/status`);
    return r.json();
  },
  async cancelJob(jobId) {
    const r = await fetch(`/api/generate/${jobId}/cancel`, { method: "POST" });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ error: "중단 요청 실패" }));
      throw new Error(err.error || "중단 요청 실패");
    }
    return r.json();
  },
  async analyzeProduct(formData) {
    const r = await fetch("/api/analyze-product", { method: "POST", body: formData });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ error: "분석 실패" }));
      throw new Error(err.error || "분석 실패");
    }
    return r.json();
  },
};
