export type RoleKey = "employee" | "manager" | "hr";

export interface AuthUser {
  username: string;
  role: RoleKey;
  ma_nv: string | null;
  ho_ten: string;
  displayName: string;
  title: string;
  shortRole: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: AuthUser;
}

export interface AblationConfigResult {
  config_id: string;
  label: string;
  description: string;
  num_features: number;
  dropped_features: string[];
  accuracy: number;
  macro_f1: number;
  macro_precision: number;
  macro_recall: number;
  roc_auc_ovr: number;
  log_loss: number;
  train_seconds: number;
}

export interface AblationBenchmarkReport {
  generated_at: string;
  dataset_rows: number;
  train_rows: number;
  test_rows: number;
  split_seed: number;
  ablation_configs: AblationConfigResult[];
  cpu_benchmark: {
    cpu_info: string;
    cpu_cores: number;
    total_records: number;
    total_seconds: number;
    ms_per_record: number;
    records_per_second: number;
  };
  ibm_hr_summary: {
    dataset: string;
    rank: number | null;
    total_models: number;
    accuracy: number | null;
    macro_f1: number | null;
    roc_auc: number | null;
    leaderboard: Array<{
      model: string;
      accuracy: number;
      macro_f1: number;
      roc_auc: number;
    }>;
  };
  leakage_conclusion_vi: string;
}

export interface ShapFactor {
  feature: string;
  label_vi: string;
  shap_value: number;
  raw_value?: number | string | null;
  direction?: "positive" | "negative";
}

export interface TaskItem {
  id?: number;
  noi_dung_cong_viec: string;
  han_ke_hoach: string;
  han_thuc_te: string;
  tre_han: boolean;
  trong_so: number;
  diem_tu_cham: number;
  diem_cbql: number;
  source?: string;
}

export interface EvaluationRecord {
  id: number;
  ma_nv: string;
  ho_ten: string;
  don_vi: string;
  phong_ban: string;
  cap_bac: string;
  mau_bieu?: string;
  thang: number;
  nam: number;
  ky_danh_gia: string;
  diem_phan_1: number;
  diem_phan_2: number;
  ty_le_hoan_thanh_kpi: number;
  ty_le_tre_han: number;
  ty_le_dung_han?: number;
  so_ngay_di_muon: number;
  so_ngay_nghi_khong_phep: number;
  vi_pham_ky_luat: number;
  so_dau_viec_chuyen_mon: number;
  gio_dao_tao: number;
  diem_tu_danh_gia: number;
  diem_nguoi_kiem_tra: number;
  diem_cbql: number;
  diem_360_dong_nghiep: number;
  diem_ky_truoc: number;
  bien_dong_diem_1t: number;
  xu_huong_3_thang: number;
  do_lech_tu_cham_cbql: number;
  do_lech_quan_ly_360: number;
  diem_truyen_thong: number;
  xep_loai_truyen_thong: string;
  xep_loai_ai: string;
  canh_bao_phong_do: boolean;
  xac_suat_ai: number;
  shap_summary_vi: string;
  top_factors?: ShapFactor[];
  is_anomaly?: boolean;
  anomaly_score?: number;
  predicted_next_score?: number;
  predicted_next_delta?: number;
  y_kien_tu_danh_gia?: string;
  y_kien_nguoi_kiem_tra?: string;
  y_kien_cbql?: string;
  trang_thai_duyet: string;
  lan_danh_gia?: number;
  is_latest?: boolean;
  created_at?: string;
}

export interface EmployeeProfile {
  ma_nv: string;
  ho_ten: string;
  don_vi: string;
  phong_ban: string;
  cap_bac: string;
  nguoi_kiem_tra?: string;
  cbql?: string;
  email?: string;
  so_dien_thoai?: string;
  ngay_vao_lam?: string;
  trang_thai?: string;
}

export interface CriterionItem {
  id: number;
  nhom: string;
  ten_tieu_chi: string;
  tan_suat: string;
  trong_so: number;
  mo_ta: string;
  is_active: boolean;
}

export interface CycleConfig {
  is_open: boolean;
  thang: number;
  nam: number;
  from_day: number;
  to_day: number;
  note?: string;
  updated_by?: string;
  updated_at?: string;
}

export interface AuditLogItem {
  timestamp: string;
  actor: string;
  module: string;
  action: string;
  detail: string;
}

export interface CounterfactualPlan {
  strategy: string;
  target_grade: string;
  probability: number;
  feasibility?: string;
  changes: string[];
  deadline?: string;
  manager_support?: string;
}

export interface CounterfactualResponse {
  current_grade: string;
  target_grade: string | null;
  available_targets?: string[];
  plans_by_grade?: Record<string, CounterfactualPlan[]>;
  plans?: CounterfactualPlan[];
  message_vi?: string;
  elapsed_ms?: number;
}

export interface CommitmentItem {
  id: number;
  ma_nv: string;
  ho_ten: string;
  don_vi: string;
  phong_ban: string;
  current_grade: string;
  target_grade: string;
  strategy: string;
  actions: string[];
  deadline: string;
  manager_support: string;
  status: string;
  created_at: string;
  updated_at?: string;
}

export interface DepartmentTrainingItem {
  don_vi?: string;
  phong_ban: string;
  total: number;
  late_issue: number;
  kpi_issue: number;
  collab_issue: number;
  pending_commitments: number;
  training_needs: string[];
}

export interface CommitmentsSummaryResponse {
  total_commitments: number;
  pending_count: number;
  done_count: number;
  departments: DepartmentTrainingItem[];
}

export interface PrecheckIssue {
  severity: "error" | "warning" | "info";
  title: string;
  detail: string;
}

export interface PrecheckResponse {
  ready: boolean;
  readiness_score: number;
  issue_count: number;
  issues: PrecheckIssue[];
  summary_vi: string;
}

export interface ManagerAssistFlag {
  type: string;
  title: string;
  detail: string;
}

export interface ManagerAssistResponse {
  record_id: number;
  suggested_cbql_score: number;
  current_cbql_score: number;
  rationale: string;
  summary_vi: string;
  draft_comment: string;
  review_flags: ManagerAssistFlag[];
}

/** Chuẩn hóa so sánh kỳ đánh giá nhiều năm: (nam, thang, id) */
export function comparePeriodAsc(a: { nam?: number; thang?: number; id?: number }, b: { nam?: number; thang?: number; id?: number }): number {
  const yDiff = Number(a.nam || 2026) - Number(b.nam || 2026);
  if (yDiff !== 0) return yDiff;
  const mDiff = Number(a.thang || 1) - Number(b.thang || 1);
  if (mDiff !== 0) return mDiff;
  return Number(a.id || 0) - Number(b.id || 0);
}

export function periodKey(r: { nam?: number; thang?: number }): string {
  return `${Number(r.nam || 2026)}-${String(Number(r.thang || 1)).padStart(2, "0")}`;
}
