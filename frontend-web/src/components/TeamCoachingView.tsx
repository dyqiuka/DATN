"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Search,
  Sliders,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";

function gradePill(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function TeamCoachingView() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [unitFilter, setUnitFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [onlyNeedUpgrade, setOnlyNeedUpgrade] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedMaNv, setSelectedMaNv] = useState<string>("");

  const [cfData, setCfData] = useState<any>(null);
  const [loadingCf, setLoadingCf] = useState(false);

  // Interactive 1-1 goal simulator sliders
  const [goalKpi, setGoalKpi] = useState(90);
  const [goalLate, setGoalLate] = useState(10);
  const [goalCbql, setGoalCbql] = useState(86);
  const [goalTrain, setGoalTrain] = useState(10);
  const [simPred, setSimPred] = useState<any>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([api.listEmployees(), api.listRecords({ limit: 3000 })]).then(
      ([emps, recs]) => {
        setEmployees(emps);
        setRecords(recs);
      }
    );
  }, []);

  const companies = useMemo(
    () => Array.from(new Set(employees.map((e) => e.don_vi).filter(Boolean))).sort(),
    [employees]
  );

  const departments = useMemo(() => {
    const scope =
      unitFilter === "ALL"
        ? employees
        : employees.filter((e) => e.don_vi === unitFilter);
    return Array.from(new Set(scope.map((e) => e.phong_ban).filter(Boolean))).sort();
  }, [employees, unitFilter]);

  useEffect(() => {
    if (deptFilter !== "ALL" && !departments.includes(deptFilter)) {
      setDeptFilter("ALL");
    }
  }, [departments, deptFilter]);

  // Latest record per employee
  const latestByEmp = useMemo(() => {
    const map: Record<string, any> = {};
    for (const r of records) {
      const cur = map[r.ma_nv];
      if (!cur || r.thang > cur.thang || (r.thang === cur.thang && r.id > cur.id)) {
        map[r.ma_nv] = r;
      }
    }
    return map;
  }, [records]);

  const teamItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter((e) => {
        if (unitFilter !== "ALL" && e.don_vi !== unitFilter) return false;
        if (deptFilter !== "ALL" && e.phong_ban !== deptFilter) return false;
        const latest = latestByEmp[e.ma_nv];
        if (onlyNeedUpgrade && latest?.xep_loai_ai === "A") return false;
        if (!q) return true;
        return (
          String(e.ho_ten || "").toLowerCase().includes(q) ||
          String(e.ma_nv || "").toLowerCase().includes(q) ||
          String(e.phong_ban || "").toLowerCase().includes(q)
        );
      })
      .map((e) => ({ emp: e, latest: latestByEmp[e.ma_nv] || null }))
      .sort((a, b) => {
        const rank = (g?: string) => (g === "D" ? 0 : g === "C" ? 1 : g === "B" ? 2 : 3);
        return (
          rank(a.latest?.xep_loai_ai) - rank(b.latest?.xep_loai_ai) ||
          Number(a.latest?.ty_le_hoan_thanh_kpi || 0) -
            Number(b.latest?.ty_le_hoan_thanh_kpi || 0)
        );
      });
  }, [employees, latestByEmp, unitFilter, deptFilter, onlyNeedUpgrade, search]);

  useEffect(() => {
    if (teamItems.length > 0 && !teamItems.some((x) => x.emp.ma_nv === selectedMaNv)) {
      setSelectedMaNv(teamItems[0].emp.ma_nv);
    } else if (teamItems.length === 0) {
      setSelectedMaNv("");
    }
  }, [teamItems, selectedMaNv]);

  const activeItem = useMemo(
    () => teamItems.find((x) => x.emp.ma_nv === selectedMaNv) || null,
    [teamItems, selectedMaNv]
  );

  // Sync sliders & load AI Counterfactual when employee changes
  useEffect(() => {
    const rec = activeItem?.latest;
    if (!rec) {
      setCfData(null);
      setSimPred(null);
      return;
    }
    setGoalKpi(Math.min(120, Math.round(Number(rec.ty_le_hoan_thanh_kpi || 85) + 8)));
    setGoalLate(Math.max(0, Math.round(Number(rec.ty_le_tre_han || 15) - 8)));
    setGoalCbql(Math.min(100, Math.round(Number(rec.diem_cbql || 80) + 5)));
    setGoalTrain(Math.min(40, Math.round(Number(rec.gio_dao_tao || 6) + 4)));
    setCopied(false);

    setLoadingCf(true);
    api
      .predictCounterfactual({ ...rec, save_to_db: false })
      .then(setCfData)
      .catch(() => setCfData(null))
      .finally(() => setLoadingCf(false));
  }, [activeItem?.emp.ma_nv]);

  // Live 1-1 Goal Simulation
  useEffect(() => {
    const rec = activeItem?.latest;
    if (!rec) return;
    const timer = setTimeout(() => {
      api
        .predictSingle({
          ...rec,
          ty_le_hoan_thanh_kpi: goalKpi,
          ty_le_tre_han: goalLate,
          diem_cbql: goalCbql,
          diem_nguoi_kiem_tra: goalCbql,
          diem_phan_2: goalCbql,
          gio_dao_tao: goalTrain,
          vi_pham_ky_luat: 0,
          save_to_db: false,
        })
        .then(setSimPred)
        .catch(() => setSimPred(null));
    }, 150);
    return () => clearTimeout(timer);
  }, [activeItem?.emp.ma_nv, goalKpi, goalLate, goalCbql, goalTrain]);

  const copyCoachingPlan = () => {
    if (!activeItem?.emp || !activeItem?.latest) return;
    const { emp, latest } = activeItem;
    const targetGrade = simPred?.result?.xep_loai_ai || cfData?.target_grade || "A";
    const text = [
      `BIÊN BẢN MỤC TIÊU HỌP 1-1 KỲ TỚI`,
      `- Nhân sự: ${emp.ho_ten} (${emp.ma_nv}) — ${emp.phong_ban}`,
      `- Kết quả gần nhất (${latest.ky_danh_gia}): Loại ${latest.xep_loai_ai} (KPI ${latest.ty_le_hoan_thanh_kpi}%, Trễ hạn ${latest.ty_le_tre_han}%)`,
      `- Mục tiêu thống nhất kỳ tới (Dự kiến lên Loại ${targetGrade}):`,
      `  • Hoàn thành KPI >= ${goalKpi}%`,
      `  • Kiểm soát tỷ lệ trễ hạn <= ${goalLate}%`,
      `  • Điểm đánh giá CBQL mục tiêu >= ${goalCbql}%`,
      `  • Tham gia đào tạo bổ sung: ${goalTrain} giờ`,
      cfData?.summary_vi ? `- Gợi ý từ HR-Insight AI: ${cfData.summary_vi}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const scopeTotal = employees.filter(
    (e) =>
      (unitFilter === "ALL" || e.don_vi === unitFilter) &&
      (deptFilter === "ALL" || e.phong_ban === deptFilter)
  ).length;

  const needUpgradeCount = employees.filter((e) => {
    if (unitFilter !== "ALL" && e.don_vi !== unitFilter) return false;
    if (deptFilter !== "ALL" && e.phong_ban !== deptFilter) return false;
    const l = latestByEmp[e.ma_nv];
    return l && l.xep_loai_ai !== "A";
  }).length;

  return (
    <div className="space-y-5">
      {/* Header + 2-level Company -> Department Filter */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Họp 1-1 & Lộ trình Nâng hạng AI
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            AI tự động tính khoảng cách cần cải thiện cho từng nhân sự dưới quyền để Quản lý giao mục tiêu 1-1 rõ ràng
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
          >
            <option value="ALL">Tất cả công ty ({employees.length} NV)</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c} ({employees.filter((e) => e.don_vi === c).length})
              </option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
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
      </div>

      {/* Quick Toggle Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setOnlyNeedUpgrade(true)}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
            onlyNeedUpgrade
              ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
              : "bg-white/90 text-slate-600 border border-slate-200/80 hover:border-indigo-200"
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          Cần lộ trình nâng hạng (B / C / D)
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
              onlyNeedUpgrade ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            {needUpgradeCount}
          </span>
        </button>

        <button
          onClick={() => setOnlyNeedUpgrade(false)}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
            !onlyNeedUpgrade
              ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
              : "bg-white/90 text-slate-600 border border-slate-200/80 hover:border-indigo-200"
          }`}
        >
          Tất cả nhân sự trong phạm vi
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
              !onlyNeedUpgrade ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
            }`}
          >
            {scopeTotal}
          </span>
        </button>
      </div>

      {/* 2-Column Master-Detail Coaching Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Employee List */}
        <div className="lg:col-span-4 apple-card p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã NV, phòng ban..."
              className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs bg-white"
            />
          </div>

          <div className="space-y-2 max-h-[580px] overflow-y-auto pr-0.5">
            {teamItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Không có nhân sự phù hợp bộ lọc.
              </div>
            ) : (
              teamItems.map(({ emp, latest }) => {
                const isSel = selectedMaNv === emp.ma_nv;
                return (
                  <button
                    key={emp.ma_nv}
                    onClick={() => setSelectedMaNv(emp.ma_nv)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                      isSel
                        ? "bg-indigo-50/70 border-indigo-400 shadow-sm ring-1 ring-indigo-200"
                        : "bg-white border-slate-200/80 hover:border-indigo-200 hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                          <span className="truncate">{emp.ho_ten}</span>
                          {Number(latest?.vi_pham_ky_luat) === 1 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 shrink-0">
                              ⚖️
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {emp.ma_nv} · {emp.phong_ban}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-extrabold border shrink-0 ${gradePill(
                          latest?.xep_loai_ai
                        )}`}
                      >
                        Loại {latest?.xep_loai_ai || "—"}
                      </span>
                    </div>

                    {latest && (
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <span>
                          KPI: <strong className="text-slate-800">{latest.ty_le_hoan_thanh_kpi}%</strong>
                        </span>
                        <span
                          className={
                            Number(latest.ty_le_tre_han) >= 20
                              ? "text-rose-600 font-semibold"
                              : ""
                          }
                        >
                          Trễ hạn: {latest.ty_le_tre_han}%
                        </span>
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: AI Counterfactual Plan + Interactive 1-1 Goal Sliders */}
        <div className="lg:col-span-8 space-y-4">
          {!activeItem?.latest ? (
            <div className="apple-card p-10 text-center text-sm text-slate-400">
              Chọn 1 nhân sự ở danh sách bên trái để xem lộ trình cải thiện từ AI.
            </div>
          ) : (
            <>
              {/* Card 1: AI Counterfactual Recommendation */}
              <div className="apple-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                        {activeItem.emp.ma_nv}
                      </span>
                      <span className="text-xs text-slate-500">
                        {activeItem.emp.phong_ban} · {activeItem.emp.don_vi}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-extrabold text-slate-900 mt-1">
                      {activeItem.emp.ho_ten}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-extrabold border ${gradePill(
                        activeItem.latest.xep_loai_ai
                      )}`}
                    >
                      Hiện tại: Loại {activeItem.latest.xep_loai_ai}
                    </span>
                    {cfData?.target_grade &&
                      cfData.target_grade !== activeItem.latest.xep_loai_ai && (
                        <>
                          <ArrowRight className="w-4 h-4 text-slate-400" />
                          <span
                            className={`px-3 py-1 rounded-xl text-xs font-extrabold border ${gradePill(
                              cfData.target_grade
                            )}`}
                          >
                            Mục tiêu AI: Loại {cfData.target_grade}
                          </span>
                        </>
                      )}
                  </div>
                </div>

                {/* AI Counterfactual Advice Box */}
                <div className="rounded-2xl bg-gradient-to-br from-indigo-50/80 via-white to-sky-50/60 border border-indigo-200/70 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-950">
                    <Sparkles className="w-4 h-4 text-indigo-600" />
                    Gợi ý Lộ trình Nâng hạng từ HR-Insight AI (Counterfactual)
                  </div>

                  {loadingCf ? (
                    <div className="text-xs text-slate-400">
                      Đang tính lộ trình tối ưu gần nhất...
                    </div>
                  ) : activeItem.latest.xep_loai_ai === "A" ? (
                    <div className="flex items-center gap-2.5 text-sm text-emerald-800 bg-emerald-50/80 border border-emerald-200/80 rounded-xl p-3">
                      <Award className="w-5 h-5 text-emerald-600 shrink-0" />
                      <span>
                        Nhân sự đang đạt mức cao nhất (<strong>Loại A</strong>). Nên tập trung duy trì KPI ổn định, ghi nhận khen thưởng và giao thêm vai trò kèm cặp nhân sự mới.
                      </span>
                    </div>
                  ) : cfData ? (
                    <div className="space-y-2.5">
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {cfData.summary_vi}
                      </p>
                      {Array.isArray(cfData.changes) && cfData.changes.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {cfData.changes.map((c: any, i: number) => (
                            <div
                              key={i}
                              className="rounded-xl bg-white border border-indigo-100 px-3 py-2 text-xs flex items-center justify-between gap-2"
                            >
                              <span className="font-semibold text-slate-700">
                                {c.label || c.feature}
                              </span>
                              <span className="font-mono font-bold text-indigo-700 shrink-0">
                                {c.from} → {c.to}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      Dùng thanh kéo mô phỏng bên dưới để đặt mục tiêu KPI và tỷ lệ trễ hạn cụ thể cho kỳ tới.
                    </div>
                  )}
                </div>
              </div>

              {/* Card 2: Interactive 1-1 Goal Setter */}
              <div className="apple-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <Sliders className="w-4 h-4 text-indigo-600" />
                      Mô phỏng & Chốt mục tiêu Họp 1-1 kỳ tới
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kéo thanh trượt cùng nhân viên để thấy ngay mức điểm mục tiêu sẽ giúp nâng lên hạng nào
                    </p>
                  </div>

                  {simPred?.result && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">Dự kiến kỳ tới:</span>
                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold border ${gradePill(
                          simPred.result.xep_loai_ai
                        )}`}
                      >
                        Loại {simPred.result.xep_loai_ai} (
                        {(simPred.result.xac_suat_ai * 100).toFixed(0)}%)
                      </span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">Mục tiêu KPI hoàn thành</span>
                      <span className="text-indigo-700 font-mono">{goalKpi}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={120}
                      value={goalKpi}
                      onChange={(e) => setGoalKpi(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">Giới hạn tỷ lệ trễ hạn tối đa</span>
                      <span className="text-rose-600 font-mono">{goalLate}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      value={goalLate}
                      onChange={(e) => setGoalLate(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">Điểm đánh giá CBQL mục tiêu</span>
                      <span className="text-blue-700 font-mono">{goalCbql}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={100}
                      value={goalCbql}
                      onChange={(e) => setGoalCbql(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span className="text-slate-600">Giờ đào tạo / kèm cặp bổ sung</span>
                      <span className="text-emerald-700 font-mono">{goalTrain} giờ</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={goalTrain}
                      onChange={(e) => setGoalTrain(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                    Sao chép nhanh biên bản mục tiêu để gửi cho nhân sự sau buổi họp 1-1.
                  </div>
                  <button
                    onClick={copyCoachingPlan}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Đã sao chép biên bản 1-1!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Sao chép Biên bản mục tiêu 1-1
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
