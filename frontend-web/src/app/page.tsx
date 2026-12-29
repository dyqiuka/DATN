"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  ClipboardList,
  Cpu,
  FileText,
  History,
  LayoutDashboard,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trophy,
  User,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { api, getAuthToken, setAuthToken, setUnauthorizedHandler } from "@/lib/api";
import EmployeePortalView from "@/components/EmployeePortalView";
import HrDashboardView, { SummaryPreset } from "@/components/HrDashboardView";
import SummaryAIView from "@/components/SummaryAIView";
import EvaluationFormView from "@/components/EvaluationFormView";
import ApprovalWorkflowView from "@/components/ApprovalWorkflowView";
import AdminCrudView from "@/components/AdminCrudView";
import OverviewAndCopilotView from "@/components/OverviewAndCopilotView";
import NotificationsView from "@/components/NotificationsView";
import ProfileSettingsView from "@/components/ProfileSettingsView";
import SystemSettingsView from "@/components/SystemSettingsView";
import DepartmentRankingView from "@/components/DepartmentRankingView";
import ManagerHistoryView from "@/components/ManagerHistoryView";
import AuditLogView from "@/components/AuditLogView";
import TeamDirectoryView from "@/components/TeamDirectoryView";
import WebSettingsModal, { DEFAULT_WEB_PREFS, WebPrefs } from "@/components/WebSettingsModal";

type RoleKey = "employee" | "manager" | "hr";
type NavKey =
  | "hr_dashboard"
  | "portal"
  | "summary"
  | "form"
  | "approval"
  | "mgr_history"
  | "team_directory"
  | "dept_ranking"
  | "employees"
  | "audit_logs"
  | "overview"
  | "notifications"
  | "settings"
  | "system_settings";

interface DemoAccount {
  username: string;
  password: string;
  ma_nv?: string | null;
  displayName: string;
  title: string;
  role: RoleKey;
  shortRole: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    username: "cbcnv",
    password: "123456",
    ma_nv: "HC00001",
    displayName: "Hoàng Minh Hằng (HC00001)",
    title: "Cán bộ nhân viên · Ban Đầu tư",
    role: "employee",
    shortRole: "Nhân viên",
  },
  {
    username: "quanly",
    password: "123456",
    ma_nv: "EN00002",
    displayName: "Phan Thanh Dung (EN00002)",
    title: "Phó phòng Kỹ thuật Vận hành · CBQL (BM02)",
    role: "manager",
    shortRole: "Quản lý",
  },
  {
    username: "admin",
    password: "123456",
    ma_nv: "EN00023",
    displayName: "Đặng Văn Hùng (EN00023)",
    title: "Phó phòng Hành chính Nhân sự · HR Admin (BM02)",
    role: "hr",
    shortRole: "HR Admin",
  },
];

const ROLE_CONFIG: Record<
  RoleKey,
  {
    label: string;
    desc: string;
    defaultNav: NavKey;
    icon: any;
    menus: { key: NavKey; label: string; icon: any }[];
  }
