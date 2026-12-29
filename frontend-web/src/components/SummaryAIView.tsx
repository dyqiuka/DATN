"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Download, Eye, Play, Printer, Search, Sliders, Sparkles, Trash2, Upload, X } from "lucide-react";
import { api } from "@/lib/api";
import ShapBarChart from "./ShapBarChart";
import type { SummaryPreset } from "./HrDashboardView";

function gradeBadge(g: string) {
  const map: Record<string, string> = {
    A: "bg-emerald-100 text-emerald-700 border-emerald-200",
    B: "bg-blue-100 text-blue-700 border-blue-200",
    C: "bg-amber-100 text-amber-700 border-amber-200",
    D: "bg-rose-100 text-rose-700 border-rose-200",
  };
  return `inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${map[g] || "bg-slate-100 text-slate-700"}`;
}

export default function SummaryAIView({ initialPreset }: { initialPreset?: SummaryPreset | null }) {
  const [tab, setTab] = useState<"db" | "batch" | "whatif">("db");
  const [records, setRecords] = useState<any[]>([]);
  const [donVi, setDonVi] = useState(initialPreset?.donVi || "Tất cả");
  const [thang, setThang] = useState(initialPreset?.thang || "12");
  const [gradeAi, setGradeAi] = useState(initialPreset?.gradeAi || "Tất cả");
  const [onlyWarn, setOnlyWarn] = useState(Boolean(initialPreset?.onlyWarn));
  const [onlyDiscipline, setOnlyDiscipline] = useState(false);
  const [showAllAttempts, setShowAllAttempts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedDbRow, setSelectedDbRow] = useState<any>(null);
  const [liveDbShap, setLiveDbShap] = useState<any>(null);

  const [batchData, setBatchData] = useState<any>(null);
  const [batchErr, setBatchErr] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [batchLoading, setBatchLoading] = useState(false);
  const [batchSearch, setBatchSearch] = useState("");
  const [batchUnit, setBatchUnit] = useState("ALL");
  const [batchGrade, setBatchGrade] = useState("ALL");
  const [batchQuickFilter, setBatchQuickFilter] = useState<
    "all" | "trad_a" | "ai_a" | "anomaly" | "risk" | "changed"
  >("all");
  const [batchSrcUnit, setBatchSrcUnit] = useState("Tất cả");
  const [batchSrcMonth, setBatchSrcMonth] = useState("12");
  const [dbSort, setDbSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "id", dir: "desc" });
  const [batchSort, setBatchSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "origIdx", dir: "asc" });
  const [detailModal, setDetailModal] = useState<{ emp: any; shap: any } | null>(null);
  const [modalTasks, setModalTasks] = useState<any[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);

  useEffect(() => {
    const recId = detailModal?.emp?.id;
    if (!recId) {
      setModalTasks([]);
      return;
    }
    setLoadingTasks(true);
    api
      .getRecordTasks(recId)
      .then((rows) => setModalTasks(rows || []))
      .catch(() => setModalTasks([]))
      .finally(() => setLoadingTasks(false));
  }, [detailModal?.emp?.id]);

  // Interactive What-If AI Simulator state
  const [sim, setSim] = useState({
    diem_phan_1: 88,
    diem_phan_2: 84,
    ty_le_hoan_thanh_kpi: 88,
    ty_le_tre_han: 15,
    so_ngay_di_muon: 1,
    vi_pham_ky_luat: 0,
    diem_tu_danh_gia: 90,
    diem_cbql: 85,
    diem_360_dong_nghiep: 82,
    diem_ky_truoc: 88,
  });
  const [simSourceEmp, setSimSourceEmp] = useState<string>("");
  const [simRes, setSimRes] = useState<any>(null);
  const [simCf, setSimCf] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);

  const uniqueSimEmps = Array.from(
    new Map(records.map((r) => [r.ma_nv, r])).values()
  );

  const loadEmployeeIntoWhatIf = (emp: any, switchTab = false) => {
    if (!emp) return;
    setSimSourceEmp(emp.ma_nv || "");
    setSim({
      diem_phan_1: Math.round(Number(emp.diem_phan_1 ?? 85)),
      diem_phan_2: Math.round(Number(emp.diem_phan_2 ?? 84)),
      ty_le_hoan_thanh_kpi: Math.round(Number(emp.ty_le_hoan_thanh_kpi ?? 85)),
      ty_le_tre_han: Math.round(Number(emp.ty_le_tre_han ?? 10)),
      so_ngay_di_muon: Math.round(Number(emp.so_ngay_di_muon ?? 0)),
      vi_pham_ky_luat: Number(emp.vi_pham_ky_luat) === 1 ? 1 : 0,
      diem_tu_danh_gia: Math.round(Number(emp.diem_tu_danh_gia ?? 86)),
      diem_cbql: Math.round(Number(emp.diem_cbql ?? 85)),
      diem_360_dong_nghiep: Math.round(Number(emp.diem_360_dong_nghiep ?? 82)),
      diem_ky_truoc: Math.round(Number(emp.diem_ky_truoc ?? 85)),
    });
    if (switchTab) setTab("whatif");
  };

  useEffect(() => {
    if (tab !== "whatif") return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSimLoading(true);
      try {
        const picked = uniqueSimEmps.find((e) => e.ma_nv === simSourceEmp);
        const payload = {
          ma_nv: picked?.ma_nv || "SIM001",
          ho_ten: picked?.ho_ten || "Kịch bản Mô phỏng What-If",
          diem_nguoi_kiem_tra: sim.diem_cbql,
          ...sim,
          save_to_db: false,
        };
        const [pred, cf] = await Promise.all([
          api.predictSingle(payload, ctrl.signal),
          api.predictCounterfactual(payload, ctrl.signal),
        ]);
        if (!ctrl.signal.aborted) {
          setSimRes(pred);
          setSimCf(cf);
        }
      } catch (e: any) {
        if (e?.name !== "AbortError") {
          setSimRes(null);
        }
      } finally {
        if (!ctrl.signal.aborted) setSimLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [tab, sim, simSourceEmp]);

  const fetchDb = async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const params: Record<string, any> = { limit: 300 };
      if (donVi !== "Tất cả") params.don_vi = donVi;
      if (thang !== "Tất cả") params.thang = Number(thang);
      if (gradeAi !== "Tất cả") params.xep_loai_ai = gradeAi;
      if (onlyWarn) params.canh_bao = true;
      if (showAllAttempts) params.include_history = true;
      const data = await api.listRecords(params, signal);
      if (signal?.aborted) return;
      setRecords(data);
      if (data.length > 0) {
        setSelectedDbRow(data[0]);
        api
          .predictSingle({ ...data[0], save_to_db: false }, signal)
          .then((res) => {
            if (!signal?.aborted) setLiveDbShap(res);
          })
          .catch(() => {
            if (!signal?.aborted) setLiveDbShap(null);
          });
      } else {
        setSelectedDbRow(null);
        setLiveDbShap(null);
      }
    } catch (e: any) {
      if (e?.name !== "AbortError") {
        setRecords([]);
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const ctrl = new AbortController();
    fetchDb(ctrl.signal);
    return () => ctrl.abort();
  }, [donVi, thang, gradeAi, onlyWarn, showAllAttempts]);

  const exportCsv = (rows: any[], filename: string) => {
    if (!rows.length) return;
    const keys = Object.keys(rows[0]).filter((k) => k !== "top_factors");
    const csv = [
      keys.join(","),
      ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runBatchFromDb = async () => {
    setBatchLoading(true);
    setBatchErr(null);
    try {
      const res = await api.predictBatchDb({
        don_vi: batchSrcUnit,
        thang: batchSrcMonth === "ALL" ? null : Number(batchSrcMonth),
      });
      setBatchData(res);
      setSelectedIdx(0);
      setBatchUnit("ALL");
      setBatchGrade("ALL");
      setBatchQuickFilter("all");
    } catch (e: any) {
      setBatchErr(e?.message || "Không thể chạy phân tích hàng loạt.");
    } finally {
      setBatchLoading(false);
    }
  };

  const runDemo200 = async () => {
    setBatchLoading(true);
    setBatchErr(null);
    try {
      const res = await api.predictDemo200();
      setBatchData(res);
      setSelectedIdx(0);
    } catch (e: any) {
      setBatchErr(e?.message || "Không thể chạy dữ liệu mẫu.");
    } finally {
      setBatchLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBatchLoading(true);
    setBatchErr(null);
    try {
      const res = await api.predictBatchCsv(file);
      setBatchData(res);
      setSelectedIdx(0);
      setBatchUnit("ALL");
      setBatchGrade("ALL");
      setBatchQuickFilter("all");
    } catch (err: any) {
      setBatchErr(err?.message || "Tệp CSV không hợp lệ. Vui lòng kiểm tra lại định dạng và các cột bắt buộc.");
    } finally {
      e.target.value = "";
      setBatchLoading(false);
    }
  };

  const toggleSort = (
    setter: React.Dispatch<React.SetStateAction<{ key: string; dir: "asc" | "desc" }>>,
    key: string
  ) => {
    setter((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "ho_ten" || key === "xep_loai_ai" ? "asc" : "desc" }
    );
  };
  const sortArrow = (cur: { key: string; dir: "asc" | "desc" }, key: string) =>
    cur.key === key ? (cur.dir === "asc" ? " ↑" : " ↓") : " ↕";

  const batchResults: any[] = batchData?.results || [];
  const batchCompanies = Array.from(new Set(batchResults.map((r) => r.don_vi).filter(Boolean))).sort();
  const batchAnomalyCount = batchResults.filter((r) => r.is_anomaly).length;
  const batchChangedCount = batchResults.filter((r) => r.xep_loai_truyen_thong !== r.xep_loai_ai).length;
  const filteredBatch = batchResults
    .map((r, origIdx) => ({ r, origIdx }))
    .filter(({ r }) => {
      if (batchUnit !== "ALL" && r.don_vi !== batchUnit) return false;
      if (batchGrade !== "ALL" && r.xep_loai_ai !== batchGrade) return false;
      if (batchQuickFilter === "trad_a" && r.xep_loai_truyen_thong !== "A") return false;
      if (batchQuickFilter === "ai_a" && r.xep_loai_ai !== "A") return false;
      if (batchQuickFilter === "anomaly" && !r.is_anomaly) return false;
      if (batchQuickFilter === "risk" && !r.canh_bao_phong_do) return false;
      if (batchQuickFilter === "changed" && r.xep_loai_truyen_thong === r.xep_loai_ai) return false;
      if (!batchSearch.trim()) return true;
      const q = batchSearch.toLowerCase();
      return (
        String(r.ho_ten || "").toLowerCase().includes(q) ||
        String(r.ma_nv || "").toLowerCase().includes(q) ||
        String(r.phong_ban || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const m = batchSort.dir === "asc" ? 1 : -1;
      const k = batchSort.key;
      if (k === "origIdx") return (a.origIdx - b.origIdx) * m;
      if (k === "ho_ten") return String(a.r.ho_ten || "").localeCompare(String(b.r.ho_ten || ""), "vi") * m;
      if (k === "xep_loai_ai") return String(a.r.xep_loai_ai || "").localeCompare(String(b.r.xep_loai_ai || "")) * m;
      if (k === "canh_bao_phong_do") return (Number(Boolean(a.r.canh_bao_phong_do)) - Number(Boolean(b.r.canh_bao_phong_do))) * m;
      return (Number(a.r[k] || 0) - Number(b.r[k] || 0)) * m;
    });
  const selectedEmp = batchResults[selectedIdx] || filteredBatch[0]?.r;
  const disciplineCount = records.filter((r) => Number(r.vi_pham_ky_luat) === 1).length;
  const filteredRecords = records
    .filter((r) => {
      if (onlyDiscipline && Number(r.vi_pham_ky_luat) !== 1) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        r.ho_ten?.toLowerCase().includes(q) ||
        r.ma_nv?.toLowerCase().includes(q) ||
        r.phong_ban?.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const m = dbSort.dir === "asc" ? 1 : -1;
      const k = dbSort.key;
      if (k === "ho_ten") return String(a.ho_ten || "").localeCompare(String(b.ho_ten || ""), "vi") * m;
      if (k === "xep_loai_ai") return String(a.xep_loai_ai || "").localeCompare(String(b.xep_loai_ai || "")) * m;
      return (Number(a[k] || 0) - Number(b[k] || 0)) * m;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Tổng hợp đánh giá nhân sự & Phân tích</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Đối chiếu xếp loại truyền thống và AI, chấm hàng loạt theo công ty/kỳ và mô phỏng kịch bản What-If
          </p>
        </div>
        <div className="inline-flex p-1 rounded-2xl bg-slate-200/70 border border-slate-200/80">
          <button
            onClick={() => setTab("db")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              tab === "db" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Bảng Tổng hợp CSDL
          </button>
          <button
            onClick={() => setTab("batch")}
            className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
              tab === "batch" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Đánh giá hàng loạt (AI)
          </button>
          <button
            onClick={() => setTab("whatif")}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              tab === "whatif" ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Sliders className="w-3.5 h-3.5" /> Mô phỏng What-If
          </button>
        </div>
      </div>

      {tab === "db" && (
        <div className="space-y-4 animate-fade-up">
          {/* 4 Thẻ KPI tóm tắt — bấm trực tiếp vào thẻ để lọc bảng bên dưới */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => {
                setGradeAi("Tất cả");
                setOnlyWarn(false);
                setOnlyDiscipline(false);
              }}
              className={`apple-card p-4 text-left transition cursor-pointer hover:border-indigo-300 hover:shadow-md ${
                gradeAi === "Tất cả" && !onlyWarn && !onlyDiscipline
                  ? "ring-2 ring-indigo-500 bg-indigo-50/30"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Tổng hồ sơ đang xem
                </span>
                <span className="text-[10px] font-semibold text-indigo-600">
                  {gradeAi === "Tất cả" && !onlyWarn && !onlyDiscipline ? "Đang xem tất cả" : "Bấm xem tất cả"}
                </span>
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {filteredRecords.length.toLocaleString("vi-VN")}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {donVi === "Tất cả" ? "Toàn tập đoàn (3 công ty)" : donVi}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setOnlyWarn(false);
                setOnlyDiscipline(false);
                setGradeAi((prev) => (prev === "A" ? "Tất cả" : "A"));
              }}
              className={`apple-card p-4 text-left transition cursor-pointer hover:border-emerald-300 hover:shadow-md ${
                gradeAi === "A" && !onlyWarn && !onlyDiscipline
                  ? "ring-2 ring-emerald-500 bg-emerald-50/30"
                  : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Xuất sắc (AI Loại A)
                </span>
                <span className="text-[10px] font-semibold text-emerald-600">
                  {gradeAi === "A" ? "Đang lọc ✓" : "Bấm để lọc"}
                </span>
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                {filteredRecords.filter((r) => r.xep_loai_ai === "A").length}
                <span className="text-xs font-semibold text-emerald-600 ml-1.5">
                  (
                  {filteredRecords.length
                    ? (
                        (filteredRecords.filter((r) => r.xep_loai_ai === "A").length /
                          filteredRecords.length) *
                        100
                      ).toFixed(1)
                    : "0.0"}
                  %)
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Đạt chuẩn xuất sắc trong kỳ</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setGradeAi("Tất cả");
                setOnlyDiscipline(false);
                setOnlyWarn((prev) => !prev);
              }}
              className={`apple-card p-4 text-left transition cursor-pointer hover:border-amber-300 hover:shadow-md ${
                onlyWarn ? "ring-2 ring-amber-500 bg-amber-50/40" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Cảnh báo tụt phong độ
                </span>
                <span className="text-[10px] font-semibold text-amber-700">
                  {onlyWarn ? "Đang lọc ✓" : "Bấm để lọc"}
                </span>
              </div>
              <div className="text-2xl font-extrabold text-amber-600 mt-1">
                {filteredRecords.filter((r) => Boolean(r.canh_bao_phong_do)).length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Cần theo dõi sớm trong kỳ</div>
            </button>

            <button
              type="button"
              onClick={() => {
                setGradeAi("Tất cả");
                setOnlyWarn(false);
                setOnlyDiscipline((prev) => !prev);
              }}
              className={`apple-card p-4 text-left transition cursor-pointer hover:border-rose-300 hover:shadow-md ${
                onlyDiscipline ? "ring-2 ring-rose-500 bg-rose-50/40" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Ghi nhận kỷ luật
                </span>
                <span className="text-[10px] font-semibold text-rose-600">
                  {onlyDiscipline ? "Đang lọc ✓" : "Bấm để lọc"}
                </span>
              </div>
              <div className="text-2xl font-extrabold text-rose-600 mt-1">{disciplineCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Khóa trần xếp loại theo quy chế</div>
            </button>
          </div>

          {/* Thanh bộ lọc gọn gàng */}
          <div className="apple-card p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-4 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm tên, mã NV, phòng ban..."
                  className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs bg-white"
                />
              </div>
              <select
                value={donVi}
                onChange={(e) => setDonVi(e.target.value)}
                className="md:col-span-3 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-medium bg-slate-50"
              >
                <option value="Tất cả">Tất cả công ty</option>
                <option>Công ty CPĐT Hacom Holdings</option>
                <option>Công ty CP Năng lượng Hacom</option>
                <option>Công ty CP Đầu tư và Xây lắp Bình Sơn</option>
              </select>
              <select
                value={thang}
                onChange={(e) => setThang(e.target.value)}
                className="md:col-span-2 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-medium bg-slate-50"
              >
                <option value="Tất cả">Cả 12 tháng</option>
                {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}/2026
                  </option>
                ))}
              </select>
              <select
                value={gradeAi}
                onChange={(e) => setGradeAi(e.target.value)}
                className="md:col-span-1 border border-slate-200 rounded-xl px-2 py-2 text-xs font-medium bg-slate-50"
              >
                <option value="Tất cả">Hạng</option>
                <option>A</option>
                <option>B</option>
                <option>C</option>
                <option>D</option>
              </select>
              <button
                onClick={() => exportCsv(filteredRecords, "tong_hop_danh_gia_ai.csv")}
                className="md:col-span-2 flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Xuất CSV ({filteredRecords.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyWarn((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  onlyWarn
                    ? "bg-amber-600 text-white border-amber-600 shadow-sm"
                    : "bg-white text-slate-600 border-slate-200 hover:border-amber-300"
                }`}
              >
                ⚠️ Chỉ xem Tụt phong độ
              </button>
              <button
                type="button"
                onClick={() => setOnlyDiscipline((v) => !v)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  onlyDiscipline
                    ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                    : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
                }`}
              >
                ⚖️ Chỉ xem Bị kỷ luật ({disciplineCount})
              </button>
              <button
                type="button"
                onClick={() => setShowAllAttempts((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  showAllAttempts
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                }`}
              >
                {showAllAttempts ? "Đang hiện cả lịch sử nộp lại" : "Hiện cả lịch sử các lần nộp"}
              </button>
              <span className="text-[11px] text-slate-400 ml-auto hidden sm:inline">
                Nhấp vào 1 nhân sự bên trái để xem AI Thẩm định & Biểu đồ SHAP ngay bên phải
              </span>
            </div>
          </div>

          {/* Bố cục 2 cột Trái (Bảng 6 cột siêu thoáng) — Phải (AI Thẩm định & SHAP cố định) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* CỘT TRÁI: Bảng tinh gọn 6 cột */}
            <div className="lg:col-span-7 apple-card overflow-hidden">
              <div className="overflow-x-auto max-h-[640px]">
                <table className="w-full text-xs sm:text-sm text-left tabular-nums">
                  <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase tracking-wider sticky top-0 border-b">
                    <tr>
                      <th onClick={() => toggleSort(setDbSort, "ho_ten")} className="px-3.5 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Nhân sự{sortArrow(dbSort, "ho_ten")}</th>
                      <th onClick={() => toggleSort(setDbSort, "id")} className="px-2.5 py-2.5 whitespace-nowrap cursor-pointer hover:text-indigo-700 select-none">Kỳ{sortArrow(dbSort, "id")}</th>
                      <th onClick={() => toggleSort(setDbSort, "diem_cbql")} className="px-2.5 py-2.5 text-right whitespace-nowrap cursor-pointer hover:text-indigo-700 select-none">CBQL / KPI{sortArrow(dbSort, "diem_cbql")}</th>
                      <th onClick={() => toggleSort(setDbSort, "ty_le_tre_han")} className="px-2.5 py-2.5 text-right whitespace-nowrap cursor-pointer hover:text-indigo-700 select-none">Trễ hạn{sortArrow(dbSort, "ty_le_tre_han")}</th>
                      <th onClick={() => toggleSort(setDbSort, "xep_loai_ai")} className="px-2.5 py-2.5 text-center whitespace-nowrap cursor-pointer hover:text-indigo-700 select-none">Cũ → AI{sortArrow(dbSort, "xep_loai_ai")}</th>
                      <th className="px-2 py-2.5 text-center w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400">
                          Đang tải dữ liệu...
                        </td>
                      </tr>
                    ) : filteredRecords.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400">
                          Không có hồ sơ nào phù hợp bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredRecords.map((r) => {
                        const isSel = selectedDbRow?.id === r.id;
                        return (
                          <tr
                            key={r.id}
                            onClick={() => {
                              setSelectedDbRow(r);
                              api
                                .predictSingle({ ...r, save_to_db: false })
                                .then(setLiveDbShap)
                                .catch(() => setLiveDbShap(null));
                            }}
                            className={`cursor-pointer transition-colors ${
                              isSel ? "bg-indigo-50/85" : "hover:bg-slate-50/80"
                            }`}
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                <span>{r.ho_ten}</span>
                                {Number(r.vi_pham_ky_luat) === 1 && (
                                  <span
                                    title="Bị xử lý kỷ luật trong kỳ"
                                    className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200"
                                  >
                                    ⚖️ Kỷ luật
                                  </span>
                                )}
                                {r.canh_bao_phong_do && (
                                  <span
                                    title="Cảnh báo tụt phong độ"
                                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200"
                                  >
                                    ⚠️ Rủi ro
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate max-w-[210px]">
                                <span className="font-mono">{r.ma_nv}</span> · {r.phong_ban}
                              </div>
                            </td>
                            <td className="px-2.5 py-2.5 text-xs whitespace-nowrap">
                              <div className="font-medium text-slate-700 flex items-center gap-1">
                                <span>{r.ky_danh_gia}</span>
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                  Lần {r.lan_danh_gia || 1}
                                </span>
                              </div>
                              {r.is_latest === false && (
                                <div className="text-[10px] font-medium text-slate-400">Bản cũ (Lịch sử)</div>
                              )}
                              {r.created_at && (
                                <div className="text-[10px] font-mono text-slate-400">
                                  {r.created_at}
                                </div>
                              )}
                            </td>
                            <td className="px-2.5 py-2.5 text-right whitespace-nowrap">
                              <div className="font-bold text-slate-900">{r.diem_cbql}%</div>
                              <div className="text-[11px] text-emerald-700 font-medium">
                                KPI {r.ty_le_hoan_thanh_kpi}%
                              </div>
                            </td>
                            <td
                              className={`px-2.5 py-2.5 text-right text-xs font-semibold whitespace-nowrap ${
                                Number(r.ty_le_tre_han) >= 20
                                  ? "text-rose-600"
                                  : "text-slate-600"
                              }`}
                            >
                              {r.ty_le_tre_han}%
                            </td>
                            <td className="px-2.5 py-2.5 text-center whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <span className={gradeBadge(r.xep_loai_truyen_thong)}>
                                  {r.xep_loai_truyen_thong}
                                </span>
                                <span className="text-slate-300 text-xs">→</span>
                                <span className={gradeBadge(r.xep_loai_ai)}>
                                  {r.xep_loai_ai}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              <button
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  if (
                                    !window.confirm(
                                      `Xóa phiếu #${r.id} của ${r.ho_ten} (${r.ky_danh_gia})?`
                                    )
                                  )
                                    return;
                                  await api.deleteRecord(r.id);
                                  await fetchDb();
                                }}
                                title="Xóa phiếu này"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* CỘT PHẢI: Panel AI Thẩm định & Biểu đồ SHAP luôn nằm ngay tầm mắt */}
            <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-20">
              {selectedDbRow && liveDbShap?.result ? (
                <>
                  <div className="apple-card p-5 space-y-3.5 bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-indigo-700 font-bold text-xs">
                          <Sparkles className="w-3.5 h-3.5" />
                          AI Thẩm định trực tiếp · Phiếu #{selectedDbRow.id}
                        </div>
                        <h3 className="font-display text-base font-extrabold text-slate-900 mt-1">
                          {selectedDbRow.ho_ten}{" "}
                          <span className="font-mono text-xs font-normal text-slate-400">
                            ({selectedDbRow.ma_nv})
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {selectedDbRow.phong_ban} · {selectedDbRow.don_vi}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={gradeBadge(liveDbShap.result.xep_loai_ai)}>
                          AI: {liveDbShap.result.xep_loai_ai} (
                          {(liveDbShap.result.xac_suat_ai * 100).toFixed(0)}%)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailModal({ emp: selectedDbRow, shap: liveDbShap.result })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Chi tiết
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                        <span className="text-[10px] text-slate-400 block">Tự chấm / CBQL</span>
                        <strong className="text-slate-900">
                          {selectedDbRow.diem_tu_danh_gia}% / {selectedDbRow.diem_cbql}%
                        </strong>
                      </div>
                      <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                        <span className="text-[10px] text-slate-400 block">Truyền thống</span>
                        <strong className="text-slate-900">
                          Loại {liveDbShap.result.xep_loai_truyen_thong} (
                          {liveDbShap.result.diem_truyen_thong}%)
                        </strong>
                      </div>
                      <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                        <span className="text-[10px] text-slate-400 block">Trạng thái</span>
                        <strong className="text-indigo-700 truncate block">
                          {selectedDbRow.trang_thai_duyet}
                        </strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {liveDbShap.result.predicted_next_score !== undefined && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-indigo-200 text-indigo-900">
                          📈 Dự báo tháng tới:{" "}
                          <strong className="ml-1">
                            {liveDbShap.result.predicted_next_score}%
                          </strong>{" "}
                          ({liveDbShap.result.predicted_next_delta >= 0 ? "+" : ""}
                          {liveDbShap.result.predicted_next_delta})
                        </span>
                      )}
                      {liveDbShap.result.is_anomaly ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-800">
                          Cần rà soát nhất quán ({liveDbShap.result.anomaly_score}%)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">
                          Chấm điểm nhất quán
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      {liveDbShap.result.shap_summary_vi}
                    </p>

                    {(selectedDbRow.y_kien_tu_danh_gia || selectedDbRow.y_kien_cbql) && (
                      <div className="pt-2.5 border-t border-indigo-200/60 space-y-1 text-xs text-slate-700">
                        {selectedDbRow.y_kien_tu_danh_gia && (
                          <div>
                            <strong className="text-slate-900">Tự nhận xét:</strong>{" "}
                            {selectedDbRow.y_kien_tu_danh_gia}
                          </div>
                        )}
                        {selectedDbRow.y_kien_cbql && (
                          <div>
                            <strong className="text-indigo-900">Nhận xét CBQL:</strong>{" "}
                            {selectedDbRow.y_kien_cbql}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <ShapBarChart
                    factors={liveDbShap.result.top_factors}
                    grade={liveDbShap.result.xep_loai_ai}
                  />
                </>
              ) : (
                <div className="apple-card p-10 text-center text-xs text-slate-400">
                  Nhấp vào bất kỳ nhân sự nào ở bảng bên trái để xem AI Thẩm định & Biểu đồ SHAP.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === "batch" && (
        <div className="space-y-4 animate-fade-up">
          {/* Thanh chọn nguồn dữ liệu trực tiếp từ CSDL Công ty (hoặc tải CSV ngoài) */}
          <div className="apple-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={batchSrcUnit}
                onChange={(e) => setBatchSrcUnit(e.target.value)}
                className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800"
              >
                <option value="Tất cả">Tất cả 3 công ty</option>
                <option>Công ty CPĐT Hacom Holdings</option>
                <option>Công ty CP Năng lượng Hacom</option>
                <option>Công ty CP Đầu tư và Xây lắp Bình Sơn</option>
              </select>

              <select
                value={batchSrcMonth}
                onChange={(e) => setBatchSrcMonth(e.target.value)}
                className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-slate-50 text-slate-800"
              >
                <option value="ALL">Cả năm 2026 (2.160+ hồ sơ)</option>
                {Array.from({ length: 12 }, (_, i) => 12 - i).map((m) => (
                  <option key={m} value={String(m)}>
                    Kỳ Tháng {m}/2026
                  </option>
                ))}
              </select>

              <button
                onClick={runBatchFromDb}
                disabled={batchLoading}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {batchLoading ? "Đang chạy AI + SHAP..." : "Chạy AI trên dữ liệu Công ty"}
              </button>

              <label className="flex items-center gap-1.5 border border-slate-200 hover:bg-slate-50 px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer bg-white">
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                Tải tệp CSV ngoài
                <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>

            {batchData && (
              <button
                onClick={() => exportCsv(batchData.results, "ket_qua_danh_gia_hang_loat_ai.csv")}
                className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Xuất kết quả AI (.csv)
              </button>
            )}
          </div>

          {batchErr && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between gap-3">
              <span>{batchErr}</span>
              <button
                type="button"
                onClick={() => setBatchErr(null)}
                className="text-rose-600 hover:text-rose-800 font-semibold shrink-0 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          )}

          {batchData && (
            <>
              {/* 6 Thẻ chỉ số tổng quan — bấm trực tiếp vào thẻ để lọc danh sách ngay */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setBatchQuickFilter("all");
                    setBatchGrade("ALL");
                    setBatchUnit("ALL");
                    setBatchSearch("");
                  }}
                  className={`apple-card p-3.5 text-left transition cursor-pointer hover:border-indigo-300 hover:shadow-md ${
                    batchQuickFilter === "all" && batchGrade === "ALL"
                      ? "ring-2 ring-indigo-500 bg-indigo-50/30"
                      : ""
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">Tổng hồ sơ xử lý</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1">
                    {batchData.total_employees.toLocaleString("vi-VN")}
                  </div>
                  <div className="text-[10px] font-medium text-indigo-600 mt-0.5">
                    {batchQuickFilter === "all" && batchGrade === "ALL" ? "Đang xem tất cả" : "Bấm xem tất cả"}
                  </div>
                </button>

                <div className="apple-card p-3.5">
                  <div className="text-[11px] font-semibold text-slate-400">Thời gian AI + SHAP</div>
                  <div className="text-xl font-extrabold text-emerald-600 mt-1">
                    {batchData.elapsed_ms < 10
                      ? `${batchData.elapsed_ms.toFixed(1)} ms ⚡`
                      : `${(batchData.elapsed_ms / 1000).toFixed(2)}s`}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">Tốc độ chấm thực tế</div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBatchGrade("ALL");
                    setBatchQuickFilter((prev) => (prev === "trad_a" ? "all" : "trad_a"));
                  }}
                  className={`apple-card p-3.5 text-left transition cursor-pointer hover:border-slate-400 hover:shadow-md ${
                    batchQuickFilter === "trad_a" ? "ring-2 ring-slate-600 bg-slate-50" : ""
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">Truyền thống Loại A</div>
                  <div className="text-xl font-extrabold text-slate-700 mt-1">
                    {batchResults.filter((r: any) => r.xep_loai_truyen_thong === "A").length}
                  </div>
                  <div className="text-[10px] font-medium text-slate-500 mt-0.5">
                    {batchQuickFilter === "trad_a" ? "Đang lọc ✓" : "Bấm xem danh sách"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBatchGrade("ALL");
                    setBatchQuickFilter((prev) => (prev === "ai_a" ? "all" : "ai_a"));
                  }}
                  className={`apple-card p-3.5 text-left transition cursor-pointer hover:border-indigo-300 hover:shadow-md ${
                    batchQuickFilter === "ai_a" ? "ring-2 ring-indigo-500 bg-indigo-50/40" : ""
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">AI Xếp Loại A</div>
                  <div className="text-xl font-extrabold text-indigo-700 mt-1">
                    {batchResults.filter((r: any) => r.xep_loai_ai === "A").length}
                  </div>
                  <div className="text-[10px] font-medium text-indigo-600 mt-0.5">
                    {batchQuickFilter === "ai_a" ? "Đang lọc ✓" : "Bấm xem danh sách"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBatchGrade("ALL");
                    setBatchQuickFilter((prev) => (prev === "anomaly" ? "all" : "anomaly"));
                  }}
                  className={`apple-card p-3.5 text-left transition cursor-pointer hover:border-amber-300 hover:shadow-md ${
                    batchQuickFilter === "anomaly" ? "ring-2 ring-amber-500 bg-amber-50/40" : ""
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">Bất thường / Nương tay</div>
                  <div className="text-xl font-extrabold text-amber-600 mt-1">
                    {batchAnomalyCount}
                  </div>
                  <div className="text-[10px] font-medium text-amber-700 mt-0.5">
                    {batchQuickFilter === "anomaly" ? "Đang lọc ✓" : "Bấm xem danh sách"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBatchGrade("ALL");
                    setBatchQuickFilter((prev) => (prev === "risk" ? "all" : "risk"));
                  }}
                  className={`apple-card p-3.5 text-left transition cursor-pointer hover:border-rose-300 hover:shadow-md ${
                    batchQuickFilter === "risk" ? "ring-2 ring-rose-500 bg-rose-50/40" : ""
                  }`}
                >
                  <div className="text-[11px] font-semibold text-slate-400">Cảnh báo tụt phong độ</div>
                  <div className="text-xl font-extrabold text-rose-600 mt-1">
                    {batchData.warning_count}
                  </div>
                  <div className="text-[10px] font-medium text-rose-600 mt-0.5">
                    {batchQuickFilter === "risk" ? "Đang lọc ✓" : "Bấm xem danh sách"}
                  </div>
                </button>
              </div>

              {batchData.drift_report && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-medium border flex flex-wrap items-center justify-between gap-2 ${
                    batchData.drift_report.needs_retrain
                      ? "bg-rose-50 border-rose-200 text-rose-800"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  }`}
                >
                  <span>📊 Độ ổn định dữ liệu kỳ này: <strong>{batchData.drift_report.status}</strong></span>
                  <span>
                    Mức biến động lớn nhất: <strong>{batchData.drift_report.max_psi}</strong>{" "}
                    <span className="opacity-75">(dưới 0.20 là bình thường)</span>
                  </span>
                </div>
              )}

              {/* Thanh bộ lọc nhanh cho kết quả chạy hàng loạt */}
              <div className="apple-card p-4 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  <div className="md:col-span-5 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={batchSearch}
                      onChange={(e) => setBatchSearch(e.target.value)}
                      placeholder="Tìm nhanh tên, mã NV, phòng ban trong kết quả..."
                      className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs bg-white"
                    />
                  </div>
                  <select
                    value={batchUnit}
                    onChange={(e) => setBatchUnit(e.target.value)}
                    className="md:col-span-4 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
                  >
                    <option value="ALL">Tất cả công ty ({batchResults.length})</option>
                    {batchCompanies.map((c: any) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={batchGrade}
                    onChange={(e) => setBatchGrade(e.target.value)}
                    className="md:col-span-3 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
                  >
                    <option value="ALL">Mọi hạng AI</option>
                    <option value="A">AI Loại A</option>
                    <option value="B">AI Loại B</option>
                    <option value="C">AI Loại C</option>
                    <option value="D">AI Loại D</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: "all", label: `Tất cả (${batchResults.length})` },
                    { key: "anomaly", label: `⚠️ Bất thường / Nương tay (${batchAnomalyCount})` },
                    { key: "risk", label: `🚨 Rủi ro tụt phong độ (${batchData.warning_count})` },
                    { key: "changed", label: `🔄 AI đổi hạng khác Cũ (${batchChangedCount})` },
                  ].map((f) => {
                    const active = batchQuickFilter === f.key;
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          setBatchQuickFilter(f.key as any);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          active
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-600 border-slate-200 hover:border-indigo-200"
                        }`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                  <span className="text-[11px] text-slate-400 ml-auto">
                    Đang hiển thị <strong>{filteredBatch.length}</strong> / {batchResults.length} hồ sơ
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-7 apple-card overflow-hidden">
                  <div className="px-4 py-2.5 border-b bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase flex items-center justify-between">
                    <span>Nhấp vào 1 nhân sự để xem dữ liệu đánh giá & SHAP chi tiết</span>
                    <span>{filteredBatch.length} kết quả</span>
                  </div>
                  <div className="max-h-[540px] overflow-y-auto">
                    <table className="w-full text-xs sm:text-sm text-left tabular-nums">
                      <thead className="bg-slate-50 text-[11px] text-slate-500 sticky top-0 border-b uppercase">
                        <tr>
                          <th onClick={() => toggleSort(setBatchSort, "ho_ten")} className="px-3 py-2 cursor-pointer hover:text-indigo-700 select-none">Nhân sự{sortArrow(batchSort, "ho_ten")}</th>
                          <th onClick={() => toggleSort(setBatchSort, "ty_le_hoan_thanh_kpi")} className="px-2.5 py-2 text-right cursor-pointer hover:text-indigo-700 select-none">KPI{sortArrow(batchSort, "ty_le_hoan_thanh_kpi")}</th>
                          <th onClick={() => toggleSort(setBatchSort, "ty_le_tre_han")} className="px-2.5 py-2 text-right cursor-pointer hover:text-indigo-700 select-none">Trễ hạn{sortArrow(batchSort, "ty_le_tre_han")}</th>
                          <th onClick={() => toggleSort(setBatchSort, "xep_loai_ai")} className="px-2.5 py-2 text-center cursor-pointer hover:text-indigo-700 select-none">Cũ → AI{sortArrow(batchSort, "xep_loai_ai")}</th>
                          <th onClick={() => toggleSort(setBatchSort, "canh_bao_phong_do")} className="px-2.5 py-2 cursor-pointer hover:text-indigo-700 select-none">Trạng thái AI{sortArrow(batchSort, "canh_bao_phong_do")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBatch.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-8 text-center text-slate-400">
                              Không có nhân sự nào khớp bộ lọc.
                            </td>
                          </tr>
                        ) : (
                          filteredBatch.map(({ r, origIdx }) => (
                            <tr
                              key={r.ma_nv + origIdx}
                              onClick={() => setSelectedIdx(origIdx)}
                              className={`cursor-pointer transition ${
                                origIdx === selectedIdx ? "bg-indigo-50/85" : "hover:bg-slate-50"
                              }`}
                            >
                              <td className="px-3 py-2">
                                <div className="font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                  <span>{r.ho_ten}</span>
                                  {r.is_anomaly && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200">
                                      Bất thường
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  <span className="font-mono">{r.ma_nv}</span> · {r.phong_ban}
                                </div>
                              </td>
                              <td className="px-2.5 py-2 text-right font-semibold text-emerald-700">
                                {r.ty_le_hoan_thanh_kpi}%
                              </td>
                              <td
                                className={`px-2.5 py-2 text-right font-semibold ${
                                  Number(r.ty_le_tre_han) >= 20 ? "text-rose-600" : "text-slate-600"
                                }`}
                              >
                                {r.ty_le_tre_han}%
                              </td>
                              <td className="px-2.5 py-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <span className={gradeBadge(r.xep_loai_truyen_thong)}>
                                    {r.xep_loai_truyen_thong}
                                  </span>
                                  <span className="text-slate-300">→</span>
                                  <span className={gradeBadge(r.xep_loai_ai)}>
                                    {r.xep_loai_ai}
                                  </span>
                                </div>
                              </td>
                              <td className="px-2.5 py-2 text-xs">
                                {r.canh_bao_phong_do ? (
                                  <span className="text-rose-600 font-semibold">⚠️ Rủi ro</span>
                                ) : (
                                  <span className="text-emerald-600 font-medium">Ổn định</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-20">
                  {selectedEmp && (
                    <>
                      <div className="apple-card p-5 space-y-3.5 bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/40">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 text-indigo-700 font-bold text-xs">
                              <Sparkles className="w-3.5 h-3.5" />
                              Hồ sơ đánh giá & Giải thích AI
                            </div>
                            <h3 className="font-display text-base font-extrabold text-slate-900 mt-1">
                              {selectedEmp.ho_ten}{" "}
                              <span className="font-mono text-xs font-normal text-slate-400">
                                ({selectedEmp.ma_nv})
                              </span>
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {selectedEmp.phong_ban} · {selectedEmp.don_vi} · {selectedEmp.cap_bac}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={gradeBadge(selectedEmp.xep_loai_ai)}>
                              AI: {selectedEmp.xep_loai_ai} ({(selectedEmp.xac_suat_ai * 100).toFixed(0)}%)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDetailModal({ emp: selectedEmp, shap: selectedEmp })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" /> Mở cửa sổ
                            </button>
                          </div>
                        </div>

                        {/* Khung dữ liệu đã đánh giá chi tiết */}
                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">Phần I / Phần II</span>
                            <strong className="text-slate-900">
                              {selectedEmp.diem_phan_1}% / {selectedEmp.diem_phan_2}%
                            </strong>
                          </div>
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">Tự chấm / CBQL</span>
                            <strong className="text-slate-900">
                              {selectedEmp.diem_tu_danh_gia}% / {selectedEmp.diem_cbql}%
                            </strong>
                          </div>
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">Điểm 360°</span>
                            <strong className="text-indigo-700">
                              {selectedEmp.diem_360_dong_nghiep} điểm
                            </strong>
                          </div>
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">KPI hoàn thành</span>
                            <strong className="text-emerald-700">
                              {selectedEmp.ty_le_hoan_thanh_kpi}%
                            </strong>
                          </div>
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">Tỷ lệ trễ hạn</span>
                            <strong
                              className={
                                Number(selectedEmp.ty_le_tre_han) >= 20
                                  ? "text-rose-600"
                                  : "text-slate-900"
                              }
                            >
                              {selectedEmp.ty_le_tre_han}%
                            </strong>
                          </div>
                          <div className="rounded-xl bg-white border border-slate-200/80 p-2.5">
                            <span className="text-[10px] text-slate-400 block">Truyền thống</span>
                            <strong className="text-slate-900">
                              Loại {selectedEmp.xep_loai_truyen_thong} ({selectedEmp.diem_truyen_thong}%)
                            </strong>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {selectedEmp.predicted_next_score !== undefined && (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-white border border-indigo-200 text-indigo-900">
                              📈 Dự báo tháng tới: <strong className="ml-1">{selectedEmp.predicted_next_score}%</strong> ({selectedEmp.predicted_next_delta >= 0 ? "+" : ""}{selectedEmp.predicted_next_delta})
                            </span>
                          )}
                          {selectedEmp.is_anomaly ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-100 border border-rose-200 text-rose-800">
                              ⚠️ Bất thường (Anomaly {selectedEmp.anomaly_score}%)
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-700">
                              ✅ Nhất quán
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-blue-900 leading-relaxed">{selectedEmp.shap_summary_vi}</p>
                      </div>
                      <ShapBarChart factors={selectedEmp.top_factors} grade={selectedEmp.xep_loai_ai} />
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "whatif" && (
        <div className="space-y-4">
          {/* Hướng dẫn ngắn gọn mục đích thực tế của Mô phỏng What-If */}
          <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200/80 px-4 py-3 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2">
            <div>
              <strong className="font-bold text-indigo-900">💡 Mô phỏng What-If dùng để làm gì?</strong>{" "}
              Chọn <strong>1 nhân sự thật</strong> bên dưới rồi thử kéo tăng/giảm KPI hoặc tỷ lệ trễ hạn để biết ngay{" "}
              <em>kỳ tới họ cần cải thiện bao nhiêu % để lên hạng</em>, hoặc kiểm thử xem nếu chấm nương tay thì AI có bắt được không.
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Real Employee Loader + Interactive Sliders */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-indigo-600" /> Dữ liệu mô phỏng (Thời gian thực)
                  </h3>
                  <p className="text-xs text-slate-500">Nạp điểm thật từ nhân sự hoặc kéo thanh đo để thử kịch bản</p>
                </div>
                {simLoading && <span className="text-xs text-indigo-600 font-medium">Đang tính...</span>}
              </div>

              {/* Nạp nhân sự thật từ CSDL */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                  Nạp điểm thật từ nhân sự trong CSDL
                </label>
                <select
                  value={simSourceEmp}
                  onChange={(e) => {
                    const code = e.target.value;
                    if (!code) {
                      setSimSourceEmp("");
                      return;
                    }
                    const found = uniqueSimEmps.find((x) => x.ma_nv === code);
                    if (found) loadEmployeeIntoWhatIf(found, false);
                  }}
                  className="w-full border border-indigo-200 rounded-xl px-3 py-2 text-xs font-semibold bg-indigo-50/40 text-slate-800"
                >
                  <option value="">— Chọn 1 nhân sự thật để nạp điểm ({uniqueSimEmps.length} người) —</option>
                  {uniqueSimEmps.map((emp: any) => (
                    <option key={emp.ma_nv} value={emp.ma_nv}>
                      {emp.ma_nv} — {emp.ho_ten} (AI: Loại {emp.xep_loai_ai} · KPI {emp.ty_le_hoan_thanh_kpi}%)
                    </option>
                  ))}
                </select>
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSimSourceEmp("");
                    setSim({ diem_phan_1: 92, diem_phan_2: 94, ty_le_hoan_thanh_kpi: 96, ty_le_tre_han: 38, so_ngay_di_muon: 6, vi_pham_ky_luat: 1, diem_tu_danh_gia: 98, diem_cbql: 95, diem_360_dong_nghiep: 58, diem_ky_truoc: 90 });
                  }}
                  className="text-xs px-2.5 py-1 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-medium cursor-pointer"
                >
                  ⚠️ Thử chấm nương tay
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimSourceEmp("");
                    setSim({ diem_phan_1: 84, diem_phan_2: 78, ty_le_hoan_thanh_kpi: 80, ty_le_tre_han: 18, so_ngay_di_muon: 2, vi_pham_ky_luat: 0, diem_tu_danh_gia: 82, diem_cbql: 78, diem_360_dong_nghiep: 76, diem_ky_truoc: 90 });
                  }}
                  className="text-xs px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-medium cursor-pointer"
                >
                  📉 Thử tụt phong độ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSimSourceEmp("");
                    setSim({ diem_phan_1: 96, diem_phan_2: 94, ty_le_hoan_thanh_kpi: 102, ty_le_tre_han: 2, so_ngay_di_muon: 0, vi_pham_ky_luat: 0, diem_tu_danh_gia: 95, diem_cbql: 95, diem_360_dong_nghiep: 92, diem_ky_truoc: 94 });
                  }}
                  className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-medium cursor-pointer"
                >
                  🏆 Thử mẫu Loại A
                </button>
              </div>

            <div className="space-y-3 text-sm">
              {[
                { key: "ty_le_hoan_thanh_kpi", label: "Tỷ lệ hoàn thành KPI (%)", min: 50, max: 120 },
                { key: "ty_le_tre_han", label: "Tỷ lệ trễ hạn công việc (%)", min: 0, max: 60 },
                { key: "diem_cbql", label: "Điểm CBQL đánh giá (%)", min: 50, max: 100 },
                { key: "diem_360_dong_nghiep", label: "Điểm 360° đồng nghiệp", min: 45, max: 100 },
                { key: "diem_tu_danh_gia", label: "Điểm nhân viên tự chấm (%)", min: 50, max: 100 },
                { key: "diem_phan_1", label: "Điểm Phần I – Tác phong (%)", min: 50, max: 100 },
                { key: "diem_phan_2", label: "Điểm Phần II – Chuyên môn (%)", min: 50, max: 100 },
                { key: "so_ngay_di_muon", label: "Số ngày đi muộn", min: 0, max: 10 },
              ].map((item) => (
                <div key={item.key}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 font-medium">{item.label}</span>
                    <span className="font-mono font-bold text-indigo-700">{(sim as any)[item.key]}</span>
                  </div>
                  <input
                    type="range"
                    min={item.min}
                    max={item.max}
                    value={(sim as any)[item.key]}
                    onChange={(e) => setSim({ ...sim, [item.key]: Number(e.target.value) })}
                    className="w-full accent-indigo-600"
                  />
                </div>
              ))}
              <label className="flex items-center gap-2 text-xs font-medium text-rose-700 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sim.vi_pham_ky_luat === 1}
                  onChange={(e) => setSim({ ...sim, vi_pham_ky_luat: e.target.checked ? 1 : 0 })}
                />
                Có vi phạm kỷ luật nặng trong kỳ
              </label>
            </div>
          </div>

          {/* Right: Real-Time AI Response */}
          <div className="lg:col-span-7 space-y-4">
            {simRes?.result && (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <div className="text-xs text-slate-500">Truyền thống</div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className={gradeBadge(simRes.result.xep_loai_truyen_thong)}>{simRes.result.xep_loai_truyen_thong}</span>
                      <span className="text-xs font-mono text-slate-600">{simRes.result.diem_truyen_thong}%</span>
                    </div>
                  </div>
                  <div className="bg-white border border-indigo-200 rounded-xl p-3.5">
                    <div className="text-xs text-indigo-600 font-medium">AI Xếp loại</div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className={gradeBadge(simRes.result.xep_loai_ai)}>{simRes.result.xep_loai_ai}</span>
                      <span className="text-xs font-mono text-indigo-700">{(simRes.result.xac_suat_ai * 100).toFixed(1)}%</span>
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <div className="text-xs text-slate-500">Dự báo tháng tới</div>
                    <div className={`text-sm font-bold mt-1 ${simRes.result.predicted_next_delta < 0 ? "text-rose-600" : "text-emerald-600"}`}>
                      {simRes.result.predicted_next_score}% ({simRes.result.predicted_next_delta >= 0 ? "+" : ""}{simRes.result.predicted_next_delta})
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                    <div className="text-xs text-slate-500">Kiểm tra bất thường</div>
                    <div className="mt-1">
                      {simRes.result.is_anomaly ? (
                        <span className="text-xs font-semibold text-amber-700">Cần rà soát nhất quán ({simRes.result.anomaly_score}%)</span>
                      ) : (
                        <span className="text-xs font-semibold text-emerald-700">Nhất quán</span>
                      )}
                    </div>
                  </div>
                </div>

                {simCf?.message_vi && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 space-y-1">
                    <div className="flex items-center justify-between font-semibold text-xs text-amber-800">
                      <span>💡 Gợi ý ngưỡng tăng hạng tối thiểu (Counterfactual)</span>
                      <span className="font-mono">{simCf.elapsed_ms} ms</span>
                    </div>
                    <p>{simCf.message_vi}</p>
                  </div>
                )}

                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900">
                  <div className="flex items-center justify-between text-xs font-semibold text-blue-800 mb-1">
                    <span className="flex items-center gap-1.5"><Sparkles className="w-4 h-4" /> Giải thích SHAP 3 nhánh</span>
                    <span className="font-mono">{simRes.elapsed_ms} ms</span>
                  </div>
                  <p>{simRes.result.shap_summary_vi}</p>
                </div>

                <ShapBarChart factors={simRes.result.top_factors} grade={simRes.result.xep_loai_ai} />
              </>
            )}
          </div>
          </div>
        </div>
      )}
      {/* Cửa sổ tờ Phiếu đánh giá đầy đủ (Đơn giản, sáng sủa, đầy đủ 100% trường đã chấm) */}
      {detailModal &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="print-modal-backdrop fixed inset-0 z-[100] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setDetailModal(null)}
          >
            <div
              className="print-sheet bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header trắng gọn gàng */}
              <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
                <div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-indigo-700">{detailModal.emp.ma_nv}</span>
                    {detailModal.emp.id && <span>· Phiếu #{detailModal.emp.id}</span>}
                    <span>· Kỳ <strong>{detailModal.emp.ky_danh_gia || "12/2026"}</strong></span>
                    {detailModal.emp.created_at && (
                      <span className="font-mono text-slate-400">· {detailModal.emp.created_at}</span>
                    )}
                  </div>
                  <h2 className="font-display text-lg font-extrabold text-slate-900 mt-0.5">
                    Phiếu đánh giá chi tiết — {detailModal.emp.ho_ten}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {detailModal.emp.phong_ban} · {detailModal.emp.don_vi} · {detailModal.emp.cap_bac}
                  </p>
                </div>

                <div className="no-print flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailModal.emp;
                      setDetailModal(null);
                      loadEmployeeIntoWhatIf(target, true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-semibold cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" /> Thử What-If
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> In / PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailModal(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Đóng"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Nội dung dạng tờ phiếu đơn giản, đầy đủ 100% chỉ số */}
              <div className="p-6 overflow-y-auto space-y-5 text-xs sm:text-sm">
                {/* 1. Tác phong & Kỷ luật (Phần I) */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    1. Tác phong & Kỷ luật (Phần I – 20%)
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Điểm Phần I</span>
                      <strong className="text-slate-900">{detailModal.emp.diem_phan_1}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Đi muộn</span>
                      <strong className="text-slate-900">{detailModal.emp.so_ngay_di_muon ?? 0} ngày</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Nghỉ không phép</span>
                      <strong className="text-slate-900">{detailModal.emp.so_ngay_nghi_khong_phep ?? 0} ngày</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Xử lý kỷ luật</span>
                      <strong className={Number(detailModal.emp.vi_pham_ky_luat) === 1 ? "text-rose-600" : "text-emerald-700"}>
                        {Number(detailModal.emp.vi_pham_ky_luat) === 1 ? "⚖️ Có" : "Không"}
                      </strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Giờ đào tạo</span>
                      <strong className="text-slate-900">{detailModal.emp.gio_dao_tao ?? 0} giờ</strong>
                    </div>
                  </div>
                </div>

                {/* 2. Chuyên môn & Tiến độ (Phần II) */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    2. Công việc chuyên môn & Tiến độ (Phần II – 80%)
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Điểm Phần II</span>
                      <strong className="text-slate-900">{detailModal.emp.diem_phan_2}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Số đầu việc</span>
                      <strong className="text-slate-900">{detailModal.emp.so_dau_viec_chuyen_mon ?? "—"} việc</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">KPI hoàn thành</span>
                      <strong className="text-emerald-700">{detailModal.emp.ty_le_hoan_thanh_kpi}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Đúng hạn</span>
                      <strong className="text-slate-900">
                        {detailModal.emp.ty_le_dung_han ?? (100 - Number(detailModal.emp.ty_le_tre_han || 0)).toFixed(2)}%
                      </strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Trễ hạn</span>
                      <strong className={Number(detailModal.emp.ty_le_tre_han) >= 20 ? "text-rose-600" : "text-slate-900"}>
                        {detailModal.emp.ty_le_tre_han}%
                      </strong>
                    </div>
                  </div>
                </div>

                {/* 3. Đối chiếu chấm điểm 3 cấp & Xu hướng */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    3. Đối chiếu chấm điểm & Xu hướng phong độ
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Nhân viên tự chấm</span>
                      <strong className="text-slate-900">{detailModal.emp.diem_tu_danh_gia}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Người kiểm tra</span>
                      <strong className="text-slate-900">{detailModal.emp.diem_nguoi_kiem_tra ?? detailModal.emp.diem_cbql}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">CBQL chấm</span>
                      <strong className="text-indigo-700">{detailModal.emp.diem_cbql}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Đồng nghiệp (360°)</span>
                      <strong className="text-slate-900">{detailModal.emp.diem_360_dong_nghiep} điểm</strong>
                    </div>
                  </div>
                  <div className="border border-t-0 border-slate-200 rounded-b-xl overflow-hidden grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50/50">
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Điểm kỳ trước</span>
                      <strong className="text-slate-800">{detailModal.emp.diem_ky_truoc ?? "—"}%</strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Biến động 1 tháng</span>
                      <strong className={Number(detailModal.emp.bien_dong_diem_1t || 0) < 0 ? "text-rose-600" : "text-emerald-700"}>
                        {detailModal.emp.bien_dong_diem_1t !== undefined
                          ? `${Number(detailModal.emp.bien_dong_diem_1t) > 0 ? "+" : ""}${detailModal.emp.bien_dong_diem_1t}`
                          : "—"}
                      </strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Xu hướng 3 tháng</span>
                      <strong className={Number(detailModal.emp.xu_huong_3_thang || 0) < 0 ? "text-rose-600" : "text-emerald-700"}>
                        {detailModal.emp.xu_huong_3_thang !== undefined
                          ? `${Number(detailModal.emp.xu_huong_3_thang) > 0 ? "+" : ""}${detailModal.emp.xu_huong_3_thang}`
                          : "—"}
                      </strong>
                    </div>
                    <div className="p-3">
                      <span className="text-[11px] text-slate-400 block">Trạng thái duyệt</span>
                      <strong className="text-indigo-700">{detailModal.emp.trang_thai_duyet || "Đã thẩm định"}</strong>
                    </div>
                  </div>
                </div>

                {/* Danh sách đầu việc chuyên môn (Phần II) đã kê khai trên phiếu */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Chi tiết các đầu việc chuyên môn đã kê khai trên phiếu ({modalTasks.length})
                  </div>
                  {loadingTasks ? (
                    <div className="border border-slate-200 rounded-xl p-4 text-xs text-slate-400 text-center">
                      Đang tải danh sách đầu việc...
                    </div>
                  ) : modalTasks.length > 0 ? (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-slate-50 text-slate-500 uppercase border-b">
                          <tr>
                            <th className="px-3 py-2">Nội dung công việc</th>
                            <th className="px-2.5 py-2 whitespace-nowrap">Hạn KH / TT</th>
                            <th className="px-2 py-2 text-center">Trễ hạn</th>
                            <th className="px-2 py-2 text-center">Trọng số</th>
                            <th className="px-2 py-2 text-center">Tự chấm</th>
                            <th className="px-2 py-2 text-center">CBQL</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {modalTasks.map((t: any, i: number) => (
                            <tr key={t.id || i}>
                              <td className="px-3 py-2 font-medium text-slate-800">
                                {t.noi_dung_cong_viec}
                              </td>
                              <td className="px-2.5 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                                {t.han_ke_hoach} → {t.han_thuc_te}
                              </td>
                              <td className="px-2 py-2 text-center">
                                {t.tre_han ? (
                                  <span className="text-rose-600 font-bold">Trễ</span>
                                ) : (
                                  <span className="text-emerald-600">Đúng hạn</span>
                                )}
                              </td>
                              <td className="px-2 py-2 text-center font-semibold">{t.trong_so}</td>
                              <td className="px-2 py-2 text-center">{t.diem_tu_cham}/4</td>
                              <td className="px-2 py-2 text-center font-bold text-indigo-700">
                                {t.diem_cbql}/4
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="border border-dashed border-slate-200 rounded-xl p-3.5 text-xs text-slate-500 bg-slate-50/50">
                      Phiếu dữ liệu lịch sử tổng hợp ({detailModal.emp.so_dau_viec_chuyen_mon ?? "nhiều"} đầu việc chuyên môn). Các phiếu mới nộp từ Cổng Nhân viên hoặc Biểu mẫu BM.01 sẽ hiển thị chi tiết từng dòng đầu việc tại đây.
                    </div>
                  )}
                </div>

                {/* 4. Kết luận xếp loại & Nhận xét văn bản */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5 bg-slate-50/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>Truyền thống: <strong>Loại {detailModal.shap.xep_loai_truyen_thong} ({detailModal.shap.diem_truyen_thong}%)</strong></span>
                      <span className="text-slate-300">→</span>
                      <span className={gradeBadge(detailModal.shap.xep_loai_ai)}>
                        AI: Loại {detailModal.shap.xep_loai_ai} ({(detailModal.shap.xac_suat_ai * 100).toFixed(0)}%)
                      </span>
                    </div>
                    <span className="text-slate-600">
                      Dự báo tháng tới:{" "}
                      <strong>
                        {detailModal.shap.predicted_next_score !== undefined
                          ? `${detailModal.shap.predicted_next_score}% (${detailModal.shap.predicted_next_delta >= 0 ? "+" : ""}${detailModal.shap.predicted_next_delta})`
                          : "—"}
                      </strong>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    <strong>Nhận xét AI:</strong> {detailModal.shap.shap_summary_vi}
                  </p>

                  {(detailModal.emp.y_kien_tu_danh_gia ||
                    detailModal.emp.y_kien_nguoi_kiem_tra ||
                    detailModal.emp.y_kien_cbql) && (
                    <div className="pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-700">
                      {detailModal.emp.y_kien_tu_danh_gia && (
                        <div><strong>Nhân viên tự nhận xét:</strong> {detailModal.emp.y_kien_tu_danh_gia}</div>
                      )}
                      {detailModal.emp.y_kien_nguoi_kiem_tra && (
                        <div><strong>Người kiểm tra:</strong> {detailModal.emp.y_kien_nguoi_kiem_tra}</div>
                      )}
                      {detailModal.emp.y_kien_cbql && (
                        <div><strong>Nhận xét CBQL:</strong> {detailModal.emp.y_kien_cbql}</div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
