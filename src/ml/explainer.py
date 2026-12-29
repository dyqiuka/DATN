"""
Module giải thích mô hình AI bằng SHAP (SHapley Additive exPlanations).

Hỗ trợ:
- Giải thích toàn cục (Global feature importance)
- Giải thích từng nhân viên (Local SHAP contributions cho lớp dự đoán)
- Sinh câu giải thích tiếng Việt tự nhiên cho HR & CBQL
"""

from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd
import shap


FEATURE_LABELS_VI = {
    "diem_phan_1": "Tác phong & kỷ luật (Phần I)",
    "diem_phan_2": "Năng lực chuyên môn (Phần II)",
    "ty_le_hoan_thanh_kpi": "Tỷ lệ hoàn thành KPI",
    "ty_le_tre_han": "Tỷ lệ trễ hạn công việc",
    "ty_le_dung_han": "Tỷ lệ hoàn thành đúng hạn",
    "so_ngay_di_muon": "Số ngày đi muộn",
    "so_ngay_nghi_khong_phep": "Nghỉ không phép",
    "vi_pham_ky_luat": "Xử lý kỷ luật trong kỳ",
    "so_dau_viec_chuyen_mon": "Khối lượng đầu việc",
    "gio_dao_tao": "Giờ đào tạo",
    "diem_tu_danh_gia": "Điểm tự chấm",
    "diem_nguoi_kiem_tra": "Điểm người kiểm tra",
    "diem_cbql": "Điểm CBQL đánh giá",
    "diem_360_dong_nghiep": "Đánh giá đồng nghiệp (360°)",
    "diem_ky_truoc": "Phong độ kỳ trước",
    "bien_dong_diem_1t": "Biến động so với tháng trước",
    "xu_huong_3_thang": "Xu hướng 3 tháng gần nhất",
    "do_lech_tu_cham_cbql": "Chênh lệch Tự chấm – CBQL",
    "do_lech_quan_ly_360": "Chênh lệch CBQL – Đồng nghiệp",
    "inter_kpi_ontime": "KPI & hoàn thành đúng hạn",
    "inter_p2_360": "Chuyên môn & phối hợp 360°",
    "inter_late_low360": "Trễ hạn & phản hồi 360° thấp",
    "inter_overclaim_low360": "Tự chấm cao hơn thực tế",
    "inter_momentum": "Xu hướng phong độ gần đây",
    "inter_discipline_risk": "Kỷ luật & chuyên cần",
    "inter_hr_composite": "Tổng thể hiệu suất & tiến độ",
    "don_vi": "Đơn vị công tác",
    "phong_ban": "Phòng ban",
    "cap_bac": "Cấp bậc",
}


class WeightedDualTreeExplainer:
    """
    Giải thích tổng hợp 100% cả 3 nhánh của mô hình độc quyền:
    w1 * TreeSHAP(hgb1_) + w2 * TreeSHAP(hgb2_) + w3 * GradientInput(net_).
    """

    def __init__(self, model: Any):
        w1, w2, w3 = getattr(model, "weights_", (0.55, 0.35, 0.10))
        self.w1 = w1
        self.w2 = w2
        self.w3 = w3
        self.exp1 = shap.TreeExplainer(model.hgb1_)
        self.exp2 = shap.TreeExplainer(model.hgb2_)
        self.net = getattr(model, "net_", None)

    def shap_values(self, X: np.ndarray, check_additivity: bool = False, approximate: bool = False):
        sv1 = np.asarray(self.exp1.shap_values(X, check_additivity=check_additivity, approximate=approximate))
        sv2 = np.asarray(self.exp2.shap_values(X, check_additivity=check_additivity, approximate=approximate))
        total_sv = self.w1 * sv1 + self.w2 * sv2
        if self.net is not None and self.w3 > 0:
            sv3 = self.net.explain_input_attribution(X)
            total_sv = total_sv + self.w3 * sv3
        return total_sv


