import type {
  AuditLogItem,
  CommitmentItem,
  CommitmentsSummaryResponse,
  CounterfactualResponse,
  CriterionItem,
  CycleConfig,
  EmployeeProfile,
  EvaluationRecord,
  ManagerAssistResponse,
  PrecheckResponse,
  TaskItem,
} from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

let _authRole: string | null = null;
let _authMaNv: string | null = null;

export function setApiAuthContext(role: string | null, maNv?: string | null) {
  _authRole = role || null;
  _authMaNv = maNv || null;
}

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {};
  if (_authRole) headers["X-User-Role"] = _authRole;
  if (_authMaNv) headers["X-User-MaNv"] = _authMaNv;
  return headers;
}

function parseErrorDetail(rawText: string, status: number): string {
  if (!rawText) return `HTTP ${status}`;
  try {
    const parsed = JSON.parse(rawText);
    if (typeof parsed?.detail === "string") return parsed.detail;
    if (Array.isArray(parsed?.detail)) {
      return parsed.detail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ");
    }
  } catch {
    // plain text error
  }
  return rawText;
}

async function req<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(parseErrorDetail(errText, res.status));
  }
  return res.json();
}

export const api = {
  health: () => req<{ status: string; model: string }>("/health"),
  metadata: () => req<any>("/metadata"),

  listCriteria: (activeOnly = false) => req<CriterionItem[]>(`/criteria?active_only=${activeOnly}`),
  createCriterion: (data: Partial<CriterionItem>) =>
    req<{ id: number; message: string }>("/criteria", { method: "POST", body: JSON.stringify(data) }),
  updateCriterion: (id: number, data: Partial<CriterionItem>) =>
    req<{ id: number; message: string }>(`/criteria/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteCriterion: (id: number) => req<{ message: string }>(`/criteria/${id}`, { method: "DELETE" }),

  listEmployees: () => req<EmployeeProfile[]>("/employees"),
  createEmployee: (data: Partial<EmployeeProfile>) =>
    req<{ ma_nv: string; message: string }>("/employees", { method: "POST", body: JSON.stringify(data) }),
  updateEmployee: (maNv: string, data: Partial<EmployeeProfile>) =>
    req<{ ma_nv: string; message: string }>(`/employees/${encodeURIComponent(maNv)}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),
  deleteEmployee: (maNv: string) =>
    req<{ message: string }>(`/employees/${encodeURIComponent(maNv)}`, { method: "DELETE" }),

  listRecords: (params?: Record<string, string | number | boolean>, signal?: AbortSignal) => {
    const sp = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== "" && v !== "Tất cả") sp.set(k, String(v));
      });
    }
    const qs = sp.toString();
    return req<EvaluationRecord[]>(`/records${qs ? `?${qs}` : ""}`, { signal });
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
  getRecordTasks: (id: number, signal?: AbortSignal) => req<TaskItem[]>(`/records/${id}/tasks`, { signal }),
  deleteRecord: (id: number) => req<{ message: string }>(`/records/${id}`, { method: "DELETE" }),

  predictSingle: (data: any, signal?: AbortSignal) =>
    req<any>("/predict/single", { method: "POST", body: JSON.stringify(data), signal }),
  predictCounterfactual: (data: any, signal?: AbortSignal) =>
    req<CounterfactualResponse>("/predict/counterfactual", { method: "POST", body: JSON.stringify(data), signal }),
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
  getCycle: () => req<CycleConfig>("/settings/cycle"),
  updateCycle: (payload: Partial<CycleConfig>) =>
    req<CycleConfig>("/settings/cycle", { method: "PUT", body: JSON.stringify(payload) }),
  getAuditLogs: (limit = 100) => req<AuditLogItem[]>(`/audit-logs?limit=${limit}`),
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
    return req<any>(`/model/arena-csv?model_key=${encodeURIComponent(model_key)}`, {
      method: "POST",
      body: fd,
    });
  },
  getWorkDraft: (maNv: string) => req<any>(`/assistant/draft/${encodeURIComponent(maNv)}`),
  precheckForm: (data: { kpi: number; preview_total: number; y_kien_tu_danh_gia: string; tasks: any[] }) =>
    req<PrecheckResponse>("/forms/precheck", { method: "POST", body: JSON.stringify(data) }),
  getManagerAssist: (recordId: number, signal?: AbortSignal) =>
    req<ManagerAssistResponse>(`/forms/${recordId}/assist`, { signal }),
  listCommitments: (params?: { ma_nv?: string; don_vi?: string }) => {
    const sp = new URLSearchParams();
    if (params?.ma_nv) sp.set("ma_nv", params.ma_nv);
    if (params?.don_vi && params.don_vi !== "ALL" && params.don_vi !== "Tất cả") sp.set("don_vi", params.don_vi);
    const qs = sp.toString();
    return req<CommitmentItem[]>(`/commitments${qs ? `?${qs}` : ""}`);
  },
  createCommitment: (data: Partial<CommitmentItem>) =>
    req<CommitmentItem>("/commitments", { method: "POST", body: JSON.stringify(data) }),
  updateCommitment: (cid: number, status: string) =>
    req<CommitmentItem>(`/commitments/${cid}`, { method: "PATCH", body: JSON.stringify({ status }) }),
  getCommitmentsSummary: (don_vi?: string) => {
    const sp = new URLSearchParams();
    if (don_vi && don_vi !== "ALL" && don_vi !== "Tất cả") sp.set("don_vi", don_vi);
    const qs = sp.toString();
    return req<CommitmentsSummaryResponse>(`/commitments/summary${qs ? `?${qs}` : ""}`);
  },
};
