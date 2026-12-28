"use client";

import { useEffect, useState } from "react";
import { Calendar, Cpu, Download, Lock, RefreshCw, Save, Trophy, Unlock, Upload, Zap } from "lucide-react";
import { api } from "@/lib/api";

export default function SystemSettingsView() {
  const [fromDay, setFromDay] = useState(28);
  const [toDay, setToDay] = useState(10);
  const [wPart1, setWPart1] = useState(20);
  const [wPart2, setWPart2] = useState(80);
  const [warnDrop1m, setWarnDrop1m] = useState(-4.5);
  const [warnTrend3m, setWarnTrend3m] = useState(-4.0);
  const [warnLateRate, setWarnLateRate] = useState(24);
  const [autoRemind, setAutoRemind] = useState(true);
  const [msg, setMsg] = useState("");

  const [retrainScope, setRetrainScope] = useState("Tất cả");
  const [selectedModel, setSelectedModel] = useState("hr_insight_hybrid");
  const [modelCatalog, setModelCatalog] = useState<{ key: string; name: string; vendor: string }[]>([
    { key: "hr_insight_hybrid", name: "HR-Insight Adaptive Hybrid", vendor: "Mô hình tự xây dựng" },
    { key: "catboost", name: "CatBoost", vendor: "Yandex" },
    { key: "lightgbm", name: "LightGBM", vendor: "Microsoft" },
    { key: "xgboost", name: "XGBoost", vendor: "DMLC" },
    { key: "histgb", name: "HistGradientBoosting", vendor: "scikit-learn" },
    { key: "mlp", name: "MLP Neural Network", vendor: "Deep Tabular (sklearn)" },
    { key: "random_forest", name: "Random Forest", vendor: "Ensemble Bagging" },
    { key: "extra_trees", name: "Extra Trees", vendor: "Randomized Ensemble" },
    { key: "logistic", name: "Logistic Regression", vendor: "Linear Baseline" },
  ]);
  const [retraining, setRetraining] = useState(false);
  const [retrainingMode, setRetrainingMode] = useState<"single" | "all" | null>(null);
  const [retrainRes, setRetrainRes] = useState<any>(null);

  // Backend-persisted Open/Close Evaluation Cycle
  const [cycleOpen, setCycleOpen] = useState(true);
  const [cycleMonth, setCycleMonth] = useState(12);
  const [cycleYear, setCycleYear] = useState(2026);
  const [cycleNote, setCycleNote] = useState("Đợt đánh giá chất lượng nhân sự định kỳ Tháng 12/2026.");
  const [savingCycle, setSavingCycle] = useState(false);

  useEffect(() => {
    api.getModelCatalog().then((cat) => { if (cat?.length) setModelCatalog(cat); }).catch(() => {});
    api.getCycle().then((c) => {
      setCycleOpen(Boolean(c.is_open));
      setCycleMonth(c.thang ?? 12);
      setCycleYear(c.nam ?? 2026);
      setFromDay(c.from_day ?? 28);
      setToDay(c.to_day ?? 18);
      setCycleNote(c.note ?? "");
    }).catch(() => {});
  }, []);

  const handleToggleCycle = async (nextOpen: boolean) => {
    setSavingCycle(true);
    try {
      const updated = await api.updateCycle({
        is_open: nextOpen,
        thang: cycleMonth,
        nam: cycleYear,
        from_day: fromDay,
        to_day: toDay,
        note: cycleNote,
      });
      setCycleOpen(Boolean(updated.is_open));
      setMsg(
        updated.is_open
          ? `Đã MỞ đợt đánh giá Tháng ${updated.thang}/${updated.nam}! Cán bộ nhân viên hiện có thể nộp phiếu.`
          : `Đã ĐÓNG & KHÓA đợt đánh giá Tháng ${updated.thang}/${updated.nam}. Nhân viên tạm thời không thể gửi phiếu mới.`
      );
    } finally {
      setSavingCycle(false);
    }
  };

  useEffect(() => {
    const saved = localStorage.getItem("hr_system_settings");
    if (saved) {
      try {
        const s = JSON.parse(saved);
        setFromDay(s.fromDay ?? 28);
        setToDay(s.toDay ?? 10);
        setWPart1(s.wPart1 ?? 20);
        setWPart2(s.wPart2 ?? 80);
        setWarnDrop1m(s.warnDrop1m ?? -4.5);
        setWarnTrend3m(s.warnTrend3m ?? -4.0);
        setWarnLateRate(s.warnLateRate ?? 24);
        setAutoRemind(s.autoRemind ?? true);
      } catch {
        // ignore invalid storage
      }
    }
  }, []);

  const saveSettings = () => {
    localStorage.setItem(
      "hr_system_settings",
      JSON.stringify({ fromDay, toDay, wPart1, wPart2, warnDrop1m, warnTrend3m, warnLateRate, autoRemind })
    );
    setMsg("Đã lưu cấu hình Kỳ đánh giá & Ngưỡng cảnh báo!");
  };

  const backupCsv = async () => {
    const rows = await api.listRecords({ limit: 3000 });
    if (!rows.length) return;
    const keys = Object.keys(rows[0]);
    const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => `"${String(r[k] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "backup_hr_insight_all.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900">Thiết lập đánh giá & Huấn luyện AI</h1>
          <p className="text-sm text-slate-500 mt-0.5">Cấu hình hạn nộp phiếu hàng tháng, tỷ trọng điểm, ngưỡng cảnh báo và Retrain HITL 2x</p>
        </div>
        <button
          onClick={backupCsv}
          className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition"
        >
          <Download className="w-4 h-4" /> Sao lưu toàn bộ dữ liệu (CSV)
        </button>
      </div>

      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-lg text-sm">{msg}</div>}

      {/* Prominent Open / Close Evaluation Cycle Control */}
      <div className={`apple-card rounded-2xl p-5 border-2 transition-colors ${cycleOpen ? "border-emerald-200 bg-gradient-to-r from-emerald-50/60 via-white to-white" : "border-rose-200 bg-gradient-to-r from-rose-50/60 via-white to-white"}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${cycleOpen ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>
                {cycleOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                {cycleOpen ? "ĐANG MỞ ĐỢT ĐÁNH GIÁ" : "ĐÃ ĐÓNG / KHÓA ĐỢT ĐÁNH GIÁ"}
              </span>
              <span className="font-display text-sm font-bold text-slate-900">
                Kỳ Tháng {cycleMonth}/{cycleYear}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {cycleOpen
                ? "Cán bộ nhân viên hiện được phép vào tab Tự đánh giá nhanh (60 giây) để điền và nộp phiếu lên Quản lý."
                : "Hệ thống đang khóa quyền nộp phiếu tự đánh giá của nhân viên cho tới khi HR Admin bấm Mở đợt mới."}
            </p>
          </div>

          <button
            onClick={() => handleToggleCycle(!cycleOpen)}
            disabled={savingCycle}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm transition active:scale-[0.98] ${
              cycleOpen ? "bg-rose-600 hover:bg-rose-700" : "bg-emerald-600 hover:bg-emerald-700"
            }`}
          >
            {cycleOpen ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
            {savingCycle ? "Đang cập nhật..." : cycleOpen ? "Đóng & Khóa đợt đánh giá" : "Mở đợt đánh giá cho Nhân viên"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-200/70">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Tháng đánh giá</label>
            <select value={cycleMonth} onChange={(e) => setCycleMonth(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>Tháng {m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Năm</label>
            <input type="number" value={cycleYear} onChange={(e) => setCycleYear(Number(e.target.value))} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-500 mb-1">Thông báo kèm đợt đánh giá</label>
            <input value={cycleNote} onChange={(e) => setCycleNote(e.target.value)} className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm bg-white" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Evaluation Cycle */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-800 border-b pb-2.5">
            <Calendar className="w-4 h-4 text-blue-600" /> Hạn gửi phiếu cá nhân hàng tháng
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Từ ngày (tháng trước)</label>
              <input type="number" min={1} max={31} value={fromDay} onChange={(e) => setFromDay(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Đến ngày (tháng sau)</label>
              <input type="number" min={1} max={31} value={toDay} onChange={(e) => setToDay(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tỷ trọng Phần I – Tác phong (%)</label>
              <input type="number" min={0} max={100} value={wPart1} onChange={(e) => { const v = Number(e.target.value); setWPart1(v); setWPart2(100 - v); }} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Tỷ trọng Phần II – Chuyên môn (%)</label>
              <input type="number" min={0} max={100} value={wPart2} disabled className="w-full bg-slate-50 border rounded-lg px-3 py-2 text-sm text-slate-600" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={autoRemind} onChange={(e) => setAutoRemind(e.target.checked)} /> Tự động gửi nhắc hạn cho nhân viên chưa nộp phiếu
          </label>
        </div>

        {/* AI Warning Thresholds */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-800 border-b pb-2.5">
            <Cpu className="w-4 h-4 text-blue-600" /> Ngưỡng kích hoạt cảnh báo tự động
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Biến động giảm so với tháng trước (&le; điểm)</label>
              <input type="number" step="0.5" value={warnDrop1m} onChange={(e) => setWarnDrop1m(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Xu hướng tụt 3 tháng gần nhất (&le; điểm)</label>
              <input type="number" step="0.5" value={warnTrend3m} onChange={(e) => setWarnTrend3m(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Ngưỡng tỷ lệ trễ hạn rủi ro (&gt; %)</label>
              <input type="number" value={warnLateRate} onChange={(e) => setWarnLateRate(Number(e.target.value))} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </div>
          </div>
        </div>
      </div>

      <button onClick={saveSettings} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold shadow-sm">
        <Save className="w-4 h-4" /> Lưu cấu hình hệ thống
      </button>

      {/* Multi-Model Arena & On-Demand AI Retrain */}
      <div className="apple-card rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
          <div>
            <div className="flex items-center gap-2 font-display text-base font-bold text-slate-900">
              <Trophy className="w-4 h-4 text-amber-500" /> Đấu trường Mô hình AI & Huấn luyện lại theo Dữ liệu mới
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn bất kỳ mô hình hàng đầu thế giới nào (<strong>HR-Insight Hybrid, CatBoost, LightGBM, XGBoost, HistGB, Neural Net...</strong>) để kiểm chứng thông số hoặc bấm chạy <strong>TẤT CẢ cùng lúc</strong> (tự động áp dụng <strong>2x HITL</strong>).
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full border border-indigo-200/80">
            {modelCatalog.length} Models Sẵn sàng
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Chọn Kiểu Dữ liệu / Kịch bản Huấn luyện</label>
            <select
              value={retrainScope}
              onChange={(e) => setRetrainScope(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-white"
            >
              <optgroup label="🏢 Dữ liệu Doanh nghiệp (SQLite)">
                <option value="Tất cả">Toàn hệ thống (~2.189 hồ sơ · Cập nhật Model chính)</option>
                <option value="Công ty CPĐT Hacom Holdings">Công ty CPĐT Hacom Holdings (~748 hồ sơ)</option>
                <option value="Công ty CP Năng lượng Hacom">Công ty CP Năng lượng Hacom (~720 hồ sơ)</option>
                <option value="Công ty CP Đầu tư và Xây lắp Bình Sơn">Công ty CP Đầu tư & Xây lắp Bình Sơn (~721 hồ sơ)</option>
              </optgroup>
              <optgroup label="🧪 Kịch bản Stress-Test Dữ liệu Khó">
                <option value="__temporal__">⏳ Chia Trục Thời gian (Học T1–T9 → Thi T10–T12)</option>
                <option value="__small_300__">🔥 Dữ liệu Rất nhỏ – Startup (300 hồ sơ)</option>
                <option value="__noisy_15__">⚡ Dữ liệu Nhiễu cao (15% chấm cảm tính)</option>
                <option value="__imbalanced__">⚖️ Dữ liệu Mất cân bằng nặng (giảm 70% Loại C/D)</option>
              </optgroup>
              <optgroup label="🌍 Dữ liệu Thật Quốc tế (Kiểm chứng chéo)">
                <option value="__ibm_hr__">🌍 IBM HR Analytics (1.470 nhân sự thật · 2 lớp)</option>
              </optgroup>
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-500 mb-1.5">Chọn Mô hình AI muốn chạy</label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-white font-medium"
            >
              <option value="all">🏆 Chạy TẤT CẢ {modelCatalog.length} Model cùng lúc (So sánh)</option>
              {modelCatalog.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.key === "hr_insight_hybrid" ? "⭐ " : ""}
                  {m.name} — {m.vendor}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 flex flex-wrap gap-2">
            <button
              onClick={async () => {
                setRetraining(true);
                setRetrainingMode(selectedModel === "all" ? "all" : "single");
                try {
                  const res = await api.retrainModel(retrainScope, selectedModel);
                  setRetrainRes(res);
                } finally {
                  setRetraining(false);
                  setRetrainingMode(null);
                }
              }}
              disabled={retraining}
              className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <RefreshCw className={`w-4 h-4 ${retraining && retrainingMode === "single" ? "animate-spin" : ""}`} />
              {retraining && retrainingMode === "single" ? "Đang huấn luyện..." : "Chạy Model đã chọn"}
            </button>

            <button
              onClick={async () => {
                setSelectedModel("all");
                setRetraining(true);
                setRetrainingMode("all");
                try {
                  const res = await api.retrainModel(retrainScope, "all");
                  setRetrainRes(res);
                } finally {
                  setRetraining(false);
                  setRetrainingMode(null);
                }
              }}
              disabled={retraining}
              className="flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <Zap className={`w-4 h-4 ${retraining && retrainingMode === "all" ? "animate-pulse" : ""}`} />
              {retraining && retrainingMode === "all" ? `Đang chạy ${modelCatalog.length} Model...` : `Chạy TẤT CẢ (${modelCatalog.length})`}
            </button>
          </div>
        </div>

        {/* Custom CSV Upload for Arena */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/80 border border-dashed border-slate-300 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-600">
            <strong>📂 Tải file CSV tùy chọn từ máy tính:</strong> Hệ thống tự nhận diện cột nhãn (<code>xep_loai_ai</code>, <code>Attrition</code>, <code>target</code>, hoặc cột cuối) và chạy đối đầu cả 9 mô hình!
          </div>
          <label className="inline-flex items-center gap-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer shadow-sm transition">
            <Upload className="w-3.5 h-3.5 text-indigo-600" />
            {retraining ? "Đang xử lý..." : "Chọn file CSV & Chạy Đấu trường"}
            <input
              type="file"
              accept=".csv"
              disabled={retraining}
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setRetraining(true);
                setRetrainingMode("all");
                try {
                  const res = await api.arenaCustomCsv(file, selectedModel === "all" ? "all" : selectedModel);
                  setRetrainRes(res);
                } catch (err: any) {
                  setMsg(`Lỗi đọc file CSV: ${err?.message || "Không hợp lệ"}`);
                } finally {
                  setRetraining(false);
                  setRetrainingMode(null);
                  e.target.value = "";
                }
              }}
            />
          </label>
        </div>

        {retrainRes && (
          <div className="space-y-4 animate-fade-up">
            {/* Summary Strip */}
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 text-sm text-emerald-950 grid grid-cols-2 md:grid-cols-6 gap-3 tabular-nums">
              <div><span className="text-[11px] text-emerald-700 block font-medium">Phạm vi</span><strong className="text-xs sm:text-sm">{retrainRes.scope}</strong></div>
              <div><span className="text-[11px] text-emerald-700 block font-medium">Dẫn đầu (#1)</span><strong className={`text-xs sm:text-sm ${retrainRes.model_key === "hr_insight_hybrid" ? "text-red-600 font-extrabold" : "text-indigo-800"}`}>{retrainRes.model_name}</strong></div>
              <div><span className="text-[11px] text-emerald-700 block font-medium">Hồ sơ / HITL 2x</span><strong>{retrainRes.total_records} / {retrainRes.hitl_weighted_records ?? 0}</strong></div>
              <div><span className="text-[11px] text-emerald-700 block font-medium">Top Accuracy</span><strong>{(retrainRes.accuracy * 100).toFixed(2)}%</strong></div>
              <div><span className="text-[11px] text-emerald-700 block font-medium">Top Macro F1</span><strong>{(retrainRes.macro_f1 * 100).toFixed(2)}%</strong></div>
              <div><span className="text-[11px] text-emerald-700 block font-medium">Tổng thời gian</span><strong>{retrainRes.elapsed_s}s</strong></div>
            </div>

            {/* Live Leaderboard Table */}
            {retrainRes.leaderboard?.length > 0 && (
              <div className="border border-slate-200/80 rounded-2xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/90 border-b border-slate-200/80 flex items-center justify-between">
                  <span className="font-display text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Bảng xếp hạng trực tiếp ({retrainRes.leaderboard.length} mô hình · sắp theo Macro F1 & Accuracy)
                  </span>
                  <span className="text-[11px] text-slate-500">Cùng 1 tập Train/Test (80/20) · Công bằng 100%</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left tabular-nums">
                    <thead className="bg-white text-[11px] text-slate-500 uppercase border-b border-slate-200/80">
                      <tr>
                        <th className="px-4 py-2.5">Hạng</th>
                        <th className="px-4 py-2.5">Mô hình AI</th>
                        <th className="px-4 py-2.5 text-right">Accuracy</th>
                        <th className="px-4 py-2.5 text-right">Macro F1</th>
                        <th className="px-4 py-2.5 text-right">Precision</th>
                        <th className="px-4 py-2.5 text-right">Recall</th>
                        <th className="px-4 py-2.5 text-right">ROC-AUC</th>
                        <th className="px-4 py-2.5 text-right">Train (s)</th>
                        <th className="px-4 py-2.5 text-right">Infer (ms)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {retrainRes.leaderboard.map((row: any) => {
                        const isOurs = row.key === "hr_insight_hybrid";
                        const medal = row.rank === 1 ? "🥇" : row.rank === 2 ? "🥈" : row.rank === 3 ? "🥉" : `#${row.rank}`;
                        return (
                          <tr key={row.key} className={isOurs ? "bg-red-50/60 font-semibold" : "hover:bg-slate-50/80"}>
                            <td className="px-4 py-2.5 font-bold text-slate-800">{medal}</td>
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <span className={isOurs ? "text-red-600 font-extrabold" : "text-slate-900 font-medium"}>{row.name}</span>
                              </div>
                              <div className="text-[11px] text-slate-400 font-normal">{row.vendor}</div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-bold text-slate-900">{(row.accuracy * 100).toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-right font-bold text-indigo-700">{(row.macro_f1 * 100).toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-right text-slate-700">{(row.macro_precision * 100).toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-right text-slate-700">{(row.macro_recall * 100).toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">{(row.roc_auc_ovr * 100).toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">{row.train_s}s</td>
                            <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-600">{row.infer_ms}ms</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