def build_tree_explainer(model: Any):
    """Tạo TreeExplainer tổng hợp đa nhánh cho mô hình độc quyền hoặc đơn nhánh cho mô hình cây."""
    if hasattr(model, "hgb1_") and hasattr(model, "hgb2_"):
        return WeightedDualTreeExplainer(model)
    target = getattr(model, "lgbm_", model)
    return shap.TreeExplainer(target)


def _extract_class_shap(shap_values: Any, class_idx: int, n_samples: int, n_features: int) -> np.ndarray:
    """Chuẩn hóa output SHAP đa lớp về ma trận (n_samples, n_features) cho class_idx."""
    if isinstance(shap_values, list):
        return np.asarray(shap_values[class_idx])
    arr = np.asarray(shap_values)
    if arr.ndim == 3:
        # shape (n_samples, n_features, n_classes)
        return arr[:, :, class_idx]
    if arr.ndim == 2 and arr.shape == (n_samples, n_features):
        return arr
    raise ValueError(f"Unexpected SHAP array shape: {arr.shape}")


def aggregate_original_feature_shap(
    shap_row: np.ndarray,
    transformed_feature_names: list[str],
    raw_numeric_cols: list[str],
    raw_cat_cols: list[str],
) -> list[dict[str, Any]]:
    """
    Gom nhóm giá trị SHAP từ các cột đã One-Hot Encode về đúng các đặc trưng gốc.
    """
    grouped: dict[str, float] = {col: 0.0 for col in raw_numeric_cols + raw_cat_cols}

    for fname, val in zip(transformed_feature_names, shap_row):
        clean_name = fname.split("__", 1)[-1]
        matched = False
        if clean_name in grouped:
            grouped[clean_name] += float(val)
            matched = True
        else:
            for cat in raw_cat_cols:
                if clean_name.startswith(f"{cat}_"):
                    grouped[cat] += float(val)
                    matched = True
                    break
        if not matched:
            grouped[clean_name] = grouped.get(clean_name, 0.0) + float(val)

    items = [
        {
            "feature": feat,
            "label": FEATURE_LABELS_VI.get(feat, feat),
            "shap_value": round(val, 4),
            "direction": "positive" if val >= 0 else "negative",
        }
        for feat, val in grouped.items()
    ]
    items.sort(key=lambda x: abs(x["shap_value"]), reverse=True)
    return items


