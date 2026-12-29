"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { api } from "@/lib/api";
import ShapBarChart from "./ShapBarChart";

const STEPS = [
  { num: 1, title: "NV tự chấm", match: ["Lưu dự thảo", "Trả lại"] },
  { num: 2, title: "Kiểm tra", match: ["Chờ kiểm tra"] },
  { num: 3, title: "CBQL duyệt", match: ["Chờ quản lý đánh giá"] },
  { num: 4, title: "Chốt tổng hợp", match: ["Đã xác nhận", "Đã đưa vào tổng hợp"] },
];

const NEXT_STEP_MAP: Record<
  string,
  { role: string; nextStatus: string; actionLabel: string; hint: string }
> = {
  "Lưu dự thảo": {
    role: "Người kiểm tra",
    nextStatus: "Chờ kiểm tra",
    actionLabel: "Gửi sang Chờ kiểm tra",
    hint: "Chuyển phiếu nháp sang bước Người kiểm tra rà soát.",
  },
  "Trả lại": {
    role: "Người kiểm tra",
    nextStatus: "Chờ kiểm tra",
    actionLabel: "Chuyển lại Chờ kiểm tra",
    hint: "Đưa phiếu đã chỉnh sửa quay lại luồng kiểm tra.",
  },
  "Chờ kiểm tra": {
    role: "Người kiểm tra",
    nextStatus: "Chờ quản lý đánh giá",
    actionLabel: "Duyệt & chuyển CBQL",
    hint: "Xác nhận đầu việc đạt yêu cầu và chuyển lên Cán bộ quản lý duyệt.",
  },
  "Chờ quản lý đánh giá": {
    role: "CBQL",
    nextStatus: "Đã xác nhận",
    actionLabel: "CBQL Phê duyệt phiếu",
    hint: "Xác nhận kết quả đánh giá của nhân sự trong kỳ này.",
  },
  "Đã xác nhận": {
    role: "Chuyên viên Nhân sự (HR)",
    nextStatus: "Đã đưa vào tổng hợp",
    actionLabel: "Chốt đưa vào Tổng hợp",
    hint: "Hoàn tất quy trình và chuyển kết quả vào Bảng tổng hợp của HR.",
  },
};

