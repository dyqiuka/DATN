"use client";

import { useEffect, useState } from "react";
import { Lock, Save, Settings, User } from "lucide-react";
import { api } from "@/lib/api";

export default function ProfileSettingsView({
  user,
  geminiKey,
  onChangeGeminiKey,
}: {
  user: { username: string; displayName: string; title: string; role: string };
  geminiKey: string;
  onChangeGeminiKey: (v: string) => void;
}) {
  const [profile, setProfile] = useState<any>(null);
  const [email, setEmail] = useState("");
  const [sdt, setSdt] = useState("");
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyDeadline, setNotifyDeadline] = useState(true);
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (user.role === "employee") {
      api.listEmployees().then((emps) => {
        const me = emps.find((e) => e.ma_nv === "HC00001");
        if (me) {
          setProfile(me);
          setEmail(me.email || "");
          setSdt(me.so_dien_thoai || "");
        }
      });
    }
  }, [user.role]);

  const saveContact = async () => {
    if (profile) {
      await api.updateEmployee(profile.ma_nv, { ...profile, email, so_dien_thoai: sdt });
    }
    setMsg("Đã lưu thông tin hồ sơ & cài đặt cá nhân!");
  };

  const changePassword = (e: React.FormEvent) => {
    e.preventDefault();
    const savedMap = JSON.parse(localStorage.getItem("hr_demo_passwords") || "{}");
    const currentPw = savedMap[user.username] || "123456";
    if (oldPw !== currentPw) {
      setMsg("Mật khẩu hiện tại không đúng!");
      return;
    }
    if (newPw.length < 4) {
      setMsg("Mật khẩu mới phải có ít nhất 4 ký tự.");
      return;
    }
    savedMap[user.username] = newPw;
    localStorage.setItem("hr_demo_passwords", JSON.stringify(savedMap));
    setOldPw("");
    setNewPw("");
    setMsg("Đã cập nhật mật khẩu thành công! Lần đăng nhập sau hãy dùng mật khẩu mới.");
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Hồ sơ người dùng & Cài đặt</h1>
        <p className="text-sm text-slate-500">Quản lý thông tin tài khoản, tùy chọn thông báo và kết nối mở rộng</p>
      </div>

      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-sm">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* User Profile Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-800 border-b pb-2.5">
            <User className="w-4 h-4 text-blue-600" /> Thông tin tài khoản
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="text-xs text-slate-400 block">Tài khoản</span><span className="font-mono font-medium">{user.username}</span></div>
            <div><span className="text-xs text-slate-400 block">Họ và tên</span><span className="font-semibold">{user.displayName}</span></div>
            <div><span className="text-xs text-slate-400 block">Chức vụ</span><span>{user.title}</span></div>
            <div><span className="text-xs text-slate-400 block">Đơn vị</span><span>{profile?.don_vi || "Công ty CPĐT Hacom Holdings"}</span></div>
          </div>

          {profile && (
            <div className="space-y-3 pt-2 border-t">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><span className="text-xs text-slate-400 block">Ngày sinh</span><span>{profile.ngay_sinh}</span></div>
                <div><span className="text-xs text-slate-400 block">Trình độ</span><span>{profile.trinh_do}</span></div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Email cá nhân / công việc</label>
                <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Số điện thoại</label>
                <input value={sdt} onChange={(e) => setSdt(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
              </div>
            </div>
          )}

          <button onClick={saveContact} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium">
            <Save className="w-4 h-4" /> Lưu thông tin hồ sơ
          </button>
        </div>

        {/* Settings & Password */}
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-800 border-b pb-2.5">
              <Settings className="w-4 h-4 text-blue-600" /> Cài đặt hệ thống & Thông báo
            </div>
            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span>Nhận nhắc hạn gửi phiếu đánh giá hàng tháng</span>
              <input type="checkbox" checked={notifyDeadline} onChange={(e) => setNotifyDeadline(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between text-sm cursor-pointer">
              <span>Nhận thông báo khi quản lý duyệt / trả lại phiếu</span>
              <input type="checkbox" checked={notifyEmail} onChange={(e) => setNotifyEmail(e.target.checked)} />
            </label>
            <div className="pt-2 border-t">
              <label className="block text-xs text-slate-500 mb-1">Gemini API Key (tùy chọn cho Trợ lý AI)</label>
              <input
                type="password"
                value={geminiKey}
                onChange={(e) => onChangeGeminiKey(e.target.value)}
                placeholder="Để trống để chạy Offline Analytics"
                className="w-full border rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>

          <form onSubmit={changePassword} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 font-semibold text-slate-800 border-b pb-2.5">
              <Lock className="w-4 h-4 text-slate-600" /> Đổi mật khẩu
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input type="password" value={oldPw} onChange={(e) => setOldPw(e.target.value)} placeholder="Mật khẩu hiện tại" className="border rounded-lg px-3 py-2 text-sm" />
              <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="Mật khẩu mới" className="border rounded-lg px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium">
              Cập nhật mật khẩu
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
