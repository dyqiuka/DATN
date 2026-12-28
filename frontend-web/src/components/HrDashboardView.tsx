"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Cpu,
  FileText,
  Lock,
  Sliders,
  Target,
  TrendingUp,
  Users,
  AlertCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "@/lib/api";
import {
  CommitmentsSummaryResponse,
  CycleConfig,
  EmployeeProfile,
  EvaluationRecord,
  comparePeriodAsc,
  periodKey,
} from "@/lib/types";
import { EmptyState, ErrorRetry, LoadingSkeleton } from "./UiStates";

export interface SummaryPreset {
  gradeAi?: string;
  onlyWarn?: boolean;
  donVi?: string;
  thang?: string;
}

interface HrDashboardProps {
  onNavigate: (nav: string, preset?: SummaryPreset) => void;
}

function gradeBadge(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function HrDashboardView({ onNavigate }: HrDashboardProps) {
  const [records, setRecords] = useState<EvaluationRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [cycle, setCycle] = useState<CycleConfig | null>(null);
  const [commitSummary, setCommitSummary] = useState<CommitmentsSummaryResponse | null>(null);
  const [meta, setMeta] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [unitFilter, setUnitFilter] = useState<string>("ALL");
  const [periodFilter, setPeriodFilter] = useState<string>("LATEST");

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [recs, emps, cyc, csum, m] = await Promise.all([
        api.listRecords({ limit: 3000 }),
        api.listEmployees(),
        api.getCycle().catch(() => null),
        api.getCommitmentsSummary().catch(() => null),
        api.metadata().catch(() => null),
      ]);
      setRecords(recs || []);
      setEmployees(emps || []);
      setCycle(cyc);
      setCommitSummary(csum);
      setMeta(m);
    } catch (e: any) {
      setError(e?.message || "Không thể tải dữ liệu tổng quan HR.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    const scope = unitFilter === "ALL" ? undefined : unitFilter;
    api
      .getCommitmentsSummary(scope)
      .then(setCommitSummary)
      .catch(() => setCommitSummary(null));
  }, [unitFilter]);

  const companies = useMemo(
    () => Array.from(new Set(employees.map((e) => e.don_vi).filter(Boolean))).sort(),
    [employees]
  );

  // Danh sách các kỳ đánh giá sắp xếp giảm dần theo (nam, thang)
  const availablePeriods = useMemo(() => {
    const map = new Map<string, { key: string; label: string; nam: number; thang: number }>();
    for (const r of records) {
      const k = periodKey(r);
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          label: `Tháng ${r.thang}/${r.nam}`,
          nam: Number(r.nam || 2026),
          thang: Number(r.thang || 1),
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.nam - a.nam || b.thang - a.thang);
  }, [records]);

  // Chọn kỳ mặc định: ưu tiên kỳ có đủ dữ liệu mới nhất (ví dụ 12/2026 nếu 01/2027 chỉ có vài phiếu nháp demo)
  const activePeriodKey = useMemo(() => {
    if (periodFilter !== "LATEST") return periodFilter;
    if (availablePeriods.length === 0) return "";
    // Đếm số hồ sơ từng kỳ để chọn kỳ tổng hợp đầy đủ gần nhất (>= 30 hồ sơ), fallback kỳ mới nhất
    const counts = new Map<string, number>();
    for (const r of records) {
      const k = periodKey(r);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    const fullLatest = availablePeriods.find((p) => (counts.get(p.key) || 0) >= 30);
    return fullLatest ? fullLatest.key : availablePeriods[0].key;
  }, [periodFilter, availablePeriods, records]);

  const activePeriodObj = useMemo(
    () => availablePeriods.find((p) => p.key === activePeriodKey) || null,
    [availablePeriods, activePeriodKey]
  );

  // Tập hồ sơ đã khử trùng (1 phiếu mới nhất / nhân viên) trong Công ty & Kỳ đang chọn
  const periodRecords = useMemo(() => {
    const byEmp: Record<string, EvaluationRecord> = {};
    for (const r of records) {
      if (unitFilter !== "ALL" && r.don_vi !== unitFilter) continue;
      if (activePeriodKey && periodKey(r) !== activePeriodKey) continue;
      const cur = byEmp[r.ma_nv];
      if (!cur || comparePeriodAsc(cur, r) < 0) {
        byEmp[r.ma_nv] = r;
      }
    }
    return Object.values(byEmp);
  }, [records, unitFilter, activePeriodKey]);

  const scopedHeadcount = useMemo(() => {
    if (unitFilter === "ALL") return employees.length;
    return employees.filter((e) => e.don_vi === unitFilter).length;
  }, [employees, unitFilter]);

  // 5 KPI Điều hành
  const kpis = useMemo(() => {
    const total = periodRecords.length;
    const aiA = periodRecords.filter((r) => r.xep_loai_ai === "A").length;
    const tradA = periodRecords.filter((r) => r.xep_loai_truyen_thong === "A").length;
    const needSupport = periodRecords.filter(
      (r) => Boolean(r.canh_bao_phong_do) || r.xep_loai_ai === "C" || r.xep_loai_ai === "D"
    ).length;
    const approved = periodRecords.filter(
      (r) => r.trang_thai_duyet === "Đã xác nhận" || r.trang_thai_duyet === "Đã đưa vào tổng hợp"
    ).length;
    const pendingAll = records.filter(
      (r) =>
        (unitFilter === "ALL" || r.don_vi === unitFilter) &&
        (r.trang_thai_duyet === "Chờ kiểm tra" || r.trang_thai_duyet === "Chờ quản lý đánh giá")
    ).length;
    const avgKpi = total
      ? periodRecords.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) / total
      : 0;
    const avgLate = total
      ? periodRecords.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / total
      : 0;
    const adjusted = periodRecords.filter(
      (r) => r.xep_loai_truyen_thong && r.xep_loai_ai && r.xep_loai_truyen_thong !== r.xep_loai_ai
    ).length;

    return {
      total,
      coveragePct: scopedHeadcount ? Math.min(100, Math.round((total / scopedHeadcount) * 100)) : 0,
      aiA,
      aiAPct: total ? ((aiA / total) * 100).toFixed(1) : "0.0",
      tradA,
      needSupport,
      needSupportPct: total ? ((needSupport / total) * 100).toFixed(1) : "0.0",
      approved,
      approvedPct: total ? Math.round((approved / total) * 100) : 0,
      pendingAll,
      avgKpi: avgKpi.toFixed(1),
      avgLate: avgLate.toFixed(1),
      adjusted,
    };
  }, [periodRecords, records, scopedHeadcount, unitFilter]);

  // Biểu đồ 1: Xu hướng 12 kỳ gần nhất theo (nam, thang)
  const trendData = useMemo(() => {
    const groups = new Map<string, { label: string; sortKey: string; list: EvaluationRecord[] }>();
    for (const r of records) {
      if (unitFilter !== "ALL" && r.don_vi !== unitFilter) continue;
      const k = periodKey(r);
      const entry = groups.get(k) || {
        label: `T${r.thang}/${String(r.nam || 2026).slice(-2)}`,
        sortKey: k,
        list: [],
      };
      entry.list.push(r);
      groups.set(k, entry);
    }
    return Array.from(groups.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .slice(-12)
      .map((g) => {
        const n = g.list.length || 1;
        return {
          ky: g.label,
          cbql: +(g.list.reduce((s, r) => s + Number(r.diem_cbql || 0), 0) / n).toFixed(1),
          kpi: +(g.list.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) / n).toFixed(1),
          treHan: +(g.list.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / n).toFixed(1),
        };
      });
  }, [records, unitFilter]);

  // Biểu đồ 2: So sánh phân bố hạng A/B/C/D (Truyền thống vs AI)
  const gradeDistData = useMemo(() => {
    return (["A", "B", "C", "D"] as const).map((g) => ({
      hang: `Loại ${g}`,
      "Truyền thống": periodRecords.filter((r) => r.xep_loai_truyen_thong === g).length,
      "HR-Insight AI": periodRecords.filter((r) => r.xep_loai_ai === g).length,
    }));
  }, [periodRecords]);

  // Bảng phòng ban
  const deptRows = useMemo(() => {
    const map: Record<string, EvaluationRecord[]> = {};
    for (const r of periodRecords) {
      const key = `${r.phong_ban || "Khác"}`;
      if (!map[key]) map[key] = [];
      map[key].push(r);
    }
    return Object.entries(map)
      .map(([dept, list]) => {
        const n = list.length || 1;
        const avgKpi = +(list.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) / n).toFixed(1);
        const avgLate = +(list.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / n).toFixed(1);
        const countA = list.filter((r) => r.xep_loai_ai === "A").length;
        const countRisk = list.filter((r) => r.xep_loai_ai === "C" || r.xep_loai_ai === "D").length;
        return { dept, count: list.length, avgKpi, avgLate, countA, countRisk };
      })
      .sort((a, b) => b.countRisk - a.countRisk || b.avgLate - a.avgLate);
  }, [periodRecords]);

  // Danh sách ưu tiên hỗ trợ sớm (Top 6)
  const priorityEmployees = useMemo(() => {
    return [...periodRecords]
      .filter((r) => Boolean(r.canh_bao_phong_do) || r.xep_loai_ai === "D" || r.xep_loai_ai === "C")
      .sort((a, b) => {
        const rank = (g: string) => (g === "D" ? 0 : g === "C" ? 1 : 2);
        return rank(a.xep_loai_ai) - rank(b.xep_loai_ai) || Number(b.ty_le_tre_han) - Number(a.ty_le_tre_han);
      })
      .slice(0, 6);
  }, [periodRecords]);

  const modelMetrics = meta?.metadata?.test_metrics;

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <LoadingSkeleton key={i} rows={2} />
          ))}
        </div>
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (error) {
    return <ErrorRetry message={error} onRetry={loadDashboard} />;
  }

  return (
    <div className="space-y-6">
      {/* Header + Bộ lọc phạm vi + 1 Nút Primary duy nhất */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Tổng quan Điều hành Nhân sự
            </h1>
            {cycle && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium border ${
                  cycle.is_open
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : "bg-rose-50 text-rose-700 border-rose-200"
                }`}
              >
                {cycle.is_open ? <CalendarClock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                Kỳ T{cycle.thang}/{cycle.nam}: {cycle.is_open ? "Đang mở" : "Đã khóa"}
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">
            Bức tranh hiệu suất toàn doanh nghiệp, đối chiếu xếp loại AI và các nhóm nhân sự cần hỗ trợ sớm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
              className="text-xs font-semibold text-slate-700 bg-transparent border-none focus:ring-0 pr-1 cursor-pointer"
            >
              <option value="ALL">Tất cả công ty ({employees.length} NV)</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <select
            value={activePeriodKey}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            {availablePeriods.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              onNavigate("summary", {
                donVi: unitFilter === "ALL" ? "Tất cả" : unitFilter,
                thang: activePeriodObj ? String(activePeriodObj.thang) : "12",
              })
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" />
            Tổng hợp & What-If
          </button>
        </div>
      </div>

      {/* 5 Thẻ KPI Điều hành (bấm trực tiếp để đi tới danh sách lọc tương ứng) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 tabular-nums">
        <button
          type="button"
          onClick={() =>
            onNavigate("summary", {
              donVi: unitFilter === "ALL" ? "Tất cả" : unitFilter,
              thang: activePeriodObj ? String(activePeriodObj.thang) : "12",
            })
          }
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Hồ sơ đánh giá</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {kpis.total}
            <span className="text-sm font-medium text-slate-400"> / {scopedHeadcount}</span>
          </div>
          <div className="text-xs text-slate-500">
            Phủ <strong className="text-slate-700">{kpis.coveragePct}%</strong> · KPI TB{" "}
            <strong className="text-slate-700">{kpis.avgKpi}%</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("summary", {
              donVi: unitFilter === "ALL" ? "Tất cả" : unitFilter,
              thang: activePeriodObj ? String(activePeriodObj.thang) : "12",
              gradeAi: "A",
            })
          }
          className="bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 text-left transition cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Đạt Loại A (AI)</span>
            <Award className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{kpis.aiA}</span>
            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              {kpis.aiAPct}%
            </span>
          </div>
          <div className="text-xs text-slate-500">
            Truyền thống: {kpis.tradA} · Điều chỉnh {kpis.adjusted} HS
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onNavigate("summary", {
              donVi: unitFilter === "ALL" ? "Tất cả" : unitFilter,
              thang: activePeriodObj ? String(activePeriodObj.thang) : "12",
              onlyWarn: true,
            })
          }
          className="bg-white border border-slate-200 hover:border-amber-300 rounded-xl p-5 text-left transition cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cần hỗ trợ sớm</span>
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{kpis.needSupport}</span>
            <span className="px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
              {kpis.needSupportPct}%
            </span>
          </div>
          <div className="text-xs text-slate-500">
            Trễ hạn TB toàn phạm vi: <strong className="text-slate-700">{kpis.avgLate}%</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("system_settings")}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Tiến độ duyệt kỳ</span>
            <CheckCircle2 className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{kpis.approvedPct}%</span>
            <span className="text-xs text-slate-500">({kpis.approved}/{kpis.total})</span>
          </div>
          <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 rounded-full" style={{ width: `${kpis.approvedPct}%` }} />
          </div>
          <div className="text-[11px] text-slate-500">
            {kpis.pendingAll > 0 ? `${kpis.pendingAll} phiếu đang chờ duyệt` : "Không có phiếu tồn đọng"}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("overview")}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-5 text-left transition cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cam kết & AI Engine</span>
            <Target className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900">
            {commitSummary?.pending_count ?? 0}
            <span className="text-xs font-medium text-slate-500 ml-1">đang theo dõi</span>
          </div>
          <div className="text-xs text-slate-500 truncate">
            <span className="text-red-600 font-extrabold">HR-Insight</span> ·{" "}
            {modelMetrics ? `${(modelMetrics.accuracy * 100).toFixed(1)}% Acc` : "Live"}
          </div>
        </button>
      </div>

      {/* Hàng Biểu đồ Chính: Xu hướng 12 kỳ (7 cột) + So sánh phân bố hạng Truyền thống vs AI (5 cột) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600" />
                Diễn biến Hiệu suất & Tỷ lệ trễ hạn qua các kỳ
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Theo dõi trung bình Điểm CBQL, hoàn thành KPI và tỷ lệ trễ hạn theo trục thời gian
              </p>
            </div>
          </div>

          {trendData.length === 0 ? (
            <EmptyState
              title="Chưa có dữ liệu chuỗi kỳ"
              description="Hãy chọn phạm vi công ty khác hoặc nhập dữ liệu đánh giá để xem biểu đồ xu hướng."
            />
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="ky" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #E2E8F0",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                    formatter={(val: any, name: any) => [`${val}%`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Line type="monotone" dataKey="kpi" name="Hoàn thành KPI" stroke="#10B981" strokeWidth={2.2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="cbql" name="Điểm CBQL" stroke="#2563EB" strokeWidth={2.2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="treHan" name="Tỷ lệ trễ hạn" stroke="#F43F5E" strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              Đối chiếu Xếp loại: Truyền thống vs AI
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Phân bố số lượng nhân sự hạng A / B / C / D trong {activePeriodObj?.label || "kỳ hiện tại"}
            </p>
          </div>

          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={gradeDistData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="hang" tick={{ fontSize: 11.5, fill: "#475569" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                  formatter={(val: any, name: any) => [`${val} nhân sự`, name]}
                />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="Truyền thống" fill="#CBD5E1" radius={[4, 4, 0, 0]} barSize={22} />
                <Bar dataKey="HR-Insight AI" fill="#2563EB" radius={[4, 4, 0, 0]} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Hàng dưới: Hiệu suất Phòng ban (6 cột) + Ưu tiên hỗ trợ sớm & Lối tắt (6 cột) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Tổng hợp Hiệu suất theo Phòng ban
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sắp xếp ưu tiên các phòng ban có tỷ lệ cần hỗ trợ cao để HR chủ động phối hợp đào tạo
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">{deptRows.length} phòng ban</span>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider border-b border-slate-200 sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">Phòng ban</th>
                  <th className="px-3 py-2.5 text-right">Quân số</th>
                  <th className="px-3 py-2.5 text-right">KPI TB</th>
                  <th className="px-3 py-2.5 text-right">Trễ hạn TB</th>
                  <th className="px-3 py-2.5 text-right">Loại A</th>
                  <th className="px-3 py-2.5 text-right">Cần hỗ trợ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deptRows.map((d) => (
                  <tr key={d.dept} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-semibold text-slate-900">{d.dept}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{d.count}</td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-800">{d.avgKpi}%</td>
                    <td
                      className={`px-3 py-3 text-right font-semibold ${
                        d.avgLate >= 18 ? "text-rose-600" : "text-slate-700"
                      }`}
                    >
                      {d.avgLate}%
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-emerald-700">{d.countA}</td>
                    <td className="px-3 py-3 text-right">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md font-semibold border ${
                          d.countRisk >= 3
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : d.countRisk > 0
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {d.countRisk}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Nhân sự ưu tiên hỗ trợ sớm
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hồ sơ có tín hiệu trễ hạn cao hoặc xếp loại C/D trong kỳ
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onNavigate("summary", {
                    donVi: unitFilter === "ALL" ? "Tất cả" : unitFilter,
                    thang: activePeriodObj ? String(activePeriodObj.thang) : "12",
                    onlyWarn: true,
                  })
                }
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                Xem tất cả <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {priorityEmployees.length === 0 ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-800">
                Toàn bộ nhân sự trong phạm vi đang chọn đều giữ phong độ ổn định.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 tabular-nums">
                {priorityEmployees.map((r) => (
                  <div key={r.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {r.ho_ten}{" "}
                        <span className="font-mono font-normal text-slate-400">({r.ma_nv})</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {r.phong_ban} · KPI {r.ty_le_hoan_thanh_kpi}% · Trễ hạn {r.ty_le_tre_han}%
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border shrink-0 ${gradeBadge(
                        r.xep_loai_ai
                      )}`}
                    >
                      Loại {r.xep_loai_ai}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lối tắt tác vụ HR Admin */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("form")}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">Lập phiếu BM.01</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("overview")}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Cpu className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">Mô hình AI & Ablation</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("system_settings")}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">Kỳ đánh giá & Retrain</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
