"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  History,
  RotateCcw,
  Search,
} from "lucide-react";
import { api } from "@/lib/api";

function gradePill(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function statusPill(st?: string) {
  if (st === "Đã đưa vào tổng hợp")
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (st === "Đã xác nhận") return "bg-blue-50 text-blue-700 border-blue-200";
  if (st === "Trả lại") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function ManagerHistoryView() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitFilter, setUnitFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [gradeFilter, setGradeFilter] = useState("ALL");
  const [onlyDiscipline, setOnlyDiscipline] = useState(false);
  const [search, setSearch] = useState("");
  const [sortCfg, setSortCfg] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "id", dir: "desc" });
  const [selectedRec, setSelectedRec] = useState<any>(null);

  useEffect(() => {
    api
      .listRecords({ limit: 3000 })
      .then((all) => {
        const doneOrReviewed = all
          .filter((r) => r.trang_thai_duyet !== "Lưu dự thảo")
          .sort((a, b) => b.id - a.id);
        setRecords(doneOrReviewed);
        if (doneOrReviewed.length > 0) setSelectedRec(doneOrReviewed[0]);
      })
      .finally(() => setLoading(false));
  }, []);

  const companies = useMemo(
    () => Array.from(new Set(records.map((r) => r.don_vi).filter(Boolean))).sort(),
    [records]
  );

  const departments = useMemo(() => {
    const scope =
      unitFilter === "ALL" ? records : records.filter((r) => r.don_vi === unitFilter);
    return Array.from(new Set(scope.map((r) => r.phong_ban).filter(Boolean))).sort();
  }, [records, unitFilter]);

  useEffect(() => {
    if (deptFilter !== "ALL" && !departments.includes(deptFilter)) {
      setDeptFilter("ALL");
    }
  }, [departments, deptFilter]);

  const toggleSort = (key: string) =>
    setSortCfg((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "ho_ten" || key === "phong_ban" || key === "xep_loai_ai" ? "asc" : "desc" }
    );
  const arrow = (key: string) =>
    sortCfg.key === key ? (sortCfg.dir === "asc" ? " ↑" : " ↓") : " ↕";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = records.filter((r) => {
      if (unitFilter !== "ALL" && r.don_vi !== unitFilter) return false;
      if (deptFilter !== "ALL" && r.phong_ban !== deptFilter) return false;
      if (monthFilter !== "ALL" && String(r.thang) !== monthFilter) return false;
      if (gradeFilter !== "ALL" && r.xep_loai_ai !== gradeFilter) return false;
      if (onlyDiscipline && Number(r.vi_pham_ky_luat) !== 1) return false;
      if (!q) return true;
      return (
        String(r.ho_ten || "").toLowerCase().includes(q) ||
        String(r.ma_nv || "").toLowerCase().includes(q) ||
        String(r.phong_ban || "").toLowerCase().includes(q) ||
        String(r.id).includes(q)
      );
    });
    const m = sortCfg.dir === "asc" ? 1 : -1;
    const k = sortCfg.key;
    return [...list].sort((a, b) => {
      if (k === "ho_ten" || k === "phong_ban")
        return String(a[k] || "").localeCompare(String(b[k] || ""), "vi") * m;
      if (k === "xep_loai_ai")
        return String(a.xep_loai_ai || "").localeCompare(String(b.xep_loai_ai || "")) * m;
      return (Number(a[k] || 0) - Number(b[k] || 0)) * m;
    });
  }, [records, unitFilter, deptFilter, monthFilter, gradeFilter, onlyDiscipline, search, sortCfg]);

  const stats = useMemo(() => {
    const total = filtered.length;
    const finalized = filtered.filter((r) => r.trang_thai_duyet === "Đã đưa vào tổng hợp").length;
    const returned = filtered.filter((r) => r.trang_thai_duyet === "Trả lại").length;
    const disc = filtered.filter((r) => Number(r.vi_pham_ky_luat) === 1).length;
    return { total, finalized, returned, disc };
  }, [filtered]);

  const exportTeamCsv = () => {
    if (!filtered.length) return;
    const cols = [
      "id",
      "ma_nv",
      "ho_ten",
      "don_vi",
      "phong_ban",
      "ky_danh_gia",
      "diem_tu_danh_gia",
      "diem_cbql",
      "ty_le_hoan_thanh_kpi",
      "ty_le_tre_han",
      "vi_pham_ky_luat",
      "xep_loai_truyen_thong",
      "xep_loai_ai",
      "trang_thai_duyet",
      "y_kien_cbql",
    ];
    const csv = [
      cols.join(","),
      ...filtered.map((r) =>
        cols.map((k) => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(",")
      ),
    ].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "lich_su_duyet_phieu_quan_ly.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Lịch sử phiếu đã đánh giá & phê duyệt
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tra cứu lại toàn bộ phiếu đã xử lý, nhận xét CBQL đã ghi và xuất báo cáo đội ngũ theo kỳ
          </p>
        </div>

        <button
          onClick={exportTeamCsv}
          disabled={!filtered.length}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> Xuất CSV ({filtered.length} phiếu)
        </button>
      </div>

      {/* 4 Thẻ thống kê nhanh */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>Tổng phiếu tra cứu</span>
            <History className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {stats.total.toLocaleString("vi-VN")}
          </div>
        </div>
        <div className="apple-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>Đã chốt tổng hợp</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">
            {stats.finalized.toLocaleString("vi-VN")}
          </div>
        </div>
        <div className="apple-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>Phiếu từng trả lại</span>
            <RotateCcw className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600 mt-1">{stats.returned}</div>
        </div>
        <div className="apple-card p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>Ghi nhận kỷ luật</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">{stats.disc}</div>
        </div>
      </div>

      {/* Bộ lọc đa tầng */}
      <div className="apple-card p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="lg:col-span-3 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã NV, #ID..."
              className="w-full border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs bg-white"
            />
          </div>
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="lg:col-span-3 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
          >
            <option value="ALL">Tất cả công ty</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="lg:col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
          >
            <option value="ALL">Tất cả phòng ban</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="lg:col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
          >
            <option value="ALL">Cả 12 tháng</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={String(m)}>
                Tháng {m}
              </option>
            ))}
          </select>
          <select
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="lg:col-span-2 border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
          >
            <option value="ALL">Mọi hạng AI</option>
            {["A", "B", "C", "D"].map((g) => (
              <option key={g} value={g}>
                Loại {g}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyDiscipline}
            onChange={(e) => setOnlyDiscipline(e.target.checked)}
          />
          Chỉ hiển thị phiếu có ghi nhận xử lý kỷ luật ({stats.disc})
        </label>
      </div>

      {/* Bảng lịch sử + Khung chi tiết nhận xét */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 apple-card overflow-hidden">
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-xs sm:text-sm text-left tabular-nums">
              <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase border-b sticky top-0">
                <tr>
                  <th onClick={() => toggleSort("ho_ten")} className="px-3.5 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Nhân sự{arrow("ho_ten")}</th>
                  <th onClick={() => toggleSort("phong_ban")} className="px-3 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Phòng ban{arrow("phong_ban")}</th>
                  <th onClick={() => toggleSort("thang")} className="px-3 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Kỳ{arrow("thang")}</th>
                  <th onClick={() => toggleSort("diem_cbql")} className="px-3 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">CBQL{arrow("diem_cbql")}</th>
                  <th onClick={() => toggleSort("ty_le_hoan_thanh_kpi")} className="px-3 py-2.5 text-right cursor-pointer hover:text-indigo-700 select-none">KPI{arrow("ty_le_hoan_thanh_kpi")}</th>
                  <th onClick={() => toggleSort("xep_loai_ai")} className="px-3 py-2.5 text-center cursor-pointer hover:text-indigo-700 select-none">AI{arrow("xep_loai_ai")}</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Đang tải lịch sử phiếu...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      Không có phiếu nào khớp điều kiện lọc.
                    </td>
                  </tr>
                ) : (
                  filtered.slice(0, 200).map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRec(r)}
                      className={`cursor-pointer transition ${
                        selectedRec?.id === r.id ? "bg-indigo-50/80" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{r.ho_ten}</span>
                          {Number(r.vi_pham_ky_luat) === 1 && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                              ⚖️
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {r.ma_nv} · #{r.id}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">{r.phong_ban}</td>
                      <td className="px-3 py-2.5 text-xs">{r.ky_danh_gia}</td>
                      <td className="px-3 py-2.5 text-right font-bold text-slate-800">
                        {r.diem_cbql}%
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-700 font-semibold">
                        {r.ty_le_hoan_thanh_kpi}%
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-xs font-extrabold border ${gradePill(
                            r.xep_loai_ai
                          )}`}
                        >
                          {r.xep_loai_ai}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusPill(
                            r.trang_thai_duyet
                          )}`}
                        >
                          {r.trang_thai_duyet}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Chi tiết phiếu đã chọn bên phải */}
        <div className="lg:col-span-4 apple-card p-5 space-y-4">
          {!selectedRec ? (
            <div className="text-xs text-slate-400 text-center py-8">
              Nhấp vào 1 phiếu bên trái để xem chi tiết điểm và nhận xét đã lưu.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-mono font-bold text-indigo-600">
                    Phiếu #{selectedRec.id} · Kỳ {selectedRec.ky_danh_gia}
                  </div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 mt-0.5">
                    {selectedRec.ho_ten}
                  </h3>
                  <div className="text-xs text-slate-500">
                    {selectedRec.ma_nv} · {selectedRec.phong_ban}
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-xl text-xs font-extrabold border ${gradePill(
                    selectedRec.xep_loai_ai
                  )}`}
                >
                  AI: Loại {selectedRec.xep_loai_ai}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                  <span className="text-slate-400 block">Tự chấm / CBQL</span>
                  <strong className="text-slate-900">
                    {selectedRec.diem_tu_danh_gia}% / {selectedRec.diem_cbql}%
                  </strong>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                  <span className="text-slate-400 block">KPI / Trễ hạn</span>
                  <strong className="text-slate-900">
                    {selectedRec.ty_le_hoan_thanh_kpi}% / {selectedRec.ty_le_tre_han}%
                  </strong>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                  <span className="text-slate-400 block">Truyền thống → AI</span>
                  <strong className="text-slate-900">
                    Loại {selectedRec.xep_loai_truyen_thong} → Loại {selectedRec.xep_loai_ai}
                  </strong>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                  <span className="text-slate-400 block">Kỷ luật / Cảnh báo</span>
                  <strong
                    className={
                      Number(selectedRec.vi_pham_ky_luat) === 1 || selectedRec.canh_bao_phong_do
                        ? "text-rose-600"
                        : "text-emerald-700"
                    }
                  >
                    {Number(selectedRec.vi_pham_ky_luat) === 1
                      ? "⚖️ Kỷ luật"
                      : selectedRec.canh_bao_phong_do
                      ? "⚠️ Tụt phong độ"
                      : "Ổn định"}
                  </strong>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" />
                  Nhận xét bằng văn bản đã lưu
                </div>
                {selectedRec.y_kien_tu_danh_gia ||
                selectedRec.y_kien_nguoi_kiem_tra ||
                selectedRec.y_kien_cbql ? (
                  <div className="space-y-1.5 text-slate-600 leading-relaxed">
                    {selectedRec.y_kien_tu_danh_gia && (
                      <div>
                        <strong className="text-slate-800">Nhân viên:</strong>{" "}
                        {selectedRec.y_kien_tu_danh_gia}
                      </div>
                    )}
                    {selectedRec.y_kien_nguoi_kiem_tra && (
                      <div>
                        <strong className="text-slate-800">Người kiểm tra:</strong>{" "}
                        {selectedRec.y_kien_nguoi_kiem_tra}
                      </div>
                    )}
                    {selectedRec.y_kien_cbql && (
                      <div>
                        <strong className="text-indigo-800">CBQL:</strong>{" "}
                        {selectedRec.y_kien_cbql}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-400 italic">
                    Phiếu lịch sử chuẩn hóa chưa có ghi chú văn bản bổ sung.
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