> = {
  employee: {
    label: "Cán bộ nhân viên",
    desc: "Tự đánh giá & Góc phát triển cá nhân",
    defaultNav: "portal",
    icon: UserCheck,
    menus: [{ key: "portal", label: "Phiếu của tôi & Góc Phát triển", icon: UserCheck }],
  },
  manager: {
    label: "Cán bộ quản lý",
    desc: "Kiểm tra, thẩm định AI & phê duyệt",
    defaultNav: "approval",
    icon: Briefcase,
    menus: [
      { key: "approval", label: "Duyệt phiếu đánh giá", icon: CheckSquare },
      { key: "mgr_history", label: "Lịch sử phiếu đã duyệt", icon: History },
      { key: "team_directory", label: "Hồ sơ & Danh bạ Đội ngũ", icon: Users },
      { key: "dept_ranking", label: "Phòng ban & Khen thưởng", icon: Trophy },
      { key: "overview", label: "Theo dõi đội ngũ & Tra cứu", icon: BarChart3 },
    ],
  },
  hr: {
    label: "Phòng Hành chính Nhân sự",
    desc: "Tổng quan điều hành, Đánh giá, Hồ sơ & Cấu hình",
    defaultNav: "hr_dashboard",
    icon: ShieldCheck,
    menus: [
      { key: "hr_dashboard", label: "Tổng quan (Dashboard)", icon: LayoutDashboard },
      { key: "summary", label: "Tổng hợp đánh giá & What-If", icon: ClipboardList },
      { key: "form", label: "Lập phiếu & Biểu mẫu BM.01", icon: FileText },
      { key: "employees", label: "Quản lý Hồ sơ Nhân viên", icon: Users },
      { key: "audit_logs", label: "Nhật ký hệ thống (Audit)", icon: ShieldCheck },
      { key: "overview", label: "Hiệu quả Mô hình AI & Công bằng", icon: BarChart3 },
      { key: "system_settings", label: "Thiết lập đánh giá & Retrain AI", icon: Sliders },
    ],
  },
};

const NAV_TITLES: Record<NavKey, string> = {
  hr_dashboard: "Tổng quan Điều hành Nhân sự (HR Dashboard)",
  portal: "Phiếu của tôi & Góc Phát triển",
  summary: "Tổng hợp đánh giá & Phân tích",
  form: "Bản đánh giá định kỳ (BM.ĐGXLNS.01)",
  approval: "Xử lý & Phê duyệt phiếu 3 bước",
  mgr_history: "Lịch sử phiếu đã đánh giá & phê duyệt",
  team_directory: "Hồ sơ & Danh bạ Đội ngũ",
  dept_ranking: "So sánh Phòng ban & Đề xuất Khen thưởng",
  employees: "Quản lý Hồ sơ Nhân viên",
  audit_logs: "Nhật ký thao tác hệ thống (Audit Log)",
  overview: "Hiệu quả Mô hình AI & Công bằng",
  notifications: "Thông báo đánh giá",
  settings: "Hồ sơ người dùng & Tùy chọn cá nhân",
  system_settings: "Thiết lập kỳ đánh giá & Huấn luyện AI",
};

