"use client";

import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { comparePeriodAsc, periodKey } from "@/lib/types";
import ShapBarChart from "./ShapBarChart";

const RATING_BUTTONS = [
  { val: 4, label: "Xuất sắc", color: "bg-emerald-600 text-white border-emerald-600 shadow-sm" },
  { val: 3, label: "Tốt", color: "bg-blue-600 text-white border-blue-600 shadow-sm" },
  { val: 2, label: "Đạt", color: "bg-amber-500 text-white border-amber-500 shadow-sm" },
  { val: 1, label: "Cần cố gắng", color: "bg-rose-600 text-white border-rose-600 shadow-sm" },
];

const GRADE_RING: Record<string, string> = {
  A: "from-emerald-400 to-teal-300 text-emerald-950",
  B: "from-sky-400 to-blue-300 text-blue-950",
  C: "from-amber-300 to-orange-300 text-amber-950",
  D: "from-rose-400 to-pink-300 text-rose-950",
};

const GRADE_BADGE: Record<string, string> = {
  A: "bg-emerald-50 text-emerald-700 border-emerald-200",
  B: "bg-blue-50 text-blue-700 border-blue-200",
  C: "bg-amber-50 text-amber-700 border-amber-200",
  D: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function EmployeePortalView({ loggedInMaNv = "HC00001" }: { loggedInMaNv?: string }) {
  const [employees, setEmployees] = useState<any[]>([]);
  const [criteria, setCriteria] = useState<any[]>([]);
  const [maNv] = useState(loggedInMaNv);
  const [myHistory, setMyHistory] = useState<any[]>([]);
  const [liveAiLatest, setLiveAiLatest] = useState<any>(null);
  const [counterfactual, setCounterfactual] = useState<any>(null);
  const [selectedTargetGrade, setSelectedTargetGrade] = useState<string>("");
  const [planIdx, setPlanIdx] = useState<number>(0);
  const [cycle, setCycle] = useState<any>({ is_open: true, thang: 12, nam: 2026, from_day: 28, to_day: 18, note: "" });
  const [tab, setTab] = useState<"growth" | "quick">("growth");

  // Quick 60s self-evaluation state
  const [p1Ratings, setP1Ratings] = useState<Record<number, number>>({});
  const [tasks, setTasks] = useState<any[]>([
    { noi_dung_cong_viec: "Hoàn thành kế hoạch công việc tháng", han_ke_hoach: "25/12/2026", han_thuc_te: "25/12/2026", tre_han: false, trong_so: 4, diem_tu_cham: 4, diem_cbql: 4, source: "" },
    { noi_dung_cong_viec: "Báo cáo tổng hợp tiến độ định kỳ", han_ke_hoach: "28/12/2026", han_thuc_te: "28/12/2026", tre_han: false, trong_so: 3, diem_tu_cham: 4, diem_cbql: 4, source: "" },
  ]);
  const [kpi, setKpi] = useState(96);
  const [yKien, setYKien] = useState("Em đã hoàn thành các đầu việc theo đúng tiến độ tháng.");
  const [submitting, setSubmitting] = useState(false);
  const [submitRes, setSubmitRes] = useState<any>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [draftLoading, setDraftLoading] = useState(false);
  const [precheckRes, setPrecheckRes] = useState<any>(null);
  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [myCommitments, setMyCommitments] = useState<any[]>([]);
  const [savingCommit, setSavingCommit] = useState(false);
  const [commitMsg, setCommitMsg] = useState<string | null>(null);
  const [showShapDetail, setShowShapDetail] = useState(false);

  useEffect(() => {
    Promise.all([api.listEmployees(), api.listCriteria(true), api.getCycle().catch(() => null)]).then(([emps, crits, cyc]) => {
      setEmployees(emps);
      const p1 = crits.filter((c) => c.nhom.startsWith("Phần I"));
      setCriteria(p1);
      const init: Record<number, number> = {};
      p1.forEach((c) => (init[c.id] = 4));
      setP1Ratings(init);
      if (cyc) setCycle(cyc);
    });
  }, []);

  const loadMyRecords = async (id: string) => {
    const all = await api.listRecords({ ma_nv: id, include_history: true, limit: 300 });
    const mine = all.filter((r) => r.ma_nv === id).sort(comparePeriodAsc);
    setMyHistory(mine);
    const latestOnly = mine.filter((r) => r.is_latest !== false);
    const sourceForLatest = latestOnly.length > 0 ? latestOnly : mine;
    if (sourceForLatest.length > 0) {
      const lt = sourceForLatest[sourceForLatest.length - 1];
      api.predictSingle({ ...lt, save_to_db: false }).then(setLiveAiLatest).catch(() => setLiveAiLatest(null));
      api
        .predictCounterfactual({ ...lt, save_to_db: false })
        .then((cf) => {
          setCounterfactual(cf);
          const targets: string[] = cf?.available_targets || (cf?.target_grade ? [cf.target_grade] : []);
          setSelectedTargetGrade(targets[0] || cf?.target_grade || "");
          setPlanIdx(0);
        })
        .catch(() => setCounterfactual(null));
    }
  };

  useEffect(() => {
    if (maNv) {
      loadMyRecords(maNv);
      api.listCommitments({ ma_nv: maNv }).then(setMyCommitments).catch(() => setMyCommitments([]));
    }
  }, [maNv]);

  const handleLoadDraft = async () => {
    setDraftLoading(true);
    setPrecheckRes(null);
    try {
      const draft = await api.getWorkDraft(maNv);
      if (draft?.tasks?.length) setTasks(draft.tasks);
      if (draft?.estimated_kpi) setKpi(Math.round(draft.estimated_kpi));
      if (draft?.suggested_comment) setYKien(draft.suggested_comment);
    } finally {
      setDraftLoading(false);
    }
  };

  const handlePrecheck = async () => {
    setPrecheckLoading(true);
    try {
      const res = await api.precheckForm({
        kpi,
        preview_total: previewTotal,
        y_kien_tu_danh_gia: yKien,
        tasks: tasks.map(({ source, ...rest }) => rest),
      });
      setPrecheckRes(res);
    } finally {
      setPrecheckLoading(false);
    }
  };

  const handleSaveCommitment = async (plan: any) => {
    if (!emp || !plan) return;
    setSavingCommit(true);
    setCommitMsg(null);
    try {
      await api.createCommitment({
        ma_nv: emp.ma_nv,
        ho_ten: emp.ho_ten,
        don_vi: emp.don_vi,
        phong_ban: emp.phong_ban,
        current_grade: counterfactual?.current_grade || currentGrade,
        target_grade: plan.target_grade,
        strategy: plan.strategy,
        actions: plan.changes || [],
        deadline: plan.deadline || "Trong 30 ngày",
        manager_support: plan.manager_support || "",
      });
      const updated = await api.listCommitments({ ma_nv: emp.ma_nv });
      setMyCommitments(updated);
      setCommitMsg(`Đã chốt cam kết "${plan.strategy}" (Loại ${counterfactual?.current_grade || currentGrade} → ${plan.target_grade})!`);
    } finally {
      setSavingCommit(false);
    }
  };

  const emp = employees.find((e) => e.ma_nv === maNv);
  const myLatestHistory = myHistory.filter((r) => r.is_latest !== false);
  const latest = myLatestHistory.length > 0 ? myLatestHistory[myLatestHistory.length - 1] : myHistory.length > 0 ? myHistory[myHistory.length - 1] : null;
  const chartHistory = Object.values(
    myLatestHistory.reduce((acc: Record<string, any>, r: any) => {
      const k = periodKey(r);
      if (!acc[k] || r.id > acc[k].id) acc[k] = r;
      return acc;
    }, {})
  ).sort(comparePeriodAsc);

  const badges: string[] = [];
  if (latest?.xep_loai_ai === "A") badges.push("🏆 Đạt chuẩn Loại A");
  if (myHistory.filter((r) => r.ty_le_tre_han <= 12).length >= 3) badges.push("⏱️ Chuỗi đúng hạn");
  if ((latest?.diem_360_dong_nghiep ?? 0) >= 85) badges.push("🤝 Đồng nghiệp tin cậy (360°)");
  if (myHistory.reduce((s, r) => s + (r.gio_dao_tao || 0), 0) >= 60) badges.push("📚 Tích cực học tập");
  if (badges.length === 0) badges.push("🌱 Đang phát triển");

  // Live preview calculation for Quick 60s tab (đồng bộ công thức 2 chữ số thập phân & 0 đầu việc = 0%)
  const w1 = criteria.reduce((s, c) => s + c.trong_so, 0) || 1;
  const previewP1 =
    Math.round((criteria.reduce((s, c) => s + c.trong_so * (p1Ratings[c.id] ?? 4), 0) / (4 * w1)) * 10000) / 100;
  const w2 = tasks.reduce((s, t) => s + Number(t.trong_so || 1), 0) || 1;
  const previewP2 = tasks.length
    ? Math.round((tasks.reduce((s, t) => s + Number(t.trong_so) * Number(t.diem_tu_cham), 0) / (4 * w2)) * 10000) / 100
    : 0;
  const previewTotal = Math.round((0.2 * previewP1 + 0.8 * previewP2) * 100) / 100;

  const inheritLastMonthTasks = () => {
    setTasks([
      { noi_dung_cong_viec: `Thực hiện nhiệm vụ trọng tâm tại ${emp?.phong_ban || "phòng ban"}`, han_ke_hoach: "24/12/2026", han_thuc_te: "24/12/2026", tre_han: false, trong_so: 4, diem_tu_cham: 4, diem_cbql: 4 },
      { noi_dung_cong_viec: "Phối hợp xử lý công việc liên phòng ban & khách hàng", han_ke_hoach: "27/12/2026", han_thuc_te: "27/12/2026", tre_han: false, trong_so: 3, diem_tu_cham: 4, diem_cbql: 4 },
      { noi_dung_cong_viec: "Tổng kết báo cáo tháng và đề xuất cải tiến", han_ke_hoach: "30/12/2026", han_thuc_te: "30/12/2026", tre_han: false, trong_so: 3, diem_tu_cham: 3, diem_cbql: 3 },
    ]);
  };

  const handleQuickSubmit = async () => {
    if (!emp) return;
    if (tasks.length === 0) {
      setSubmitErr("Vui lòng kê khai tối thiểu 1 đầu việc chuyên môn (Phần II) trước khi nộp phiếu.");
      return;
    }
    setSubmitting(true);
    setSubmitErr(null);
    try {
      const treHan = Math.round((tasks.filter((t) => t.tre_han).length / tasks.length) * 10000) / 100;
      const res = await api.predictSingle({
        ma_nv: emp.ma_nv,
        ho_ten: emp.ho_ten,
        don_vi: emp.don_vi,
        phong_ban: emp.phong_ban,
        cap_bac: emp.cap_bac,
        mau_bieu: emp.mau_bieu,
        thang: cycle.thang ?? 12,
        nam: cycle.nam ?? 2026,
        diem_phan_1: previewP1,
        diem_phan_2: previewP2,
        ty_le_hoan_thanh_kpi: kpi,
        ty_le_tre_han: treHan,
        so_ngay_di_muon: 0,
        so_ngay_nghi_khong_phep: 0,
        vi_pham_ky_luat: 0,
        so_dau_viec_chuyen_mon: tasks.length,
        gio_dao_tao: 8,
        diem_tu_danh_gia: previewTotal,
        diem_nguoi_kiem_tra: previewTotal,
        diem_cbql: previewTotal,
        diem_360_dong_nghiep: latest?.diem_360_dong_nghiep ?? 84,
        diem_ky_truoc: latest?.diem_cbql ?? previewTotal,
        y_kien_tu_danh_gia: yKien,
        trang_thai_duyet: "Chờ kiểm tra",
        tasks: tasks.map(({ source, ...rest }: any) => rest),
        save_to_db: true,
      });
      setSubmitRes(res);
      await loadMyRecords(emp.ma_nv);
    } catch (e: any) {
      setSubmitErr(e?.message || "Không thể nộp phiếu đánh giá.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentCycleAttempts = myHistory.filter(
    (r) =>
      Number(r.thang) === Number(cycle.thang ?? 12) &&
      Number(r.nam ?? 2026) === Number(cycle.nam ?? 2026)
  );
  const currentCycleRec =
    currentCycleAttempts.find((r) => r.is_latest !== false) ||
    currentCycleAttempts[currentCycleAttempts.length - 1] ||
    null;
  const nextAttemptNum =
    currentCycleAttempts.reduce((m, r) => Math.max(m, Number(r.lan_danh_gia || 1)), 0) + 1;

  const currentGrade = latest?.xep_loai_ai || "A";
  const nextDelta = liveAiLatest?.result?.predicted_next_delta;

  return (
    <div className="space-y-6">
      {/* Calm B2B SaaS Profile Header Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="space-y-2">
            <div className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-xs font-medium ${
              cycle.is_open
                ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                : "bg-rose-50 border-rose-200 text-rose-700"
            }`}>
              {cycle.is_open ? <CalendarClock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {cycle.is_open
                ? `Kỳ đánh giá Tháng ${cycle.thang}/${cycle.nam} đang mở · Hạn nộp ${cycle.from_day}/${cycle.thang === 1 ? 12 : cycle.thang - 1} – ${cycle.to_day}/${cycle.thang}`
                : `Kỳ đánh giá Tháng ${cycle.thang}/${cycle.nam} hiện đang đóng`}
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Xin chào, {emp?.ho_ten || "Nhân sự"}
            </h1>
            <p className="text-sm text-slate-600">
              {emp?.chuc_danh || emp?.cap_bac} · {emp?.phong_ban} · {emp?.don_vi}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {badges.map((b) => (
                <span key={b} className="bg-slate-50 border border-slate-200 px-2.5 py-0.5 rounded-md text-xs font-medium text-slate-700">
                  {b}
                </span>
              ))}
            </div>
          </div>

          {/* Grade Summary Pill */}
          <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 tabular-nums">
            <div className={`w-12 h-12 rounded-lg border flex flex-col items-center justify-center shrink-0 ${GRADE_BADGE[currentGrade] || GRADE_BADGE.A}`}>
              <span className="text-[10px] font-semibold uppercase leading-none opacity-80">Loại</span>
              <span className="font-display text-xl font-bold leading-tight">{currentGrade}</span>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500">Mã nhân viên</div>
              <div className="text-sm font-bold font-mono text-slate-900">{maNv}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">CBQL: {emp?.cbql_truc_tiep || emp?.cbql || "Đoàn Xuân Thủy"}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Apple Segmented Control */}
      <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 border border-slate-200/80">
        <button
          onClick={() => setTab("growth")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            tab === "growth" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <TrendingUp className="w-4 h-4" /> Góc Phát triển & Phiếu của tôi
        </button>
        <button
          onClick={() => setTab("quick")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
            tab === "quick" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Rocket className="w-4 h-4" /> Tự đánh giá nhanh (60 giây)
        </button>
      </div>

      {tab === "growth" && (
        <div className="space-y-6 animate-fade-up">
          {Number(latest?.vi_pham_ky_luat) === 1 && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800 flex items-center gap-2.5 font-medium">
              <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white font-bold text-xs shrink-0">
                ⚖️ Kỷ luật
              </span>
              <span>
                Kỳ đánh giá <strong>{latest?.ky_danh_gia}</strong> có ghi nhận xử lý kỷ luật. Theo quy chế công ty, yếu tố này ảnh hưởng trực tiếp tới kết quả xếp loại AI.
              </span>
            </div>
          )}
          {(latest?.y_kien_cbql || latest?.y_kien_tu_danh_gia) && (
            <div className="apple-card rounded-2xl p-4 space-y-1.5 text-xs sm:text-sm">
              <div className="font-bold text-slate-800">
                Nhận xét bằng văn bản kỳ {latest?.ky_danh_gia}
              </div>
              {latest?.y_kien_cbql && (
                <p className="text-slate-700 leading-relaxed">
                  <strong className="text-indigo-700">Cán bộ quản lý nhận xét:</strong> {latest.y_kien_cbql}
                </p>
              )}
              {latest?.y_kien_tu_danh_gia && (
                <p className="text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">Tự đánh giá của bạn:</strong> {latest.y_kien_tu_danh_gia}
                </p>
              )}
            </div>
          )}
          {/* 4-Card KPI Bento Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="apple-card p-5 space-y-1.5 tabular-nums">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Xếp loại hiện tại (T{latest?.thang || 12}/{latest?.nam || 2026})</span>
                <Award className="w-4 h-4 text-blue-600" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold text-slate-900">Loại {currentGrade}</span>
                {liveAiLatest?.result?.xac_suat_ai && (
                  <span className="text-xs font-mono text-slate-400">
                    {(liveAiLatest.result.xac_suat_ai * 100).toFixed(0)}% tin cậy
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">Tác phong Phần I: {latest?.diem_phan_1 ?? 0}%</div>
            </div>

            <div className="apple-card apple-card-hover rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Hoàn thành KPI</span>
                <Target className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {latest?.ty_le_hoan_thanh_kpi ?? 0}%
              </div>
              <div className="text-[11px] text-slate-400">Tỷ lệ trễ hạn: {latest?.ty_le_tre_han ?? 0}%</div>
            </div>

            <div className="apple-card apple-card-hover rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Đánh giá 360° đồng nghiệp</span>
                <Users className="w-4 h-4 text-sky-500" />
              </div>
              <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {latest?.diem_360_dong_nghiep ?? 0} <span className="text-xs font-normal text-slate-400">điểm</span>
              </div>
              <div className="text-[11px] text-slate-400">Điểm CBQL chấm: {latest?.diem_cbql ?? 0}%</div>
            </div>

            <div className="apple-card apple-card-hover rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Dự báo AI tháng tới</span>
                {nextDelta !== undefined && nextDelta < 0 ? (
                  <ArrowDownRight className="w-4 h-4 text-rose-500" />
                ) : (
                  <ArrowUpRight className="w-4 h-4 text-emerald-500" />
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                  {liveAiLatest?.result?.predicted_next_score !== undefined
                    ? `${liveAiLatest.result.predicted_next_score}%`
                    : "—"}
                </span>
                {nextDelta !== undefined && (
                  <span
                    className={`text-xs font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                      nextDelta < 0 ? "bg-rose-50 text-rose-600" : "bg-emerald-50 text-emerald-600"
                    }`}
                  >
                    {nextDelta >= 0 ? "+" : ""}
                    {nextDelta}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400">Mô hình dự báo xu hướng</div>
            </div>
          </div>

          {/* Chart + Counterfactual AI Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 apple-card rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-500" /> Hành trình phát triển 12 tháng
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">Đối chiếu điểm đánh giá CBQL và tỷ lệ hoàn thành KPI</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-indigo-600" /> Điểm CBQL</span>
                  <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> KPI (%)</span>
                </div>
              </div>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartHistory} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradCbql" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradKpi" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="thang" tickFormatter={(v) => `T${v}`} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis domain={[40, 105]} tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid rgba(15,23,42,0.08)",
                        boxShadow: "0 10px 25px -5px rgba(15,23,42,0.12)",
                        fontSize: "12px",
                      }}
                    />
                    <Area type="monotone" dataKey="diem_cbql" name="Điểm đánh giá" stroke="#4f46e5" fill="url(#gradCbql)" strokeWidth={2.5} />
                    <Area type="monotone" dataKey="ty_le_hoan_thanh_kpi" name="KPI (%)" stroke="#10b981" fill="url(#gradKpi)" strokeWidth={2.5} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Đề xuất nâng hạng đa bậc & đổi phương án theo nhiều lần ấn */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {(() => {
                const availableTargets: string[] =
                  counterfactual?.available_targets?.length > 0
                    ? counterfactual.available_targets
                    : counterfactual?.target_grade
                    ? [counterfactual.target_grade]
                    : [];
                const activeGrade =
                  selectedTargetGrade && counterfactual?.plans_by_grade?.[selectedTargetGrade]
                    ? selectedTargetGrade
                    : availableTargets[0] || counterfactual?.target_grade || "";
                const plansForGrade: any[] =
                  (activeGrade && counterfactual?.plans_by_grade?.[activeGrade]) || [];
                const safeIdx = plansForGrade.length > 0 ? planIdx % plansForGrade.length : 0;
                const activePlan = plansForGrade[safeIdx] || null;
                const stepsToShow: string[] = activePlan?.changes || counterfactual?.changes || [];

                return (
                  <div className="bg-white border border-slate-200 rounded-xl p-5 flex-1 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                          <span className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center">
                            <Sparkles className="w-4 h-4" />
                          </span>
                          Lộ trình cải thiện & nâng hạng
                        </span>
                        {plansForGrade.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setPlanIdx((prev) => (prev + 1) % plansForGrade.length)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold transition cursor-pointer"
                            title="Bấm để xem tổ hợp tiêu chí cải thiện khác"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Phương án khác ({safeIdx + 1}/{plansForGrade.length})
                          </button>
                        )}
                      </div>

                      {/* Chọn bậc mục tiêu (hiển thị tất cả bậc có thể đạt được) */}
                      {availableTargets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500 mr-1">Mục tiêu:</span>
                          {availableTargets.map((g) => {
                            const isSelected = g === activeGrade;
                            const label =
                              counterfactual?.current_grade === "A"
                                ? "Giữ vững Loại A"
                                : `Lên Loại ${g}`;
                            return (
                              <button
                                key={g}
                                type="button"
                                onClick={() => {
                                  setSelectedTargetGrade(g);
                                  setPlanIdx(0);
                                }}
                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                                  isSelected
                                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                                    : "bg-white text-slate-700 border-amber-200 hover:border-indigo-300"
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Nhãn chiến lược đang xem + Mức độ khả thi + Xác suất đạt */}
                      {activePlan && (
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-white/85 border border-amber-200/70 rounded-xl px-3 py-2">
                          <span className="text-xs font-bold text-amber-900">
                            {activePlan.strategy}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {activePlan.feasibility && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  activePlan.feasibility_level === "easy"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : activePlan.feasibility_level === "medium"
                                    ? "bg-amber-50 text-amber-800 border-amber-200"
                                    : "bg-orange-50 text-orange-800 border-orange-200"
                                }`}
                              >
                                {activePlan.feasibility}
                              </span>
                            )}
                            <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                              Xác suất {activePlan.achieved_prob}%
                            </span>
                          </div>
                        </div>
                      )}

                      {/* Thanh tiến độ Hiện tại -> Mục tiêu cho từng tiêu chí */}
                      {activePlan?.metrics?.length > 0 ? (
                        <div className="space-y-2.5">
                          {activePlan.metrics.map((m: any, idx: number) => {
                            const maxV = m.max_val || 100;
                            const curPct = Math.max(0, Math.min(100, (m.current / maxV) * 100));
                            const tgtPct = Math.max(0, Math.min(100, (m.target / maxV) * 100));
                            return (
                              <div
                                key={idx}
                                className="bg-white/95 border border-amber-200/80 rounded-xl px-3.5 py-2.5 shadow-sm space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-bold text-slate-800">{m.label}</span>
                                  <div className="flex items-center gap-1.5 tabular-nums">
                                    <span className="text-slate-400 font-medium">
                                      {m.current}
                                      {m.unit}
                                    </span>
                                    <span className="text-slate-300">→</span>
                                    <span className="font-extrabold text-indigo-700">
                                      {m.target}
                                      {m.unit}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                        m.is_lower_better
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "bg-indigo-50 text-indigo-700"
                                      }`}
                                    >
                                      {m.delta_text}
                                    </span>
                                  </div>
                                </div>
                                <div className="relative h-2 rounded-full bg-slate-100 overflow-hidden">
                                  {m.is_lower_better ? (
                                    <>
                                      <div
                                        className="absolute inset-y-0 left-0 bg-rose-200 rounded-full"
                                        style={{ width: `${curPct}%` }}
                                      />
                                      <div
                                        className="absolute inset-y-0 left-0 bg-emerald-500 rounded-full"
                                        style={{ width: `${tgtPct}%` }}
                                      />
                                    </>
                                  ) : (
                                    <>
                                      <div
                                        className="absolute inset-y-0 left-0 bg-indigo-200 rounded-full"
                                        style={{ width: `${tgtPct}%` }}
                                      />
                                      <div
                                        className="absolute inset-y-0 left-0 bg-indigo-600 rounded-full"
                                        style={{ width: `${curPct}%` }}
                                      />
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                          {stepsToShow
                            .filter((s: string) => s.includes("kỷ luật") || s.includes("đi muộn"))
                            .map((extra: string, idx: number) => (
                              <div
                                key={`extra-${idx}`}
                                className="flex items-center gap-2 bg-white/95 border border-amber-200/80 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-700"
                              >
                                <span className="text-amber-600">✓</span>
                                <span>{extra}</span>
                              </div>
                            ))}
                        </div>
                      ) : stepsToShow.length > 0 ? (
                        <div className="space-y-2">
                          {stepsToShow.map((step: string, idx: number) => (
                            <div
                              key={idx}
                              className="flex items-center gap-2.5 bg-white/95 border border-amber-200/80 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 shadow-sm"
                            >
                              <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </div>
                          ))}
                        </div>
                      ) : counterfactual?.message_vi ? (
                        <p className="text-sm text-slate-800 leading-relaxed font-medium">
                          {counterfactual.message_vi}
                        </p>
                      ) : (
                        <p className="text-sm text-slate-600">
                          Đang tính toán các phương án cải thiện từ mô hình AI...
                        </p>
                      )}
                    </div>

                    {activePlan && (
                      <div className="mt-4 pt-3 border-t border-amber-200/60 space-y-2.5 text-xs">
                        {(activePlan.deadline || activePlan.manager_support) && (
                          <div className="rounded-xl bg-white/90 border border-amber-200/70 p-3 space-y-1">
                            {activePlan.deadline && (
                              <div className="text-slate-700">
                                <strong className="text-amber-900">⏱️ Thời hạn dự kiến:</strong> {activePlan.deadline}
                              </div>
                            )}
                            {activePlan.manager_support && (
                              <div className="text-slate-700">
                                <strong className="text-indigo-800">🤝 Hỗ trợ từ Quản lý:</strong> {activePlan.manager_support}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSaveCommitment(activePlan)}
                            disabled={savingCommit}
                            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {savingCommit ? "Đang lưu..." : "Chốt làm cam kết kỳ tới"}
                          </button>
                          <span className="font-bold text-amber-900 shrink-0">
                            Loại {counterfactual?.current_grade} → Loại {activePlan.target_grade}
                          </span>
                        </div>
                        {commitMsg && (
                          <div className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                            ✅ {commitMsg}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Cam kết cải thiện sau đánh giá của nhân viên */}
          {myCommitments.length > 0 && (
            <div className="apple-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    🎯 Cam kết cải thiện đang theo dõi ({myCommitments.filter((c) => c.status !== "Hoàn thành").length} chưa xong)
                  </h3>
                  <p className="text-[11px] text-slate-500">Bấm đánh dấu khi bạn hoàn thành cam kết để cập nhật tới Quản lý</p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {myCommitments.slice(0, 4).map((c) => {
                  const isDone = c.status === "Hoàn thành";
                  return (
                    <div key={c.id} className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${isDone ? "bg-emerald-50/40 border-emerald-200" : "bg-slate-50/80 border-slate-200"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          Loại {c.current_grade} → {c.target_grade} · {c.strategy}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateCommitment(c.id, isDone ? "Đang thực hiện" : "Hoàn thành");
                            api.listCommitments({ ma_nv: maNv }).then(setMyCommitments);
                          }}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer ${
                            isDone
                              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-emerald-50"
                          }`}
                        >
                          {isDone ? "✅ Hoàn thành" : "⏳ Đang thực hiện"}
                        </button>
                      </div>
                      <div className="text-slate-600">{(c.actions || []).join(" · ")}</div>
                      <div className="text-[11px] text-slate-400">Hạn: {c.deadline} · Tạo lúc {c.created_at}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {liveAiLatest?.result?.top_factors && (
            <div className="apple-card p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-sm font-bold text-slate-900">
                    Vì sao kỳ này bạn đạt Loại {liveAiLatest.result.xep_loai_ai}?
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {liveAiLatest.result.shap_summary_vi}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShapDetail((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer shrink-0"
                >
                  {showShapDetail ? (
                    <>
                      <ChevronUp className="w-3.5 h-3.5" /> Thu gọn phân tích yếu tố
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-3.5 h-3.5" /> Xem chi tiết yếu tố ảnh hưởng
                    </>
                  )}
                </button>
              </div>
              {showShapDetail && (
                <div className="pt-2 border-t border-slate-100">
                  <ShapBarChart factors={liveAiLatest.result.top_factors} grade={liveAiLatest.result.xep_loai_ai} />
                </div>
              )}
            </div>
          )}

          {/* Evaluation History Table */}
          <div className="apple-card rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">Lịch sử phiếu đánh giá của tôi</h3>
                <p className="text-[11px] text-slate-500">Tổng cộng {myHistory.length} bản ghi đánh giá đã lưu</p>
              </div>
            </div>
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-sm text-left tabular-nums">
                <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase tracking-wider sticky top-0 border-b border-slate-200/80">
                  <tr>
                    <th className="px-4 py-2.5">Kỳ / Lần nộp</th>
                    <th className="px-4 py-2.5 text-right">Tự chấm</th>
                    <th className="px-4 py-2.5 text-right">CBQL chấm</th>
                    <th className="px-4 py-2.5 text-right">KPI</th>
                    <th className="px-4 py-2.5 text-right">Trễ hạn</th>
                    <th className="px-4 py-2.5 text-center">Xếp loại AI</th>
                    <th className="px-4 py-2.5">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...myHistory].reverse().map((r) => {
                    const isLatestRev = r.is_latest !== false;
                    return (
                      <tr key={r.id} className={`transition-colors ${isLatestRev ? "hover:bg-slate-50/80" : "bg-slate-50/50 text-slate-500"}`}>
                        <td className="px-4 py-2.5 font-semibold text-slate-800">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{r.ky_danh_gia}</span>
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                              Lần {r.lan_danh_gia || 1}
                            </span>
                            {isLatestRev ? (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Mới nhất
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                                Bản cũ
                              </span>
                            )}
                          </div>
                          {r.created_at && (
                            <div className="text-[10px] font-mono font-normal text-slate-400 mt-0.5">
                              Phiếu #{r.id} · {r.created_at}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right text-slate-600">{r.diem_tu_danh_gia}%</td>
                        <td className="px-4 py-2.5 text-right font-bold text-slate-900">{r.diem_cbql}%</td>
                        <td className="px-4 py-2.5 text-right text-slate-700">{r.ty_le_hoan_thanh_kpi}%</td>
                        <td className="px-4 py-2.5 text-right text-slate-600">{r.ty_le_tre_han}%</td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${GRADE_BADGE[r.xep_loai_ai] || "bg-slate-100"}`}>
                            {r.xep_loai_ai}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{r.trang_thai_duyet}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === "quick" && (
        <div className="space-y-5 animate-fade-up">
          {!cycle.is_open ? (
            <div className="apple-card rounded-2xl p-10 text-center space-y-4 bg-gradient-to-b from-slate-50 to-white">
              <div className="w-14 h-14 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="font-display text-lg font-extrabold text-slate-900">
                  Kỳ đánh giá Tháng {cycle.thang}/{cycle.nam} hiện chưa mở
                </h3>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Phòng Hành chính Nhân sự (HR Admin) hiện đang khóa cổng nộp phiếu tự đánh giá. Bạn sẽ nhận được thông báo ngay khi đợt đánh giá mới được mở.
                </p>
              </div>
              <button
                onClick={() => setTab("growth")}
                className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-semibold transition"
              >
                Quay lại Góc Phát triển & Lịch sử phiếu
              </button>
            </div>
          ) : (
          <div className="apple-card rounded-2xl p-6 space-y-6">
            {currentCycleRec && (
              <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-950 flex flex-wrap items-center justify-between gap-2">
                <div>
                  Bạn đã nộp <strong>{currentCycleAttempts.length} lần</strong> trong kỳ Tháng {cycle.thang}/{cycle.nam}{" "}
                  (gần nhất: <strong>Phiếu #{currentCycleRec.id} · Lần {currentCycleRec.lan_danh_gia || currentCycleAttempts.length}</strong> ·{" "}
                  <span className="font-semibold">{currentCycleRec.trang_thai_duyet}</span>). Nộp lại sẽ được ghi nhận là{" "}
                  <strong>Lần {nextAttemptNum}</strong> và hệ thống tự động lấy bản mới nhất để tính điểm & trình duyệt.
                </div>
                <button
                  type="button"
                  onClick={() => setTab("growth")}
                  className="text-sky-700 hover:text-sky-900 font-semibold underline shrink-0 cursor-pointer"
                >
                  Xem lịch sử các lần nộp
                </button>
              </div>
            )}
            {submitErr && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800">
                {submitErr}
              </div>
            )}
            {/* Live Score Preview Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">Tự đánh giá nhanh 60 giây (Tháng {cycle.thang}/{cycle.nam})</h3>
                <p className="text-xs text-slate-500 mt-0.5">Chọn nhanh 1 chạm, kế thừa đầu việc kỳ trước và xem điểm tạm tính trực tiếp</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-3.5 py-2 rounded-xl bg-indigo-50 border border-indigo-200/80 text-xs">
                  <span className="text-indigo-600 font-medium">Điểm tự chấm tạm tính: </span>
                  <strong className="font-display text-sm text-indigo-900 tabular-nums">{previewTotal}%</strong>
                </div>
                <button
                  type="button"
                  onClick={handleLoadDraft}
                  disabled={draftLoading}
                  className="flex items-center gap-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-3.5 py-2 rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {draftLoading ? "Đang gom nháp..." : "Gom báo cáo kỳ thành nháp (kèm nguồn)"}
                </button>
                <button
                  type="button"
                  onClick={inheritLastMonthTasks}
                  className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-semibold transition active:scale-95 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Kế thừa việc kỳ trước
                </button>
              </div>
            </div>

            {/* Part I 1-click rating cards */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider">Phần I: Tác phong & Kỷ luật (20%)</span>
                <span className="text-xs font-mono font-semibold text-indigo-600">{previewP1}%</span>
              </div>
              {criteria.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/70">
                  <div className="text-sm font-medium text-slate-800">{c.ten_tieu_chi}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {RATING_BUTTONS.map((btn) => {
                      const active = (p1Ratings[c.id] ?? 4) === btn.val;
                      return (
                        <button
                          key={btn.val}
                          onClick={() => setP1Ratings({ ...p1Ratings, [c.id]: btn.val })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all active:scale-95 ${
                            active ? btn.color : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          {btn.val} · {btn.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Part II quick tasks */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider">Phần II: Đầu việc chuyên môn (80%) · {previewP2}%</span>
                <button
                  onClick={() => setTasks([...tasks, { noi_dung_cong_viec: "Đầu việc mới", han_ke_hoach: "30/12/2026", han_thuc_te: "30/12/2026", tre_han: false, trong_so: 3, diem_tu_cham: 4, diem_cbql: 4 }])}
                  className="flex items-center gap-1 text-xs bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg font-semibold transition active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm việc
                </button>
              </div>
              {tasks.map((t, idx) => (
                <div key={idx} className="bg-slate-50/80 p-3 rounded-xl border border-slate-200/70 space-y-1.5">
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                    <input
                      value={t.noi_dung_cong_viec}
                      onChange={(e) => { const n = [...tasks]; n[idx].noi_dung_cong_viec = e.target.value; setTasks(n); }}
                      className="md:col-span-6 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:border-indigo-500 outline-none"
                    />
                    <label className="md:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input type="checkbox" checked={t.tre_han} onChange={(e) => { const n = [...tasks]; n[idx].tre_han = e.target.checked; setTasks(n); }} className="rounded" />
                      Trễ hạn
                    </label>
                    <select
                      value={t.diem_tu_cham}
                      onChange={(e) => { const n = [...tasks]; n[idx].diem_tu_cham = Number(e.target.value); n[idx].diem_cbql = Number(e.target.value); setTasks(n); }}
                      className="md:col-span-3 border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-medium bg-white"
                    >
                      <option value={4}>4 - Xuất sắc</option>
                      <option value={3}>3 - Tốt</option>
                      <option value={2}>2 - Đạt</option>
                      <option value={1}>1 - Cần cố gắng</option>
                    </select>
                    <button onClick={() => setTasks(tasks.filter((_, i) => i !== idx))} className="md:col-span-1 text-slate-400 hover:text-rose-600 flex justify-center transition">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {t.source && (
                    <div className="text-[11px] font-medium text-indigo-600 pl-1">
                      📎 {t.source} · Hạn KH: {t.han_ke_hoach}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* PHẦN III: NHẬN XÉT & ĐÁNH GIÁ BẰNG VĂN BẢN (BM.ĐGXLNS.01) */}
            <div className="space-y-3 pt-4 border-t border-slate-200/80">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
                    PHẦN III: NHẬN XÉT TỰ ĐÁNH GIÁ &amp; ĐỀ XUẤT HỖ TRỢ (VĂN BẢN)
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Nêu ngắn gọn kết quả nổi bật, nguyên nhân nếu có đầu việc trễ hạn và hỗ trợ mong muốn từ Quản lý
                  </p>
                </div>
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-2 tabular-nums">
                  KPI đạt được (%):
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={kpi}
                    onChange={(e) => setKpi(Math.max(0, Math.min(120, Number(e.target.value) || 0)))}
                    className="w-20 border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm font-mono font-bold text-slate-900 bg-white"
                  />
                </label>
              </div>
              <textarea
                rows={3}
                value={yKien}
                onChange={(e) => setYKien(e.target.value)}
                placeholder="Ví dụ: Kỳ này em hoàn thành đầy đủ các đầu việc trọng tâm đúng tiến độ, đề xuất Quản lý hỗ trợ thêm về..."
                className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800 bg-white outline-none focus:border-blue-600 leading-relaxed"
              />
            </div>

            {/* Kết quả Kiểm tra phiếu trước khi gửi (Mục 2) */}
            {precheckRes && (
              <div className={`rounded-xl border p-4 space-y-2 text-xs ${precheckRes.issue_count === 0 ? "bg-emerald-50/70 border-emerald-200 text-emerald-900" : "bg-amber-50/70 border-amber-200 text-amber-950"}`}>
                <div className="flex items-center justify-between font-bold">
                  <span>{precheckRes.issue_count === 0 ? "✅" : "🔎"} {precheckRes.summary_vi}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-800">
                    Độ hoàn thiện: {precheckRes.readiness_score}/100
                  </span>
                </div>
                {precheckRes.issues?.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {precheckRes.issues.map((iss: any, i: number) => (
                      <div key={i} className="bg-white/90 rounded-lg px-3 py-2 border border-amber-200/70">
                        <div className="font-bold text-slate-900">{iss.title}</div>
                        <div className="text-slate-600 mt-0.5">{iss.detail}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePrecheck}
                disabled={precheckLoading}
                className="flex items-center gap-2 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 px-5 py-3 rounded-xl text-sm font-semibold transition cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {precheckLoading ? "Đang soát phiếu..." : "Kiểm tra phiếu trước khi gửi"}
              </button>
              <button
                onClick={handleQuickSubmit}
                disabled={submitting}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg text-sm font-semibold transition cursor-pointer"
              >
                <Rocket className="w-4 h-4" />
                {submitting
                  ? "Đang gửi & phân tích AI..."
                  : nextAttemptNum > 1
                  ? `Gửi phiếu cập nhật (Lần ${nextAttemptNum})`
                  : "Gửi phiếu tự đánh giá (Lần 1)"}
              </button>
            </div>
          </div>
          )}

          {submitRes && (
            <div className="space-y-4 animate-fade-up">
              <div className="apple-card rounded-2xl p-4 bg-emerald-50/70 border-emerald-200 text-sm text-emerald-950 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  Đã gửi <strong>Phiếu #{submitRes.saved_id} (Lần {submitRes.lan_danh_gia || 1})</strong> tới Người kiểm tra (đã đặt làm bản mới nhất của kỳ)! Dự báo AI tạm tính:{" "}
                  <strong>Loại {submitRes.result.xep_loai_ai}</strong>. {submitRes.result.shap_summary_vi}
                </div>
              </div>
              <ShapBarChart factors={submitRes.result.top_factors} grade={submitRes.result.xep_loai_ai} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
