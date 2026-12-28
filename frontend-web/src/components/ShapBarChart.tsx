"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Sparkles } from "lucide-react";

export interface ShapFactor {
  feature: string;
  label: string;
  shap_value: number;
  direction: string;
}

const GRADE_STYLE: Record<string, string> = {
  A: "bg-emerald-50 text-emerald-700 border-emerald-200",
  B: "bg-blue-50 text-blue-700 border-blue-200",
  C: "bg-amber-50 text-amber-700 border-amber-200",
  D: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function ShapBarChart({ factors, grade }: { factors: ShapFactor[]; grade: string }) {
  if (!factors || factors.length === 0) return null;
  const data = [...factors].slice(0, 6);
  const isRiskGrade = grade === "C" || grade === "D";

  const getBarColor = (val: number) => {
    // Với nhóm rủi ro (C/D), giá trị SHAP dương nghĩa là yếu tố đang ĐẨY hồ sơ vào nhóm rủi ro -> màu đỏ san hô
    if (isRiskGrade) {
      return val >= 0 ? "#e11d48" : "#10b981";
    }
    return val >= 0 ? "#10b981" : "#e11d48";
  };

  return (
    <div className="apple-card rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
              Giải thích AI (SHAP 3 nhánh)
              <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${GRADE_STYLE[grade] || "bg-slate-100 text-slate-700"}`}>
                Loại {grade}
              </span>
            </h4>
            <p className="text-[11px] text-slate-500">Top yếu tố ảnh hưởng trực tiếp nhất tới quyết định xếp loại</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600" />
            {isRiskGrade ? `Đẩy vào Loại ${grade}` : "Kéo giảm hạng"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            {isRiskGrade ? "Giúp cải thiện hạng" : `Đẩy lên Loại ${grade}`}
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, left: 12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
            <YAxis
              dataKey="label"
              type="category"
              width={215}
              tick={{ fontSize: 11.5, fill: "#334155", fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(99, 102, 241, 0.05)" }}
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid rgba(15, 23, 42, 0.08)",
                boxShadow: "0 10px 25px -5px rgba(15, 23, 42, 0.12)",
                fontSize: "12px",
              }}
              formatter={(val: any) => [`${Number(val) >= 0 ? "+" : ""}${Number(val).toFixed(3)}`, "Mức tác động SHAP"]}
            />
            <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1.5} />
            <Bar dataKey="shap_value" radius={[6, 6, 6, 6]} barSize={20}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={getBarColor(entry.shap_value)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
