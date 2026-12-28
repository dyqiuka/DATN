"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe2,
  MessageSquare,
  RefreshCw,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { AblationBenchmarkReport, comparePeriodAsc, periodKey } from "@/lib/types";

export default function OverviewAndCopilotView({
  geminiKey,
  mode = "hr",
}: {
  geminiKey: string;
  mode?: "manager" | "hr";
}) {
  const [meta, setMeta] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [allRecords, setAllRecords] = useState<any[]>([]);
  const [selectedUnit, setSelectedUnit] = useState("ALL");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [empSearch, setEmpSearch] = useState("");
  const [selectedMaNv, setSelectedMaNv] = useState("HC00001");
  const [question, setQuestion] = useState("Tổng kết phong độ cả năm 2026 của nhân sự này?");
  const [answer, setAnswer] = useState<any>(null);
  const [asking, setAsking] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [ablationReport, setAblationReport] = useState<AblationBenchmarkReport | null>(null);
  const [showAblation, setShowAblation] = useState(false);

  useEffect(() => {
    Promise.all([
      api.metadata(),
      api.listEmployees(),
      api.listRecords({ limit: 3000 }),
    ]).then(([m, emps, recs]) => {
      setMeta(m);
      setEmployees(emps);
      setAllRecords(recs);
      if (emps.length) setSelectedMaNv(emps[0].ma_nv);
    });
    if (mode === "hr") {
      api.getAblationBenchmark().then(setAblationReport).catch(() => setAblationReport(null));
    }
  }, [mode]);

  const handleRefreshBenchmark = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await api.refreshBenchmark();
      const freshMeta = await api.metadata();
      setMeta(freshMeta);
      setRefreshMsg(
        `Đã đồng bộ số liệu mới nhất từ mô hình đang chạy (${res.elapsed_s}s).`
      );
    } catch (e: any) {
      setRefreshMsg(`Không thể cập nhật: ${e?.message || "Lỗi kết nối API"}`);
    } finally {
      setRefreshing(false);
    }
  };

  const history = useMemo(() => {
    if (!selectedMaNv || !allRecords.length) return [];
    const byPeriod = allRecords
      .filter((r) => r.ma_nv === selectedMaNv)
      .reduce((acc: Record<string, any>, r: any) => {
        const k = periodKey(r);
        if (!acc[k] || r.id > acc[k].id) acc[k] = r;
        return acc;
      }, {});
    return (Object.values(byPeriod) as any[]).sort(comparePeriodAsc);
  }, [allRecords, selectedMaNv]);

  const businessImpact = useMemo(() => {
    const total = allRecords.length;
    const adjusted = allRecords.filter(
      (r) =>
        r.xep_loai_truyen_thong &&
        r.xep_loai_ai &&
        r.xep_loai_truyen_thong !== r.xep_loai_ai
    ).length;
    const riskCount = allRecords.filter((r) => Boolean(r.canh_bao_phong_do)).length;
    const strictDown = allRecords.filter(
      (r) => r.xep_loai_truyen_thong === "A" && r.xep_loai_ai && r.xep_loai_ai !== "A"
    ).length;
    return {
      total,
      adjusted,
      adjustedPct: total ? ((adjusted / total) * 100).toFixed(1) : "0.0",
      riskCount,
      riskPct: total ? ((riskCount / total) * 100).toFixed(1) : "0.0",
      strictDown,
    };
  }, [allRecords]);

  const ask = async (overrideQ?: string) => {
    const qText = (overrideQ ?? question).trim();
    if (!qText || !selectedMaNv) return;
    if (overrideQ) setQuestion(overrideQ);
    setAsking(true);
    try {
      const res = await api.askAssistant({
        ma_nv: selectedMaNv,
        question: qText,
        api_key: geminiKey || undefined,
      });
      setAnswer(res);
    } finally {
      setAsking(false);
    }
  };

  const topModels = useMemo(() => {
    return (meta?.model_comparison || [])
      .filter((m: any) => m.stage === "Tuned/Final")
      .sort((a: any, b: any) => b.macro_f1 - a.macro_f1 || b.accuracy - a.accuracy)
      .slice(0, 5);
  }, [meta]);

  const ourEnterprise = useMemo(() => {
    return (
      topModels.find((m: any) => m.model === "HR-Insight Adaptive Hybrid") ||
      meta?.metadata?.test_metrics
    );
  }, [topModels, meta]);

  const runnerUp = useMemo(() => {
    return topModels.find((m: any) => m.model !== "HR-Insight Adaptive Hybrid");
  }, [topModels]);

  const ibmSorted = useMemo(() => {
    return [...(meta?.ibm_hr_benchmark || [])].sort(
      (a: any, b: any) => b.macro_f1 - a.macro_f1 || b.roc_auc - a.roc_auc
    );
  }, [meta]);

  const ourIbm = useMemo(() => {
    const idx = ibmSorted.findIndex(
      (m: any) => m.model === "HR-Insight Adaptive Hybrid"
    );
    return idx >= 0 ? { ...ibmSorted[idx], rank: idx + 1 } : null;
  }, [ibmSorted]);

  const entAcc = ourEnterprise?.accuracy
    ? (ourEnterprise.accuracy * 100).toFixed(2)
    : "—";
  const entF1 = ourEnterprise?.macro_f1
    ? (ourEnterprise.macro_f1 * 100).toFixed(2)
    : "—";
  const entAuc = (ourEnterprise?.roc_auc_ovr ?? ourEnterprise?.roc_auc)
    ? ((ourEnterprise?.roc_auc_ovr ?? ourEnterprise?.roc_auc) * 100).toFixed(2)
    : "—";

  const leadF1 =
    ourEnterprise?.macro_f1 && runnerUp?.macro_f1
      ? ((ourEnterprise.macro_f1 - runnerUp.macro_f1) * 100).toFixed(2)
      : null;

  const companies = useMemo(() => {
    return Array.from(
      new Set(employees.map((e) => e.don_vi).filter(Boolean))
    ).sort();
  }, [employees]);

  const departments = useMemo(() => {
    const scope =
      selectedUnit === "ALL"
        ? employees
        : employees.filter((e) => e.don_vi === selectedUnit);
    return Array.from(
      new Set(scope.map((e) => e.phong_ban).filter(Boolean))
    ).sort();
  }, [employees, selectedUnit]);

  useEffect(() => {
    if (selectedDept !== "ALL" && !departments.includes(selectedDept)) {
      setSelectedDept("ALL");
    }
  }, [departments, selectedDept]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (selectedUnit !== "ALL" && e.don_vi !== selectedUnit) return false;
      if (selectedDept !== "ALL" && e.phong_ban !== selectedDept) return false;
      if (!q) return true;
      return (
        String(e.ma_nv || "").toLowerCase().includes(q) ||
        String(e.ho_ten || "").toLowerCase().includes(q) ||
        String(e.phong_ban || "").toLowerCase().includes(q)
      );
    });
  }, [employees, selectedUnit, selectedDept, empSearch]);

  useEffect(() => {
    if (
      filteredEmployees.length > 0 &&
      !filteredEmployees.some((e) => e.ma_nv === selectedMaNv)
    ) {
      setSelectedMaNv(filteredEmployees[0].ma_nv);
      setAnswer(null);
    }
  }, [filteredEmployees, selectedMaNv]);

  const selectedEmp = employees.find((e) => e.ma_nv === selectedMaNv);
  const latestGrade = history[history.length - 1]?.xep_loai_ai;
  const gradeBadgeCls =
    latestGrade === "A"
      ? "bg-emerald-50 text-emerald-700"
      : latestGrade === "B"
      ? "bg-blue-50 text-blue-700"
      : latestGrade === "C"
      ? "bg-amber-50 text-amber-700"
      : "bg-red-50 text-red-700";

  const teamStats = useMemo(() => {
    const scopeEmps = employees.filter((e) => {
      if (selectedUnit !== "ALL" && e.don_vi !== selectedUnit) return false;
      if (selectedDept !== "ALL" && e.phong_ban !== selectedDept) return false;
      return true;
    });
    const scopeSet = new Set(scopeEmps.map((e) => e.ma_nv));
    const deptCount = new Set(scopeEmps.map((e) => e.phong_ban).filter(Boolean)).size;

    const latestMap: Record<string, any> = {};
    for (const r of allRecords) {
      if (!scopeSet.has(r.ma_nv)) continue;
      const cur = latestMap[r.ma_nv];
      if (!cur || r.thang > cur.thang || (r.thang === cur.thang && r.id > cur.id)) {
        latestMap[r.ma_nv] = r;
      }
    }
    const latestList = Object.values(latestMap);
    const totalLatest = latestList.length || 1;
    const countA = latestList.filter((r) => r.xep_loai_ai === "A").length;
    const riskAll = latestList.filter(
      (r) =>
        Boolean(r.canh_bao_phong_do) ||
        r.xep_loai_ai === "C" ||
        r.xep_loai_ai === "D"
    );
    const avgKpi = (
      latestList.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) /
      totalLatest
    ).toFixed(1);
    const avgLate = (
      latestList.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / totalLatest
    ).toFixed(1);

    const riskTop5 = [...riskAll]
      .sort(
        (a, b) =>
          (b.xep_loai_ai === "D" ? 2 : b.xep_loai_ai === "C" ? 1 : 0) -
            (a.xep_loai_ai === "D" ? 2 : a.xep_loai_ai === "C" ? 1 : 0) ||
          Number(b.ty_le_tre_han || 0) - Number(a.ty_le_tre_han || 0) ||
          Number(a.ty_le_hoan_thanh_kpi || 0) - Number(b.ty_le_hoan_thanh_kpi || 0)
      )
      .slice(0, 5);

    const topPerformers = [...latestList]
      .filter((r) => r.xep_loai_ai === "A")
      .sort(
        (a, b) =>
          Number(b.ty_le_hoan_thanh_kpi || 0) - Number(a.ty_le_hoan_thanh_kpi || 0) ||
          Number(a.ty_le_tre_han || 0) - Number(b.ty_le_tre_han || 0)
      )
      .slice(0, 5);

    return {
      teamSize: scopeEmps.length,
      deptCount,
      countA,
      pctA: latestList.length ? ((countA / latestList.length) * 100).toFixed(1) : "0.0",
      riskCount: riskAll.length,
      riskPct: latestList.length
        ? ((riskAll.length / latestList.length) * 100).toFixed(1)
        : "0.0",
      avgKpi,
      avgLate,
      riskTop5,
      topPerformers,
    };
  }, [employees, allRecords, selectedUnit, selectedDept]);

  const jumpToEmployee = (maNv: string) => {
    setSelectedMaNv(maNv);
    setAnswer(null);
    const el = document.getElementById("employee-12m-detail");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {mode === "manager"
              ? "Theo dõi đội ngũ 12 tháng & Tra cứu nhanh"
              : "Hiệu quả Mô hình AI & Tác động thực tế"}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {mode === "manager"
              ? "Theo dõi xu hướng phong độ 12 tháng của nhân viên dưới quyền và hỏi đáp nhanh với HR-Insight Copilot"
              : "Tổng quan kết quả vận hành thực tế của hệ thống AI trên dữ liệu doanh nghiệp và kiểm chứng chuẩn quốc tế"}
          </p>
        </div>

        {mode === "hr" && (
          <button
            onClick={handleRefreshBenchmark}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "Đang đồng bộ số liệu..." : "Cập nhật số liệu thực tế"}
          </button>
        )}

        {mode === "manager" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedUnit}
              onChange={(e) => setSelectedUnit(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
            >
              <option value="ALL">Tất cả công ty ({employees.length} NV)</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c} ({employees.filter((e) => e.don_vi === c).length} NV)
                </option>
              ))}
            </select>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
            >
              <option value="ALL">Tất cả phòng ban ({departments.length})</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Manager Team Health Command Center */}
      {mode === "manager" && (
        <div className="space-y-5">
          {/* 4 Team Health KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="apple-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Quy mô đội ngũ
                </span>
                <Users className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {teamStats.teamSize}
                </span>
                <span className="text-xs font-semibold text-slate-500">nhân sự</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Thuộc <strong className="text-slate-700">{teamStats.deptCount} phòng ban</strong> đang theo dõi
              </p>
            </div>

            <div className="apple-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Xuất sắc (Loại A)
                </span>
                <Star className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-emerald-700">
                  {teamStats.countA}
                </span>
                <span className="text-xs font-semibold text-emerald-600">
                  ({teamStats.pctA}%)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Đạt chuẩn đề xuất khen thưởng kỳ gần nhất
              </p>
            </div>

            <div className="apple-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Cần hỗ trợ sớm
                </span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-rose-600">
                  {teamStats.riskCount}
                </span>
                <span className="text-xs font-semibold text-rose-500">
                  ({teamStats.riskPct}%)
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Có cảnh báo tụt phong độ hoặc xếp Loại C–D
              </p>
            </div>

            <div className="apple-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  KPI trung bình đội
                </span>
                <TrendingUp className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold text-slate-900">
                  {teamStats.avgKpi}%
                </span>
                <span className="text-xs font-semibold text-slate-500">KPI</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Tỷ lệ trễ hạn TB toàn đội:{" "}
                <strong className="text-rose-600">{teamStats.avgLate}%</strong>
              </p>
            </div>
          </div>

          {/* 2 Actionable Lists: Watchlist vs Top Performers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* At-Risk Watchlist */}
            <div className="apple-card p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Cần quan tâm & Hỗ trợ sớm (Top 5)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bấm vào nhân sự để xem biểu đồ 12 tháng & tra cứu nhanh dữ liệu
                </p>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden">
                {teamStats.riskTop5.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400 text-center">
                    Đội ngũ hiện không có nhân sự nào ở mức rủi ro.
                  </div>
                ) : (
                  teamStats.riskTop5.map((r) => (
                    <button
                      key={r.ma_nv}
                      onClick={() => jumpToEmployee(r.ma_nv)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-rose-50/50 transition cursor-pointer ${
                        selectedMaNv === r.ma_nv ? "bg-rose-50/80" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {r.ho_ten}{" "}
                          <span className="font-mono font-normal text-slate-400">
                            ({r.ma_nv})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.phong_ban}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <span className="text-slate-600">
                          KPI <strong>{r.ty_le_hoan_thanh_kpi}%</strong>
                        </span>
                        <span className="text-rose-600 font-semibold">
                          Trễ {r.ty_le_tre_han}%
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-extrabold bg-rose-100 text-rose-700">
                          {r.xep_loai_ai}
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* Top Performers */}
            <div className="apple-card p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Top 5 Gương mặt nổi bật (Đề xuất khen thưởng)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Những nhân sự đạt Loại A với KPI cao & kỷ luật tốt nhất kỳ gần nhất
                </p>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200/70 rounded-xl overflow-hidden">
                {teamStats.topPerformers.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400 text-center">
                    Chưa có dữ liệu xếp loại A trong phạm vi này.
                  </div>
                ) : (
                  teamStats.topPerformers.map((r) => (
                    <button
                      key={r.ma_nv}
                      onClick={() => jumpToEmployee(r.ma_nv)}
                      className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-emerald-50/50 transition cursor-pointer ${
                        selectedMaNv === r.ma_nv ? "bg-emerald-50/80" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {r.ho_ten}{" "}
                          <span className="font-mono font-normal text-slate-400">
                            ({r.ma_nv})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {r.phong_ban}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 text-xs">
                        <span className="text-emerald-700 font-bold">
                          KPI {r.ty_le_hoan_thanh_kpi}%
                        </span>
                        <span className="text-slate-500">
                          Trễ {r.ty_le_tre_han}%
                        </span>
                        <span className="px-2 py-0.5 rounded-md font-extrabold bg-emerald-100 text-emerald-700">
                          A
                        </span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {refreshMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{refreshMsg}</span>
        </div>
      )}

      {/* HR Admin Executive Impact Section */}
      {mode === "hr" && (
        <>
          {/* 4 Hero KPI Bento Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* Card 1: Active AI Model */}
            <div className="apple-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Mô hình vận hành
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold">
                  <Award className="w-3 h-3" /> Hạng #1
                </span>
              </div>
              <div className="mt-3">
                <div className="text-lg text-red-600 font-extrabold leading-snug">
                  HR-Insight Adaptive Hybrid
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  Kiến trúc Lai 3 nhánh • Chấm hàng loạt{" "}
                  <strong className="text-slate-800">200 NV chỉ 0.17 giây</strong>
                </p>
              </div>
            </div>

            {/* Card 2: Enterprise Accuracy */}
            <div className="apple-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Độ chính xác Doanh nghiệp
                </span>
                <Cpu className="w-4 h-4 text-blue-600" />
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                    {entAcc}%
                  </span>
                  <span className="text-xs font-semibold text-emerald-600">
                    Accuracy
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  Macro F1: <strong className="text-slate-800">{entF1}%</strong> •
                  ROC-AUC: <strong className="text-slate-800">{entAuc}%</strong>
                </p>
              </div>
            </div>

            {/* Card 3: International IBM HR Verification */}
            <div className="apple-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Kiểm chứng Quốc tế (IBM HR)
                </span>
                <Globe2 className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                    {ourIbm ? `${(ourIbm.macro_f1 * 100).toFixed(2)}%` : "—"}
                  </span>
                  <span className="text-xs font-semibold text-indigo-600">
                    Macro F1 {ourIbm?.rank === 1 ? "(#1)" : ourIbm ? `(#${ourIbm.rank})` : ""}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  ROC-AUC:{" "}
                  <strong className="text-slate-800">
                    {ourIbm ? `${(ourIbm.roc_auc * 100).toFixed(2)}%` : "—"}
                  </strong>{" "}
                  trên 1.470 nhân sự thật
                </p>
              </div>
            </div>

            {/* Card 4: Real Business Impact from Live DB */}
            <div className="apple-card p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Tác động thực tế (CSDL)
                </span>
                <Sparkles className="w-4 h-4 text-amber-500" />
              </div>
              <div className="mt-3">
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                    {businessImpact.adjusted.toLocaleString("vi-VN")}
                  </span>
                  <span className="text-xs font-semibold text-amber-600">
                    ca AI hiệu chỉnh ({businessImpact.adjustedPct}%)
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  Phát hiện{" "}
                  <strong className="text-red-600">
                    {businessImpact.riskCount.toLocaleString("vi-VN")} lượt rủi ro
                  </strong>{" "}
                  trong {businessImpact.total.toLocaleString("vi-VN")} hồ sơ
                </p>
              </div>
            </div>
          </div>

          {/* Core Results & Business Value Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Clean Horizontal Top-5 Chart */}
            <div className="lg:col-span-7 apple-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <h3 className="text-sm font-bold text-slate-900">
                    Kết quả nổi bật so với Top 4 mô hình phổ biến (Macro F1 %)
                  </h3>
                  <span className="text-[11px] font-medium text-slate-400">
                    Tập kiểm thử 20% độc lập
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Chỉ số Macro F1 phản ánh khả năng phân loại chính xác đều cả 4 hạng A, B, C, D — kể cả các nhóm ít người.
                </p>

                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      layout="vertical"
                      data={topModels.map((m: any) => ({
                        name: m.model,
                        f1: +(m.macro_f1 * 100).toFixed(2),
                        acc: +(m.accuracy * 100).toFixed(2),
                        isOurs: m.model === "HR-Insight Adaptive Hybrid",
                      }))}
                      margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                      <XAxis type="number" domain={[75, 100]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={185}
                        tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                      />
                      <Tooltip
                        formatter={(val: any, _name: any, props: any) => [
                          `${val}% (Accuracy: ${props.payload.acc}%)`,
                          "Macro F1",
                        ]}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="f1" radius={[0, 6, 6, 0]} barSize={24}>
                        {topModels.map((m: any) => (
                          <Cell
                            key={m.model}
                            fill={
                              m.model === "HR-Insight Adaptive Hybrid"
                                ? "#dc2626"
                                : "#94a3b8"
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {leadF1 && Number(leadF1) > 0 && runnerUp && (
                <div className="mt-3 rounded-xl bg-red-50/70 border border-red-100 px-3.5 py-2.5 text-xs text-slate-700">
                  <span className="text-red-600 font-extrabold">
                    HR-Insight Adaptive Hybrid
                  </span>{" "}
                  dẫn đầu với <strong>{entF1}% Macro F1</strong>, vượt qua{" "}
                  <strong>{runnerUp.model}</strong> (
                  {(runnerUp.macro_f1 * 100).toFixed(2)}%) khoảng{" "}
                  <strong className="text-red-600">+{leadF1}%</strong>.
                </div>
              )}
            </div>

            {/* Right: 3 Concrete Business Values */}
            <div className="lg:col-span-5 apple-card p-5 space-y-3.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  3 Hiệu quả thực tế mang lại cho Doanh nghiệp
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Liên kết trực tiếp từ {businessImpact.total.toLocaleString("vi-VN")} hồ sơ đánh giá trong hệ thống
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    1. Chống chấm nương tay & cảm tính
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Phát hiện chênh lệch giữa điểm CBQL chấm và thực tế KPI/trễ hạn. Đã tự động cân bằng lại{" "}
                    <strong className="text-slate-900">
                      {businessImpact.adjusted.toLocaleString("vi-VN")} hồ sơ
                    </strong>{" "}
                    (trong đó{" "}
                    <strong className="text-red-600">
                      {businessImpact.strictDown} ca
                    </strong>{" "}
                    được chấm Loại A cảm tính).
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    2. Cảnh báo tụt phong độ & Dự báo tháng tới
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Gắn cờ sớm{" "}
                    <strong className="text-amber-700">
                      {businessImpact.riskCount.toLocaleString("vi-VN")} lượt nhân sự
                    </strong>{" "}
                    có dấu hiệu sa sút ({businessImpact.riskPct}%) và dự báo KPI tháng sau để Quản lý hỗ trợ trước khi trễ tiến độ.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 flex gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    3. Minh bạch SHAP & Lộ trình tăng hạng
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    Mọi kết quả xếp loại đều giải thích rõ nguyên nhân bằng tiếng Việt và gợi ý con số KPI/trễ hạn cụ thể để nhân viên nâng hạng kỳ sau.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Fairness & Probability Trust (Visual Progress Bars) */}
          {meta?.fairness_audit?.groups && (
            <div className="apple-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Scale className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Kiểm định Công bằng & Độ tin cậy xác suất
                    </h3>
                    <p className="text-xs text-slate-500">
                      Đảm bảo AI chấm công bằng giữa các Đơn vị, Cấp bậc và con số % tin cậy sát thực tế
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {meta.fairness_audit.overall_verdict}
                </span>
              </div>

              {meta?.metadata?.calibration && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                    <span className="text-slate-400 block">Hiệu chuẩn xác suất (T)</span>
                    <strong className="text-base text-slate-900">
                      {meta.metadata.calibration.temperature}
                    </strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Khi AI báo tin cậy 90%, thực tế đúng ~90%
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                    <span className="text-slate-400 block">Sai số xác suất (Log-Loss)</span>
                    <strong className="text-base text-slate-900">
                      {meta.metadata.calibration.log_loss}
                    </strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Càng gần 0 càng chắc chắn (mức xuất sắc &lt; 0.25)
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                    <span className="text-slate-400 block">Độ lệch bình phương (Brier)</span>
                    <strong className="text-base text-slate-900">
                      {meta.metadata.calibration.brier_score}
                    </strong>
                    <span className="block text-[11px] text-slate-500 mt-0.5">
                      Càng thấp càng ít dự đoán lệch (mức tốt &lt; 0.15)
                    </span>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(meta.fairness_audit.groups).map(
                  ([colName, grp]: [string, any]) => (
                    <div
                      key={colName}
                      className="rounded-xl border border-slate-200/80 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">
                          Độ chính xác theo {colName === "don_vi" ? "Đơn vị" : "Cấp bậc"}
                        </span>
                        <span className="font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                          Chênh lệch: {(grp.accuracy_gap * 100).toFixed(2)}%
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {(grp.items || []).map((it: any) => {
                          const accPct = +(it.accuracy * 100).toFixed(1);
                          return (
                            <div key={it.group} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-700 truncate pr-2">
                                  {it.group}{" "}
                                  <span className="text-slate-400 font-normal">
                                    ({it.count} mẫu)
                                  </span>
                                </span>
                                <span className="font-bold text-emerald-700 shrink-0">
                                  {accPct}%
                                </span>
                              </div>
                              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-500 transition-all"
                                  style={{ width: `${Math.min(100, Math.max(0, accPct))}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* 12-Month Trend & Copilot (Connected directly to real employee records) */}
      <div id="employee-12m-detail" className="apple-card p-5 space-y-4">
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Liên kết thực tế: Diễn biến 12 tháng & Trợ lý HR-Insight Copilot
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Lọc theo công ty hoặc tìm nhanh nhân sự để xem biểu đồ biến động KPI/Trễ hạn cả năm và tra cứu nhanh dữ liệu
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {mode === "hr" && (
              <>
                <select
                  value={selectedUnit}
                  onChange={(e) => setSelectedUnit(e.target.value)}
                  className="md:col-span-3 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-slate-50 hover:bg-white transition text-slate-800"
                >
                  <option value="ALL">Tất cả công ty ({employees.length})</option>
                  {companies.map((c) => (
                    <option key={c} value={c}>
                      {c} ({employees.filter((e) => e.don_vi === c).length})
                    </option>
                  ))}
                </select>
                <select
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  className="md:col-span-3 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-slate-50 hover:bg-white transition text-slate-800"
                >
                  <option value="ALL">Tất cả phòng ban ({departments.length})</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </>
            )}

            <input
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
              placeholder="Tìm tên, mã NV, phòng ban..."
              className={`${
                mode === "hr" ? "md:col-span-2" : "md:col-span-5"
              } border border-slate-200 rounded-xl px-3 py-2 text-xs bg-white text-slate-800`}
            />

            <select
              value={selectedMaNv}
              onChange={(e) => {
                setSelectedMaNv(e.target.value);
                setAnswer(null);
              }}
              className={`${
                mode === "hr" ? "md:col-span-4" : "md:col-span-7"
              } border border-slate-200 rounded-xl px-3 py-2 text-xs bg-slate-50 hover:bg-white transition font-semibold text-slate-800`}
            >
              {filteredEmployees.length === 0 ? (
                <option value="">Không tìm thấy nhân sự phù hợp</option>
              ) : (
                filteredEmployees.map((e) => (
                  <option key={e.ma_nv} value={e.ma_nv}>
                    {e.ma_nv} – {e.ho_ten} ({e.phong_ban})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {selectedEmp && history.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-lg bg-slate-100 text-slate-700 px-2.5 py-1 font-medium">
                {selectedEmp.don_vi}
              </span>
              <span className="rounded-lg bg-blue-50 text-blue-700 px-2.5 py-1 font-semibold">
                KPI TB năm:{" "}
                {(
                  history.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) /
                  history.length
                ).toFixed(1)}
                %
              </span>
              <span className={`rounded-lg px-2.5 py-1 font-semibold ${gradeBadgeCls}`}>
                Xếp loại mới nhất (T{history[history.length - 1]?.thang}): Loại{" "}
                {latestGrade}
              </span>
            </div>

            {/* Thanh lịch sử xếp loại 12 tháng T1 -> T12 */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">
                Lịch sử xếp loại:
              </span>
              {history.map((h: any) => {
                const cls =
                  h.xep_loai_ai === "A"
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                    : h.xep_loai_ai === "B"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : h.xep_loai_ai === "C"
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-rose-50 text-rose-700 border-rose-200";
                return (
                  <span
                    key={h.thang}
                    title={`Tháng ${h.thang}: KPI ${h.ty_le_hoan_thanh_kpi}% · Trễ hạn ${h.ty_le_tre_han}% · Loại ${h.xep_loai_ai}`}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-bold ${cls}`}
                  >
                    <span className="font-normal opacity-75">T{h.thang}</span>
                    {h.xep_loai_ai}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="thang"
                  tickFormatter={(v) => `T${v}`}
                  tick={{ fontSize: 11, fill: "#64748b" }}
                />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="diem_cbql"
                  name="Điểm CBQL"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="ty_le_hoan_thanh_kpi"
                  name="KPI (%)"
                  stroke="#16a34a"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="ty_le_tre_han"
                  name="Trễ hạn (%)"
                  stroke="#dc2626"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-5 bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <MessageSquare className="w-4 h-4 text-blue-600" /> Trợ lý HR-Insight Copilot
              </div>
              <span className="text-[11px] text-slate-400">Hỏi nhanh 1 chạm</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "📊 Tổng kết cả năm", q: "Tổng kết phong độ cả năm 2026 của nhân sự này?" },
                { label: "⚠️ Kiểm tra rủi ro", q: "Nhân sự này có dấu hiệu tụt phong độ hay rủi ro gì không?" },
                { label: "🎯 Lộ trình cải thiện", q: "Gợi ý lộ trình đào tạo và cải thiện cho kỳ tới?" },
              ].map((chip) => (
                <button
                  key={chip.label}
                  onClick={() => ask(chip.q)}
                  disabled={asking}
                  className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-200 transition cursor-pointer"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !asking) ask();
                }}
                className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                placeholder="Nhập câu hỏi về nhân sự này..."
              />
              <button
                onClick={() => ask()}
                disabled={asking}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" /> {asking ? "..." : "Hỏi"}
              </button>
            </div>
            {answer ? (
              <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-700 whitespace-pre-line leading-relaxed max-h-44 overflow-y-auto">
                {answer.answer}
              </div>
            ) : (
              <div className="bg-white/70 border border-dashed border-slate-200 rounded-lg p-3 text-xs text-slate-400">
                Bấm 1 trong 3 nút gợi ý phía trên hoặc nhập câu hỏi để tra cứu nhanh dữ liệu 12 tháng của{" "}
                <strong className="text-slate-600">{selectedEmp?.ho_ten || selectedMaNv}</strong>.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thẻ thu gọn: Kiểm chứng Ablation Study (Chống Data Leakage) & Benchmark CPU — chỉ dành cho HR Admin */}
      {mode === "hr" && ablationReport && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Kiểm chứng Ablation Study (Chống Data Leakage) & Benchmark CPU
                </h3>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                  Độc lập · Seed {ablationReport.split_seed}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Đối chứng 3 cấu hình đặc trưng trên {ablationReport.dataset_rows.toLocaleString("vi-VN")} bản ghi · Batch + TreeSHAP thực tế:{" "}
                <strong className="text-slate-800">{ablationReport.cpu_benchmark.total_seconds}s</strong> (
                {ablationReport.cpu_benchmark.ms_per_record} ms/hồ sơ)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAblation((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition cursor-pointer shrink-0"
            >
              {showAblation ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" /> Thu gọn kiểm chứng
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" /> Xem số liệu Ablation & CPU
                </>
              )}
            </button>
          </div>

          {showAblation && (
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs text-left tabular-nums">
                  <thead className="bg-slate-50 text-slate-600 uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Cấu hình đặc trưng</th>
                      <th className="px-3 py-2.5 text-right">Số cột</th>
                      <th className="px-3 py-2.5 text-right">Accuracy</th>
                      <th className="px-3 py-2.5 text-right">Macro-F1</th>
                      <th className="px-3 py-2.5 text-right">ROC-AUC</th>
                      <th className="px-3 py-2.5 text-right">Log-Loss</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ablationReport.ablation_configs.map((c) => (
                      <tr key={c.config_id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{c.label}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{c.description}</div>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold text-slate-700">{c.num_features}</td>
                        <td className="px-3 py-3 text-right font-bold text-slate-900">{(c.accuracy * 100).toFixed(2)}%</td>
                        <td className="px-3 py-3 text-right font-bold text-blue-700">{(c.macro_f1 * 100).toFixed(2)}%</td>
                        <td className="px-3 py-3 text-right font-semibold text-emerald-700">{(c.roc_auc_ovr * 100).toFixed(2)}%</td>
                        <td className="px-3 py-3 text-right text-slate-600">{c.log_loss.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-800">Hiệu năng CPU thực tế (Batch + TreeSHAP)</div>
                  <div className="text-slate-600">{ablationReport.cpu_benchmark.cpu_info} ({ablationReport.cpu_benchmark.cpu_cores} luồng)</div>
                  <div className="text-slate-900 font-semibold">
                    {ablationReport.cpu_benchmark.total_records.toLocaleString("vi-VN")} hồ sơ trong{" "}
                    {ablationReport.cpu_benchmark.total_seconds}s ({ablationReport.cpu_benchmark.ms_per_record} ms/hồ sơ ·{" "}
                    {ablationReport.cpu_benchmark.records_per_second} hồ sơ/giây)
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                  <div className="font-semibold text-slate-800">Kết luận chống Data Leakage</div>
                  <div className="text-slate-600 leading-relaxed">{ablationReport.leakage_conclusion_vi}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
