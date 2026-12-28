"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";

interface NotifItem {
  id: string;
  type: "warn" | "ok" | "info";
  title: string;
  desc: string;
  time: string;
  targetNav?: string;
  actionLabel?: string;
}

export default function NotificationsView({
  role,
  maNv = "HC00001",
  onNavigate,
}: {
  role: "employee" | "manager" | "hr";
  maNv?: string;
  onNavigate?: (nav: string) => void;
}) {
  const [items, setItems] = useState<NotifItem[]>([]);
  const [readIds, setReadIds] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<"all" | "unread" | "warn">("all");

  useEffect(() => {
    Promise.all([
      api.getCycle().catch(() => ({ is_open: true, thang: 12, nam: 2026, from_day: 28, to_day: 18, note: "" })),
      api.listRecords(role === "employee" ? { ma_nv: maNv, limit: 200 } : { limit: 3000 }),
    ]).then(([cycle, all]) => {
      const thang = cycle?.thang ?? 12;
      const nam = cycle?.nam ?? 2026;
      const isOpen = Boolean(cycle?.is_open ?? true);
      const notifs: NotifItem[] = [
        {
          id: "cycle-status",
          type: isOpen ? "info" : "warn",
          title: isOpen
            ? `Kỳ đánh giá Tháng ${thang}/${nam} đang MỞ`
            : `Kỳ đánh giá Tháng ${thang}/${nam} hiện đang ĐÓNG`,
          desc: isOpen
            ? `Thời hạn nộp phiếu từ ngày ${cycle?.from_day ?? 28} đến ngày ${cycle?.to_day ?? 18}. ${cycle?.note || ""}`
            : "Hệ thống đang tạm khóa nộp phiếu mới. Liên hệ HR Admin nếu cần mở lại đợt đánh giá.",
          time: "Hiện tại",
          targetNav: role === "employee" ? "portal" : role === "manager" ? "approval" : "system_settings",
          actionLabel:
            role === "employee"
              ? "Mở phiếu tự chấm"
              : role === "manager"
              ? "Mở Duyệt phiếu"
              : "Quản lý kỳ đánh giá",
        },
      ];

      if (role === "employee") {
        const mine = all.filter((r) => r.ma_nv === maNv).sort((a, b) => b.id - a.id);
        mine
          .filter((r) => r.trang_thai_duyet === "Trả lại")
          .forEach((r) => {
            notifs.push({
              id: `ret-${r.id}`,
              type: "warn",
              title: `Phiếu #${r.id} (${r.ky_danh_gia}) cần chỉnh sửa lại`,
              desc:
                r.y_kien_cbql ||
                r.y_kien_nguoi_kiem_tra ||
                "Quản lý đề nghị rà soát và bổ sung lại nội dung đầu việc.",
              time: r.ky_danh_gia,
              targetNav: "portal",
              actionLabel: "Mở chỉnh sửa",
            });
          });
        mine
          .filter((r) => Number(r.vi_pham_ky_luat) === 1)
          .slice(0, 2)
          .forEach((r) => {
            notifs.push({
              id: `disc-emp-${r.id}`,
              type: "warn",
              title: `⚖️ Ghi nhận xử lý kỷ luật kỳ ${r.ky_danh_gia}`,
              desc: "Phiếu đánh giá kỳ này có ghi nhận vi phạm kỷ luật, ảnh hưởng trực tiếp tới xếp loại AI.",
              time: r.ky_danh_gia,
              targetNav: "portal",
              actionLabel: "Xem chi tiết phiếu",
            });
          });
        mine.slice(0, 3).forEach((r) => {
          notifs.push({
            id: `st-${r.id}`,
            type: "ok",
            title: `Kết quả kỳ ${r.ky_danh_gia}: ${r.trang_thai_duyet}`,
            desc: `AI xếp loại ${r.xep_loai_ai} (CBQL: ${r.diem_cbql}%, KPI: ${r.ty_le_hoan_thanh_kpi}%).`,
            time: r.ky_danh_gia,
            targetNav: "portal",
            actionLabel: "Xem chi tiết",
          });
        });
      } else if (role === "manager") {
        const pending = all.filter((r) => r.trang_thai_duyet !== "Đã đưa vào tổng hợp");
        notifs.push({
          id: "mgr-pending",
          type: pending.length > 0 ? "warn" : "ok",
          title:
            pending.length > 0
              ? `Có ${pending.length} phiếu đang chờ bạn kiểm tra / phê duyệt`
              : "Tất cả phiếu đánh giá đã được xử lý xong",
          desc:
            pending.length > 0
              ? "Bấm vào đây để mở hộp thư Duyệt phiếu và xem AI Thẩm định trước khi ký duyệt."
              : "Không còn phiếu tồn đọng. Bạn có thể kiểm tra lại hoặc lập phiếu chấm điểm CBQL mới.",
          time: `Tháng ${thang}/${nam}`,
          targetNav: "approval",
          actionLabel: "Mở Duyệt phiếu",
        });

        const latestMonth = Math.max(...all.map((r) => Number(r.thang || 0)), thang);
        const latestRecs = all.filter((r) => Number(r.thang) === latestMonth);
        const riskRecs = latestRecs.filter(
          (r) =>
            Boolean(r.canh_bao_phong_do) ||
            r.xep_loai_ai === "C" ||
            r.xep_loai_ai === "D"
        );
        notifs.push({
          id: "mgr-risk",
          type: riskRecs.length > 0 ? "warn" : "ok",
          title: `AI phát hiện ${riskRecs.length} nhân sự cần hỗ trợ sớm (Tháng ${latestMonth}/${nam})`,
          desc: "Xem danh sách Top nhân sự có tỷ lệ trễ hạn cao hoặc tụt phong độ và hỏi Trợ lý Copilot hướng hỗ trợ.",
          time: `Tháng ${latestMonth}/${nam}`,
          targetNav: "overview",
          actionLabel: "Xem đội ngũ",
        });
        const discRecs = latestRecs.filter((r) => Number(r.vi_pham_ky_luat) === 1);
        if (discRecs.length > 0) {
          notifs.push({
            id: "mgr-disc",
            type: "warn",
            title: `⚖️ Ghi nhận ${discRecs.length} trường hợp bị xử lý kỷ luật (Tháng ${latestMonth}/${nam})`,
            desc: "Các trường hợp này đã được gắn nhãn đỏ ⚖️ Kỷ luật và hạ bậc đánh giá theo quy chế.",
            time: `Tháng ${latestMonth}/${nam}`,
            targetNav: "overview",
            actionLabel: "Xem đội ngũ",
          });
        }
      } else {
        const latestMonth = Math.max(...all.map((r) => Number(r.thang || 0)), thang);
        const latestRecs = all.filter((r) => Number(r.thang) === latestMonth);
        const warns = latestRecs.filter((r) => Boolean(r.canh_bao_phong_do));
        notifs.push({
          id: "hr-warn",
          type: "warn",
          title: `Cảnh báo sớm: ${warns.length} nhân sự có dấu hiệu tụt phong độ (T${latestMonth}/${nam})`,
          desc: "Mở bảng Tổng hợp đánh giá để lọc danh sách cảnh báo, chạy mô phỏng What-If và xem giải thích SHAP.",
          time: `Tháng ${latestMonth}/${nam}`,
          targetNav: "summary",
          actionLabel: "Mở Bảng Tổng hợp",
        });
        const discHr = latestRecs.filter((r) => Number(r.vi_pham_ky_luat) === 1);
        if (discHr.length > 0) {
          notifs.push({
            id: "hr-disc",
            type: "warn",
            title: `⚖️ Ghi nhận ${discHr.length} trường hợp bị xử lý kỷ luật (T${latestMonth}/${nam})`,
            desc: "Mở bảng Tổng hợp CSDL và tích ô lọc Kỷ luật để rà soát toàn bộ danh sách có nhãn đỏ ⚖️ Kỷ luật.",
            time: `Tháng ${latestMonth}/${nam}`,
            targetNav: "summary",
            actionLabel: "Lọc danh sách kỷ luật",
          });
        }
        notifs.push({
          id: "hr-model",
          type: "ok",
          title: "Kiểm tra hiệu quả mô hình AI & Kiểm định công bằng",
          desc: "Xem báo cáo độ chính xác, kiểm chứng IBM HR và kiểm định công bằng giữa 3 công ty con.",
          time: "Cập nhật gần nhất",
          targetNav: "overview",
          actionLabel: "Xem hiệu quả AI",
        });
      }
      setItems(notifs);
    });
  }, [role, maNv]);

  const unreadCount = useMemo(
    () => items.filter((n) => !readIds[n.id]).length,
    [items, readIds]
  );

  const visibleItems = useMemo(() => {
    return items.filter((n) => {
      if (filter === "unread") return !readIds[n.id];
      if (filter === "warn") return n.type === "warn";
      return true;
    });
  }, [items, readIds, filter]);

  const markAllRead = () => {
    const next: Record<string, boolean> = {};
    items.forEach((n) => (next[n.id] = true));
    setReadIds(next);
  };

  const handleClickNotif = (n: NotifItem) => {
    setReadIds((prev) => ({ ...prev, [n.id]: true }));
    if (n.targetNav && onNavigate) {
      onNavigate(n.targetNav);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Thông báo đánh giá
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Bấm trực tiếp vào từng thông báo để chuyển nhanh đến trang xử lý tương ứng
          </p>
        </div>

        <button
          onClick={markAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-indigo-200 hover:text-indigo-700 disabled:opacity-50 text-slate-600 shadow-sm transition cursor-pointer"
        >
          <CheckCheck className="w-3.5 h-3.5" />
          {unreadCount === 0 ? "Đã đọc tất cả" : `Đánh dấu đã đọc (${unreadCount})`}
        </button>
      </div>

      {/* Tabs lọc nhanh */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "all", label: "Tất cả", count: items.length },
          { key: "unread", label: "Chưa đọc", count: unreadCount },
          { key: "warn", label: "Cần chú ý", count: items.filter((i) => i.type === "warn").length },
        ].map((t) => {
          const active = filter === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setFilter(t.key as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                active
                  ? "bg-blue-600 text-white"
                  : "bg-white/90 text-slate-600 border border-slate-200/80 hover:border-indigo-200"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold ${
                  active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="apple-card rounded-2xl divide-y divide-slate-100 overflow-hidden">
        {visibleItems.map((n) => {
          const isRead = Boolean(readIds[n.id]);
          return (
            <button
              key={n.id}
              onClick={() => handleClickNotif(n)}
              className={`w-full text-left p-4 sm:p-5 flex items-start gap-4 hover:bg-indigo-50/40 transition cursor-pointer group ${
                isRead ? "opacity-70 bg-white/60" : "bg-white"
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  n.type === "warn"
                    ? "bg-amber-50 text-amber-600"
                    : n.type === "ok"
                    ? "bg-emerald-50 text-emerald-600"
                    : "bg-indigo-50 text-indigo-600"
                }`}
              >
                {n.type === "warn" && <AlertTriangle className="w-5 h-5" />}
                {n.type === "ok" && <CheckCircle2 className="w-5 h-5" />}
                {n.type === "info" && <CalendarClock className="w-5 h-5" />}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {!isRead && (
                      <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                    )}
                    <span className="font-bold text-sm text-slate-900 group-hover:text-indigo-700 transition">
                      {n.title}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400 flex items-center gap-1 shrink-0">
                    <Clock className="w-3 h-3" /> {n.time}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  {n.desc}
                </p>

                {n.actionLabel && (
                  <div className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 group-hover:translate-x-0.5 transition">
                    <Sparkles className="w-3.5 h-3.5" />
                    {n.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                )}
              </div>
            </button>
          );
        })}

        {visibleItems.length === 0 && (
          <div className="p-10 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
            <Bell className="w-6 h-6 text-slate-300" />
            Không có thông báo nào trong mục này.
          </div>
        )}
      </div>
    </div>
  );
}
