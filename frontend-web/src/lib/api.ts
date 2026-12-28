import type {
  AblationBenchmarkReport,
  AuditLogItem,
  AuthUser,
  CommitmentItem,
  CommitmentsSummaryResponse,
  CounterfactualResponse,
  CriterionItem,
  CycleConfig,
  EmployeeProfile,
  EvaluationRecord,
  LoginResponse,
  ManagerAssistResponse,
  PrecheckResponse,
  TaskItem,
} from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
export const TOKEN_STORAGE_KEY = "hr_insight_token";

let _accessToken: string | null = null;
let _onUnauthorized: ((reason?: string) => void) | null = null;

export function setAuthToken(token: string | null) {
  _accessToken = token || null;
  if (typeof window !== "undefined") {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }
}

export function getAuthToken(): string | null {
  if (_accessToken) return _accessToken;
  if (typeof window !== "undefined") {
    const saved = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (saved) {
      _accessToken = saved;
      return saved;
    }
  }
  return null;
}

export function setUnauthorizedHandler(handler: ((reason?: string) => void) | null) {
  _onUnauthorized = handler;
}

function getAuthHeaders(includeAuth: boolean): Record<string, string> {
  if (!includeAuth) return {};
  const token = getAuthToken();
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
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

async function req<T>(path: string, options?: RequestInit, includeAuth = true): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(includeAuth),
      ...(options?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const errText = await res.text();
    const detail = parseErrorDetail(errText, res.status);
    if (res.status === 401 && includeAuth) {
      setAuthToken(null);
      if (typeof window !== "undefined") {
        localStorage.removeItem("hr_insight_user");
      }
      _onUnauthorized?.(detail || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
    throw new Error(detail);
  }
  return res.json();
}

export const api = {
  health: () => req<{ status: string; model: string }>("/health", undefined, false),
  login: (username: string, password: string) =>
    req<LoginResponse>(
      "/api/login",
      { method: "POST", body: JSON.stringify({ username, password }) },
      false
    ),
  me: () => req<AuthUser>("/api/me"),
  metadata: () => req<any>("/metadata"),
  getAblationBenchmark: () => req<AblationBenchmarkReport>("/benchmark/ablation"),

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
