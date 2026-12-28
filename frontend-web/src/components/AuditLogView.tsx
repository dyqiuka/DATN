"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api";

function catPill(cat?: string) {
  if (cat === "Kỳ đánh giá") return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (cat === "Duyệt phiếu") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (cat === "Phiếu đánh giá") return "bg-blue-50 text-blue-700 border-blue-200";
  if (cat === "Tiêu chí") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export default function AuditLogView() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const loadLogs = async () => {
    setLoading(true);
    try {
      const data = await api.getAuditLogs(200);
      setLogs(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(logs.map((l) => l.category).filter(Boolean))),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (catFilter !== "ALL" && l.category !== catFilter) return false;
      if (!q) return true;
      return (
        String(l.actor || "").toLowerCase().includes(q) ||
        String(l.action || "").toLowerCase().includes(q) ||
        String(l.detail || "").toLowerCase().includes(q) ||
        String(l.category || "").toLowerCase().includes(q)
      );
    });
  }, [logs, catFilter, search]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Nhật ký thao tác hệ thống (Audit Log)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Truy vết tự động mọi thao tác quan trọng: mở/đóng kỳ, duyệt phiếu, xóa phiếu và chỉnh sửa tiêu chí
          </p>
        </div>

        <button
          onClick={loadLogs}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white px-4 py-2 text-xs font-semibold shadow-sm transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Làm mới nhật ký
        </button>
      </div>

      {/* Bộ lọc nhanh */}
      <div className="apple-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setCatFilter("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              catFilter === "ALL"
                ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-indigo-50"
            }`}
          >
            Tất cả ({logs.length})
          </button>
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCatFilter(c)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                catFilter === c
                  ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-indigo-50"
              }`}
            >
              {c} ({logs.filter((l) => l.category === c).length})
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm người thao tác, hành động..."
            className="border border-slate-200 rounded-xl pl-8 pr-3 py-2 text-xs bg-white w-56"
          />
        </div>
      </div>

      {/* Bảng Nhật ký */}
      <div className="apple-card overflow-hidden">
        <div className="overflow-x-auto max-h-[560px]">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50/90 text-[11px] text-slate-500 uppercase border-b sticky top-0">
              <tr>
                <th className="px-4 py-2.5 w-44">Thời gian</th>
                <th className="px-3.5 py-2.5 w-32">Phân hệ</th>
                <th className="px-3.5 py-2.5 w-40">Người thực hiện</th>
                <th className="px-3.5 py-2.5 w-52">Hành động</th>
                <th className="px-4 py-2.5">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    Đang tải nhật ký hệ thống...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-slate-400">
                    <ShieldAlert className="w-5 h-5 mx-auto mb-1.5 text-slate-300" />
                    Chưa có bản ghi nhật ký phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {l.timestamp}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${catPill(
                          l.category
                        )}`}
                      >
                        {l.category}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-800">{l.actor}</td>
                    <td className="px-3.5 py-2.5 font-bold text-slate-900">{l.action}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 leading-relaxed">
                      {l.detail}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
