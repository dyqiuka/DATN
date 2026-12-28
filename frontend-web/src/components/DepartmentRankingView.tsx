"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Award,
  BookOpen,
  Building2,
  Download,
  Search,
  Trophy,
} from "lucide-react";
import { api } from "@/lib/api";
import { comparePeriodAsc } from "@/lib/types";

function gradePill(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function DepartmentRankingView() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [commitments, setCommitments] = useState<any[]>([]);
  const [commitSummary, setCommitSummary] = useState<any>(null);

  const [unitFilter, setUnitFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState("12");
  const [activeTab, setActiveTab] = useState<"awards" | "training" | "all">("awards");
  const [search, setSearch] = useState("");
  const [sortCfg, setSortCfg] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);

  useEffect(() => {
    api
      .listRecords({ limit: 3000 })
      .then((all) => {
        setRecords(all);
        if (all.length) {
          const latest = [...all].sort(comparePeriodAsc).pop();
          if (latest) setMonthFilter(String(latest.thang));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const scopeUnit = unitFilter === "ALL" ? undefined : unitFilter;
    Promise.all([
      api.listCommitments(scopeUnit ? { don_vi: scopeUnit } : undefined).catch(() => []),
      api.getCommitmentsSummary(scopeUnit).catch(() => null),
    ]).then(([comms, csum]) => {
      setCommitments(comms || []);
      setCommitSummary(csum);
    });
  }, [unitFilter]);

  const companies = useMemo(
    () => Array.from(new Set(records.map((r) => r.don_vi).filter(Boolean))).sort(),
    [records]
  );

  // Deduplicate 1 latest record per employee within chosen scope & month
  const scopedRecords = useMemo(() => {
    const byEmp: Record<string, any> = {};
    for (const r of records) {
      if (unitFilter !== "ALL" && r.don_vi !== unitFilter) continue;
      if (monthFilter !== "ALL" && String(r.thang) !== monthFilter) continue;
      const cur = byEmp[r.ma_nv];
      if (!cur || comparePeriodAsc(cur, r) < 0) {
        byEmp[r.ma_nv] = r;
      }
    }
    return Object.values(byEmp);
  }, [records, unitFilter, monthFilter]);

  // Department comparison data
  const deptComparison = useMemo(() => {
    const groups: Record<string, any[]> = {};
    for (const r of scopedRecords) {
      const d = r.phong_ban || "Khác";
      if (!groups[d]) groups[d] = [];
      groups[d].push(r);
    }
    return Object.entries(groups)
      .map(([dept, list]) => {
        const n = list.length || 1;
        const avgKpi = +(
          list.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) / n
        ).toFixed(1);
        const avgLate = +(
          list.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / n
        ).toFixed(1);
        const avgCbql = +(
          list.reduce((s, r) => s + Number(r.diem_cbql || 0), 0) / n
        ).toFixed(1);
        const countA = list.filter((r) => r.xep_loai_ai === "A").length;
        const countRisk = list.filter(
          (r) =>
            Boolean(r.canh_bao_phong_do) ||
            Number(r.vi_pham_ky_luat) === 1 ||
            r.xep_loai_ai === "C" ||
            r.xep_loai_ai === "D"
        ).length;
        return {
          dept,
          count: list.length,
          avgKpi,
          avgLate,
          avgCbql,
          rateA: +((countA / n) * 100).toFixed(1),
          countA,
          countRisk,
        };
      })
      .sort((a, b) => b.avgKpi - a.avgKpi || a.avgLate - b.avgLate);
  }, [scopedRecords]);

  // Ranked lists
  const awardsList = useMemo(() => {
    return [...scopedRecords]
      .filter((r) => r.xep_loai_ai === "A" && Number(r.vi_pham_ky_luat) !== 1)
      .sort(
        (a, b) =>
          Number(b.ty_le_hoan_thanh_kpi || 0) - Number(a.ty_le_hoan_thanh_kpi || 0) ||
          Number(a.ty_le_tre_han || 0) - Number(b.ty_le_tre_han || 0)
      );
  }, [scopedRecords]);

  const trainingList = useMemo(() => {
    return [...scopedRecords]
      .filter(
        (r) =>
          r.xep_loai_ai === "C" ||
          r.xep_loai_ai === "D" ||
          Number(r.ty_le_tre_han || 0) >= 22 ||
          Number(r.vi_pham_ky_luat) === 1
      )
      .sort(
        (a, b) =>
          (b.xep_loai_ai === "D" ? 2 : b.xep_loai_ai === "C" ? 1 : 0) -
            (a.xep_loai_ai === "D" ? 2 : a.xep_loai_ai === "C" ? 1 : 0) ||
          Number(b.ty_le_tre_han || 0) - Number(a.ty_le_tre_han || 0)
      );
  }, [scopedRecords]);

  const allRanked = useMemo(() => {
    return [...scopedRecords].sort(
      (a, b) =>
        Number(b.ty_le_hoan_thanh_kpi || 0) +
        Number(b.diem_cbql || 0) -
        (Number(a.ty_le_hoan_thanh_kpi || 0) + Number(a.diem_cbql || 0))
    );
  }, [scopedRecords]);

  const toggleSort = (key: string) =>
    setSortCfg((prev) =>
      prev?.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "ho_ten" || key === "xep_loai_ai" ? "asc" : "desc" }
    );
  const arrow = (key: string) =>
    sortCfg?.key === key ? (sortCfg.dir === "asc" ? " ↑" : " ↓") : " ↕";

  const visibleList = useMemo(() => {
    const base =
      activeTab === "awards"
        ? awardsList
        : activeTab === "training"
        ? trainingList
        : allRanked;
    const q = search.trim().toLowerCase();
    const filtered = !q
      ? base
      : base.filter(
          (r) =>
            String(r.ho_ten || "").toLowerCase().includes(q) ||
            String(r.ma_nv || "").toLowerCase().includes(q) ||
            String(r.phong_ban || "").toLowerCase().includes(q)
        );
    if (!sortCfg) return filtered;
    const m = sortCfg.dir === "asc" ? 1 : -1;
    const k = sortCfg.key;
    return [...filtered].sort((a, b) => {
      if (k === "ho_ten")
        return String(a.ho_ten || "").localeCompare(String(b.ho_ten || ""), "vi") * m;
      if (k === "xep_loai_ai")
        return String(a.xep_loai_ai || "").localeCompare(String(b.xep_loai_ai || "")) * m;
      return (Number(a[k] || 0) - Number(b[k] || 0)) * m;
    });
  }, [activeTab, awardsList, trainingList, allRanked, search, sortCfg]);

  const exportProposalCsv = () => {
    if (!visibleList.length) return;
    const cols = [
      "ma_nv",
      "ho_ten",
      "don_vi",
      "phong_ban",
      "ky_danh_gia",
      "ty_le_hoan_thanh_kpi",
      "ty_le_tre_han",
      "diem_cbql",
      "diem_360_dong_nghiep",
      "vi_pham_ky_luat",
      "xep_loai_ai",
    ];
    const csv = [
      cols.join(","),
      ...visibleList.map((r) =>
        cols.map((k) => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      activeTab === "awards"
        ? "de_xuat_khen_thuong.csv"
        : activeTab === "training"
        ? "de_xuat_dao_tao_ho_tro.csv"
        : "bang_xep_hang_doi_ngu.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const getTrainingReason = (r: any) => {
    const reasons: string[] = [];
    if (Number(r.vi_pham_ky_luat) === 1) reasons.push("⚖️ Kỷ luật");
    if (Number(r.ty_le_tre_han || 0) >= 22)
      reasons.push(`Trễ hạn cao (${r.ty_le_tre_han}%)`);
    if (Number(r.ty_le_hoan_thanh_kpi || 0) < 80)
      reasons.push(`KPI thấp (${r.ty_le_hoan_thanh_kpi}%)`);
    if (!reasons.length) reasons.push(`Xếp loại ${r.xep_loai_ai}`);
    return reasons.join(" · ");
  };

  return (
    <div className="space-y-5">
      {/* Header + Scope Filters */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            So sánh Phòng ban & Đề xuất Khen thưởng
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Đối chiếu hiệu suất giữa các phòng ban, xếp hạng nhân sự và xuất danh sách đề xuất khen thưởng / đào tạo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
          >
            <option value="ALL">Tất cả công ty</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
          >
            <option value="ALL">Mới nhất toàn năm</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={String(m)}>
                Tháng {m}/2026
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Section 1: Department Performance Benchmark */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 apple-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600" />
                So sánh KPI & Tỷ lệ trễ hạn giữa các Phòng ban
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Phòng ban có cột xanh cao và cột đỏ thấp là đơn vị vận hành hiệu quả nhất
              </p>
            </div>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={deptComparison}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" domain={[0, 110]} tick={{ fontSize: 11, fill: "#64748b" }} unit="%" />
                <YAxis
                  type="category"
                  dataKey="dept"
                  width={150}
                  tick={{ fontSize: 11, fill: "#334155", fontWeight: 600 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="avgKpi" name="KPI TB (%)" fill="#10b981" radius={[0, 5, 5, 0]} barSize={12} />
                <Bar dataKey="avgLate" name="Trễ hạn TB (%)" fill="#f43f5e" radius={[0, 5, 5, 0]} barSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Compact Department Table */}
        <div className="lg:col-span-5 apple-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">
            Bảng tổng hợp theo Phòng ban ({deptComparison.length})
          </h3>
          <div className="overflow-x-auto max-h-64 border border-slate-200/70 rounded-xl">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b sticky top-0">
                <tr>
                  <th className="px-3 py-2">Phòng ban</th>
                  <th className="px-2 py-2 text-right">NV</th>
                  <th className="px-2 py-2 text-right">KPI</th>
                  <th className="px-2 py-2 text-right">Loại A</th>
                  <th className="px-2 py-2 text-right">Rủi ro</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deptComparison.map((d) => (
                  <tr key={d.dept} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-semibold text-slate-800">{d.dept}</td>
                    <td className="px-2 py-2 text-right text-slate-600">{d.count}</td>
                    <td className="px-2 py-2 text-right font-bold text-emerald-700">
                      {d.avgKpi}%
                    </td>
                    <td className="px-2 py-2 text-right text-indigo-700 font-semibold">
                      {d.rateA}%
                    </td>
                    <td className="px-2 py-2 text-right font-semibold text-rose-600">
                      {d.countRisk}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Section 2: Awards / Training / Full Ranking */}
      <div className="apple-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                key: "awards",
                label: "Đề xuất Khen thưởng (Loại A)",
                count: awardsList.length,
                icon: Trophy,
              },
              {
                key: "training",
                label: "Đề xuất Đào tạo & Hỗ trợ",
                count: trainingList.length,
                icon: BookOpen,
              },
              {
                key: "all",
                label: "Toàn bộ Bảng xếp hạng",
                count: allRanked.length,
                icon: Award,
              },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key as any)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
                    active
                      ? "bg-blue-600 text-white"
                      : "bg-slate-100/80 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                      active ? "bg-white/20 text-white" : "bg-white text-slate-600"
                    }`}
                  >
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm nhân sự..."
                className="border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs bg-white w-44"
              />
            </div>
            <button
              onClick={exportProposalCsv}
              disabled={!visibleList.length}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Xuất danh sách CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[440px] border border-slate-200/70 rounded-xl">
          <table className="w-full text-xs sm:text-sm text-left tabular-nums">
            <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase border-b sticky top-0">
              <tr>
                <th className="px-3.5 py-2.5 w-14">Hạng</th>
                <th onClick={() => toggleSort("ho_ten")} className="px-3.5 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Nhân sự{arrow("ho_ten")}</th>
                <th className="px-3.5 py-2.5">Phòng ban / Đơn vị</th>
                <th onClick={() => toggleSort("ty_le_hoan_thanh_kpi")} className="px-3.5 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">KPI (%){arrow("ty_le_hoan_thanh_kpi")}</th>
                <th onClick={() => toggleSort("ty_le_tre_han")} className="px-3.5 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">Trễ hạn{arrow("ty_le_tre_han")}</th>
                <th onClick={() => toggleSort("diem_cbql")} className="px-3.5 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">CBQL{arrow("diem_cbql")}</th>
                <th onClick={() => toggleSort("diem_360_dong_nghiep")} className="px-3.5 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">360°{arrow("diem_360_dong_nghiep")}</th>
                <th onClick={() => toggleSort("xep_loai_ai")} className="px-3.5 py-2.5 text-center cursor-pointer hover:text-indigo-700 select-none">Xếp loại AI{arrow("xep_loai_ai")}</th>
                {activeTab === "training" && (
                  <th className="px-3.5 py-2.5">Lý do cần đào tạo / hỗ trợ</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    Đang tổng hợp bảng xếp hạng...
                  </td>
                </tr>
              ) : visibleList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-8 text-center text-slate-400">
                    Không có nhân sự nào trong danh sách này.
                  </td>
                </tr>
              ) : (
                visibleList.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5 font-bold text-slate-700">
                      {activeTab !== "training" && idx === 0
                        ? "🥇"
                        : activeTab !== "training" && idx === 1
                        ? "🥈"
                        : activeTab !== "training" && idx === 2
                        ? "🥉"
                        : `#${idx + 1}`}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <span>{r.ho_ten}</span>
                        {Number(r.vi_pham_ky_luat) === 1 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                            ⚖️ Kỷ luật
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">{r.ma_nv}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600">
                      <div className="font-medium text-slate-800">{r.phong_ban}</div>
                      <div className="text-[11px] text-slate-400">{r.don_vi}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-bold text-emerald-700">
                      {r.ty_le_hoan_thanh_kpi}%
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-semibold ${
                        Number(r.ty_le_tre_han) >= 20 ? "text-rose-600" : "text-slate-600"
                      }`}
                    >
                      {r.ty_le_tre_han}%
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold text-slate-800">
                      {r.diem_cbql}%
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-slate-600">
                      {r.diem_360_dong_nghiep}
                    </td>
                    <td className="px-3.5 py-2.5 text-center">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-md text-xs font-extrabold border ${gradePill(
                          r.xep_loai_ai
                        )}`}
                      >
                        {r.xep_loai_ai}
                      </span>
                    </td>
                    {activeTab === "training" && (
                      <td className="px-3.5 py-2.5 text-xs font-medium text-rose-700">
                        {getTrainingReason(r)}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mục 6: Theo dõi cam kết sau đánh giá & Tổng hợp khó khăn / nhu cầu đào tạo phòng ban */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 apple-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                🎯 Theo dõi Cam kết sau đánh giá ({commitSummary?.pending_count ?? commitments.filter((c) => c.status !== "Hoàn thành").length} chưa hoàn thành)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Nhắc các cam kết cải thiện nhân viên đã chốt sau kỳ đánh giá
              </p>
            </div>
          </div>
          {commitments.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
              Chưa có cam kết nào được nhân viên chốt. Nhân viên có thể bấm &quot;Chốt làm cam kết kỳ tới&quot; ngay trong trang cá nhân.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {commitments.map((c) => {
                const done = c.status === "Hoàn thành";
                return (
                  <div key={c.id} className={`rounded-xl border p-3 text-xs space-y-1 ${done ? "bg-emerald-50/40 border-emerald-200" : "bg-amber-50/40 border-amber-200"}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        {c.ho_ten} ({c.ma_nv}) · {c.phong_ban}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateCommitment(c.id, done ? "Đang thực hiện" : "Hoàn thành");
                          const scopeUnit = unitFilter === "ALL" ? undefined : unitFilter;
                          const [comms, csum] = await Promise.all([
                            api.listCommitments(scopeUnit ? { don_vi: scopeUnit } : undefined),
                            api.getCommitmentsSummary(scopeUnit),
                          ]);
                          setCommitments(comms);
                          setCommitSummary(csum);
                        }}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                          done ? "bg-emerald-100 text-emerald-700 border-emerald-200" : "bg-white text-amber-800 border-amber-300 hover:bg-emerald-50"
                        }`}
                      >
                        {done ? "✅ Đã hoàn thành" : "⏳ Đánh dấu xong"}
                      </button>
                    </div>
                    <div className="text-slate-700">
                      Mục tiêu <strong>Loại {c.current_grade} → {c.target_grade}</strong> ({c.strategy}): {(c.actions || []).join(" · ")}
                    </div>
                    {c.manager_support && (
                      <div className="text-indigo-700 text-[11px]">🤝 Hỗ trợ QL: {c.manager_support}</div>
                    )}
                    <div className="text-[10px] text-slate-400">Hạn: {c.deadline} · Chốt lúc {c.created_at}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 apple-card p-5 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              📚 Tổng hợp Khó khăn & Nhu cầu đào tạo theo Phòng ban
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động tổng hợp từ kết quả đánh giá gần nhất để lên kế hoạch đào tạo phòng ban
            </p>
          </div>
          <div className="overflow-x-auto max-h-72 border border-slate-200/70 rounded-xl">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-slate-50 text-slate-500 uppercase border-b sticky top-0">
                <tr>
                  <th className="px-3 py-2">Phòng ban</th>
                  <th className="px-2 py-2 text-center">Trễ hạn</th>
                  <th className="px-2 py-2 text-center">KPI thấp</th>
                  <th className="px-2 py-2 text-center">360° thấp</th>
                  <th className="px-3 py-2">Đề xuất đào tạo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(commitSummary?.departments || []).map((d: any) => (
                  <tr key={`${d.don_vi || ""}-${d.phong_ban}`} className="hover:bg-slate-50/70">
                    <td className="px-3 py-2 font-semibold text-slate-800">
                      <div>{d.phong_ban}</div>
                      <div className="text-[10px] font-normal text-slate-400">{d.total} NV · {d.pending_commitments} cam kết mở</div>
                    </td>
                    <td className="px-2 py-2 text-center font-bold text-rose-600">{d.late_issue}</td>
                    <td className="px-2 py-2 text-center font-bold text-amber-600">{d.kpi_issue}</td>
                    <td className="px-2 py-2 text-center font-bold text-indigo-600">{d.collab_issue}</td>
                    <td className="px-3 py-2 text-[11px] text-slate-700">{(d.training_needs || []).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