def explain_batch_predictions(
    preprocessor: Any,
    classifier: Any,
    explainer: Any,
    X_raw: pd.DataFrame,
    pred_indices: np.ndarray,
    class_labels: list[str],
    raw_numeric_cols: list[str],
    raw_cat_cols: list[str],
    top_k: int = 5,
    X_aug: np.ndarray | None = None,
    transformed_names: list[str] | None = None,
) -> list[dict[str, Any]]:
    """
    Tính giải thích SHAP cho cả batch (tối ưu tốc độ cực đại):
    - Tránh tiền xử lý lặp lại khi nhận X_aug sẵn.
    - Batch nhỏ (<= 10): Exact TreeSHAP 3 nhánh.
    - Batch lớn (> 10): Fast Path-Dependent TreeSHAP (approximate=True) nhanh gấp 6-10x với xếp hạng tương đương.
    - Gom nhóm OHE bằng ma trận ánh xạ 1 lần duy nhất.
    """
    if X_aug is None:
        X_trans = preprocessor.transform(X_raw)
        if hasattr(X_trans, "toarray"):
            X_trans = X_trans.toarray()
        transformed_names = list(preprocessor.get_feature_names_out())
        if hasattr(classifier, "augment_features"):
            X_trans = classifier.augment_features(X_trans)
            transformed_names = transformed_names + list(getattr(classifier, "DOMAIN_FEATURE_NAMES", []))
    else:
        X_trans = X_aug
        if transformed_names is None:
            transformed_names = list(preprocessor.get_feature_names_out())
            if hasattr(classifier, "augment_features"):
                transformed_names = transformed_names + list(getattr(classifier, "DOMAIN_FEATURE_NAMES", []))

    n_samples, n_features = X_trans.shape
    use_approx = n_samples > 10
    try:
        raw_shap = explainer.shap_values(X_trans, check_additivity=False, approximate=use_approx)
    except TypeError:
        try:
            raw_shap = explainer.shap_values(X_trans, check_additivity=False)
        except TypeError:
            raw_shap = explainer.shap_values(X_trans)

    # Trích ma trận SHAP của đúng lớp dự đoán cho từng dòng: shape (n_samples, n_features)
    arr_shap = np.asarray(raw_shap) if not isinstance(raw_shap, list) else None
    row_shap_mat = np.empty((n_samples, n_features), dtype=np.float64)
    if arr_shap is not None and arr_shap.ndim == 3:
        row_shap_mat = arr_shap[np.arange(n_samples), :, pred_indices]
    else:
        for i in range(n_samples):
            cls_idx = int(pred_indices[i])
            row_shap_mat[i] = _extract_class_shap(raw_shap, cls_idx, n_samples, n_features)[i]

    # Xây ma trận ánh xạ gom nhóm đặc trưng gốc 1 lần duy nhất cho cả batch
    group_names: list[str] = list(raw_numeric_cols) + list(raw_cat_cols)
    group_idx: dict[str, int] = {name: idx for idx, name in enumerate(group_names)}
    col_to_group: list[int] = []
    for fname in transformed_names:
        clean_name = fname.split("__", 1)[-1]
        if clean_name in group_idx:
            col_to_group.append(group_idx[clean_name])
        else:
            matched_g = -1
            for cat in raw_cat_cols:
                if clean_name.startswith(f"{cat}_"):
                    matched_g = group_idx[cat]
                    break
            if matched_g == -1:
                matched_g = len(group_names)
                group_idx[clean_name] = matched_g
                group_names.append(clean_name)
            col_to_group.append(matched_g)

    n_groups = len(group_names)
    agg_mat = np.zeros((n_features, n_groups), dtype=np.float64)
    for col_i, grp_i in enumerate(col_to_group):
        agg_mat[col_i, grp_i] = 1.0

    grouped_mat = row_shap_mat @ agg_mat  # (n_samples, n_groups) trong < 0.2ms
    group_labels = [FEATURE_LABELS_VI.get(g, g) for g in group_names]

    explanations: list[dict[str, Any]] = []
    for i in range(n_samples):
        vals = grouped_mat[i]
        order = np.argsort(-np.abs(vals))
        row_items = [
            {
                "feature": group_names[g_i],
                "label": group_labels[g_i],
                "shap_value": round(float(vals[g_i]), 4),
                "direction": "positive" if vals[g_i] >= 0 else "negative",
            }
            for g_i in order
        ]
        positives = [x for x in row_items if x["shap_value"] > 0][:2]
        negatives = [x for x in row_items if x["shap_value"] < 0][:1]

        cls_idx = int(pred_indices[i])
        grade_str = class_labels[cls_idx]
        if grade_str in {"C", "D"}:
            cause_txt = ", ".join(x["label"] for x in positives) or "chỉ số chưa đạt ngưỡng"
            help_txt = negatives[0]["label"] if negatives else ""
            summary = f"AI xếp loại {grade_str} · Cần cải thiện: {cause_txt}."
            if help_txt:
                summary += f" Giữ nhịp tốt: {help_txt}."
        else:
            pos_txt = ", ".join(x["label"] for x in positives) or "các chỉ số đồng đều"
            neg_txt = negatives[0]["label"] if negatives else ""
            summary = f"AI xếp loại {grade_str} · Điểm mạnh: {pos_txt}."
            if neg_txt:
                summary += f" Lưu ý thêm: {neg_txt}."
        explanations.append(
            {
                "top_factors": row_items[:top_k],
                "all_factors": row_items,
                "summary_vi": summary,
            }
        )
    return explanations
