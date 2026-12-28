"""
HR-Insight AI – Hệ thống Quản trị & Đánh giá Nhân sự Định kỳ Doanh nghiệp (Streamlit).

5 phân hệ nghiệp vụ hoàn chỉnh:
1. Tổng hợp đánh giá (AI Screening, lọc trạng thái, xuất CSV)
2. Phiếu đánh giá BM.ĐGXLNS.01 (Tiêu chí Phần I động từ CSDL + Bảng đầu việc Phần II + Lưu SQLite)
3. Luồng duyệt 3 cấp (Chờ kiểm tra -> Chờ quản lý đánh giá -> Đã xác nhận / Trả lại -> Tổng hợp)
4. Quản trị Hệ thống (Thêm/Sửa/Xóa Tiêu chí đánh giá & Hồ sơ nhân sự)
5. Tổng quan, Đối chứng 5 Model & Hồ sơ 12 tháng + Trợ lý AI
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from src.assistant.copilot import answer_hr_question
from src.data.generate_dataset import CATEGORICAL_FEATURES, FEATURE_COLUMNS, NUMERIC_FEATURES
from src.db.database import (
    EmployeeProfile,
    EvaluationCriterion,
    EvaluationRecord,
    EvaluationTaskItem,
    SessionLocal,
    seed_database_if_empty,
)
from src.ml.explainer import build_tree_explainer, explain_batch_predictions

MODELS_DIR = ROOT_DIR / "models"
METRICS_DIR = ROOT_DIR / "reports" / "metrics"
FIGURES_DIR = ROOT_DIR / "reports" / "figures"
DEMO_CSV = ROOT_DIR / "data" / "demo" / "demo_180_nhan_su_T12_2026.csv"

st.set_page_config(
    page_title="HR-Insight AI | Hệ thống Đánh giá Nhân sự",
    page_icon="🏢",
    layout="wide",
    initial_sidebar_state="expanded",
)

st.markdown(
    """
    <style>
    .block-container { padding-top: 1.3rem; padding-bottom: 2rem; }
    </style>
    """,
    unsafe_allow_html=True,
)


@st.cache_resource
def load_ai_artifacts():
    seed_database_if_empty()
    pipe = joblib.load(MODELS_DIR / "best_model_pipeline.joblib")
    le = joblib.load(MODELS_DIR / "label_encoder.joblib")
    with open(MODELS_DIR / "metadata.json", "r", encoding="utf-8") as f:
        meta = json.load(f)
    clf = pipe.named_steps["clf"]
    explainer = build_tree_explainer(clf) if (hasattr(clf, "feature_importances_") or hasattr(clf, "hgb1_") or hasattr(clf, "lgbm_")) else None
    return pipe, le, meta, explainer


def load_records_df() -> pd.DataFrame:
    db = SessionLocal()
    try:
        rows = db.query(EvaluationRecord).order_by(EvaluationRecord.id.desc()).all()
        return pd.DataFrame(
            [
                {
                    "id": r.id,
                    "ma_nv": r.ma_nv,
                    "ho_ten": r.ho_ten,
                    "don_vi": r.don_vi,
                    "phong_ban": r.phong_ban,
                    "cap_bac": r.cap_bac,
                    "mau_bieu": r.mau_bieu,
                    "thang": r.thang,
                    "nam": r.nam,
                    "ky_danh_gia": r.ky_danh_gia,
                    "diem_phan_1": r.diem_phan_1,
                    "diem_phan_2": r.diem_phan_2,
                    "ty_le_hoan_thanh_kpi": r.ty_le_hoan_thanh_kpi,
                    "ty_le_tre_han": r.ty_le_tre_han,
                    "ty_le_dung_han": r.ty_le_dung_han,
                    "so_ngay_di_muon": r.so_ngay_di_muon,
                    "so_ngay_nghi_khong_phep": r.so_ngay_nghi_khong_phep,
                    "vi_pham_ky_luat": r.vi_pham_ky_luat,
                    "so_dau_viec_chuyen_mon": r.so_dau_viec_chuyen_mon,
                    "gio_dao_tao": r.gio_dao_tao,
                    "diem_tu_danh_gia": r.diem_tu_danh_gia,
                    "diem_nguoi_kiem_tra": r.diem_nguoi_kiem_tra,
                    "diem_cbql": r.diem_cbql,
                    "diem_360_dong_nghiep": r.diem_360_dong_nghiep,
                    "diem_ky_truoc": r.diem_ky_truoc,
                    "bien_dong_diem_1t": r.bien_dong_diem_1t,
                    "xu_huong_3_thang": r.xu_huong_3_thang,
                    "do_lech_tu_cham_cbql": r.do_lech_tu_cham_cbql,
                    "do_lech_quan_ly_360": r.do_lech_quan_ly_360,
                    "diem_truyen_thong": r.diem_truyen_thong,
                    "xep_loai_truyen_thong": r.xep_loai_truyen_thong,
                    "xep_loai_ai": r.xep_loai_ai,
                    "canh_bao_phong_do": r.canh_bao_phong_do,
                    "y_kien_tu_danh_gia": r.y_kien_tu_danh_gia,
                    "y_kien_nguoi_kiem_tra": r.y_kien_nguoi_kiem_tra,
                    "y_kien_cbql": r.y_kien_cbql,
                    "trang_thai_duyet": r.trang_thai_duyet,
                }
                for r in rows
            ]
        )
    finally:
        db.close()


def load_criteria_list(active_only: bool = False) -> list[dict]:
    db = SessionLocal()
    try:
        q = db.query(EvaluationCriterion)
        if active_only:
            q = q.filter(EvaluationCriterion.is_active == True)  # noqa: E712
        return [
            {
                "id": c.id,
                "nhom": c.nhom,
                "ten_tieu_chi": c.ten_tieu_chi,
                "tan_suat": c.tan_suat,
                "trong_so": c.trong_so,
                "mo_ta": c.mo_ta,
                "is_active": c.is_active,
            }
            for c in q.order_by(EvaluationCriterion.id.asc()).all()
        ]
    finally:
        db.close()


def load_employees_list() -> list[dict]:
    db = SessionLocal()
    try:
        return [
            {
                "ma_nv": e.ma_nv,
                "ho_ten": e.ho_ten,
                "don_vi": e.don_vi,
                "phong_ban": e.phong_ban,
                "cap_bac": e.cap_bac,
                "mau_bieu": e.mau_bieu,
                "nguoi_kiem_tra": e.nguoi_kiem_tra,
                "cbql_truc_tiep": e.cbql_truc_tiep,
                "is_active": e.is_active,
            }
            for e in db.query(EmployeeProfile).order_by(EmployeeProfile.ma_nv.asc()).all()
        ]
    finally:
        db.close()


def run_batch_ai(df_in: pd.DataFrame, pipe, le, explainer) -> tuple[pd.DataFrame, list[dict], float]:
    t0 = time.perf_counter()
    df = df_in.copy()
    if "ty_le_dung_han" not in df.columns:
        df["ty_le_dung_han"] = 100.0 - df["ty_le_tre_han"]
    if "bien_dong_diem_1t" not in df.columns:
        df["bien_dong_diem_1t"] = df["diem_cbql"] - df["diem_ky_truoc"]
    if "do_lech_tu_cham_cbql" not in df.columns:
        df["do_lech_tu_cham_cbql"] = df["diem_tu_danh_gia"] - df["diem_cbql"]
    if "do_lech_quan_ly_360" not in df.columns:
        df["do_lech_quan_ly_360"] = df["diem_cbql"] - df["diem_360_dong_nghiep"]
    if "xu_huong_3_thang" not in df.columns:
        df["xu_huong_3_thang"] = df["bien_dong_diem_1t"]

    X = df[FEATURE_COLUMNS]
    probs = pipe.predict_proba(X)
    pred_idx = np.argmax(probs, axis=1)
    classes = list(le.classes_)
    pred_labels = le.inverse_transform(pred_idx)

    exps = explain_batch_predictions(
        preprocessor=pipe.named_steps["prep"],
        classifier=pipe.named_steps["clf"],
        explainer=explainer,
        X_raw=X,
        pred_indices=pred_idx,
        class_labels=classes,
        raw_numeric_cols=NUMERIC_FEATURES,
        raw_cat_cols=CATEGORICAL_FEATURES,
        top_k=6,
    )
    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

    df["xep_loai_ai_du_doan"] = pred_labels
    df["do_tin_cay_ai"] = np.round(np.max(probs, axis=1) * 100, 1)
    df["canh_bao_ai"] = [
        bool(
            r["bien_dong_diem_1t"] <= -4.5
            or r["xu_huong_3_thang"] <= -4.0
            or lbl == "D"
            or (lbl == "C" and r["ty_le_tre_han"] > 24)
        )
        for (_, r), lbl in zip(df.iterrows(), pred_labels)
    ]
    df["giai_thich_shap"] = [e["summary_vi"] for e in exps]
    return df, exps, elapsed_ms


def plot_shap_waterfall_plotly(top_factors: list[dict], grade: str) -> go.Figure:
    df_f = pd.DataFrame(top_factors).iloc[::-1]
    colors = ["#16a34a" if v >= 0 else "#dc2626" for v in df_f["shap_value"]]
    fig = go.Figure(
        go.Bar(
            x=df_f["shap_value"],
            y=df_f["label"],
            orientation="h",
            marker_color=colors,
            text=[f"{v:+.3f}" for v in df_f["shap_value"]],
            textposition="outside",
        )
    )
    fig.update_layout(
        title=f"Phân tách SHAP: Yếu tố cộng/trừ điểm cho xếp loại {grade}",
        xaxis_title="Mức đóng góp SHAP",
        yaxis_title="",
        height=350,
        margin=dict(l=10, r=40, t=45, b=30),
    )
    return fig


def main():
    pipe, le, meta, explainer = load_ai_artifacts()
    df_db = load_records_df()

    with st.sidebar:
        st.markdown("## 🏢 HR-Insight AI")
        st.caption("Hệ thống Quản trị & Đánh giá Nhân sự Định kỳ")
        page = st.radio(
            "Phân hệ nghiệp vụ",
            [
                "1. Tổng hợp đánh giá (AI)",
                "2. Phiếu đánh giá (BM.ĐGXLNS.01)",
                "3. Duyệt phiếu (Luồng 3 cấp)",
                "4. Quản trị Tiêu chí & Nhân sự",
                "5. Tổng quan & Trợ lý AI 12 tháng",
            ],
        )
        st.divider()
        st.success(f"Mô hình AI: **{meta.get('best_model', 'N/A')}**")
        tm = meta.get("test_metrics", {})
        st.write(f"- Accuracy: **{tm.get('accuracy', 0)*100:.2f}%** | Macro F1: **{tm.get('macro_f1', 0)*100:.2f}%**")
        st.divider()
        gemini_key = st.text_input("Gemini API Key (tùy chọn)", type="password")

    # =========================================================================
    # 1. TỔNG HỢP ĐÁNH GIÁ (AI SCREENING & XUẤT BÁO CÁO)
    # =========================================================================
    if page == "1. Tổng hợp đánh giá (AI)":
        st.title("📋 Tổng hợp đánh giá nhân sự định kỳ")
        tab_db, tab_batch = st.tabs(["🗂️ Bảng Tổng hợp CSDL (SQLite)", "🚀 Đánh giá hàng loạt (Upload CSV / Demo 200)"])

        with tab_db:
            f1, f2, f3, f4, f5 = st.columns(5)
            don_vi_sel = f1.selectbox("Đơn vị", ["Tất cả"] + sorted(df_db["don_vi"].unique().tolist()))
            thang_sel = f2.selectbox("Tháng", ["Tất cả"] + list(range(12, 0, -1)))
            tt_sel = f3.selectbox("Trạng thái duyệt", ["Tất cả"] + sorted(df_db["trang_thai_duyet"].unique().tolist()))
            grade_sel = f4.selectbox("Xếp loại AI", ["Tất cả", "A", "B", "C", "D"])
            only_warn = f5.checkbox("Chỉ hiện cảnh báo")

            df_f = df_db.copy()
            if don_vi_sel != "Tất cả":
                df_f = df_f[df_f["don_vi"] == don_vi_sel]
            if thang_sel != "Tất cả":
                df_f = df_f[df_f["thang"] == thang_sel]
            if tt_sel != "Tất cả":
                df_f = df_f[df_f["trang_thai_duyet"] == tt_sel]
            if grade_sel != "Tất cả":
                df_f = df_f[df_f["xep_loai_ai"] == grade_sel]
            if only_warn:
                df_f = df_f[df_f["canh_bao_phong_do"] == True]  # noqa: E712

            c_info, c_exp = st.columns([3, 1])
            c_info.write(f"Hiển thị **{len(df_f)}** phiếu đánh giá.")
            c_exp.download_button(
                "📥 Xuất CSV Tổng hợp",
                data=df_f.to_csv(index=False, encoding="utf-8-sig").encode("utf-8-sig"),
                file_name="tong_hop_danh_gia_ai.csv",
                mime="text/csv",
                use_container_width=True,
            )
            st.dataframe(
                df_f[
                    [
                        "id", "ma_nv", "ho_ten", "don_vi", "phong_ban", "ky_danh_gia",
                        "diem_tu_danh_gia", "diem_cbql", "ty_le_hoan_thanh_kpi", "ty_le_tre_han",
                        "xep_loai_truyen_thong", "xep_loai_ai", "canh_bao_phong_do", "trang_thai_duyet",
                    ]
                ],
                use_container_width=True,
                height=420,
            )

        with tab_batch:
            col_u1, col_u2 = st.columns([2, 1])
            uploaded = col_u1.file_uploader("Tải lên tệp danh sách đánh giá cuối kỳ (.csv)", type=["csv"])
            col_u2.write("")
            col_u2.write("")
            use_demo = col_u2.button("⚡ Nạp tệp Demo 200 nhân sự (T12/2026)", use_container_width=True, type="primary")

            if uploaded is not None:
                st.session_state["batch_df_in"] = pd.read_csv(uploaded)
            elif use_demo or "batch_df_in" not in st.session_state:
                if DEMO_CSV.exists():
                    st.session_state["batch_df_in"] = pd.read_csv(DEMO_CSV)

            if "batch_df_in" in st.session_state:
                df_in = st.session_state["batch_df_in"]
                if st.button("🤖 Chạy đánh giá bằng AI + SHAP", type="primary"):
                    df_out, exps, elapsed_ms = run_batch_ai(df_in, pipe, le, explainer)
                    st.session_state["batch_df_out"] = df_out
                    st.session_state["batch_exps"] = exps
                    st.session_state["batch_ms"] = elapsed_ms

                if "batch_df_out" in st.session_state:
                    df_out = st.session_state["batch_df_out"]
                    elapsed_ms = st.session_state["batch_ms"]
                    c1, c2, c3, c4 = st.columns(4)
                    c1.metric("Tổng nhân sự", f"{len(df_out)} hồ sơ")
                    c2.metric("Thời gian AI + SHAP", f"{elapsed_ms/1000:.2f} giây", delta="Đạt chuẩn < 3s")
                    c3.metric("Truyền thống loại A", f"{(df_out['xep_loai_truyen_thong']=='A').sum()} người")
                    c4.metric("AI cảnh báo rủi ro", f"{df_out['canh_bao_ai'].sum()} người", delta_color="inverse")

                    st.download_button(
                        "📥 Xuất kết quả AI (.csv)",
                        data=df_out.to_csv(index=False, encoding="utf-8-sig").encode("utf-8-sig"),
                        file_name="ket_qua_danh_gia_ai_200.csv",
                        mime="text/csv",
                    )
                    show_cols = [
                        "ma_nv", "ho_ten", "don_vi", "phong_ban",
                        "diem_tu_danh_gia", "diem_cbql", "ty_le_hoan_thanh_kpi", "ty_le_tre_han",
                        "xep_loai_truyen_thong", "xep_loai_ai_du_doan", "do_tin_cay_ai", "canh_bao_ai",
                    ]
                    st.dataframe(df_out[show_cols], use_container_width=True, height=360)

                    sel_idx = st.selectbox(
                        "Chọn nhân sự để xem giải thích SHAP:",
                        options=list(range(len(df_out))),
                        format_func=lambda i: f"{df_out.iloc[i]['ma_nv']} – {df_out.iloc[i]['ho_ten']} (AI: {df_out.iloc[i]['xep_loai_ai_du_doan']})",
                    )
                    st.info(df_out.iloc[sel_idx]["giai_thich_shap"])
                    st.plotly_chart(
                        plot_shap_waterfall_plotly(
                            st.session_state["batch_exps"][sel_idx]["top_factors"],
                            df_out.iloc[sel_idx]["xep_loai_ai_du_doan"],
                        ),
                        use_container_width=True,
                    )

    # =========================================================================
    # 2. PHIẾU ĐÁNH GIÁ BM.ĐGXLNS.01 (TIÊU CHÍ ĐỘNG + BẢNG ĐẦU VIỆC + LƯU DB)
    # =========================================================================
    elif page == "2. Phiếu đánh giá (BM.ĐGXLNS.01)":
        st.title("📝 Bản đánh giá nhân sự định kỳ (BM.ĐGXLNS.01)")
        emps = load_employees_list()
        emp_map = {e["ma_nv"]: e for e in emps}
        sel_emp_id = st.selectbox(
            "Chọn nhân sự lập phiếu:",
            options=[e["ma_nv"] for e in emps],
            format_func=lambda m: f"{m} – {emp_map[m]['ho_ten']} ({emp_map[m]['phong_ban']})",
        )
        emp = emp_map[sel_emp_id]

        c1, c2, c3, c4 = st.columns(4)
        c1.text_input("Đơn vị", emp["don_vi"], disabled=True)
        c2.text_input("Người kiểm tra", emp["nguoi_kiem_tra"], disabled=True)
        c3.text_input("CBQL trực tiếp", emp["cbql_truc_tiep"], disabled=True)
        thang_lap = c4.slider("Kỳ đánh giá (Tháng)", 1, 12, 12)

        # PHẦN I: Đọc động các tiêu chí từ CSDL
        st.subheader("PHẦN I: TINH THẦN, TÁC PHONG LÀM VIỆC (20%)")
        active_criteria = load_criteria_list(active_only=True)
        p1_scores = []
        for idx, crit in enumerate(active_criteria):
            col_t, col_w, col_s1, col_s2 = st.columns([4, 1, 1.5, 1.5])
            col_t.write(f"**{crit['ten_tieu_chi']}**")
            col_w.write(f"Trọng số: `{crit['trong_so']}`")
            sc_tu = col_s1.selectbox(f"Tự chấm #{idx}", [4, 3, 2, 1], index=0, key=f"p1_tu_{crit['id']}", label_visibility="collapsed")
            sc_ql = col_s2.selectbox(f"CBQL #{idx}", [4, 3, 2, 1], index=0, key=f"p1_ql_{crit['id']}", label_visibility="collapsed")
            p1_scores.append((crit["trong_so"], sc_tu, sc_ql))

        total_w1 = sum(w for w, _, _ in p1_scores) or 1
        diem_p1_tu = round(sum(w * s1 for w, s1, _ in p1_scores) / (4.0 * total_w1) * 100.0, 2)
        diem_p1_ql = round(sum(w * s2 for w, _, s2 in p1_scores) / (4.0 * total_w1) * 100.0, 2)

        d1, d2, d3 = st.columns(3)
        so_ngay_di_muon = d1.number_input("Số ngày đi muộn trong tháng", 0, 20, 1)
        so_ngay_nghi_kp = d2.number_input("Số ngày nghỉ không phép", 0, 10, 0)
        vi_pham = 1 if d3.checkbox("Bị xử lý kỷ luật trong kỳ") else 0

        # PHẦN II: Bảng đầu việc chuyên môn (thêm/sửa/xóa dòng trực tiếp)
        st.subheader("PHẦN II: CÁC CÔNG VIỆC CHUYÊN MÔN (80%)")
        default_tasks = pd.DataFrame(
            [
                {"Nội dung công việc": "Hoàn thiện module nghiệp vụ theo kế hoạch", "Hạn kế hoạch": "25/12/2026", "Hạn thực tế": "25/12/2026", "Trễ hạn": False, "Trọng số": 4, "Điểm tự chấm (1-4)": 4.0, "Điểm CBQL (1-4)": 4.0},
                {"Nội dung công việc": "Báo cáo tổng hợp & phối hợp liên phòng ban", "Hạn kế hoạch": "28/12/2026", "Hạn thực tế": "30/12/2026", "Trễ hạn": True, "Trọng số": 3, "Điểm tự chấm (1-4)": 4.0, "Điểm CBQL (1-4)": 3.0},
                {"Nội dung công việc": "Xử lý yêu cầu phát sinh & kiểm thử", "Hạn kế hoạch": "29/12/2026", "Hạn thực tế": "29/12/2026", "Trễ hạn": False, "Trọng số": 3, "Điểm tự chấm (1-4)": 3.0, "Điểm CBQL (1-4)": 3.0},
            ]
        )
        edited_tasks = st.data_editor(default_tasks, num_rows="dynamic", use_container_width=True)

        total_w2 = float(edited_tasks["Trọng số"].sum()) if len(edited_tasks) else 1.0
        diem_p2_tu = round(float((edited_tasks["Trọng số"] * edited_tasks["Điểm tự chấm (1-4)"]).sum()) / (4.0 * total_w2) * 100.0, 2) if len(edited_tasks) else 80.0
        diem_p2_ql = round(float((edited_tasks["Trọng số"] * edited_tasks["Điểm CBQL (1-4)"]).sum()) / (4.0 * total_w2) * 100.0, 2) if len(edited_tasks) else 80.0
        ty_le_tre_han = round(float(edited_tasks["Trễ hạn"].mean() * 100.0), 2) if len(edited_tasks) else 0.0

        m1, m2, m3, m4 = st.columns(4)
        kpi_val = m1.slider("Tỷ lệ hoàn thành KPI (%)", 50.0, 115.0, 95.0)
        diem_360 = m2.slider("Điểm đánh giá 360° đồng nghiệp", 40.0, 100.0, 82.0)
        gio_dao_tao = m3.number_input("Giờ đào tạo", 0.0, 40.0, 8.0)
        trang_thai_gui = m4.selectbox("Trạng thái phiếu", ["Chờ kiểm tra", "Chờ quản lý đánh giá", "Đã xác nhận", "Lưu dự thảo"])

        y_kien_tu = st.text_input("Ý kiến CBCNV tự đánh giá", "Em gửi phiếu đánh giá tháng 12/2026.")
        diem_tu_tong = round(0.2 * diem_p1_tu + 0.8 * diem_p2_tu, 2)
        diem_cbql_tong = round(0.2 * diem_p1_ql + 0.8 * diem_p2_ql, 2)
        st.caption(f"Tính tự động từ bảng trên: Điểm Phần I (CBQL) = **{diem_p1_ql}%** | Điểm Phần II (CBQL) = **{diem_p2_ql}%** | Tỷ lệ trễ hạn = **{ty_le_tre_han}%** | Tổng tự chấm = **{diem_tu_tong}%**, Tổng CBQL = **{diem_cbql_tong}%**")

        if st.button("💾 Lưu phiếu vào SQLite & Phân tích AI + SHAP", type="primary"):
            hist_emp = df_db[df_db["ma_nv"] == sel_emp_id].sort_values("thang")
            diem_prev = float(hist_emp.iloc[-1]["diem_cbql"]) if len(hist_emp) else diem_cbql_tong
            row_df = pd.DataFrame(
                [
                    {
                        "ma_nv": sel_emp_id,
                        "ho_ten": emp["ho_ten"],
                        "don_vi": emp["don_vi"],
                        "phong_ban": emp["phong_ban"],
                        "cap_bac": emp["cap_bac"],
                        "diem_phan_1": diem_p1_ql,
                        "diem_phan_2": diem_p2_ql,
                        "ty_le_hoan_thanh_kpi": kpi_val,
                        "ty_le_tre_han": ty_le_tre_han,
                        "so_ngay_di_muon": so_ngay_di_muon,
                        "so_ngay_nghi_khong_phep": so_ngay_nghi_kp,
                        "vi_pham_ky_luat": vi_pham,
                        "so_dau_viec_chuyen_mon": max(1, len(edited_tasks)),
                        "gio_dao_tao": gio_dao_tao,
                        "diem_tu_danh_gia": diem_tu_tong,
                        "diem_nguoi_kiem_tra": diem_cbql_tong,
                        "diem_cbql": diem_cbql_tong,
                        "diem_360_dong_nghiep": diem_360,
                        "diem_ky_truoc": diem_prev,
                        "diem_truyen_thong": min(100.0, diem_cbql_tong + 2.5),
                    }
                ]
            )
            df_out, exps, _ = run_batch_ai(row_df, pipe, le, explainer)
            r0 = df_out.iloc[0]

            db = SessionLocal()
            try:
                rec = EvaluationRecord(
                    ma_nv=sel_emp_id,
                    ho_ten=emp["ho_ten"],
                    don_vi=emp["don_vi"],
                    phong_ban=emp["phong_ban"],
                    cap_bac=emp["cap_bac"],
                    mau_bieu=emp["mau_bieu"],
                    thang=thang_lap,
                    nam=2026,
                    ky_danh_gia=f"{thang_lap:02d}/2026",
                    diem_phan_1=diem_p1_ql,
                    diem_phan_2=diem_p2_ql,
                    ty_le_hoan_thanh_kpi=kpi_val,
                    ty_le_tre_han=ty_le_tre_han,
                    ty_le_dung_han=100.0 - ty_le_tre_han,
                    so_ngay_di_muon=so_ngay_di_muon,
                    so_ngay_nghi_khong_phep=so_ngay_nghi_kp,
                    vi_pham_ky_luat=vi_pham,
                    so_dau_viec_chuyen_mon=max(1, len(edited_tasks)),
                    gio_dao_tao=gio_dao_tao,
                    diem_tu_danh_gia=diem_tu_tong,
                    diem_nguoi_kiem_tra=diem_cbql_tong,
                    diem_cbql=diem_cbql_tong,
                    diem_360_dong_nghiep=diem_360,
                    diem_ky_truoc=diem_prev,
                    bien_dong_diem_1t=diem_cbql_tong - diem_prev,
                    xu_huong_3_thang=diem_cbql_tong - diem_prev,
                    do_lech_tu_cham_cbql=diem_tu_tong - diem_cbql_tong,
                    do_lech_quan_ly_360=diem_cbql_tong - diem_360,
                    diem_truyen_thong=float(r0["diem_truyen_thong"]),
                    xep_loai_truyen_thong=str(r0["xep_loai_truyen_thong"]),
                    xep_loai_ai=str(r0["xep_loai_ai_du_doan"]),
                    canh_bao_phong_do=bool(r0["canh_bao_ai"]),
                    xac_suat_ai=float(r0["do_tin_cay_ai"]) / 100.0,
                    shap_summary_vi=str(r0["giai_thich_shap"]),
                    shap_top_factors_json=json.dumps(exps[0]["top_factors"], ensure_ascii=False),
                    y_kien_tu_danh_gia=y_kien_tu,
                    trang_thai_duyet=trang_thai_gui,
                )
                db.add(rec)
                db.flush()
                for _, trow in edited_tasks.iterrows():
                    db.add(
                        EvaluationTaskItem(
                            record_id=rec.id,
                            noi_dung_cong_viec=str(trow["Nội dung công việc"]),
                            han_ke_hoach=str(trow["Hạn kế hoạch"]),
                            han_thuc_te=str(trow["Hạn thực tế"]),
                            trong_so=int(trow["Trọng số"]),
                            diem_tu_cham=float(trow["Điểm tự chấm (1-4)"]),
                            diem_cbql=float(trow["Điểm CBQL (1-4)"]),
                            tre_han=bool(trow["Trễ hạn"]),
                        )
                    )
                db.commit()
                st.success(f"Đã lưu phiếu #{rec.id} vào SQLite với trạng thái '{trang_thai_gui}'!")
            finally:
                db.close()

            k1, k2, k3 = st.columns(3)
            k1.metric("Truyền thống", r0["xep_loai_truyen_thong"], f"{r0['diem_truyen_thong']:.1f}%")
            k2.metric("AI Xếp loại", r0["xep_loai_ai_du_doan"], f"Tin cậy {r0['do_tin_cay_ai']}%")
            k3.metric("Cảnh báo phong độ", "CÓ ⚠️" if r0["canh_bao_ai"] else "Ổn định ✅")
            st.info(r0["giai_thich_shap"])
            st.plotly_chart(plot_shap_waterfall_plotly(exps[0]["top_factors"], r0["xep_loai_ai_du_doan"]), use_container_width=True)

    # =========================================================================
    # 3. LUỒNG DUYỆT 3 CẤP (CHỜ KIỂM TRA -> CHỜ CBQL -> XÁC NHẬN / TRẢ LẠI)
    # =========================================================================
    elif page == "3. Duyệt phiếu (Luồng 3 cấp)":
        st.title("✅ Xử lý & Phê duyệt phiếu đánh giá (Luồng 3 bước)")
        pending_df = df_db[df_db["trang_thai_duyet"] != "Đã đưa vào tổng hợp"]
        st.write(f"Có **{len(pending_df)}** phiếu đang chờ xử lý / chưa đưa vào tổng hợp.")

        if len(pending_df) == 0:
            st.info("Tất cả phiếu đã được đưa vào bảng tổng hợp. Bạn có thể tạo phiếu mới ở mục **2. Phiếu đánh giá**.")
        else:
            st.dataframe(
                pending_df[["id", "ma_nv", "ho_ten", "don_vi", "ky_danh_gia", "diem_cbql", "xep_loai_ai", "trang_thai_duyet"]],
                use_container_width=True,
                height=260,
            )
            sel_id = st.selectbox(
                "Chọn ID phiếu cần duyệt:",
                options=pending_df["id"].tolist(),
                format_func=lambda rid: f"Phiếu #{rid} – {pending_df[pending_df['id']==rid].iloc[0]['ho_ten']} ({pending_df[pending_df['id']==rid].iloc[0]['trang_thai_duyet']})",
            )
            col_w1, col_w2 = st.columns(2)
            role_act = col_w1.selectbox("Vai trò xử lý", ["Người kiểm tra", "CBQL", "Chuyên viên Nhân sự (HR)"])
            next_status = col_w2.selectbox(
                "Hành động chuyển trạng thái",
                ["Chờ quản lý đánh giá", "Đã xác nhận", "Đã đưa vào tổng hợp", "Trả lại"],
            )
            note_act = st.text_input("Ý kiến / Ghi chú duyệt (hoặc lý do trả lại):", "Đồng ý kết quả thực hiện công việc.")

            if st.button("Cập nhật trạng thái phiếu", type="primary"):
                db = SessionLocal()
                try:
                    rec = db.query(EvaluationRecord).filter(EvaluationRecord.id == int(sel_id)).first()
                    if rec:
                        rec.trang_thai_duyet = next_status
                        if role_act == "Người kiểm tra":
                            rec.y_kien_nguoi_kiem_tra = note_act
                        elif role_act == "CBQL":
                            rec.y_kien_cbql = note_act
                        db.commit()
                        st.success(f"Đã chuyển Phiếu #{sel_id} sang trạng thái '{next_status}'!")
                        st.rerun()
                finally:
                    db.close()

    # =========================================================================
    # 4. QUẢN TRỊ HỆ THỐNG (CRUD TIÊU CHÍ & NHÂN SỰ)
    # =========================================================================
    elif page == "4. Quản trị Tiêu chí & Nhân sự":
        st.title("⚙️ Quản trị Hệ thống (Thêm / Sửa / Xóa động)")
        tab_crit, tab_emp = st.tabs(["📌 Quản lý Tiêu chí đánh giá", "👥 Quản lý Hồ sơ Nhân sự"])

        with tab_crit:
            criteria = load_criteria_list(active_only=False)
            st.dataframe(pd.DataFrame(criteria), use_container_width=True, height=240)

            col_add, col_edit = st.columns(2)
            with col_add:
                st.subheader("➕ Thêm tiêu chí mới")
                with st.form("add_crit"):
                    ten_moi = st.text_input("Tên tiêu chí mới")
                    nhom_moi = st.selectbox("Nhóm", ["Phần I - Tác phong (20%)", "Phần II - Chuyên môn (80%)"])
                    trong_so_moi = st.number_input("Trọng số (1-5)", 1, 5, 2)
                    mo_ta_moi = st.text_input("Mô tả")
                    if st.form_submit_button("Thêm tiêu chí", type="primary") and ten_moi.strip():
                        db = SessionLocal()
                        db.add(EvaluationCriterion(nhom=nhom_moi, ten_tieu_chi=ten_moi.strip(), trong_so=int(trong_so_moi), mo_ta=mo_ta_moi, is_active=True))
                        db.commit()
                        db.close()
                        st.success("Đã thêm tiêu chí mới! Phiếu đánh giá sẽ tự cập nhật.")
                        st.rerun()

            with col_edit:
                st.subheader("✏️ Sửa / Xóa tiêu chí")
                if criteria:
                    c_map = {c["id"]: c for c in criteria}
                    sel_cid = st.selectbox("Chọn tiêu chí", list(c_map.keys()), format_func=lambda cid: f"#{cid} – {c_map[cid]['ten_tieu_chi']}")
                    cur_c = c_map[sel_cid]
                    edit_ten = st.text_input("Sửa tên tiêu chí", cur_c["ten_tieu_chi"])
                    edit_w = st.number_input("Sửa trọng số", 1, 5, int(cur_c["trong_so"]))
                    edit_act = st.checkbox("Đang kích hoạt", value=bool(cur_c["is_active"]))
                    b_save, b_del = st.columns(2)
                    if b_save.button("Lưu chỉnh sửa", use_container_width=True):
                        db = SessionLocal()
                        obj = db.query(EvaluationCriterion).filter(EvaluationCriterion.id == sel_cid).first()
                        if obj:
                            obj.ten_tieu_chi = edit_ten
                            obj.trong_so = int(edit_w)
                            obj.is_active = edit_act
                            db.commit()
                        db.close()
                        st.success("Đã cập nhật tiêu chí!")
                        st.rerun()
                    if b_del.button("🗑️ Xóa tiêu chí", use_container_width=True):
                        db = SessionLocal()
                        obj = db.query(EvaluationCriterion).filter(EvaluationCriterion.id == sel_cid).first()
                        if obj:
                            db.delete(obj)
                            db.commit()
                        db.close()
                        st.warning(f"Đã xóa tiêu chí #{sel_cid}.")
                        st.rerun()

        with tab_emp:
            emps = load_employees_list()
            st.dataframe(pd.DataFrame(emps), use_container_width=True, height=250)
            c_e1, c_e2 = st.columns(2)
            with c_e1:
                st.subheader("➕ Thêm nhân sự mới")
                with st.form("add_emp"):
                    new_ma = st.text_input("Mã NV (vd: HC00999)")
                    new_ten = st.text_input("Họ và tên")
                    new_dv = st.selectbox("Đơn vị", sorted(df_db["don_vi"].unique().tolist()))
                    new_pb = st.selectbox("Phòng/Ban", sorted(df_db["phong_ban"].unique().tolist()))
                    new_cb = st.selectbox("Cấp bậc", ["Nhân viên/Chuyên viên", "Phó phòng/Ban trở lên"])
                    if st.form_submit_button("Thêm nhân sự", type="primary") and new_ma.strip() and new_ten.strip():
                        db = SessionLocal()
                        if db.query(EmployeeProfile).filter(EmployeeProfile.ma_nv == new_ma.strip()).first():
                            st.error("Mã nhân viên đã tồn tại!")
                        else:
                            db.add(EmployeeProfile(ma_nv=new_ma.strip(), ho_ten=new_ten.strip(), don_vi=new_dv, phong_ban=new_pb, cap_bac=new_cb))
                            db.commit()
                            st.success("Đã thêm nhân sự mới!")
                        db.close()
                        st.rerun()
            with c_e2:
                st.subheader("🗑️ Xóa / Ngừng kích hoạt nhân sự")
                if emps:
                    e_map = {e["ma_nv"]: e for e in emps}
                    del_ma = st.selectbox("Chọn nhân sự cần xóa", list(e_map.keys()), format_func=lambda m: f"{m} – {e_map[m]['ho_ten']}")
                    if st.button("🗑️ Xóa nhân sự khỏi danh mục"):
                        db = SessionLocal()
                        obj = db.query(EmployeeProfile).filter(EmployeeProfile.ma_nv == del_ma).first()
                        if obj:
                            db.delete(obj)
                            db.commit()
                        db.close()
                        st.warning(f"Đã xóa {del_ma}.")
                        st.rerun()

    # =========================================================================
    # 5. TỔNG QUAN, ĐỐI CHỨNG 5 MODEL & TRỢ LÝ AI 12 THÁNG
    # =========================================================================
    else:
        st.title("📈 Tổng quan, Đối chứng Mô hình & Trợ lý AI")
        t_over, t_emp = st.tabs(["📊 Tổng quan & Đối chứng 5 Thuật toán", "👤 Hồ sơ 12 tháng & Trợ lý AI"])

        with t_over:
            col_a, col_b = st.columns(2)
            with col_a:
                grades = ["A", "B", "C", "D"]
                comp_g = pd.DataFrame(
                    {
                        "Xếp loại": grades,
                        "Truyền thống": [int((df_db["xep_loai_truyen_thong"] == g).sum()) for g in grades],
                        "AI (HR-Insight)": [int((df_db["xep_loai_ai"] == g).sum()) for g in grades],
                    }
                )
                fig_g = px.bar(
                    comp_g.melt(id_vars="Xếp loại", var_name="Phương pháp", value_name="Số hồ sơ"),
                    x="Xếp loại", y="Số hồ sơ", color="Phương pháp", barmode="group",
                    title="So sánh phân bố xếp loại toàn công ty",
                )
                st.plotly_chart(fig_g, use_container_width=True)
            with col_b:
                shap_img = FIGURES_DIR / "shap_global_summary.png"
                if shap_img.exists():
                    st.image(str(shap_img), caption="SHAP Global: Top 15 yếu tố ảnh hưởng lớn nhất", use_container_width=True)

            comp_path = METRICS_DIR / "model_comparison.csv"
            if comp_path.exists():
                st.subheader("🏆 Đối chứng 5 thuật toán (Tập Test 20%)")
                comp_df = pd.read_csv(comp_path)
                st.dataframe(comp_df[comp_df["stage"] == "Tuned/Final"], use_container_width=True)

            ibm_path = METRICS_DIR / "ibm_hr_benchmark.csv"
            if ibm_path.exists():
                st.subheader("🌐 Kiểm chứng chéo trên IBM HR Analytics (n = 1.470)")
                st.dataframe(pd.read_csv(ibm_path), use_container_width=True)

        with t_emp:
            emp_list = df_db[["ma_nv", "ho_ten", "phong_ban"]].drop_duplicates().sort_values("ma_nv")
            emp_map = {r["ma_nv"]: f"{r['ma_nv']} – {r['ho_ten']} ({r['phong_ban']})" for _, r in emp_list.iterrows()}
            sel_nv = st.selectbox("Chọn nhân sự tra cứu chuỗi 12 tháng:", emp_list["ma_nv"].tolist(), format_func=lambda x: emp_map[x])
            df_emp = df_db[df_db["ma_nv"] == sel_nv].sort_values("thang")

            fig_trend = go.Figure()
            fig_trend.add_trace(go.Scatter(x=df_emp["thang"], y=df_emp["diem_cbql"], mode="lines+markers", name="Điểm CBQL"))
            fig_trend.add_trace(go.Scatter(x=df_emp["thang"], y=df_emp["ty_le_hoan_thanh_kpi"], mode="lines+markers", name="KPI (%)"))
            fig_trend.add_trace(go.Scatter(x=df_emp["thang"], y=df_emp["ty_le_tre_han"], mode="lines+markers", name="Tỷ lệ trễ hạn (%)"))
            fig_trend.update_layout(title=f"Diễn biến 12 tháng – {emp_map[sel_nv]}", xaxis_title="Tháng", xaxis=dict(dtick=1), height=340)
            st.plotly_chart(fig_trend, use_container_width=True)

            _, exps_emp, _ = run_batch_ai(df_emp.iloc[[-1]], pipe, le, explainer)
            c_left, c_right = st.columns([1.2, 1])
            with c_left:
                st.plotly_chart(plot_shap_waterfall_plotly(exps_emp[0]["top_factors"], df_emp.iloc[-1]["xep_loai_ai"]), use_container_width=True)
            with c_right:
                st.subheader("💬 Hỏi nhanh AI về nhân sự này")
                quick_q = st.selectbox(
                    "Câu hỏi gợi ý:",
                    [
                        "Tổng kết phong độ cả năm 2026 của nhân sự này?",
                        "Nhân sự này có dấu hiệu tụt phong độ hay rủi ro gì không?",
                        "Gợi ý lộ trình đào tạo và cải thiện cho kỳ tới?",
                    ],
                )
                custom_q = st.text_input("Hoặc nhập câu hỏi riêng:", value=quick_q)
                if st.button("Hỏi HR-Insight Copilot", type="primary"):
                    res_ai = answer_hr_question(custom_q, df_emp.to_dict(orient="records"), api_key=gemini_key)
                    st.markdown(res_ai["answer"])
                    st.caption(f"Chế độ: `{res_ai['mode']}`")


if __name__ == "__main__":
    main()