function gradePill(g?: string) {
  if (g === "A") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (g === "B") return "bg-blue-50 text-blue-700 border-blue-200";
  if (g === "C") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function statusPill(st?: string) {
  if (st === "Chờ kiểm tra") return "bg-amber-50 text-amber-700 border-amber-200";
  if (st === "Chờ quản lý đánh giá") return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (st === "Đã xác nhận") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (st === "Trả lại") return "bg-rose-50 text-rose-700 border-rose-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}

export default function ApprovalWorkflowView() {
  const [records, setRecords] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [aiAudit, setAiAudit] = useState<any>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [showShap, setShowShap] = useState(true);
  const [recTasks, setRecTasks] = useState<any[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [mgrAssist, setMgrAssist] = useState<any>(null);

  const [unitFilter, setUnitFilter] = useState("ALL");
  const [statusTab, setStatusTab] = useState("ALL");
  const [search, setSearch] = useState("");

  const [note, setNote] = useState("Đồng ý kết quả thực hiện công việc.");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadPending = async (preferId?: number | null) => {
    const all = await api.listRecords({ limit: 3000 });
    const pending = all
      .filter((r) => r.trang_thai_duyet !== "Đã đưa vào tổng hợp")
      .sort((a, b) => b.id - a.id);
    setRecords(pending);
    if (pending.length === 0) {
      setSelectedId(null);
    } else if (preferId && pending.some((r) => r.id === preferId)) {
      setSelectedId(preferId);
    } else {
      setSelectedId(pending[0].id);
    }
  };

  useEffect(() => {
    loadPending();
  }, []);

  const companies = useMemo(
    () => Array.from(new Set(records.map((r) => r.don_vi).filter(Boolean))).sort(),
    [records]
  );

  const tabCounts = useMemo(() => {
    const base =
      unitFilter === "ALL" ? records : records.filter((r) => r.don_vi === unitFilter);
    return {
      all: base.length,
      check: base.filter((r) => r.trang_thai_duyet === "Chờ kiểm tra").length,
      mgr: base.filter((r) => r.trang_thai_duyet === "Chờ quản lý đánh giá").length,
      confirm: base.filter((r) => r.trang_thai_duyet === "Đã xác nhận").length,
    };
  }, [records, unitFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (unitFilter !== "ALL" && r.don_vi !== unitFilter) return false;
      if (statusTab !== "ALL" && r.trang_thai_duyet !== statusTab) return false;
      if (!q) return true;
      return (
        String(r.ho_ten || "").toLowerCase().includes(q) ||
        String(r.ma_nv || "").toLowerCase().includes(q) ||
        String(r.phong_ban || "").toLowerCase().includes(q) ||
        String(r.id).includes(q)
      );
    });
  }, [records, unitFilter, statusTab, search]);

  useEffect(() => {
    if (filtered.length > 0 && !filtered.some((r) => r.id === selectedId)) {
      setSelectedId(filtered[0].id);
    } else if (filtered.length === 0) {
      setSelectedId(null);
    }
  }, [filtered, selectedId]);

  const selectedRec = useMemo(
    () => records.find((r) => r.id === selectedId) || null,
    [records, selectedId]
  );
  const currentIdx = useMemo(
    () => filtered.findIndex((r) => r.id === selectedId),
    [filtered, selectedId]
  );
  const goPrevRecord = () => {
    if (currentIdx > 0) setSelectedId(filtered[currentIdx - 1].id);
  };
  const goNextRecord = () => {
    if (currentIdx >= 0 && currentIdx < filtered.length - 1) setSelectedId(filtered[currentIdx + 1].id);
  };

  const [editP1, setEditP1] = useState<number>(85);
  const [editP2, setEditP2] = useState<number>(85);
  const [editCbql, setEditCbql] = useState<number>(85);
  const [editDiscipline, setEditDiscipline] = useState<number>(0);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);

  const syncFromCbql = (p1Val: number, targetCbql: number) => {
    const p1 = Math.max(0, Math.min(100, Number(p1Val) || 0));
    const clampedTarget = Math.max(0, Math.min(100, Number(targetCbql) || 0));
    const rawP2 = (clampedTarget - 0.2 * p1) / 0.8;
    if (rawP2 > 100) {
      const maxCbql = Math.round((0.2 * p1 + 80) * 100) / 100;
      setEditP2(100);
      setEditCbql(maxCbql);
      setSyncWarning(
        `Với Phần I = ${p1}%, Phần II đạt trần 100% nên Điểm CBQL tự động khóa ở mức tối đa khả thi ${maxCbql}% (20% Phần I + 80% Phần II).`
      );
    } else if (rawP2 < 0) {
      const minCbql = Math.round(0.2 * p1 * 100) / 100;
      setEditP2(0);
      setEditCbql(minCbql);
      setSyncWarning(
        `Với Phần I = ${p1}%, Phần II chạm sàn 0% nên Điểm CBQL tự động khóa ở mức tối thiểu khả thi ${minCbql}% (20% Phần I + 80% Phần II).`
      );
    } else {
      const p2 = Math.round(rawP2 * 100) / 100;
      const synced = Math.round((0.2 * p1 + 0.8 * p2) * 100) / 100;
      setEditP2(p2);
      setEditCbql(synced);
      setSyncWarning(null);
    }
  };

  useEffect(() => {
    if (!selectedRec) {
      setAiAudit(null);
      setRecTasks([]);
      setMgrAssist(null);
      return;
    }
    const ctrl = new AbortController();
    setEditP1(Number(selectedRec.diem_phan_1 ?? 85));
    setEditP2(Number(selectedRec.diem_phan_2 ?? 85));
    setEditCbql(Number(selectedRec.diem_cbql ?? 85));
    setEditDiscipline(Number(selectedRec.vi_pham_ky_luat) === 1 ? 1 : 0);
    setSyncWarning(null);
    setLoadingTasks(true);
    api
      .getRecordTasks(selectedRec.id, ctrl.signal)
      .then((rows) => {
        if (!ctrl.signal.aborted) setRecTasks(rows || []);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setRecTasks([]);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingTasks(false);
      });
    api
      .getManagerAssist(selectedRec.id, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setMgrAssist(res);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setMgrAssist(null);
      });
    return () => ctrl.abort();
  }, [selectedRec]);

  useEffect(() => {
    if (!selectedRec) {
      setAiAudit(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setLoadingAi(true);
      api
        .predictSingle(
          {
            ...selectedRec,
            diem_phan_1: editP1,
            diem_phan_2: editP2,
            diem_cbql: editCbql,
            vi_pham_ky_luat: editDiscipline,
            save_to_db: false,
          },
          ctrl.signal
        )
        .then((res) => {
          if (!ctrl.signal.aborted) setAiAudit(res);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) setAiAudit(null);
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoadingAi(false);
        });
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [selectedRec, editP1, editP2, editCbql, editDiscipline]);

  const activeStepNum = useMemo(() => {
    if (!selectedRec) return 0;
    const found = STEPS.find((s) => s.match.includes(selectedRec.trang_thai_duyet));
    return found ? found.num : 2;
  }, [selectedRec]);

  const nextStepInfo =
    (selectedRec && NEXT_STEP_MAP[selectedRec.trang_thai_duyet]) || {
      role: "CBQL",
      nextStatus: "Đã xác nhận",
      actionLabel: "Phê duyệt chuyển bước",
      hint: "Xác nhận và chuyển phiếu sang bước tiếp theo.",
    };

  const handleApprove = async () => {
    if (!selectedRec) return;
    setSubmitting(true);
    setMsg(null);
    try {
      const wfRes = await api.updateWorkflow(selectedRec.id, {
        trang_thai_moi: nextStepInfo.nextStatus,
        ghi_chu: note.trim() || "Đồng ý kết quả thực hiện công việc.",
        vai_tro: nextStepInfo.role,
        diem_phan_1: editP1,
        diem_phan_2: editP2,
        diem_cbql: editCbql,
        vi_pham_ky_luat: editDiscipline,
      });
      const finalScore = wfRes?.diem_cbql ?? editCbql;
      const syncText = wfRes?.score_sync_note ? ` (${wfRes.score_sync_note})` : "";
      setMsg({
        type: "ok",
        text: `Đã cập nhật điểm (${finalScore}%) & duyệt Phiếu #${selectedRec.id} (${selectedRec.ho_ten}) → "${nextStepInfo.nextStatus}".${syncText}`,
      });
      const nextCandidate =
        filtered[currentIdx + 1]?.id ?? filtered[currentIdx - 1]?.id ?? null;
      await loadPending(nextCandidate);
    } catch (e: any) {
      setMsg({
        type: "err",
        text: `Không thể duyệt phiếu: ${e?.message || "Lỗi kết nối API"}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturn = async () => {
    if (!selectedRec) return;
    setSubmitting(true);
    setMsg(null);
    try {
      await api.updateWorkflow(selectedRec.id, {
        trang_thai_moi: "Trả lại",
        ghi_chu: note.trim() || "Đề nghị bổ sung và rà soát lại nội dung đánh giá.",
        vai_tro: nextStepInfo.role,
      });
      setMsg({
        type: "ok",
        text: `Đã trả lại Phiếu #${selectedRec.id} (${selectedRec.ho_ten}) để nhân viên rà soát bổ sung.`,
      });
      const nextCandidate =
        filtered[currentIdx + 1]?.id ?? filtered[currentIdx - 1]?.id ?? null;
      await loadPending(nextCandidate);
    } catch (e: any) {
      setMsg({
        type: "err",
        text: `Không thể trả lại phiếu: ${e?.message || "Lỗi kết nối API"}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Filter Công ty gọn gàng */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">
            Duyệt phiếu đánh giá
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Chọn phiếu bên trái → Xem đối chiếu AI bên phải → Bấm 1 nút để phê duyệt hoặc trả lại
          </p>
        </div>

        {companies.length > 0 && (
          <select
            value={unitFilter}
            onChange={(e) => setUnitFilter(e.target.value)}
            className="border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-semibold bg-white shadow-sm text-slate-800"
          >
            <option value="ALL">Tất cả công ty ({records.length} phiếu)</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c} ({records.filter((r) => r.don_vi === c).length})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tab lọc nhanh theo bước duyệt */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: "ALL", label: "Tất cả chờ duyệt", count: tabCounts.all },
          { key: "Chờ kiểm tra", label: "Chờ kiểm tra", count: tabCounts.check },
          { key: "Chờ quản lý đánh giá", label: "Chờ CBQL duyệt", count: tabCounts.mgr },
          { key: "Đã xác nhận", label: "Chờ chốt tổng hợp", count: tabCounts.confirm },
        ].map((t) => {
          const active = statusTab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setStatusTab(t.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2 cursor-pointer ${
                active
                  ? "bg-blue-600 text-white"
                  : "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-slate-900"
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

      {msg && (
        <div
          className={`apple-card rounded-2xl px-4 py-3 text-sm font-medium flex items-center gap-2 animate-fade-up ${
            msg.type === "ok"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Trạng thái trống khi đã duyệt hết */}
      {records.length === 0 ? (
        <div className="apple-card p-12 text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="font-display text-base font-bold text-slate-900">
            Tuyệt vời! Bạn đã xử lý xong tất cả phiếu chờ duyệt
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Mọi phiếu đánh giá đều đã được chốt đưa vào Bảng Tổng hợp. Khi có nhân viên nộp phiếu mới hoặc bạn lập phiếu ở mục{" "}
            <strong>Chấm điểm CBQL</strong>, phiếu sẽ xuất hiện tại đây.
          </p>
        </div>
      ) : (
        /* Bố cục 2 cột Trái (Hộp thư phiếu) — Phải (Chi tiết & Duyệt 1 chạm) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* CỘT TRÁI: Hộp thư danh sách phiếu */}
          <div className="lg:col-span-4 apple-card p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên, mã NV, phòng ban..."
                className="w-full border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs bg-white"
              />
            </div>

            <div className="space-y-2 max-h-[580px] overflow-y-auto pr-0.5">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Không có phiếu nào trong mục này.
                </div>
              ) : (
                filtered.map((r) => {
                  const isSel = selectedId === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => setSelectedId(r.id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer space-y-2 ${
                        isSel
                          ? "bg-indigo-50/70 border-indigo-400 shadow-sm ring-1 ring-indigo-200"
                          : "bg-white border-slate-200/80 hover:border-indigo-200 hover:bg-slate-50/70"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                            <span className="truncate">{r.ho_ten}</span>
                            {Number(r.vi_pham_ky_luat) === 1 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 shrink-0">
                                ⚖️ Kỷ luật
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {r.ma_nv} · {r.phong_ban}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-extrabold border shrink-0 ${gradePill(
                            r.xep_loai_ai
                          )}`}
                        >
                          AI: {r.xep_loai_ai}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 text-[11px]">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold border ${statusPill(
                            r.trang_thai_duyet
                          )}`}
                        >
                          {r.trang_thai_duyet}
                        </span>
                        <span className="text-slate-500 font-medium text-right">
                          CBQL: <strong className="text-slate-800">{r.diem_cbql}%</strong> ·{" "}
                          {r.ky_danh_gia} · <span className="text-sky-700 font-semibold">Lần {r.lan_danh_gia || 1}</span>
                          {r.created_at && (
                            <span className="block text-[10px] text-slate-400 font-mono">
                              🕒 {r.created_at}
                            </span>
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* CỘT PHẢI: Chi tiết phiếu đang chọn + Khung duyệt 1 chạm + AI Thẩm định */}
          <div className="lg:col-span-8 space-y-4">
            {!selectedRec ? (
              <div className="apple-card p-10 text-center text-sm text-slate-400">
                Chọn 1 phiếu ở danh sách bên trái để xem chi tiết và phê duyệt.
              </div>
            ) : (
              <>
                {/* Card 1: Thông tin phiếu & Điều hướng duyệt nối tiếp */}
                <div className="apple-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <span className="text-xs text-slate-500 tabular-nums">
                      Đang xem phiếu{" "}
                      <strong className="text-slate-900">
                        {currentIdx >= 0 ? currentIdx + 1 : 1}/{filtered.length}
                      </strong>{" "}
                      trong danh sách chờ duyệt
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={goPrevRecord}
                        disabled={currentIdx <= 0}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 transition cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Phiếu trước
                      </button>
                      <button
                        type="button"
                        onClick={goNextRecord}
                        disabled={currentIdx < 0 || currentIdx >= filtered.length - 1}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-medium text-slate-700 transition cursor-pointer"
                      >
                        Phiếu kế tiếp <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md">
                          Phiếu #{selectedRec.id}
                        </span>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                          Lần {selectedRec.lan_danh_gia || 1}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${statusPill(
                            selectedRec.trang_thai_duyet
                          )}`}
                        >
                          {selectedRec.trang_thai_duyet}
                        </span>
                        {Number(selectedRec.vi_pham_ky_luat) === 1 && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                            ⚖️ Bị xử lý kỷ luật trong kỳ
                          </span>
                        )}
                      </div>
                      <h2 className="font-display text-lg font-extrabold text-slate-900 mt-1.5">
                        {selectedRec.ho_ten}{" "}
                        <span className="text-sm font-mono font-normal text-slate-400">
                          ({selectedRec.ma_nv})
                        </span>
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedRec.phong_ban} · {selectedRec.don_vi} · Kỳ{" "}
                        <strong>{selectedRec.ky_danh_gia}</strong>
                        {selectedRec.created_at && (
                          <span className="ml-2 font-mono text-[11px] text-slate-400">
                            · 🕒 {selectedRec.created_at}
                          </span>
                        )}
                      </p>
                    </div>

                    {/* Thanh tiến độ 4 bước gọn gàng */}
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {STEPS.map((s, idx) => {
                        const isCur = s.num === activeStepNum;
                        const isDone = s.num < activeStepNum;
                        return (
                          <div key={s.num} className="flex items-center gap-1">
                            <span
                              className={`px-2 py-1 rounded-lg font-semibold ${
                                isCur
                                  ? "bg-indigo-600 text-white shadow-sm"
                                  : isDone
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-400"
                              }`}
                            >
                              {s.num}. {s.title}
                            </span>
                            {idx < STEPS.length - 1 && (
                              <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4 ô số liệu đối chiếu nhanh */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <div className="text-[11px] text-slate-400 font-semibold">
                        Nhân viên tự chấm
                      </div>
                      <div className="text-lg font-extrabold text-slate-800 mt-0.5">
                        {selectedRec.diem_tu_danh_gia}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <div className="text-[11px] text-slate-400 font-semibold">
                        Điểm CBQL
                      </div>
                      <div className="text-lg font-extrabold text-indigo-700 mt-0.5">
                        {selectedRec.diem_cbql}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <div className="text-[11px] text-slate-400 font-semibold">
                        Hoàn thành KPI
                      </div>
                      <div className="text-lg font-extrabold text-emerald-700 mt-0.5">
                        {selectedRec.ty_le_hoan_thanh_kpi}%
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <div className="text-[11px] text-slate-400 font-semibold">
                        Tỷ lệ trễ hạn
                      </div>
                      <div
                        className={`text-lg font-extrabold mt-0.5 ${
                          Number(selectedRec.ty_le_tre_han) >= 20
                            ? "text-rose-600"
                            : "text-slate-800"
                        }`}
                      >
                        {selectedRec.ty_le_tre_han}%
                      </div>
                    </div>
                  </div>

                  {/* Chi tiết phiếu nhân viên đã nộp (Phần I, chuyên cần & đầu việc Phần II) */}
                  <div className="rounded-xl border border-slate-200/90 bg-white overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800">
                        📋 Nội dung Phiếu nhân viên đã nộp (BM.ĐGXLNS.01)
                      </span>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 tabular-nums">
                        <span>Phần I: <strong>{selectedRec.diem_phan_1}%</strong></span>
                        <span>Phần II: <strong>{selectedRec.diem_phan_2}%</strong></span>
                        <span>360°: <strong>{selectedRec.diem_360_dong_nghiep} đ</strong></span>
                        <span>Đi muộn: <strong>{selectedRec.so_ngay_di_muon ?? 0} ngày</strong></span>
                        <span>Nghỉ KP: <strong>{selectedRec.so_ngay_nghi_khong_phep ?? 0}</strong></span>
                        <span>Kỳ trước: <strong>{selectedRec.diem_ky_truoc ?? "—"}%</strong></span>
                      </div>
                    </div>

                    <div className="p-3.5">
                      {loadingTasks ? (
                        <div className="text-xs text-slate-400">Đang tải danh sách đầu việc Phần II...</div>
                      ) : recTasks.length > 0 ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left tabular-nums">
                            <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-200">
                              <tr>
                                <th className="py-1.5 pr-2">Nội dung đầu việc (Phần II)</th>
                                <th className="py-1.5 px-2 whitespace-nowrap">Hạn KH</th>
                                <th className="py-1.5 px-2 whitespace-nowrap">Hạn TT</th>
                                <th className="py-1.5 px-2 text-center">Tiến độ</th>
                                <th className="py-1.5 px-2 text-center">Trọng số</th>
                                <th className="py-1.5 pl-2 text-right">NV tự chấm</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {recTasks.map((t: any, idx: number) => (
                                <tr key={t.id || idx}>
                                  <td className="py-2 pr-2 font-medium text-slate-800">
                                    {idx + 1}. {t.noi_dung_cong_viec}
                                  </td>
                                  <td className="py-2 px-2 text-slate-500 whitespace-nowrap">{t.han_ke_hoach}</td>
                                  <td className="py-2 px-2 text-slate-500 whitespace-nowrap">{t.han_thuc_te}</td>
                                  <td className="py-2 px-2 text-center whitespace-nowrap">
                                    {t.tre_han ? (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                                        Trễ hạn
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                                        Đúng hạn
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-2 text-center font-semibold text-slate-700">{t.trong_so}</td>
                                  <td className="py-2 pl-2 text-right font-bold text-indigo-700">{t.diem_tu_cham} / 4</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          Phiếu tổng hợp gồm <strong>{selectedRec.so_dau_viec_chuyen_mon ?? 0} đầu việc chuyên môn</strong> (Phần I: {selectedRec.diem_phan_1}% · Phần II: {selectedRec.diem_phan_2}%).
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Nhận xét bằng văn bản đã ghi trên phiếu */}
                  {(selectedRec.y_kien_tu_danh_gia ||
                    selectedRec.y_kien_nguoi_kiem_tra ||
                    selectedRec.y_kien_cbql) && (
                    <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                      <div className="font-bold text-slate-700">
                        Nhận xét & Đánh giá bằng văn bản
                      </div>
                      {selectedRec.y_kien_tu_danh_gia && (
                        <div className="text-slate-600 leading-relaxed">
                          <strong className="text-slate-800">Nhân viên tự nhận xét:</strong>{" "}
                          {selectedRec.y_kien_tu_danh_gia}
                        </div>
                      )}
                      {selectedRec.y_kien_nguoi_kiem_tra && (
                        <div className="text-slate-600 leading-relaxed">
                          <strong className="text-slate-800">Người kiểm tra:</strong>{" "}
                          {selectedRec.y_kien_nguoi_kiem_tra}
                        </div>
                      )}
                      {selectedRec.y_kien_cbql && (
                        <div className="text-slate-600 leading-relaxed">
                          <strong className="text-indigo-800">Nhận xét CBQL:</strong>{" "}
                          {selectedRec.y_kien_cbql}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Trợ lý hỗ trợ Quản lý chấm (Mục 3 & 4): Tóm tắt, Gợi ý điểm, Nháp nhận xét 1 chạm & Soi mâu thuẫn */}
                  {mgrAssist && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-blue-600" />
                          Trợ lý chấm điểm & Gợi ý đối chiếu nhanh
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => syncFromCbql(editP1, Number(mgrAssist.suggested_cbql_score))}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition cursor-pointer"
                          >
                            Áp dụng điểm gợi ý ({mgrAssist.suggested_cbql_score}%)
                          </button>
                          <button
                            type="button"
                            onClick={() => setNote(mgrAssist.draft_comment)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-semibold transition cursor-pointer"
                          >
                            Dùng nháp nhận xét
                          </button>
                        </div>
                      </div>

                      <div className="text-slate-700 leading-relaxed">
                        <strong>Tóm tắt nhanh:</strong> {mgrAssist.summary_vi}
                      </div>
                      <div className="text-[11px] text-slate-500">{mgrAssist.rationale}</div>

                      {mgrAssist.review_flags?.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="font-semibold text-amber-800">
                            Gợi ý điểm cần đối chiếu nhanh ({mgrAssist.review_flags.length}):
                          </div>
                          {mgrAssist.review_flags.map((f: any, i: number) => (
                            <div key={i} className="rounded-lg bg-amber-50/70 border border-amber-200 px-3 py-2 text-amber-950">
                              <div className="font-semibold">{f.title}</div>
                              <div className="text-amber-900/90 mt-0.5">{f.detail}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Khung Quản lý chấm lại điểm + Phê duyệt 1 chạm */}
                  <div className="rounded-xl bg-indigo-50/50 border border-indigo-200/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-indigo-950">
                        Quản lý chấm lại điểm & Phê duyệt: {nextStepInfo.hint}
                      </span>
                      <span className="text-[11px] font-semibold text-indigo-700 bg-white px-2.5 py-0.5 rounded-full border border-indigo-200/80">
                        {selectedRec.trang_thai_duyet} → {nextStepInfo.nextStatus}
                      </span>
                    </div>

                    {/* Ô cho Quản lý điều chỉnh điểm trực tiếp trước khi duyệt */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white/90 border border-indigo-100 rounded-xl p-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Phần I – Tác phong (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={editP1}
                          onChange={(e) => {
                            const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            setEditP1(v);
                            setEditCbql(Math.round((0.2 * v + 0.8 * editP2) * 100) / 100);
                            setSyncWarning(null);
                          }}
                          className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm font-bold text-slate-800 bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Phần II – Chuyên môn (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={editP2}
                          onChange={(e) => {
                            const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                            setEditP2(v);
                            setEditCbql(Math.round((0.2 * editP1 + 0.8 * v) * 100) / 100);
                            setSyncWarning(null);
                          }}
                          className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-sm font-bold text-slate-800 bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label
                          className="block text-[11px] font-semibold text-blue-700 mb-1"
                          title="Khi sửa trực tiếp Điểm CBQL, hệ thống tự động tính ngược Phần II theo công thức BM.01 (20% Phần I + 80% Phần II) và khóa trong biên [0–100%]."
                        >
                          Điểm CBQL chấm (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          value={editCbql}
                          onChange={(e) => syncFromCbql(editP1, Number(e.target.value) || 0)}
                          className="w-full border border-blue-300 rounded-lg px-2.5 py-1.5 text-sm font-extrabold text-blue-700 bg-blue-50/40 tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-3 text-[11px] text-slate-500 tabular-nums">
                        Công thức BM.01: <strong>Điểm CBQL = 20% Phần I + 80% Phần II</strong> (khoảng khả thi hiện tại: {(0.2 * editP1).toFixed(1)}% – {(0.2 * editP1 + 80).toFixed(1)}%).
                      </div>
                      {syncWarning && (
                        <div className="sm:col-span-3 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-900 font-medium">
                          {syncWarning}
                        </div>
                      )}
                      <label className="sm:col-span-3 flex items-center gap-2 text-xs font-semibold text-rose-700 pt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editDiscipline === 1}
                          onChange={(e) => setEditDiscipline(e.target.checked ? 1 : 0)}
                        />
                        Ghi nhận có xử lý kỷ luật trong kỳ (khóa trần xếp loại theo quy chế)
                      </label>
                    </div>

                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Nhập nhận xét hoặc lý do (nếu trả lại nhân viên sửa)..."
                      className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm bg-white"
                    />

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        onClick={handleApprove}
                        disabled={submitting}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {submitting ? "Đang xử lý..." : nextStepInfo.actionLabel}
                      </button>

                      <button
                        onClick={handleReturn}
                        disabled={submitting}
                        className="flex items-center gap-2 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" /> Trả lại nhân viên sửa
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card 2: AI Thẩm định hỗ trợ Quản lý */}
                {loadingAi ? (
                  <div className="apple-card p-4 text-xs text-slate-400">
                    Đang chạy AI thẩm định phiếu #{selectedRec.id}...
                  </div>
                ) : (
                  aiAudit?.result && (
                    <div className="apple-card p-5 space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                          AI Thẩm định hỗ trợ quyết định
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border ${gradePill(
                              aiAudit.result.xep_loai_ai
                            )}`}
                          >
                            AI đề xuất: Loại {aiAudit.result.xep_loai_ai}
                          </span>
                          <span className="text-xs font-mono font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                            Tin cậy {(aiAudit.result.xac_suat_ai * 100).toFixed(1)}%
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {aiAudit.result.predicted_next_score !== undefined && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-800">
                            <TrendingUp className="w-3.5 h-3.5 text-indigo-600" />
                            Dự báo tháng tới:{" "}
                            <strong>{aiAudit.result.predicted_next_score}%</strong> (
                            {aiAudit.result.predicted_next_delta >= 0 ? "+" : ""}
                            {aiAudit.result.predicted_next_delta})
                          </span>
                        )}
                        {aiAudit.result.is_anomaly ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-amber-50 border border-amber-200 text-amber-800">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Gợi ý rà soát độ nhất quán điểm số (độ lệch {aiAudit.result.anomaly_score}%)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Điểm số nhất quán với dữ liệu thực tế
                          </span>
                        )}
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">
                        {aiAudit.result.shap_summary_vi}
                      </p>

                      <button
                        onClick={() => setShowShap(!showShap)}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {showShap ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" /> Ẩn biểu đồ chi tiết SHAP
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" /> Xem biểu đồ chi tiết SHAP
                          </>
                        )}
                      </button>

                      {showShap && (
                        <ShapBarChart
                          factors={aiAudit.result.top_factors}
                          grade={aiAudit.result.xep_loai_ai}
                        />
                      )}
                    </div>
                  )
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