export default function HomePage() {
  const [user, setUser] = useState<DemoAccount | null>(null);
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("123456");
  const [loginErr, setLoginErr] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [sessionToast, setSessionToast] = useState<string | null>(null);

  const [nav, setNav] = useState<NavKey>("hr_dashboard");
  const [summaryPreset, setSummaryPreset] = useState<SummaryPreset | null>(null);
  const [health, setHealth] = useState<{ status: string; model: string } | null>(null);
  const [geminiKey, setGeminiKey] = useState("");
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);
  const [webSettingsOpen, setWebSettingsOpen] = useState(false);
  const [webPrefs, setWebPrefs] = useState<WebPrefs>(DEFAULT_WEB_PREFS);
  const avatarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUnauthorizedHandler((reason) => {
      setUser(null);
      setAvatarMenuOpen(false);
      setSessionToast(reason || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    });

    const savedPrefs = localStorage.getItem("hr_web_prefs");
    if (savedPrefs) {
      try {
        setWebPrefs({ ...DEFAULT_WEB_PREFS, ...JSON.parse(savedPrefs) });
      } catch {
        // ignore
      }
    }
    const saved = localStorage.getItem("hr_insight_user");
    const token = getAuthToken();
    if (saved && token) {
      try {
        const parsed: DemoAccount = JSON.parse(saved);
        setUser(parsed);
        setNav(ROLE_CONFIG[parsed.role].defaultNav);
        api
          .me()
          .then((fresh) => {
            const synced: DemoAccount = {
              username: fresh.username,
              password: "",
              ma_nv: fresh.ma_nv,
              displayName: fresh.displayName,
              title: fresh.title,
              role: fresh.role,
              shortRole: fresh.shortRole,
            };
            setUser(synced);
            localStorage.setItem("hr_insight_user", JSON.stringify(synced));
          })
          .catch(() => {
            // 401 handler đã tự động dọn phiên và đưa về trang đăng nhập
          });
      } catch {
        localStorage.removeItem("hr_insight_user");
        setAuthToken(null);
      }
    } else if (saved && !token) {
      localStorage.removeItem("hr_insight_user");
    }
    api.health().then(setHealth).catch(() => setHealth(null));
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (avatarRef.current && !avatarRef.current.contains(e.target as Node)) {
        setAvatarMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleLogin = async (e?: React.FormEvent, quickAcc?: DemoAccount) => {
    if (e) e.preventDefault();
    const u = quickAcc ? quickAcc.username : username.trim();
    const p = quickAcc ? quickAcc.password : password;
    setLoggingIn(true);
    setLoginErr("");
    setSessionToast(null);
    try {
      const res = await api.login(u, p);
      setAuthToken(res.access_token);
      const loggedUser: DemoAccount = {
        username: res.user.username,
        password: "",
        ma_nv: res.user.ma_nv,
        displayName: res.user.displayName,
        title: res.user.title,
        role: res.user.role,
        shortRole: res.user.shortRole,
      };
      setUser(loggedUser);
      setNav(ROLE_CONFIG[loggedUser.role].defaultNav);
      localStorage.setItem("hr_insight_user", JSON.stringify(loggedUser));
    } catch (err: any) {
      setLoginErr(err?.message || "Sai tên đăng nhập hoặc mật khẩu. Hãy thử cbcnv / quanly / admin (MK: 123456).");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("hr_insight_user");
    setAuthToken(null);
    setUser(null);
    setAvatarMenuOpen(false);
  };

  const toggleCompactSidebar = () => {
    const updated = { ...webPrefs, compactSidebar: !webPrefs.compactSidebar };
    setWebPrefs(updated);
    localStorage.setItem("hr_web_prefs", JSON.stringify(updated));
  };

  // =========================================================================
  // MÀN HÌNH ĐĂNG NHẬP — WARM EDITORIAL SPLIT-SCREEN
  // =========================================================================
  if (!user) {
    const roleColors: Record<RoleKey, string> = {
      employee: "bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white",
      manager: "bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white",
      hr: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white",
    };

    return (
      <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
        {/* Left Inspiring Editorial Panel */}
        <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden login-aurora text-white p-12 flex-col justify-between">
          <div className="absolute -top-24 -left-20 w-[440px] h-[440px] rounded-full bg-indigo-400/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-20 w-[420px] h-[420px] rounded-full bg-sky-400/20 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-500 to-red-600 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-rose-900/30 ring-1 ring-white/20">
              HR
            </div>
            <div>
              <div className="font-display font-bold text-lg tracking-tight">HR-Insight AI</div>
              <div className="text-xs text-indigo-200/80">Nền tảng Đánh giá & Phát triển Nhân sự</div>
            </div>
          </div>

          <div className="relative z-10 space-y-7 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-xs font-medium text-sky-100">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Không gian đánh giá trực quan · Gắn kết đội ngũ
            </div>
            <h1 className="font-display text-4xl xl:text-[44px] font-extrabold leading-[1.15] tracking-tight">
              Đánh giá công bằng.{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-200 via-indigo-200 to-rose-200">
                Phát triển mỗi ngày.
              </span>
            </h1>
            <p className="text-indigo-100/80 text-[15px] leading-relaxed">
              Trải nghiệm quy trình đánh giá định kỳ nhẹ nhàng và rõ ràng: nhân viên thấy ngay điểm mạnh cần phát huy, quản lý kịp thời đồng hành cùng đội ngũ, và phòng Nhân sự tổng hợp chỉ trong vài giây.
            </p>

            {/* 3 Human-Centered Experience Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
              <div className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.12] border border-white/15 p-4 backdrop-blur-md transition">
                <div className="w-8 h-8 rounded-xl bg-emerald-400/20 text-emerald-300 flex items-center justify-center mb-2.5">
                  <UserCheck className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-white">Nhân viên chủ động</div>
                <div className="text-[11px] text-indigo-100/75 mt-1 leading-relaxed">
                  Tự đánh giá nhanh gọn và xem gợi ý cải thiện rõ ràng cho kỳ tới.
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.12] border border-white/15 p-4 backdrop-blur-md transition">
                <div className="w-8 h-8 rounded-xl bg-sky-400/20 text-sky-300 flex items-center justify-center mb-2.5">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-white">Quản lý đồng hành</div>
                <div className="text-[11px] text-indigo-100/75 mt-1 leading-relaxed">
                  Theo dõi nhịp độ 12 tháng, duyệt phiếu nhanh và hỗ trợ sớm khi cần.
                </div>
              </div>

              <div className="rounded-2xl bg-white/[0.08] hover:bg-white/[0.12] border border-white/15 p-4 backdrop-blur-md transition">
                <div className="w-8 h-8 rounded-xl bg-rose-400/20 text-rose-300 flex items-center justify-center mb-2.5">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="text-xs font-bold text-white">Nhân sự minh bạch</div>
                <div className="text-[11px] text-indigo-100/75 mt-1 leading-relaxed">
                  Tổng hợp toàn tập đoàn, đảm bảo công bằng và giải thích trực quan.
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between text-xs text-indigo-200/75 border-t border-white/10 pt-5">
            <span>Đồ án Tốt nghiệp · CNTT · Trường ĐH Đại Nam</span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${health ? "bg-emerald-400 animate-pulse" : "bg-rose-400"}`} />
              {health ? "Hệ thống sẵn sàng" : "Đang kết nối máy chủ..."}
            </span>
          </div>
        </div>

        {/* Right Sign-in Panel */}
        <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-md space-y-6 animate-fade-up">
            <div className="space-y-1.5">
              <div className="lg:hidden flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-white font-black text-sm flex items-center justify-center shadow">
                  HR
                </div>
                <span className="font-display font-bold text-lg text-slate-900">HR-Insight AI</span>
              </div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900">Chào mừng trở lại</h2>
              <p className="text-sm text-slate-500">Đăng nhập hoặc chọn 1 vai trò bên dưới để bắt đầu trải nghiệm</p>
            </div>

            <div className="apple-card rounded-2xl p-6 space-y-5">
              {sessionToast && (
                <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 font-medium">
                  <span>{sessionToast}</span>
                  <button
                    type="button"
                    onClick={() => setSessionToast(null)}
                    className="text-amber-700 hover:text-amber-950 font-semibold shrink-0 cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              )}
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Tên đăng nhập</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm bg-white transition"
                      placeholder="cbcnv / quanly / admin"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">Mật khẩu</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl pl-10 pr-3.5 py-2.5 text-sm bg-white transition"
                      placeholder="123456"
                    />
                  </div>
                </div>
                {loginErr && (
                  <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
                    {loginErr}
                  </div>
                )}
                <button
                  type="submit"
                  disabled={loggingIn}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-2.5 rounded-lg text-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loggingIn ? "Đang xác thực JWT..." : "Đăng nhập hệ thống"} <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200/80" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Trải nghiệm nhanh theo vai trò
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                {DEMO_ACCOUNTS.map((acc) => {
                  const Icon = ROLE_CONFIG[acc.role].icon;
                  return (
                    <button
                      key={acc.username}
                      type="button"
                      onClick={() => handleLogin(undefined, acc)}
                      className="w-full group flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200/90 bg-white/80 hover:border-indigo-300 hover:bg-indigo-50/40 hover:shadow-sm active:scale-[0.99] text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${roleColors[acc.role]}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">{acc.displayName}</div>
                          <div className="text-[11px] text-slate-500 truncate">{acc.title}</div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] bg-slate-100 group-hover:bg-white text-slate-600 group-hover:text-indigo-700 px-2.5 py-1 rounded-lg border border-transparent group-hover:border-indigo-200 shrink-0 transition">
                        {acc.username}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // GIAO DIỆN CHÍNH — UNIFIED APPLE / LINEAR SHELL
  // =========================================================================
  const currentRole = ROLE_CONFIG[user.role];
  const allowedNavs = new Set<NavKey>([
    ...currentRole.menus.map((m) => m.key),
    "portal",
    "notifications",
    "settings",
  ]);
  const activeNav: NavKey = allowedNavs.has(nav) ? nav : currentRole.defaultNav;
  const myMaNv = user.ma_nv || (user.role === "manager" ? "EN00002" : user.role === "hr" ? "EN00023" : "HC00001");
  const fontCls = webPrefs.fontSize === "sm" ? "text-xs" : webPrefs.fontSize === "lg" ? "text-base" : "text-sm";
  const initialLetter =
    user.displayName
      .split(" ")
      .filter((w) => !w.startsWith("("))
      .slice(-1)[0]?.[0] || "U";

  return (
    <div className={`min-h-screen flex ${webPrefs.theme === "dark" ? "dark-theme" : ""} ${fontCls}`}>
      {/* Unified Luminous Glass Sidebar */}
      <aside
        className={`no-print sidebar-surface sticky top-0 h-screen overflow-y-auto bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 transition-all duration-200 ${
          webPrefs.compactSidebar ? "w-[72px] p-3" : "w-[268px] p-4"
        }`}
      >
        <div className="space-y-6">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-xl text-white font-black text-sm flex items-center justify-center shadow-sm shrink-0 transition-colors"
                style={{ backgroundColor: webPrefs.accent }}
              >
                HR
              </div>
              {!webPrefs.compactSidebar && (
                <div className="min-w-0">
                  <div className="font-display text-[15px] font-extrabold text-slate-900 leading-tight truncate">
                    HR-Insight AI
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">People Intelligence</div>
                </div>
              )}
            </div>
            {!webPrefs.compactSidebar && (
              <button
                onClick={toggleCompactSidebar}
                title="Thu gọn thanh bên"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {webPrefs.compactSidebar && (
            <button
              onClick={toggleCompactSidebar}
              title="Mở rộng thanh bên"
              className="w-full flex justify-center p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}

          {/* Primary Navigation */}
          <div className="space-y-1.5">
            {!webPrefs.compactSidebar && (
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2.5 mb-2">
                Nghiệp vụ chính
              </div>
            )}
            <nav className="space-y-1">
              {currentRole.menus.map((item) => {
                const Icon = item.icon;
                const active = nav === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      setNav(item.key);
                      window.scrollTo({ top: 0 });
                    }}
                    title={webPrefs.compactSidebar ? item.label : undefined}
                    className={`w-full flex items-center ${
                      webPrefs.compactSidebar ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2"
                    } rounded-lg text-[13px] font-medium transition cursor-pointer ${
                      active
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? "text-white" : "text-slate-400"}`} />
                    {!webPrefs.compactSidebar && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Cá nhân tôi — cho phép Quản lý & HR Admin tự đánh giá bản thân (Hierarchical RBAC) */}
          {user.role !== "employee" && (
            <div className="space-y-1.5">
              {!webPrefs.compactSidebar && (
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2.5 mb-2">
                  Cá nhân tôi
                </div>
              )}
              <nav className="space-y-1">
                <button
                  onClick={() => {
                    setNav("portal");
                    window.scrollTo({ top: 0 });
                  }}
                  title={webPrefs.compactSidebar ? "Phiếu của tôi & Góc Phát triển" : undefined}
                  className={`w-full flex items-center ${
                    webPrefs.compactSidebar ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2"
                  } rounded-lg text-[13px] font-medium transition cursor-pointer ${
                    activeNav === "portal"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <UserCheck className={`w-4 h-4 shrink-0 ${activeNav === "portal" ? "text-white" : "text-slate-400"}`} />
                  {!webPrefs.compactSidebar && <span className="truncate">Phiếu của tôi &amp; Góc Phát triển</span>}
                </button>
              </nav>
            </div>
          )}

          {/* Account & Notifications */}
          <div className="space-y-1.5">
            {!webPrefs.compactSidebar && (
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-2.5 mb-2">
                Hệ thống & Thông báo
              </div>
            )}
            <nav className="space-y-1">
              <button
                onClick={() => setNav("notifications")}
                title={webPrefs.compactSidebar ? "Thông báo đánh giá" : undefined}
                className={`w-full flex items-center ${
                  webPrefs.compactSidebar ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2"
                } rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  nav === "notifications"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Bell className={`w-4 h-4 shrink-0 ${nav === "notifications" ? "text-white" : "text-slate-400"}`} />
                {!webPrefs.compactSidebar && <span className="truncate">Thông báo đánh giá</span>}
              </button>

              <button
                onClick={() => setWebSettingsOpen(true)}
                title={webPrefs.compactSidebar ? "Cài đặt giao diện Web" : undefined}
                className={`w-full flex items-center ${
                  webPrefs.compactSidebar ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
                } rounded-xl text-[13px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-all active:scale-[0.98]`}
              >
                <Settings className="w-4 h-4 shrink-0 text-slate-400" />
                {!webPrefs.compactSidebar && <span className="truncate">Giao diện & Cài đặt Web</span>}
              </button>
            </nav>
          </div>
        </div>

        {/* Bottom AI Engine Status Pill */}
        <div className="pt-4 border-t border-slate-200/80 space-y-2">
          {!webPrefs.compactSidebar ? (
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-indigo-600" /> AI Engine
                </span>
                <span className={`inline-flex items-center gap-1 ${health ? "text-emerald-600" : "text-rose-600"}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${health ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
                  {health ? "Live" : "Offline"}
                </span>
              </div>
              <div className="text-xs font-bold truncate">
                {health ? (
                  <span className={health.model?.includes("HR-Insight") ? "text-red-600 font-extrabold" : "text-slate-800"}>
                    {health.model}
                  </span>
                ) : (
                  <span className="text-slate-800">Chưa kết nối (port 8000)</span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex justify-center" title={health ? `AI Engine: ${health.model}` : "Offline"}>
              <span className={`w-2.5 h-2.5 rounded-full ${health ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Frosted-Glass Top Header */}
        <header className="no-print sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="text-slate-400 font-medium hidden sm:inline">{currentRole.label}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0" />
            <span className="font-display font-bold text-sm text-slate-900 truncate">
              {nav === "overview"
                ? user.role === "manager"
                  ? "Theo dõi đội ngũ 12 tháng & Tra cứu"
                  : "Hiệu quả Mô hình AI & Tác động thực tế"
                : NAV_TITLES[nav]}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* 1-Click Demo Role Switcher Pill */}
            <div className="hidden md:flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
              {DEMO_ACCOUNTS.map((acc) => {
                const isCurrent = user.username === acc.username;
                return (
                  <button
                    key={acc.username}
                    onClick={() => !isCurrent && handleLogin(undefined, acc)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                      isCurrent
                        ? "bg-blue-600 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {acc.shortRole}
                  </button>
                );
              })}
            </div>

            {/* Bell */}
            <button
              onClick={() => {
                setNav("notifications");
                setAvatarMenuOpen(false);
              }}
              title="Thông báo đánh giá"
              className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 relative transition active:scale-95"
            >
              <Bell className="w-4 h-4" />
              <span className="w-2 h-2 bg-rose-600 rounded-full absolute top-1.5 right-1.5 ring-2 ring-white" />
            </button>

            {/* Circular Avatar & Dropdown */}
            <div ref={avatarRef} className="relative">
              <button
                onClick={() => setAvatarMenuOpen(!avatarMenuOpen)}
                className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full hover:bg-slate-100 transition border border-slate-200/90 bg-white active:scale-[0.98]"
              >
                <div
                  className="w-8 h-8 rounded-full text-white font-bold text-xs flex items-center justify-center relative shrink-0 shadow-sm"
                  style={{ backgroundColor: webPrefs.accent }}
                >
                  {initialLetter}
                  <span className="w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full absolute -bottom-0.5 -right-0.5" />
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-bold text-slate-800 leading-tight">{user.displayName}</div>
                  <div className="text-[10px] text-slate-400 leading-tight">{currentRole.label}</div>
                </div>
              </button>

              {avatarMenuOpen && (
                <div className="absolute right-0 top-12 w-60 bg-white border border-slate-200/90 rounded-2xl shadow-xl shadow-slate-900/10 py-2 z-50 animate-fade-up">
                  <div className="px-4 py-2 border-b border-slate-100 mb-1">
                    <div className="text-xs font-bold text-slate-900 truncate">{user.displayName}</div>
                    <div className="text-[11px] text-slate-400 truncate">{user.title}</div>
                  </div>
                  <button
                    onClick={() => {
                      setNav("settings");
                      setAvatarMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 text-xs font-medium transition"
                  >
                    <User className="w-4 h-4 text-slate-400" /> Hồ sơ người dùng
                  </button>
                  <button
                    onClick={() => {
                      setWebSettingsOpen(true);
                      setAvatarMenuOpen(false);
                    }}
                    className="w-full px-4 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 text-xs font-medium transition"
                  >
                    <Settings className="w-4 h-4 text-slate-400" /> Cài đặt giao diện Web
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full px-4 py-2 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 text-xs font-semibold border-t border-slate-100 mt-1 pt-2.5 transition"
                  >
                    <LogOut className="w-4 h-4" /> Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto text-slate-900">
          <div key={activeNav} className="max-w-7xl mx-auto animate-fade-up">
            {activeNav === "hr_dashboard" && (
              <HrDashboardView
                onNavigate={(target, preset) => {
                  const next = target as NavKey;
                  if (preset) setSummaryPreset(preset);
                  else setSummaryPreset(null);
                  setNav(allowedNavs.has(next) ? next : currentRole.defaultNav);
                }}
              />
            )}
            {activeNav === "portal" && <EmployeePortalView key={myMaNv} loggedInMaNv={myMaNv} />}
            {activeNav === "summary" && <SummaryAIView initialPreset={summaryPreset} />}
            {activeNav === "form" && <EvaluationFormView />}
            {activeNav === "approval" && <ApprovalWorkflowView />}
            {activeNav === "mgr_history" && <ManagerHistoryView />}
            {activeNav === "team_directory" && <TeamDirectoryView />}
            {activeNav === "dept_ranking" && <DepartmentRankingView />}
            {activeNav === "employees" && <AdminCrudView defaultTab="employees" />}
            {activeNav === "audit_logs" && <AuditLogView />}
            {activeNav === "overview" && (
              <OverviewAndCopilotView geminiKey={geminiKey} mode={user.role === "manager" ? "manager" : "hr"} />
            )}
            {activeNav === "notifications" && (
              <NotificationsView
                role={user.role}
                maNv={myMaNv}
                onNavigate={(target) => {
                  const next = target as NavKey;
                  setNav(allowedNavs.has(next) ? next : currentRole.defaultNav);
                }}
              />
            )}
            {activeNav === "settings" && (
              <ProfileSettingsView user={user} geminiKey={geminiKey} onChangeGeminiKey={setGeminiKey} />
            )}
            {activeNav === "system_settings" && <SystemSettingsView />}
          </div>
        </main>
      </div>

      <WebSettingsModal
        open={webSettingsOpen}
        onClose={() => setWebSettingsOpen(false)}
        prefs={webPrefs}
        onChange={setWebPrefs}
        isAdmin={user.role === "hr"}
        onOpenSystemPolicy={() => setNav("system_settings")}
      />
    </div>
  );
}
