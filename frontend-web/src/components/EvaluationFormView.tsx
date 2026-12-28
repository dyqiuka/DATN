"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { comparePeriodAsc } from "@/lib/types";
import ShapBarChart from "./ShapBarChart";

function gradeFromScore(score: number, hasDiscipline = false) {
  let g = "D";
  if (score >= 85) g = "A";
  else if (score >= 75) g = "B";
  else if (score >= 65) g = "C";
  if (hasDiscipline && g === "A") return "B";
  return g;
}

function gradeBadgeCls(g: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function EvaluationFormView() {
  const [cycle, setCycle] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [criteria, setCriteria] = useState<any[]>([]);
  const [allRecords, setAllRecords] = useState<any[]>([]);

  const [selectedUnit, setSelectedUnit] = useState("ALL");
  const [selectedDept, setSelectedDept] = useState("ALL");
  const [empSearch, setEmpSearch] = useState("");
  const [selectedMaNv, setSelectedMaNv] = useState("");
  const [thang, setThang] = useState(12);
  const [nam, setNam] = useState(2026);
  const [p1Scores, setP1Scores] = useState<Record<number, { tu: number; ql: number }>>({});

  const [tasks, setTasks] = useState([
    {
      noi_dung_cong_viec: "Hoàn thiện module nghiệp vụ theo kế hoạch",
      han_ke_hoach: "25/12/2026",
      han_thuc_te: "25/12/2026",
      tre_han: false,
      trong_so: 4,
      diem_tu_cham: 4,
      diem_cbql: 4,
    },
    {
      noi_dung_cong_viec: "Báo cáo tổng hợp & phối hợp liên phòng ban",
      han_ke_hoach: "28/12/2026",
      han_thuc_te: "30/12/2026",
      tre_han: true,
      trong_so: 3,
      diem_tu_cham: 4,
      diem_cbql: 3,
    },
  ]);

  const [kpi, setKpi] = useState(95);
  const [diem360, setDiem360] = useState(82);
  const [diMuon, setDiMuon] = useState(1);
  const [nghiKp, setNghiKp] = useState(0);
  const [viPham, setViPham] = useState(false);
  const [gioDaoTao, setGioDaoTao] = useState(8);
  const [diemKyTruoc, setDiemKyTruoc] = useState(88);
  const [trangThai, setTrangThai] = useState("Đã xác nhận");
  const [yKienTu, setYKienTu] = useState(
    "Hoàn thành các đầu việc chuyên môn theo kế hoạch tháng, phối hợp tốt với phòng ban."
  );
  const [yKienCbql, setYKienCbql] = useState(
    "CBQL đã rà soát kết quả thực hiện công việc và xác nhận điểm đánh giá kỳ này."
  );
  const [saving, setSaving] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  // Inline CRUD state for Part I criteria (HR Admin direct control)
  const [addingCrit, setAddingCrit] = useState(false);
  const [newCritName, setNewCritName] = useState("");
  const [newCritFreq, setNewCritFreq] = useState("Hàng tháng");
  const [newCritWeight, setNewCritWeight] = useState(2);
  const [editCritId, setEditCritId] = useState<number | null>(null);
  const [editCritName, setEditCritName] = useState("");
  const [editCritFreq, setEditCritFreq] = useState("Hàng tháng");
  const [editCritWeight, setEditCritWeight] = useState(2);

  const reloadCriteria = async () => {
    const crits = await api.listCriteria(true);
    const p1Crits = crits.filter((c) => c.nhom.startsWith("Phần I"));
    setCriteria(p1Crits);
    setP1Scores((prev) => {
      const next = { ...prev };
      p1Crits.forEach((c) => {
        if (!next[c.id]) next[c.id] = { tu: 4, ql: 4 };
      });
      return next;
    });
  };

  const handleAddCriterion = async () => {
    if (!newCritName.trim()) return;
    await api.createCriterion({
      nhom: "Phần I - Tác phong (20%)",
      ten_tieu_chi: newCritName.trim(),
      tan_suat: newCritFreq,
      trong_so: Number(newCritWeight) || 2,
      mo_ta: "",
      is_active: true,
    });
    setNewCritName("");
    setNewCritWeight(2);
    setAddingCrit(false);
    await reloadCriteria();
  };

  const handleSaveEditCriterion = async (cid: number) => {
    if (!editCritName.trim()) return;
    await api.updateCriterion(cid, {
      nhom: "Phần I - Tác phong (20%)",
      ten_tieu_chi: editCritName.trim(),
      tan_suat: editCritFreq,
      trong_so: Number(editCritWeight) || 2,
      mo_ta: "",
      is_active: true,
    });
    setEditCritId(null);
    await reloadCriteria();
  };

  const handleDeleteCriterion = async (cid: number, name: string) => {
    if (!window.confirm(`Xóa tiêu chí "${name}" khỏi Phần I?`)) return;
    await api.deleteCriterion(cid);
    await reloadCriteria();
  };

  useEffect(() => {
    Promise.all([
      api.getCycle().catch(() => ({ is_open: true, thang: 12, nam: 2026, from_day: 28, to_day: 18, note: "" })),
      api.listEmployees(),
      api.listCriteria(true),
      api.listRecords({ limit: 3000 }),
    ]).then(([cyc, emps, crits, recs]) => {
      setCycle(cyc);
      if (cyc?.thang) setThang(Number(cyc.thang));
      if (cyc?.nam) setNam(Number(cyc.nam));
      setEmployees(emps);
      setAllRecords(recs);
      if (emps.length > 0) setSelectedMaNv(emps[0].ma_nv);
      const p1Crits = crits.filter((c) => c.nhom.startsWith("Phần I"));
      setCriteria(p1Crits);
      const initScores: Record<number, { tu: number; ql: number }> = {};
      p1Crits.forEach((c) => (initScores[c.id] = { tu: 4, ql: 4 }));
      setP1Scores(initScores);
    });
  }, []);

  const companies = useMemo(
    () => Array.from(new Set(employees.map((e) => e.don_vi).filter(Boolean))).sort(),
    [employees]
  );

  const departments = useMemo(() => {
    const scope =
      selectedUnit === "ALL"
        ? employees
        : employees.filter((e) => e.don_vi === selectedUnit);
    return Array.from(new Set(scope.map((e) => e.phong_ban).filter(Boolean))).sort();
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
    }
  }, [filteredEmployees, selectedMaNv]);

  useEffect(() => {
    if (!selectedMaNv || !allRecords.length) return;
    const empHist = allRecords
      .filter((r) => r.ma_nv === selectedMaNv)
      .sort(comparePeriodAsc);
    if (empHist.length > 0) {
      setDiemKyTruoc(empHist[empHist.length - 1].diem_cbql);
    }
  }, [selectedMaNv, allRecords]);

  const emp = employees.find((e) => e.ma_nv === selectedMaNv);
  const isCycleOpen = cycle ? Boolean(cycle.is_open) : true;

  const totalW1 = criteria.reduce((s, c) => s + c.trong_so, 0) || 1;
  const diemP1Tu =
    Math.round(
      (criteria.reduce((s, c) => s + c.trong_so * (p1Scores[c.id]?.tu ?? 4), 0) /
        (4 * totalW1)) *
        10000
    ) / 100;
  const diemP1Ql =
    Math.round(
      (criteria.reduce((s, c) => s + c.trong_so * (p1Scores[c.id]?.ql ?? 4), 0) /
        (4 * totalW1)) *
        10000
    ) / 100;

  const totalW2 = tasks.reduce((s, t) => s + Number(t.trong_so || 1), 0) || 1;
  const diemP2Tu = tasks.length
    ? Math.round(
        (tasks.reduce((s, t) => s + Number(t.trong_so) * Number(t.diem_tu_cham), 0) /
          (4 * totalW2)) *
          10000
      ) / 100
    : 0;
  const diemP2Ql = tasks.length
    ? Math.round(
        (tasks.reduce((s, t) => s + Number(t.trong_so) * Number(t.diem_cbql), 0) /
          (4 * totalW2)) *
          10000
      ) / 100
    : 0;
  const tyLeTreHan = tasks.length
    ? Math.round((tasks.filter((t) => t.tre_han).length / tasks.length) * 10000) / 100
    : 0;

  const diemTuTong = Math.round((0.2 * diemP1Tu + 0.8 * diemP2Tu) * 100) / 100;
  const diemQlTong = Math.round((0.2 * diemP1Ql + 0.8 * diemP2Ql) * 100) / 100;
  const diffTuQl = Math.round((diemTuTong - diemQlTong) * 100) / 100;
  const expectedGrade = gradeFromScore(diemQlTong, viPham);

  const handleSubmit = async () => {
    if (!emp || !isCycleOpen) return;
    if (tasks.length === 0) {
      setErrMsg("Vui lòng kê khai tối thiểu 1 đầu việc chuyên môn (Phần II) trước khi lưu phiếu.");
      return;
    }
    setSaving(true);
    setErrMsg(null);
    setResult(null);
    try {
      const res = await api.predictSingle({
        ma_nv: emp.ma_nv,
        ho_ten: emp.ho_ten,
        don_vi: emp.don_vi,
        phong_ban: emp.phong_ban,
        cap_bac: emp.cap_bac,
        mau_bieu: emp.mau_bieu,
        thang,
        nam,
        diem_phan_1: diemP1Ql,
        diem_phan_2: diemP2Ql,
        ty_le_hoan_thanh_kpi: kpi,
        ty_le_tre_han: tyLeTreHan,
        so_ngay_di_muon: diMuon,
        so_ngay_nghi_khong_phep: nghiKp,
        vi_pham_ky_luat: viPham ? 1 : 0,
        so_dau_viec_chuyen_mon: tasks.length,
        gio_dao_tao: gioDaoTao,
        diem_tu_danh_gia: diemTuTong,
        diem_nguoi_kiem_tra: diemQlTong,
        diem_cbql: diemQlTong,
        diem_360_dong_nghiep: diem360,
        diem_ky_truoc: diemKyTruoc,
        y_kien_tu_danh_gia: yKienTu,
        y_kien_cbql: yKienCbql,
        trang_thai_duyet: trangThai,
        tasks,
        save_to_db: true,
      });
      setResult(res);
    } catch (e: any) {
      setErrMsg(e?.message || "Không thể lưu phiếu đánh giá. Vui lòng kiểm tra trạng thái kỳ đánh giá.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          Lập phiếu & Quản trị biểu mẫu (BM.ĐGXLNS.01)
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Thêm/Sửa/Xóa trực tiếp tiêu chí Phần I, đầu việc Phần II, nhận xét văn bản Phần III và chạy AI thẩm định ngay khi lưu
        </p>
      </div>

      {/* Trạng thái Mở/Đóng kỳ đánh giá */}
      {cycle && (
        <div
          className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 text-xs font-medium ${
            isCycleOpen
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {isCycleOpen ? (
              <CalendarClock className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>
              {isCycleOpen ? (
                <>
                  <strong>Kỳ đánh giá Tháng {cycle.thang ?? thang}/{cycle.nam ?? nam} đang MỞ</strong> — Cán bộ quản lý có thể chấm điểm & lưu phiếu (Từ ngày {cycle.from_day ?? 28} đến ngày {cycle.to_day ?? 18}).
                </>
              ) : (
                <>
                  <strong>Kỳ đánh giá hiện đang ĐÓNG</strong> — Bạn chỉ có thể xem trước biểu mẫu. Liên hệ HR Admin mở kỳ tại mục <em>Thiết lập đánh giá</em> để lưu phiếu.
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Thanh tổng kết điểm gọn gàng 1 hàng */}
      <div className="apple-card p-4 grid grid-cols-2 lg:grid-cols-4 gap-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div className="pt-1 lg:pt-0">
          <div className="text-[11px] font-semibold text-slate-400">Tự chấm tổng</div>
          <div className="text-xl font-extrabold text-slate-800 mt-0.5">{diemTuTong}%</div>
          <div className="text-[11px] text-slate-500">P1: {diemP1Tu}% · P2: {diemP2Tu}%</div>
        </div>

        <div className="pt-2 lg:pt-0 lg:pl-4">
          <div className="text-[11px] font-semibold text-slate-400">CBQL chấm tổng</div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-xl font-extrabold text-indigo-700">{diemQlTong}%</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${gradeBadgeCls(expectedGrade)}`}>
              Dự kiến {expectedGrade}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">P1 (20%): {diemP1Ql}% · P2 (80%): {diemP2Ql}%</div>
        </div>

        <div className="pt-2 lg:pt-0 lg:pl-4">
          <div className="text-[11px] font-semibold text-slate-400">Chênh lệch Tự chấm – CBQL</div>
          <div className={`text-xl font-extrabold mt-0.5 ${Math.abs(diffTuQl) >= 10 ? "text-amber-600" : "text-emerald-700"}`}>
            {diffTuQl > 0 ? `+${diffTuQl}` : diffTuQl} điểm
          </div>
          <div className="text-[11px] text-slate-500">
            {Math.abs(diffTuQl) >= 10 ? "Lệch lớn — AI sẽ đối chiếu kỹ" : "Đồng thuận tốt"}
          </div>
        </div>

        <div className="pt-2 lg:pt-0 lg:pl-4">
          <div className="text-[11px] font-semibold text-slate-400">Tỷ lệ trễ hạn (Phần II)</div>
          <div className={`text-xl font-extrabold mt-0.5 ${tyLeTreHan >= 25 ? "text-rose-600" : "text-slate-800"}`}>
            {tyLeTreHan}%
          </div>
          <div className="text-[11px] text-slate-500">
            {tasks.filter((t) => t.tre_han).length} / {tasks.length} đầu việc trễ hạn
          </div>
        </div>
      </div>

      <div className="apple-card rounded-2xl p-5 space-y-5">
        {/* Bước 1: Chọn Công ty -> Phòng ban -> Nhân sự + Kỳ đánh giá (Năm nhập tự do) */}
        <div className="space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            1. Thông tin nhân sự & Kỳ đánh giá
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Công ty / Đơn vị
              </label>
              <select
                value={selectedUnit}
                onChange={(e) => setSelectedUnit(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
              >
                <option value="ALL">Tất cả công ty ({employees.length} NV)</option>
                {companies.map((c) => (
                  <option key={c} value={c}>
                    {c} ({employees.filter((e) => e.don_vi === c).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Phòng ban
              </label>
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
              >
                <option value="ALL">Tất cả phòng ban ({departments.length})</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nhân sự ({filteredEmployees.length})
              </label>
              <select
                value={selectedMaNv}
                onChange={(e) => setSelectedMaNv(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
              >
                {filteredEmployees.map((e) => (
                  <option key={e.ma_nv} value={e.ma_nv}>
                    {e.ma_nv} – {e.ho_ten}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kỳ đánh giá (Tháng / Năm tự do)
              </label>
              <div className="flex gap-2">
                <select
                  value={thang}
                  onChange={(e) => setThang(Number(e.target.value))}
                  className="flex-1 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-medium bg-white"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      Tháng {m}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={nam}
                  onChange={(e) => setNam(Number(e.target.value) || 2026)}
                  placeholder="Năm"
                  title="Nhập bất kỳ năm nào (VD: 2026, 2030...)"
                  className="w-24 border border-slate-200 rounded-xl px-2.5 py-2 text-xs bg-white font-bold text-center"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2 text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              {emp && (
                <>
                  <span><strong>{emp.ho_ten}</strong> ({emp.cap_bac})</span>
                  <span className="text-slate-300">·</span>
                  <span>Luồng duyệt: {emp.nguoi_kiem_tra} → {emp.cbql_truc_tiep}</span>
                  <span className="text-slate-300">·</span>
                  <span>Điểm kỳ trước: <strong className="text-indigo-700">{diemKyTruoc}%</strong></span>
                </>
              )}
            </div>
            <input
              value={empSearch}
              onChange={(e) => setEmpSearch(e.target.value)}
              placeholder="Tìm nhanh tên / mã NV..."
              className="w-48 border border-slate-200 rounded-lg px-2.5 py-1 text-xs bg-white"
            />
          </div>
        </div>

        {/* PHẦN I */}
        <div className="border border-blue-200/80 rounded-xl overflow-hidden">
          <div className="bg-blue-50/80 px-4 py-2.5 flex flex-wrap justify-between items-center gap-2 border-b border-blue-200/80">
            <span className="font-bold text-xs sm:text-sm text-blue-950">
              PHẦN I: TINH THẦN, TÁC PHONG LÀM VIỆC (20%)
            </span>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-blue-700">
                CBQL Phần I: {diemP1Ql}%
              </span>
              <button
                type="button"
                onClick={() => setAddingCrit((v) => !v)}
                className="flex items-center gap-1 bg-blue-600 text-white px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm tiêu chí
              </button>
            </div>
          </div>

          {addingCrit && (
            <div className="px-4 py-3 bg-indigo-50/60 border-b border-indigo-200/70 flex flex-wrap items-center gap-2">
              <input
                value={newCritName}
                onChange={(e) => setNewCritName(e.target.value)}
                placeholder="Nhập tên tiêu chí mới (VD: 6. Tuân thủ bảo mật thông tin)..."
                className="flex-1 min-w-[220px] border border-slate-200 rounded-lg px-3 py-1.5 text-xs bg-white"
              />
              <input
                value={newCritFreq}
                onChange={(e) => setNewCritFreq(e.target.value)}
                placeholder="Tần suất"
                className="w-28 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              />
              <input
                type="number"
                min={1}
                max={5}
                value={newCritWeight}
                onChange={(e) => setNewCritWeight(Number(e.target.value))}
                title="Trọng số (1-5)"
                className="w-16 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-center bg-white"
              />
              <button
                type="button"
                onClick={handleAddCriterion}
                className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> Lưu
              </button>
              <button
                type="button"
                onClick={() => setAddingCrit(false)}
                className="inline-flex items-center gap-1 bg-white border border-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Hủy
              </button>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-2 text-left">Tiêu chí (Thêm / Sửa / Xóa trực tiếp)</th>
                  <th className="px-3 py-2 text-center">Tần suất</th>
                  <th className="px-3 py-2 text-center">Trọng số</th>
                  <th className="px-3 py-2 text-center">Tự chấm (1–4)</th>
                  <th className="px-3 py-2 text-center">CBQL chấm (1–4)</th>
                  <th className="px-2 py-2 text-center">Sửa/Xóa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {criteria.map((c) => {
                  const isEditing = editCritId === c.id;
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-2 font-medium text-slate-800">
                        {isEditing ? (
                          <input
                            value={editCritName}
                            onChange={(e) => setEditCritName(e.target.value)}
                            className="w-full border border-indigo-300 rounded-lg px-2.5 py-1 text-xs bg-white"
                          />
                        ) : (
                          c.ten_tieu_chi
                        )}
                      </td>
                      <td className="px-3 py-2 text-center text-xs text-slate-500">
                        {isEditing ? (
                          <input
                            value={editCritFreq}
                            onChange={(e) => setEditCritFreq(e.target.value)}
                            className="w-24 border border-indigo-300 rounded-lg px-2 py-1 text-xs text-center bg-white"
                          />
                        ) : (
                          c.tan_suat
                        )}
                      </td>
                      <td className="px-3 py-2 text-center font-semibold">
                        {isEditing ? (
                          <input
                            type="number"
                            min={1}
                            max={5}
                            value={editCritWeight}
                            onChange={(e) => setEditCritWeight(Number(e.target.value))}
                            className="w-14 border border-indigo-300 rounded-lg px-1.5 py-1 text-xs text-center bg-white"
                          />
                        ) : (
                          c.trong_so
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <select
                          value={p1Scores[c.id]?.tu ?? 4}
                          onChange={(e) =>
                            setP1Scores({
                              ...p1Scores,
                              [c.id]: { ...p1Scores[c.id], tu: Number(e.target.value) },
                            })
                          }
                          className="border border-slate-200 rounded-lg px-2 py-1 text-sm bg-white"
                        >
                          {[4, 3, 2, 1].map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <select
                          value={p1Scores[c.id]?.ql ?? 4}
                          onChange={(e) =>
                            setP1Scores({
                              ...p1Scores,
                              [c.id]: { ...p1Scores[c.id], ql: Number(e.target.value) },
                            })
                          }
                          className="border border-indigo-200 rounded-lg px-2 py-1 text-sm font-semibold text-indigo-800 bg-indigo-50/40"
                        >
                          {[4, 3, 2, 1].map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-2 text-center">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEditCriterion(c.id)}
                              title="Lưu thay đổi"
                              className="p-1 rounded bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditCritId(null)}
                              title="Hủy"
                              className="p-1 rounded bg-slate-200 text-slate-600 hover:bg-slate-300 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditCritId(c.id);
                                setEditCritName(c.ten_tieu_chi);
                                setEditCritFreq(c.tan_suat || "Hàng tháng");
                                setEditCritWeight(c.trong_so || 2);
                              }}
                              title="Sửa tiêu chí"
                              className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCriterion(c.id, c.ten_tieu_chi)}
                              title="Xóa tiêu chí"
                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-slate-50 border-t grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
            <label className="flex items-center gap-2 text-slate-700">
              Đi muộn (ngày):
              <input
                type="number"
                min={0}
                max={20}
                value={diMuon}
                onChange={(e) => setDiMuon(Number(e.target.value))}
                className="w-20 border border-slate-200 rounded-lg px-2 py-1 bg-white"
              />
            </label>
            <label className="flex items-center gap-2 text-slate-700">
              Nghỉ không phép:
              <input
                type="number"
                min={0}
                max={10}
                value={nghiKp}
                onChange={(e) => setNghiKp(Number(e.target.value))}
                className="w-20 border border-slate-200 rounded-lg px-2 py-1 bg-white"
              />
            </label>
            <label className="flex items-center gap-2 cursor-pointer text-rose-700 font-semibold">
              <input
                type="checkbox"
                checked={viPham}
                onChange={(e) => setViPham(e.target.checked)}
              />
              Bị xử lý kỷ luật trong kỳ
            </label>
          </div>
        </div>

        {/* PHẦN II */}
        <div className="border border-blue-200/80 rounded-xl overflow-hidden">
          <div className="bg-blue-50/80 px-4 py-2.5 flex flex-wrap justify-between items-center gap-2 border-b border-blue-200/80">
            <span className="font-bold text-xs sm:text-sm text-blue-950">
              PHẦN II: CÁC CÔNG VIỆC CHUYÊN MÔN (80%)
            </span>
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-blue-700">
                CBQL Phần II: {diemP2Ql}% | Trễ hạn: {tyLeTreHan}%
              </span>
              <button
                onClick={() =>
                  setTasks([
                    ...tasks,
                    {
                      noi_dung_cong_viec: "Đầu việc mới",
                      han_ke_hoach: "30/12/2026",
                      han_thuc_te: "30/12/2026",
                      tre_han: false,
                      trong_so: 3,
                      diem_tu_cham: 4,
                      diem_cbql: 4,
                    },
                  ])
                }
                className="flex items-center gap-1 bg-blue-600 text-white px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm dòng
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b">
                <tr>
                  <th className="px-3 py-2 text-left">Nội dung công việc</th>
                  <th className="px-2 py-2">Hạn KH</th>
                  <th className="px-2 py-2">Hạn TT</th>
                  <th className="px-2 py-2 text-center">Trễ hạn</th>
                  <th className="px-2 py-2 text-center">Trọng số</th>
                  <th className="px-2 py-2 text-center">Tự chấm</th>
                  <th className="px-2 py-2 text-center">CBQL</th>
                  <th className="px-2 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-1.5">
                      <input
                        value={t.noi_dung_cong_viec}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].noi_dung_cong_viec = e.target.value;
                          setTasks(n);
                        }}
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1 text-sm"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={t.han_ke_hoach}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].han_ke_hoach = e.target.value;
                          setTasks(n);
                        }}
                        className="w-24 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={t.han_thuc_te}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].han_thuc_te = e.target.value;
                          setTasks(n);
                        }}
                        className="w-24 border border-slate-200 rounded-lg px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={t.tre_han}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].tre_han = e.target.checked;
                          setTasks(n);
                        }}
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="number"
                        min={1}
                        max={5}
                        value={t.trong_so}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].trong_so = Number(e.target.value);
                          setTasks(n);
                        }}
                        className="w-14 border border-slate-200 rounded-lg px-1.5 py-1 text-center"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={t.diem_tu_cham}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].diem_tu_cham = Number(e.target.value);
                          setTasks(n);
                        }}
                        className="w-14 border border-slate-200 rounded-lg px-1.5 py-1 text-center"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <input
                        type="number"
                        min={1}
                        max={4}
                        value={t.diem_cbql}
                        onChange={(e) => {
                          const n = [...tasks];
                          n[idx].diem_cbql = Number(e.target.value);
                          setTasks(n);
                        }}
                        className="w-14 border border-indigo-200 rounded-lg px-1.5 py-1 text-center font-semibold text-indigo-800 bg-indigo-50/40"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        onClick={() => setTasks(tasks.filter((_, i) => i !== idx))}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        title="Xóa đầu việc"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Chỉ số bổ sung cho AI */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              KPI hoàn thành (%)
            </label>
            <input
              type="number"
              value={kpi}
              onChange={(e) => setKpi(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Điểm 360° đồng nghiệp
            </label>
            <input
              type="number"
              value={diem360}
              onChange={(e) => setDiem360(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Giờ đào tạo trong kỳ
            </label>
            <input
              type="number"
              value={gioDaoTao}
              onChange={(e) => setGioDaoTao(Number(e.target.value))}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Trạng thái lưu phiếu
            </label>
            <select
              value={trangThai}
              onChange={(e) => setTrangThai(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white"
            >
              <option>Chờ kiểm tra</option>
              <option>Chờ quản lý đánh giá</option>
              <option>Đã xác nhận</option>
              <option>Lưu dự thảo</option>
            </select>
          </div>
        </div>

        {/* PHẦN III: NHẬN XÉT & ĐÁNH GIÁ BẰNG VĂN BẢN */}
        <div className="border border-indigo-200/80 rounded-xl overflow-hidden">
          <div className="bg-indigo-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/70">
            <span className="font-bold text-xs sm:text-sm text-indigo-950">
              PHẦN III: NHẬN XÉT & ĐÁNH GIÁ BẰNG VĂN BẢN
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                {
                  label: "✓ Hoàn thành tốt",
                  text: "Hoàn thành tốt các đầu việc được giao, chủ động phối hợp và đảm bảo chất lượng chuyên môn.",
                },
                {
                  label: "⏱️ Cần cải thiện tiến độ",
                  text: "Đáp ứng yêu cầu chuyên môn cơ bản nhưng cần cải thiện tốc độ xử lý và kiểm soát hạn hoàn thành công việc.",
                },
                {
                  label: "⚖️ Ghi nhận kỷ luật",
                  text: "Ghi nhận vi phạm nội quy / quyết định xử lý kỷ luật trong kỳ. Đề nghị nghiêm túc rút kinh nghiệm và khắc phục ngay trong tháng tới.",
                },
              ].map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => setYKienCbql(tpl.text)}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-100/70 text-indigo-700 border border-indigo-200/80 transition cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setYKienTu("");
                  setYKienCbql("");
                }}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 transition cursor-pointer"
              >
                Xóa trắng
              </button>
            </div>
          </div>

          <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 bg-white">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Ý kiến tự đánh giá / Giải trình của Nhân viên
              </label>
              <textarea
                rows={3}
                value={yKienTu}
                onChange={(e) => setYKienTu(e.target.value)}
                placeholder="Ghi nhận kết quả nổi bật, khó khăn hoặc đề xuất của nhân viên..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-slate-50/50 focus:bg-white resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center justify-between gap-2">
                <span>Nhận xét & Đánh giá chi tiết của CBQL</span>
                {viPham && (
                  <span className="text-[11px] font-bold text-rose-600">
                    * Nhớ ghi rõ lý do xử lý kỷ luật
                  </span>
                )}
              </label>
              <textarea
                rows={3}
                value={yKienCbql}
                onChange={(e) => setYKienCbql(e.target.value)}
                placeholder="Nhận xét điểm mạnh, điểm cần khắc phục, định hướng đào tạo hoặc lý do xử lý kỷ luật (nếu có)..."
                className={`w-full border rounded-xl px-3 py-2 text-sm resize-y ${
                  viPham
                    ? "border-rose-300 bg-rose-50/30 focus:bg-white"
                    : "border-slate-200 bg-slate-50/50 focus:bg-white"
                }`}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            onClick={handleSubmit}
            disabled={saving || !isCycleOpen}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer"
          >
            {isCycleOpen ? <Save className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {!isCycleOpen
              ? "Kỳ đánh giá đang đóng"
              : saving
              ? "Đang lưu & chạy AI..."
              : `Lưu phiếu (${diemQlTong}%) & Phân tích AI`}
          </button>
        </div>

        {errMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errMsg}</span>
          </div>
        )}
      </div>

      {/* Kết quả AI sau khi lưu */}
      {result?.result && (
        <div className="space-y-4">
          <div className="apple-card rounded-2xl p-5 bg-gradient-to-br from-emerald-50/80 via-white to-blue-50/50 border-emerald-200/80 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Đã lưu Phiếu #{result.saved_id} & Hoàn tất thẩm định AI
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-semibold">
                  Truyền thống: Loại {result.result.xep_loai_truyen_thong} (
                  {result.result.diem_truyen_thong}%)
                </span>
                <span
                  className={`px-2.5 py-1 rounded-full border font-extrabold ${gradeBadgeCls(
                    result.result.xep_loai_ai
                  )}`}
                >
                  AI xếp loại: {result.result.xep_loai_ai} (
                  {(result.result.xac_suat_ai * 100).toFixed(1)}%)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {result.result.predicted_next_score !== undefined && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-white border border-indigo-200/80 text-slate-800">
                  <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                  Dự báo tháng tới: <strong>{result.result.predicted_next_score}%</strong> (
                  {result.result.predicted_next_delta >= 0 ? "+" : ""}
                  {result.result.predicted_next_delta})
                </span>
              )}
              {result.result.is_anomaly ? (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-rose-100 border border-rose-200 text-rose-800">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Cảnh báo chấm bất thường / nương tay ({result.result.anomaly_score}%)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Điểm số nhất quán với dữ liệu thực tế
                </span>
              )}
            </div>

            <div className="flex items-start gap-2 text-sm text-slate-700 leading-relaxed">
              <Sparkles className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <p>{result.result.shap_summary_vi}</p>
            </div>
          </div>

          <ShapBarChart
            factors={result.result.top_factors}
            grade={result.result.xep_loai_ai}
          />
        </div>
      )}
    </div>
  );
}
