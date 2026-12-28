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
    // Yếu tố kéo tăng hạng: #10B981 (emerald-500), yếu tố kéo giảm hạng: #F43F5E (rose-500)
    if (isRiskGrade) {
      return val >= 0 ? "#F43F5E" : "#10B981";
    }
    return val >= 0 ? "#10B981" : "#F43F5E";
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
              Phân tích yếu tố ảnh hưởng (TreeSHAP)
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${GRADE_STYLE[grade] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                Loại {grade}
              </span>
            </h4>
            <p className="text-xs text-slate-500">Mức đóng góp của từng tiêu chí tới kết quả xếp loại kỳ này</p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
            {isRiskGrade ? `Kéo về Loại ${grade}` : "Kéo giảm hạng"}
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
            {isRiskGrade ? "Hỗ trợ giữ hạng" : `Hỗ trợ đạt Loại ${grade}`}
          </span>
        </div>
      </div>

      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, left: 12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
            <XAxis type="number" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
            <YAxis
              dataKey="label"
              type="category"
              width={215}
              tick={{ fontSize: 11.5, fill: "#334155", fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#F8FAFC" }}
              contentStyle={{
                backgroundColor: "#FFFFFF",
                borderRadius: "8px",
                border: "1px solid #E2E8F0",
                boxShadow: "0 2px 6px rgba(15, 23, 42, 0.06)",
                fontSize: "12px",
              }}
              formatter={(val: any) => [`${Number(val) >= 0 ? "+" : ""}${Number(val).toFixed(3)} điểm tác động`, "SHAP"]}
            />
            <ReferenceLine x={0} stroke="#CBD5E1" strokeWidth={1} />
            <Bar dataKey="shap_value" radius={[4, 4, 4, 4]} barSize={18}>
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
