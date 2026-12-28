"""
HR-Insight Copilot: Trợ lý AI hỏi đáp về hồ sơ nhân sự (theo gợi ý cuối video).

- Chế độ mặc định (Offline Analytics): Tổng hợp trực tiếp từ chuỗi 12 tháng & SHAP,
  không cần API key, đảm bảo chạy ổn định khi bảo vệ trước Hội đồng.
- Chế độ nâng cao (Optional LLM API): Hỗ trợ truyền Gemini API Key để diễn đạt tự nhiên hơn.
"""

from __future__ import annotations

import json
from typing import Any
import httpx


def _offline_summary(question: str, records: list[dict[str, Any]]) -> str:
    if not records:
        return "Chưa có dữ liệu lịch sử của nhân sự này để phân tích."

    records_sorted = sorted(records, key=lambda x: (x.get("nam", 2026), x.get("thang", 1)))
    latest = records_sorted[-1]
    name = latest.get("ho_ten", "Nhân sự")
    ma_nv = latest.get("ma_nv", "")
    dept = f"{latest.get('phong_ban', '')} – {latest.get('don_vi', '')}"

    avg_cbql = sum(r.get("diem_cbql", 0) for r in records_sorted) / len(records_sorted)
    avg_kpi = sum(r.get("ty_le_hoan_thanh_kpi", 0) for r in records_sorted) / len(records_sorted)
    avg_late = sum(r.get("ty_le_tre_han", 0) for r in records_sorted) / len(records_sorted)
    warn_months = [f"T{r['thang']}" for r in records_sorted if r.get("canh_bao_phong_do")]

    best_m = max(records_sorted, key=lambda x: x.get("diem_cbql", 0))
    worst_m = min(records_sorted, key=lambda x: x.get("diem_cbql", 0))
    grade_seq = " → ".join(f"T{r['thang']}:{r.get('xep_loai_ai', '?')}" for r in records_sorted[-6:])

    q = question.lower()
    if any(k in q for k in ["cảnh báo", "tụt", "rủi ro", "giảm", "yếu", "trừ"]):
        reasons = []
        if latest.get("ty_le_tre_han", 0) > 18:
            reasons.append(f"tỷ lệ trễ hạn cao ({latest['ty_le_tre_han']:.1f}%)")
        if latest.get("so_ngay_di_muon", 0) >= 3:
            reasons.append(f"đi muộn {latest['so_ngay_di_muon']} ngày")
        if latest.get("do_lech_tu_cham_cbql", 0) > 8:
            reasons.append(f"tự chấm cao hơn CBQL {latest['do_lech_tu_cham_cbql']:.1f} điểm")
        if latest.get("diem_360_dong_nghiep", 100) < 72:
            reasons.append(f"điểm 360° đồng nghiệp thấp ({latest['diem_360_dong_nghiep']:.1f})")
        if latest.get("xu_huong_3_thang", 0) < -3:
            reasons.append(f"đà 3 tháng gần đây giảm {abs(latest['xu_huong_3_thang']):.1f} điểm")
        reason_str = "; ".join(reasons) if reasons else "chưa ghi nhận điểm trừ nghiêm trọng ở kỳ gần nhất"
        return (
            f"**Phân tích rủi ro – {name} ({ma_nv}):**\n"
            f"- Kỳ gần nhất (T{latest['thang']}/{latest['nam']}): AI xếp loại **{latest.get('xep_loai_ai')}** "
            f"(Truyền thống: {latest.get('xep_loai_truyen_thong')}), "
            f"Cảnh báo phong độ: **{'CÓ' if latest.get('canh_bao_phong_do') else 'KHÔNG'}**.\n"
            f"- Nguyên nhân chính: {reason_str}.\n"
            f"- Các tháng từng có cảnh báo trong năm: {', '.join(warn_months) if warn_months else 'Không có'}."
        )

    if any(k in q for k in ["đào tạo", "cải thiện", "gợi ý", "lộ trình"]):
        tips = []
        if avg_late > 15:
            tips.append("Khóa học Quản lý thời gian & Lập kế hoạch sprint (do tỷ lệ trễ hạn TB là " + f"{avg_late:.1f}%)")
        if latest.get("diem_360_dong_nghiep", 100) < 75:
            tips.append("Đào tạo kỹ năng giao tiếp & phối hợp nhóm 360°")
        if latest.get("gio_dao_tao", 0) < 6:
            tips.append("Bổ sung tối thiểu 8 giờ đào tạo chuyên môn/quý")
        if not tips:
            tips.append("Duy trì phong độ hiện tại và tham gia mentoring cho nhân sự mới")
        return f"**Gợi ý phát triển cho {name} ({ma_nv}):**\n- " + "\n- ".join(tips)

    return (
        f"**Tổng hợp hồ sơ 12 tháng – {name} ({ma_nv} | {dept}):**\n"
        f"- **Kỳ gần nhất (T{latest['thang']}/{latest['nam']}):** KPI `{latest.get('ty_le_hoan_thanh_kpi', 0):.1f}%`, "
        f"Trễ hạn `{latest.get('ty_le_tre_han', 0):.1f}%`, Điểm CBQL `{latest.get('diem_cbql', 0):.1f}`, "
        f"AI xếp loại **{latest.get('xep_loai_ai')}**.\n"
        f"- **Trung bình cả năm ({len(records_sorted)} tháng):** Điểm CBQL `{avg_cbql:.1f}`, KPI `{avg_kpi:.1f}%`, Trễ hạn `{avg_late:.1f}%`.\n"
        f"- **Đỉnh / Đáy phong độ:** Cao nhất T{best_m['thang']} (`{best_m['diem_cbql']:.1f}`), thấp nhất T{worst_m['thang']} (`{worst_m['diem_cbql']:.1f}`).\n"
        f"- **Chuỗi xếp loại 6 tháng gần nhất:** `{grade_seq}`."
    )


def answer_hr_question(
    question: str,
    records: list[dict[str, Any]],
    api_key: str | None = None,
) -> dict[str, Any]:
    offline_ans = _offline_summary(question, records)
    if not api_key or not api_key.strip():
        return {"answer": offline_ans, "mode": "offline_analytics"}

    try:
        compact_ctx = [
            {
                "nam": r.get("nam", 2026),
                "thang": r.get("thang"),
                "kpi": r.get("ty_le_hoan_thanh_kpi"),
                "tre_han": r.get("ty_le_tre_han"),
                "diem_cbql": r.get("diem_cbql"),
                "diem_360": r.get("diem_360_dong_nghiep"),
                "xep_loai_ai": r.get("xep_loai_ai"),
                "canh_bao": r.get("canh_bao_phong_do"),
            }
            for r in sorted(records, key=lambda x: (x.get("nam", 2026), x.get("thang", 1)))
        ]
        prompt = (
            "Bạn là trợ lý HR-Insight AI. Dựa trên dữ liệu đánh giá nhân sự theo kỳ sau đây, "
            "hãy trả lời ngắn gọn, chính xác bằng tiếng Việt (chỉ dùng số liệu có trong dữ liệu):\n"
            f"Dữ liệu: {json.dumps(compact_ctx, ensure_ascii=False)}\n"
            f"Câu hỏi của lãnh đạo: {question}"
        )
        url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
        resp = httpx.post(
            url,
            headers={"x-goog-api-key": api_key.strip(), "Content-Type": "application/json"},
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=httpx.Timeout(7.0, connect=3.0),
        )
        resp.raise_for_status()
        data = resp.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return {"answer": text, "mode": "gemini_api"}
    except Exception:
        return {"answer": offline_ans, "mode": "offline_fallback"}
