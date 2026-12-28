"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Briefcase,
  Calendar,
  GraduationCap,
  Mail,
  Phone,
  Search,
  User,
  Users,
} from "lucide-react";
import { api } from "@/lib/api";
import { comparePeriodAsc, periodKey } from "@/lib/types";

function gradePill(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function TeamDirectoryView() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [unitFilter, setUnitFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [selectedMaNv, setSelectedMaNv] = useState<string>("");

  useEffect(() => {
    Promise.all([api.listEmployees(), api.listRecords({ limit: 3000 })])
      .then(([emps, recs]) => {
        setEmployees(emps);
        setRecords(recs);
        if (emps.length > 0) setSelectedMaNv(emps[0].ma_nv);
      })
      .finally(() => setLoading(false));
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (unitFilter !== "ALL" && e.don_vi !== unitFilter) return false;
      if (deptFilter !== "ALL" && e.phong_ban !== deptFilter) return false;
      if (!q) return true;
      return (
        String(e.ho_ten || "").toLowerCase().includes(q) ||
        String(e.ma_nv || "").toLowerCase().includes(q) ||
        String(e.phong_ban || "").toLowerCase().includes(q) ||
        String(e.chuc_danh || "").toLowerCase().includes(q) ||
        String(e.email || "").toLowerCase().includes(q)
      );
    });
  }, [employees, unitFilter, deptFilter, search]);

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some((e) => e.ma_nv === selectedMaNv)) {
      setSelectedMaNv(filtered[0].ma_nv);
    } else if (filtered.length === 0) {
      setSelectedMaNv("");
    }
  }, [filtered, selectedMaNv]);

  const selectedEmp = useMemo(
    () => employees.find((e) => e.ma_nv === selectedMaNv) || null,
    [employees, selectedMaNv]
  );

  const empHistory = useMemo(() => {
    if (!selectedMaNv) return [];
    const byPeriod: Record<string, any> = {};
    for (const r of records) {
      if (r.ma_nv !== selectedMaNv) continue;
      const k = periodKey(r);
      if (!byPeriod[k] || r.id > byPeriod[k].id) {
        byPeriod[k] = r;
      }
    }
    return Object.values(byPeriod).sort((a: any, b: any) => comparePeriodAsc(b, a));
  }, [records, selectedMaNv]);

  const empSummary = useMemo(() => {
    if (!empHistory.length) return null;
    const n = empHistory.length;
    const avgKpi = (
      empHistory.reduce((s, r) => s + Number(r.ty_le_hoan_thanh_kpi || 0), 0) / n
    ).toFixed(1);
    const avgLate = (
      empHistory.reduce((s, r) => s + Number(r.ty_le_tre_han || 0), 0) / n
    ).toFixed(1);
    const totalTrain = empHistory
      .reduce((s, r) => s + Number(r.gio_dao_tao || 0), 0)
      .toFixed(0);
    const countA = empHistory.filter((r) => r.xep_loai_ai === "A").length;
    const countDisc = empHistory.filter((r) => Number(r.vi_pham_ky_luat) === 1).length;
    const latest = empHistory[0];
    return { avgKpi, avgLate, totalTrain, countA, countDisc, latest };
  }, [empHistory]);

  return (
    <div className="space-y-5">
      {/* Header + 2-level Filter */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Hồ sơ & Danh bạ Đội ngũ
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Tra cứu thông tin nhân sự dưới quyền, trạng thái công tác và toàn bộ lịch sử kết quả đánh giá 12 tháng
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

      {/* 2-Column Directory + Detailed Employee Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Employee List */}
        <div className="lg:col-span-4 apple-card p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, mã NV, chức danh, email..."
              className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs bg-white"
            />
          </div>

          <div className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5 px-1">
            <Users className="w-3.5 h-3.5" /> Hiển thị {filtered.length} nhân sự
          </div>

          <div className="space-y-2 max-h-[580px] overflow-y-auto pr-0.5">
            {loading ? (
              <div className="p-6 text-center text-xs text-slate-400">Đang tải danh bạ...</div>
            ) : filtered.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Không tìm thấy nhân sự phù hợp.
              </div>
            ) : (
              filtered.map((e) => {
                const isSel = selectedMaNv === e.ma_nv;
                const initial = e.ho_ten?.split(" ").slice(-1)[0]?.[0] || "N";
                return (
                  <button
                    key={e.ma_nv}
                    onClick={() => setSelectedMaNv(e.ma_nv)}
                    className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-center gap-3 ${
                      isSel
                        ? "bg-indigo-50/75 border-indigo-400 shadow-sm ring-1 ring-indigo-200"
                        : "bg-white border-slate-200/80 hover:border-indigo-200 hover:bg-slate-50/70"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl font-bold text-xs flex items-center justify-center shrink-0 ${
                        isSel
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {initial}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {e.ho_ten}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {e.ma_nv} · {e.chuc_danh}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {e.phong_ban}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Full Employee Dossier & 12-Month Activity History */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedEmp ? (
            <div className="apple-card p-10 text-center text-sm text-slate-400">
              Chọn 1 nhân sự ở danh bạ bên trái để xem hồ sơ chi tiết và lịch sử đánh giá.
            </div>
          ) : (
            <>
              {/* Profile Info Card */}
              <div className="apple-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white font-display font-extrabold text-xl flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
                      {selectedEmp.ho_ten?.split(" ").slice(-1)[0]?.[0] || "N"}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-extrabold text-slate-900">
                          {selectedEmp.ho_ten}
                        </h2>
                        <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md">
                          {selectedEmp.ma_nv}
                        </span>
                        <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                          {selectedEmp.trang_thai_lam_viec || "Đang làm việc"}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600 mt-0.5">
                        {selectedEmp.chuc_danh} · <strong>{selectedEmp.phong_ban}</strong> ·{" "}
                        {selectedEmp.don_vi}
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-slate-400" />
                          {selectedEmp.email || "Chưa cập nhật"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {selectedEmp.so_dien_thoai || "Chưa cập nhật"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-slate-400" />
                          {selectedEmp.gioi_tinh} · Sinh {selectedEmp.ngay_sinh}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Briefcase className="w-3 h-3" /> Cấp bậc
                    </span>
                    <strong className="text-slate-800 block mt-0.5">
                      {selectedEmp.cap_bac}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <span className="text-slate-400 flex items-center gap-1">
                      <GraduationCap className="w-3 h-3" /> Trình độ
                    </span>
                    <strong className="text-slate-800 block mt-0.5">
                      {selectedEmp.trinh_do || "Đại học"}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Ngày vào làm
                    </span>
                    <strong className="text-slate-800 block mt-0.5">
                      {selectedEmp.ngay_vao_lam || "—"}
                    </strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-2.5">
                    <span className="text-slate-400 block">Luồng kiểm tra / duyệt</span>
                    <strong className="text-slate-800 block mt-0.5 truncate">
                      {selectedEmp.nguoi_kiem_tra} → {selectedEmp.cbql_truc_tiep}
                    </strong>
                  </div>
                </div>
              </div>

              {/* 4 Performance Summary Cards */}
              {empSummary && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="apple-card p-3.5">
                    <div className="text-[11px] text-slate-400 font-semibold">KPI TB cả năm</div>
                    <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
                      {empSummary.avgKpi}%
                    </div>
                  </div>
                  <div className="apple-card p-3.5">
                    <div className="text-[11px] text-slate-400 font-semibold">Trễ hạn TB</div>
                    <div
                      className={`text-xl font-extrabold mt-0.5 ${
                        Number(empSummary.avgLate) >= 20 ? "text-rose-600" : "text-slate-800"
                      }`}
                    >
                      {empSummary.avgLate}%
                    </div>
                  </div>
                  <div className="apple-card p-3.5">
                    <div className="text-[11px] text-slate-400 font-semibold">Số tháng Loại A</div>
                    <div className="text-xl font-extrabold text-indigo-700 mt-0.5">
                      {empSummary.countA} / {empHistory.length}
                    </div>
                  </div>
                  <div className="apple-card p-3.5">
                    <div className="text-[11px] text-slate-400 font-semibold">
                      Đào tạo / Kỷ luật
                    </div>
                    <div className="text-sm font-extrabold text-slate-800 mt-1">
                      {empSummary.totalTrain} giờ ·{" "}
                      <span
                        className={
                          empSummary.countDisc > 0 ? "text-rose-600" : "text-emerald-600"
                        }
                      >
                        {empSummary.countDisc} kỷ luật
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* 12-Month Evaluation Activity Table */}
              <div className="apple-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Lịch sử hoạt động & kết quả đánh giá ({empHistory.length} kỳ)
                  </h3>
                  <span className="text-xs text-slate-400">Mới nhất hiển thị trên cùng</span>
                </div>

                <div className="overflow-x-auto max-h-[340px] border border-slate-200/70 rounded-xl">
                  <table className="w-full text-xs text-left tabular-nums">
                    <thead className="bg-slate-50 text-slate-500 uppercase border-b sticky top-0">
                      <tr>
                        <th className="px-3 py-2">Kỳ</th>
                        <th className="px-2.5 py-2 text-right">KPI</th>
                        <th className="px-2.5 py-2 text-right">Trễ hạn</th>
                        <th className="px-2.5 py-2 text-right">CBQL</th>
                        <th className="px-2.5 py-2 text-right">Đào tạo</th>
                        <th className="px-2.5 py-2 text-center">AI</th>
                        <th className="px-3 py-2">Ghi nhận / Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {empHistory.map((r: any) => (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-semibold text-slate-800">
                            {r.ky_danh_gia}
                          </td>
                          <td className="px-2.5 py-2 text-right font-bold text-emerald-700">
                            {r.ty_le_hoan_thanh_kpi}%
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-semibold ${
                              Number(r.ty_le_tre_han) >= 20 ? "text-rose-600" : "text-slate-600"
                            }`}
                          >
                            {r.ty_le_tre_han}%
                          </td>
                          <td className="px-2.5 py-2 text-right font-semibold text-slate-800">
                            {r.diem_cbql}%
                          </td>
                          <td className="px-2.5 py-2 text-right text-slate-600">
                            {r.gio_dao_tao}h
                          </td>
                          <td className="px-2.5 py-2 text-center">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md font-extrabold border ${gradePill(
                                r.xep_loai_ai
                              )}`}
                            >
                              {r.xep_loai_ai}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-slate-600">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {Number(r.vi_pham_ky_luat) === 1 && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700">
                                  ⚖️ Kỷ luật
                                </span>
                              )}
                              {r.canh_bao_phong_do && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                                  Tụt phong độ
                                </span>
                              )}
                              <span>{r.trang_thai_duyet}</span>
                            </div>
                            {r.y_kien_cbql && (
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-xs">
                                “{r.y_kien_cbql}”
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
