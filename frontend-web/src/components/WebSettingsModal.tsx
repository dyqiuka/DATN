"use client";

import { Check, Monitor, Moon, Palette, Settings, Sun, X } from "lucide-react";

export interface WebPrefs {
  theme: "light" | "dark";
  accent: "#b91c1c" | "#2563eb" | "#059669" | "#7c3aed";
  fontSize: "sm" | "base" | "lg";
  compactSidebar: boolean;
  notifyDeadline: boolean;
  notifyApproval: boolean;
}

export const DEFAULT_WEB_PREFS: WebPrefs = {
  theme: "light",
  accent: "#b91c1c",
  fontSize: "base",
  compactSidebar: false,
  notifyDeadline: true,
  notifyApproval: true,
};

const ACCENTS: { hex: WebPrefs["accent"]; name: string }[] = [
  { hex: "#b91c1c", name: "Đỏ Doanh nghiệp" },
  { hex: "#2563eb", name: "Xanh Dương" },
  { hex: "#059669", name: "Xanh Ngọc" },
  { hex: "#7c3aed", name: "Tím Hiện đại" },
];

export default function WebSettingsModal({
  open,
  onClose,
  prefs,
  onChange,
  isAdmin,
  onOpenSystemPolicy,
}: {
  open: boolean;
  onClose: () => void;
  prefs: WebPrefs;
  onChange: (next: WebPrefs) => void;
  isAdmin: boolean;
  onOpenSystemPolicy: () => void;
}) {
  if (!open) return null;

  const update = (patch: Partial<WebPrefs>) => {
    const next = { ...prefs, ...patch };
    onChange(next);
    localStorage.setItem("hr_web_prefs", JSON.stringify(next));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <Settings className="w-5 h-5 text-slate-700" /> Cài đặt Giao diện & Trải nghiệm Web
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-sm">
          {/* Theme */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" /> Chế độ hiển thị
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => update({ theme: "light" })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border font-medium ${
                  prefs.theme === "light" ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-200 text-slate-600"
                }`}
              >
                <Sun className="w-4 h-4" /> Giao diện Sáng
              </button>
              <button
                onClick={() => update({ theme: "dark" })}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-xl border font-medium ${
                  prefs.theme === "dark" ? "border-blue-600 bg-slate-900 text-white" : "border-slate-200 text-slate-600"
                }`}
              >
                <Moon className="w-4 h-4" /> Giao diện Tối
              </button>
            </div>
          </div>

          {/* Accent Color */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500 uppercase flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5" /> Màu chủ đạo thanh điều hướng
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ACCENTS.map((a) => (
                <button
                  key={a.hex}
                  onClick={() => update({ accent: a.hex })}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium ${
                    prefs.accent === a.hex ? "border-slate-900 bg-slate-50" : "border-slate-200"
                  }`}
                >
                  <span className="w-4 h-4 rounded-full shrink-0 flex items-center justify-center text-white" style={{ backgroundColor: a.hex }}>
                    {prefs.accent === a.hex && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate">{a.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Font Size & Layout */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1.5">Cỡ chữ hiển thị</div>
              <select
                value={prefs.fontSize}
                onChange={(e) => update({ fontSize: e.target.value as WebPrefs["fontSize"] })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800"
              >
                <option value="sm">Nhỏ (Gọn)</option>
                <option value="base">Tiêu chuẩn</option>
                <option value="lg">Lớn (Dễ đọc)</option>
              </select>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-500 uppercase mb-1.5">Bố cục thanh bên</div>
              <button
                onClick={() => update({ compactSidebar: !prefs.compactSidebar })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-left text-slate-800 hover:bg-slate-50"
              >
                {prefs.compactSidebar ? "Thu gọn (Chỉ hiện icon)" : "Đầy đủ (Icon + Tên)"}
              </button>
            </div>
          </div>

          {/* Notifications toggles */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="text-xs font-semibold text-slate-500 uppercase">Thông báo trên Web</div>
            <label className="flex items-center justify-between cursor-pointer text-slate-700">
              <span>Nhắc hạn nộp phiếu đánh giá hàng tháng</span>
              <input type="checkbox" checked={prefs.notifyDeadline} onChange={(e) => update({ notifyDeadline: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between cursor-pointer text-slate-700">
              <span>Thông báo khi có phiếu được duyệt / trả lại</span>
              <input type="checkbox" checked={prefs.notifyApproval} onChange={(e) => update({ notifyApproval: e.target.checked })} />
            </label>
          </div>

          {isAdmin && (
            <div className="pt-2 border-t border-slate-200">
              <button
                onClick={() => { onClose(); onOpenSystemPolicy(); }}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs"
              >
                Mở cấu hình Kỳ đánh giá & Ngưỡng cảnh báo (Admin) →
              </button>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-between items-center">
          <button
            onClick={() => update(DEFAULT_WEB_PREFS)}
            className="text-xs text-slate-500 hover:text-slate-800 font-medium"
          >
            Khôi phục mặc định
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-white text-sm font-semibold"
            style={{ backgroundColor: prefs.accent }}
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
