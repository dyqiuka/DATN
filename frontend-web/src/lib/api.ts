export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  health: () => req<{ status: string; model: string }>("/health"),
  metadata: () => req<any>("/metadata"),

  listCriteria: (activeOnly = false) => req<any[]>(`/criteria?active_only=${activeOnly}`),
  createCriterion: (data: any) => req<any>("/criteria", { method: "POST", body: JSON.stringify(data) }),
  updateCriterion: (id: number, data: any) => req<any>(`/criteria/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteCriterion: (id: number) => req<any>(`/criteria/${id}`, { method: "DELETE" }),

  listEmployees: () => req<any[]>("/employees"),
  createEmployee: (data: any) => req<any>("/employees", { method: "POST", body: JSON.stringify(data) }),
  updateEmployee: (maNv: string, data: any) => req<any>(`/employees/${encodeURIComponent(maNv)}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteEmployee: (maNv: string) => req<any>(`/employees/${encodeURIComponent(maNv)}`, { method: "DELETE" }),

  listRecords: (params?: Record<string, string | number | boolean>) => {
    const sp = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "" && v !== "Tất cả") sp.set(k, String(v));
      });
    }
    const qs = sp.toString();
    return req<any[]>(`/records${qs ? `?${qs}` : ""}`);
  },
  updateWorkflow: (
    id: number,
    data: {
      trang_thai_moi: string;
      ghi_chu: string;
      vai_tro: string;
      diem_phan_1?: number;
      diem_phan_2?: number;
      diem_cbql?: number;
      vi_pham_ky_luat?: number;
    }
  ) => req<any>(`/forms/${id}/workflow`, { method: "PATCH", body: JSON.stringify(data) }),
  getRecordTasks: (id: number) => req<any[]>(`/records/${id}/tasks`),
  deleteRecord: (id: number) => req<any>(`/records/${id}`, { method: "DELETE" }),

  predictSingle: (data: any) => req<any>("/predict/single", { method: "POST", body: JSON.stringify(data) }),
  predictCounterfactual: (data: any) => req<any>("/predict/counterfactual", { method: "POST", body: JSON.stringify(data) }),
  predictDemo200: () => req<any>("/predict/demo", { method: "POST" }),
  predictBatchDb: (payload: { don_vi?: string; thang?: number | null }) =>
    req<any>("/predict/batch-db", { method: "POST", body: JSON.stringify(payload) }),
  predictBatchCsv: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return req<any>("/predict/batch", { method: "POST", body: fd });
  },
  askAssistant: (data: { ma_nv: string; question: string; api_key?: string }) =>
    req<{ answer: string; mode: string }>("/assistant/ask", { method: "POST", body: JSON.stringify(data) }),
  getCycle: () => req<any>("/settings/cycle"),
  updateCycle: (payload: any) =>
    req<any>("/settings/cycle", { method: "PUT", body: JSON.stringify(payload) }),
  getAuditLogs: (limit = 100) => req<any[]>(`/audit-logs?limit=${limit}`),
  getModelCatalog: () => req<{ key: string; name: string; vendor: string }[]>("/model/catalog"),
  refreshBenchmark: () => req<any>("/model/refresh-benchmark", { method: "POST" }),
  retrainModel: (don_vi?: string, model_key: string = "hr_insight_hybrid") =>
    req<any>("/model/retrain", {
      method: "POST",
      body: JSON.stringify({ don_vi: don_vi || "Tất cả", model_key }),
    }),
  arenaCustomCsv: async (file: File, model_key: string = "all") => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_BASE}/model/arena-csv?model_key=${encodeURIComponent(model_key)}`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  },
  getWorkDraft: (maNv: string) =>
    req<any>(`/assistant/draft/${encodeURIComponent(maNv)}`),
  precheckForm: (data: { kpi: number; preview_total: number; y_kien_tu_danh_gia: string; tasks: any[] }) =>
    req<any>("/forms/precheck", { method: "POST", body: JSON.stringify(data) }),
  getManagerAssist: (recordId: number) =>
    req<any>(`/forms/${recordId}/assist`),
  listCommitments: (params?: { ma_nv?: string; don_vi?: string }) => {
    const sp = new URLSearchParams();
    if (params?.ma_nv) sp.set("ma_nv", params.ma_nv);
    if (params?.don_vi && params.don_vi !== "ALL" && params.don_vi !== "Tất cả") sp.set("don_vi", params.don_vi);
    const qs = sp.toString();
    return req<any[]>(`/commitments${qs ? `?${qs}` : ""}`);
  },
  createCommitment: (data: any) =>
    req<any>("/commitments", { method: "POST", body: JSON.stringify(data) }),
  updateCommitment: (cid: number, status: string) =>
    req<any>(`/commitments/${cid}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getCommitmentsSummary: () => req<any>("/commitments/summary"),
};
