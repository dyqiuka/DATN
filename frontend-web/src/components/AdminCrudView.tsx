"use client";

import { useEffect, useState } from "react";
import { Mail, Pencil, Phone, Plus, Search, Trash2, User } from "lucide-react";
import { api } from "@/lib/api";

export default function AdminCrudView({ defaultTab = "employees" }: { defaultTab?: "criteria" | "employees" }) {
  const [tab, setTab] = useState<"criteria" | "employees">(defaultTab);
  const [criteria, setCriteria] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [searchEmp, setSearchEmp] = useState("");
  const [unitEmpFilter, setUnitEmpFilter] = useState("ALL");
  const [empSort, setEmpSort] = useState<{ key: string; dir: "asc" | "desc" }>({ key: "ma_nv", dir: "asc" });
  const [selectedEmp, setSelectedEmp] = useState<any>(null);
  const [msg, setMsg] = useState("");

  // Criterion form
  const [editCid, setEditCid] = useState<number | null>(null);
  const [tenCrit, setTenCrit] = useState("");
  const [nhomCrit, setNhomCrit] = useState("Phần I - Tác phong (20%)");
  const [trongSo, setTrongSo] = useState(2);
  const [moTa, setMoTa] = useState("");
  const [isActive, setIsActive] = useState(true);

  // Employee form
  const [editMaNv, setEditMaNv] = useState<string | null>(null);
  const [maNv, setMaNv] = useState("");
  const [hoTen, setHoTen] = useState("");
  const [gioiTinh, setGioiTinh] = useState("Nam");
  const [ngaySinh, setNgaySinh] = useState("1995-05-15");
  const [email, setEmail] = useState("");
  const [sdt, setSdt] = useState("");
  const [ngayVao, setNgayVao] = useState("2023-03-01");
  const [donVi, setDonVi] = useState("Công ty CPĐT Hacom Holdings");
  const [phongBan, setPhongBan] = useState("Ban Kinh tế Kỹ thuật");
  const [chucDanh, setChucDanh] = useState("Chuyên viên");
  const [capBac, setCapBac] = useState("Nhân viên/Chuyên viên");
  const [trinhDo, setTrinhDo] = useState("Đại học");
  const [trangThaiLv, setTrangThaiLv] = useState("Đang làm việc");

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  const loadAll = async () => {
    const [c, e] = await Promise.all([api.listCriteria(false), api.listEmployees()]);
    setCriteria(c);
    setEmployees(e);
    if (e.length > 0 && !selectedEmp) setSelectedEmp(e[0]);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveCriterion = async () => {
    if (!tenCrit.trim()) return;
    const payload = { nhom: nhomCrit, ten_tieu_chi: tenCrit.trim(), tan_suat: "Hàng tháng", trong_so: Number(trongSo), mo_ta: moTa, is_active: isActive };
    if (editCid) {
      await api.updateCriterion(editCid, payload);
      setMsg(`Đã cập nhật tiêu chí #${editCid}.`);
    } else {
      await api.createCriterion(payload);
      setMsg("Đã thêm tiêu chí mới! Phiếu đánh giá sẽ tự cập nhật.");
    }
    setEditCid(null);
    setTenCrit("");
    setMoTa("");
    await loadAll();
  };

  const removeCriterion = async (id: number) => {
    await api.deleteCriterion(id);
    setMsg(`Đã xóa tiêu chí #${id}.`);
    await loadAll();
  };

  const resetEmpForm = () => {
    setEditMaNv(null);
    setMaNv("");
    setHoTen("");
    setEmail("");
    setSdt("");
  };

  const saveEmployee = async () => {
    if (!maNv.trim() || !hoTen.trim()) return;
    const payload = {
      ma_nv: maNv.trim(),
      ho_ten: hoTen.trim(),
      gioi_tinh: gioiTinh,
      ngay_sinh: ngaySinh,
      email: email.trim() || `${maNv.trim().toLowerCase()}@hacomholdings.com.vn`,
      so_dien_thoai: sdt.trim() || "0901234567",
      ngay_vao_lam: ngayVao,
      don_vi: donVi,
      phong_ban: phongBan,
      chuc_danh: chucDanh,
      cap_bac: capBac,
      trinh_do: trinhDo,
      trang_thai_lam_viec: trangThaiLv,
      mau_bieu: capBac === "Phó phòng/Ban trở lên" ? "BM02" : "BM.ĐGXLNS.01",
      nguoi_kiem_tra: "Nguyễn Minh Quang",
      cbql_truc_tiep: "Đoàn Xuân Thủy",
      is_active: true,
    };
    if (editMaNv) {
      await api.updateEmployee(editMaNv, payload);
      setMsg(`Đã cập nhật hồ sơ nhân sự ${editMaNv}.`);
    } else {
      await api.createEmployee(payload);
      setMsg(`Đã thêm nhân sự ${maNv.trim()}.`);
    }
    resetEmpForm();
    await loadAll();
  };

  const removeEmployee = async (m: string) => {
    await api.deleteEmployee(m);
    setMsg(`Đã xóa nhân sự ${m}.`);
    if (selectedEmp?.ma_nv === m) setSelectedEmp(null);
    await loadAll();
  };

  const toggleEmpSort = (key: string) =>
    setEmpSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: "asc" }
    );
  const empArrow = (key: string) =>
    empSort.key === key ? (empSort.dir === "asc" ? " ↑" : " ↓") : " ↕";

  const empCompanies = Array.from(new Set(employees.map((e) => e.don_vi).filter(Boolean))).sort();
  const filteredEmps = employees
    .filter((e) => {
      if (unitEmpFilter !== "ALL" && e.don_vi !== unitEmpFilter) return false;
      const q = searchEmp.toLowerCase();
      return (
        !q ||
        e.ma_nv.toLowerCase().includes(q) ||
        e.ho_ten.toLowerCase().includes(q) ||
        e.phong_ban.toLowerCase().includes(q) ||
        (e.email || "").toLowerCase().includes(q) ||
        (e.so_dien_thoai || "").includes(q)
      );
    })
    .sort((a, b) => {
      const m = empSort.dir === "asc" ? 1 : -1;
      return String(a[empSort.key] || "").localeCompare(String(b[empSort.key] || ""), "vi") * m;
    });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          {tab === "employees" ? "Quản lý Hồ sơ Nhân viên" : "Quản trị Tiêu chí Đánh giá"}
        </h1>
        <p className="text-sm text-slate-500">
          {tab === "employees"
            ? "Tìm kiếm, xem chi tiết và Thêm / Sửa / Xóa danh mục nhân viên toàn công ty"
            : "Thêm / Sửa / Xóa / Bật-Tắt các tiêu chí và trọng số áp dụng trên phiếu đánh giá"}
        </p>
      </div>

      {msg && <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-2 rounded-lg text-sm">{msg}</div>}

      {tab === "employees" && (
        <div className="space-y-5">
          {/* Selected Employee Detail Card */}
          {selectedEmp && (
            <div className="apple-card rounded-2xl p-5 flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-700 font-bold text-xl flex items-center justify-center shrink-0">
                  {selectedEmp.ho_ten.split(" ").slice(-1)[0]?.[0] || "N"}
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-bold text-slate-900">{selectedEmp.ho_ten}</h2>
                    <span className="text-xs font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded">{selectedEmp.ma_nv}</span>
                    <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-medium">{selectedEmp.trang_thai_lam_viec}</span>
                  </div>
                  <div className="text-sm text-slate-600 mt-0.5">
                    {selectedEmp.chuc_danh} · {selectedEmp.phong_ban} · {selectedEmp.don_vi}
                  </div>
                  <div className="flex flex-wrap gap-4 mt-2.5 text-xs text-slate-600">
                    <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5 text-slate-400" /> {selectedEmp.email}</span>
                    <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-slate-400" /> {selectedEmp.so_dien_thoai}</span>
                    <span className="flex items-center gap-1"><User className="w-3.5 h-3.5 text-slate-400" /> {selectedEmp.gioi_tinh} · Sinh: {selectedEmp.ngay_sinh}</span>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                <span className="text-slate-400">Trình độ:</span><span className="font-medium text-slate-800">{selectedEmp.trinh_do}</span>
                <span className="text-slate-400">Ngày vào làm:</span><span className="font-medium text-slate-800">{selectedEmp.ngay_vao_lam}</span>
                <span className="text-slate-400">Người kiểm tra:</span><span className="font-medium text-slate-800">{selectedEmp.nguoi_kiem_tra}</span>
                <span className="text-slate-400">CBQL trực tiếp:</span><span className="font-medium text-slate-800">{selectedEmp.cbql_truc_tiep}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 apple-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={searchEmp}
                    onChange={(e) => setSearchEmp(e.target.value)}
                    placeholder="Tìm theo Mã NV, Họ tên, Phòng ban, Email, SĐT..."
                    className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm bg-white"
                  />
                </div>
                <select
                  value={unitEmpFilter}
                  onChange={(e) => setUnitEmpFilter(e.target.value)}
                  className="border border-slate-200 rounded-xl px-3 py-2 text-xs font-medium bg-slate-50"
                >
                  <option value="ALL">Tất cả công ty ({employees.length})</option>
                  {empCompanies.map((c: any) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto max-h-[450px] border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-xs text-slate-500 uppercase border-b sticky top-0">
                    <tr>
                      <th onClick={() => toggleEmpSort("ho_ten")} className="px-3 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Nhân sự{empArrow("ho_ten")}</th>
                      <th className="px-3 py-2.5">Liên hệ</th>
                      <th onClick={() => toggleEmpSort("phong_ban")} className="px-3 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Đơn vị / Phòng ban{empArrow("phong_ban")}</th>
                      <th onClick={() => toggleEmpSort("chuc_danh")} className="px-3 py-2.5 cursor-pointer hover:text-indigo-700 select-none">Chức danh{empArrow("chuc_danh")}</th>
                      <th className="px-3 py-2.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEmps.map((e) => (
                      <tr
                        key={e.ma_nv}
                        onClick={() => setSelectedEmp(e)}
                        className={`cursor-pointer ${selectedEmp?.ma_nv === e.ma_nv ? "bg-blue-50" : "hover:bg-slate-50"}`}
                      >
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900">{e.ho_ten}</div>
                          <div className="text-xs text-slate-400 font-mono">{e.ma_nv} · {e.gioi_tinh}</div>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">
                          <div>{e.email}</div>
                          <div className="text-slate-400">{e.so_dien_thoai}</div>
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-600">
                          {e.phong_ban}
                          <div className="text-slate-400">{e.don_vi}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          <div className="font-medium">{e.chuc_danh}</div>
                          <div className="text-slate-400">{e.trinh_do}</div>
                        </td>
                        <td className="px-3 py-2 text-right space-x-2" onClick={(ev) => ev.stopPropagation()}>
                          <button
                            onClick={() => {
                              setEditMaNv(e.ma_nv); setMaNv(e.ma_nv); setHoTen(e.ho_ten); setGioiTinh(e.gioi_tinh || "Nam");
                              setNgaySinh(e.ngay_sinh || "1995-05-15"); setEmail(e.email || ""); setSdt(e.so_dien_thoai || "");
                              setNgayVao(e.ngay_vao_lam || "2023-03-01"); setDonVi(e.don_vi); setPhongBan(e.phong_ban);
                              setChucDanh(e.chuc_danh || "Chuyên viên"); setCapBac(e.cap_bac); setTrinhDo(e.trinh_do || "Đại học");
                              setTrangThaiLv(e.trang_thai_lam_viec || "Đang làm việc");
                            }}
                            className="text-blue-600 hover:text-blue-800 inline-flex items-center"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => removeEmployee(e.ma_nv)} className="text-rose-600 hover:text-rose-800 inline-flex items-center">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 apple-card rounded-2xl p-4 space-y-2.5 h-fit">
              <h3 className="font-semibold text-slate-800">{editMaNv ? `✏️ Sửa hồ sơ ${editMaNv}` : "➕ Thêm nhân sự mới"}</h3>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs text-slate-500">Mã NV</label><input value={maNv} disabled={!!editMaNv} onChange={(e) => setMaNv(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="HC00999" /></div>
                <div><label className="block text-xs text-slate-500">Giới tính</label><select value={gioiTinh} onChange={(e) => setGioiTinh(e.target.value)} className="w-full border rounded px-2 py-1.5 text-sm"><option>Nam</option><option>Nữ</option></select></div>
              </div>
              <div><label className="block text-xs text-slate-500">Họ và tên</label><input value={hoTen} onChange={(e) => setHoTen(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="Nguyễn Văn A" /></div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs text-slate-500">Ngày sinh</label><input value={ngaySinh} onChange={(e) => setNgaySinh(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" /></div>
                <div><label className="block text-xs text-slate-500">Ngày vào làm</label><input value={ngayVao} onChange={(e) => setNgayVao(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs text-slate-500">Email</label><input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="email@..." /></div>
                <div><label className="block text-xs text-slate-500">Số điện thoại</label><input value={sdt} onChange={(e) => setSdt(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" placeholder="09..." /></div>
              </div>
              <div>
                <label className="block text-xs text-slate-500">Đơn vị</label>
                <select value={donVi} onChange={(e) => setDonVi(e.target.value)} className="w-full border rounded px-2 py-1.5 text-sm">
                  <option>Công ty CPĐT Hacom Holdings</option>
                  <option>Công ty CP Năng lượng Hacom</option>
                  <option>Công ty CP Đầu tư và Xây lắp Bình Sơn</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs text-slate-500">Phòng/Ban</label><input value={phongBan} onChange={(e) => setPhongBan(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" /></div>
                <div><label className="block text-xs text-slate-500">Chức danh</label><input value={chucDanh} onChange={(e) => setChucDanh(e.target.value)} className="w-full border rounded px-2.5 py-1.5 text-sm" /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="block text-xs text-slate-500">Trình độ</label><select value={trinhDo} onChange={(e) => setTrinhDo(e.target.value)} className="w-full border rounded px-2 py-1.5 text-sm"><option>Đại học</option><option>Thạc sĩ</option><option>Cao đẳng</option></select></div>
                <div><label className="block text-xs text-slate-500">Trạng thái</label><select value={trangThaiLv} onChange={(e) => setTrangThaiLv(e.target.value)} className="w-full border rounded px-2 py-1.5 text-sm"><option>Đang làm việc</option><option>Thử việc</option><option>Nghỉ việc</option></select></div>
              </div>
              <div className="flex gap-2 pt-1">
                <button onClick={saveEmployee} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg text-sm font-semibold">
                  {editMaNv ? "Lưu hồ sơ" : "Thêm nhân sự"}
                </button>
                {editMaNv && <button onClick={resetEmpForm} className="px-3 py-2 border rounded-lg text-sm">Hủy</button>}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "criteria" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 apple-card rounded-2xl overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs text-slate-500 uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">ID</th>
                  <th className="px-3 py-2.5">Tên tiêu chí</th>
                  <th className="px-3 py-2.5 text-center">Trọng số</th>
                  <th className="px-3 py-2.5 text-center">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {criteria.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 text-xs text-slate-400">#{c.id}</td>
                    <td className="px-3 py-2 font-medium text-slate-800">
                      {c.ten_tieu_chi}
                      <div className="text-xs text-slate-400">{c.nhom}</div>
                    </td>
                    <td className="px-3 py-2 text-center font-semibold">{c.trong_so}</td>
                    <td className="px-3 py-2 text-center text-xs">{c.is_active ? "🟢 Bật" : "⚪ Tắt"}</td>
                    <td className="px-3 py-2 text-right space-x-2">
                      <button
                        onClick={() => { setEditCid(c.id); setTenCrit(c.ten_tieu_chi); setNhomCrit(c.nhom); setTrongSo(c.trong_so); setMoTa(c.mo_ta || ""); setIsActive(c.is_active); }}
                        className="text-blue-600 hover:text-blue-800 inline-flex items-center"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => removeCriterion(c.id)} className="text-rose-600 hover:text-rose-800 inline-flex items-center">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-4 apple-card rounded-2xl p-4 space-y-3 h-fit">
            <h3 className="font-semibold text-slate-800">{editCid ? `✏️ Sửa tiêu chí #${editCid}` : "➕ Thêm tiêu chí mới"}</h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tên tiêu chí</label>
              <input value={tenCrit} onChange={(e) => setTenCrit(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="VD: 6. Tuân thủ bảo mật thông tin" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Nhóm</label>
                <select value={nhomCrit} onChange={(e) => setNhomCrit(e.target.value)} className="w-full border rounded-lg px-2 py-2 text-sm">
                  <option>Phần I - Tác phong (20%)</option>
                  <option>Phần II - Chuyên môn (80%)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Trọng số (1-5)</label>
                <input type="number" min={1} max={5} value={trongSo} onChange={(e) => setTrongSo(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Mô tả</label>
              <input value={moTa} onChange={(e) => setMoTa(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Đang kích hoạt trên phiếu
            </label>
            <div className="flex gap-2">
              <button onClick={saveCriterion} className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg text-sm font-semibold">
                <Plus className="w-4 h-4" /> {editCid ? "Lưu chỉnh sửa" : "Thêm mới"}
              </button>
              {editCid && (
                <button onClick={() => { setEditCid(null); setTenCrit(""); }} className="px-3 py-2 border rounded-lg text-sm">Hủy</button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
