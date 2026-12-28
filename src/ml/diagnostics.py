"""
Module Kiểm định Chất lượng Nâng cao cho Hệ thống AI Nhân sự (HR-Insight AI):
1. AI Fairness & Bias Audit: Đo độ chênh lệch Accuracy & tỷ lệ xếp loại theo Đơn vị / Cấp bậc.
2. Data Drift Detection (PSI - Population Stability Index): Phát hiện trôi dữ liệu để cảnh báo Retrain.
"""

from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd

DRIFT_FEATURES = [
    "diem_phan_1",
    "diem_phan_2",
    "ty_le_hoan_thanh_kpi",
    "ty_le_tre_han",
    "diem_cbql",
    "diem_360_dong_nghiep",
]


def compute_fairness_audit(
    df_meta: pd.DataFrame,
    y_true: np.ndarray,
    y_pred: np.ndarray,
    classes: list[str],
    group_cols: list[str] | None = None,
) -> dict[str, Any]:
    """Kiểm định tính công bằng của mô hình theo từng Đơn vị & Cấp bậc."""
    group_cols = group_cols or ["don_vi", "cap_bac"]
    y_true_lbl = np.array([classes[i] for i in y_true])
    y_pred_lbl = np.array([classes[i] for i in y_pred])

    report: dict[str, Any] = {"groups": {}, "overall_verdict": "Đạt chuẩn công bằng"}
    max_acc_gap_all = 0.0

    for col in group_cols:
        if col not in df_meta.columns:
            continue
        rows = []
        accs = []
        for g_val, idx in df_meta.groupby(col).groups.items():
            pos = df_meta.index.get_indexer(idx)
            if len(pos) < 5:
                continue
            acc = float(np.mean(y_true_lbl[pos] == y_pred_lbl[pos]))
            rate_a = float(np.mean(y_pred_lbl[pos] == "A"))
            rate_d = float(np.mean(y_pred_lbl[pos] == "D"))
            accs.append(acc)
            rows.append(
                {
                    "group": str(g_val),
                    "count": int(len(pos)),
                    "accuracy": round(acc, 4),
                    "rate_A": round(rate_a, 4),
                    "rate_D": round(rate_d, 4),
                }
            )
        acc_gap = round(float(max(accs) - min(accs)), 4) if len(accs) >= 2 else 0.0
        max_acc_gap_all = max(max_acc_gap_all, acc_gap)
        report["groups"][col] = {
            "accuracy_gap": acc_gap,
            "items": rows,
        }

    report["max_accuracy_gap"] = round(max_acc_gap_all, 4)
    if max_acc_gap_all <= 0.06:
        report["overall_verdict"] = f"Đạt chuẩn công bằng (Độ lệch Accuracy tối đa {max_acc_gap_all*100:.2f}% <= 6%)"
    else:
        report["overall_verdict"] = f"Cần lưu ý chênh lệch nhóm (Độ lệch Accuracy {max_acc_gap_all*100:.2f}%)"
    return report


def build_drift_reference(df_train: pd.DataFrame, n_bins: int = 10) -> dict[str, Any]:
    """Lưu phân phối chuẩn (bin edges + tỷ lệ) của tập Train để tính PSI sau này."""
    ref: dict[str, Any] = {}
    for col in DRIFT_FEATURES:
        if col not in df_train.columns:
            continue
        vals = df_train[col].dropna().to_numpy(dtype=float)
        quantiles = np.linspace(0.0, 1.0, n_bins + 1)
        edges = np.unique(np.quantile(vals, quantiles))
        if len(edges) < 3:
            continue
        edges[0] = -np.inf
        edges[-1] = np.inf
        counts, _ = np.histogram(vals, bins=edges)
        props = np.clip(counts / max(1, len(vals)), 1e-4, 1.0)
        ref[col] = {
            "edges": [None if np.isinf(e) else round(float(e), 4) for e in edges],
            "expected": [round(float(p), 6) for p in props],
        }
    return ref


def compute_batch_drift_psi(df_batch: pd.DataFrame, drift_ref: dict[str, Any]) -> dict[str, Any]:
    """Tính chỉ số PSI (Population Stability Index) giữa batch mới và tập huấn luyện."""
    if not drift_ref or len(df_batch) < 10:
        return {"status": "Chưa đủ dữ liệu kiểm tra Drift", "max_psi": 0.0, "needs_retrain": False, "details": []}

    details = []
    for col, cfg in drift_ref.items():
        if col not in df_batch.columns:
            continue
        vals = df_batch[col].dropna().to_numpy(dtype=float)
        if len(vals) == 0:
            continue
        edges = np.array(
            [-np.inf if (i == 0 and e is None) else (np.inf if e is None else float(e)) for i, e in enumerate(cfg["edges"])]
        )
        expected = np.asarray(cfg["expected"], dtype=float)
        counts, _ = np.histogram(vals, bins=edges)
        actual = np.clip(counts / max(1, len(vals)), 1e-4, 1.0)
        psi = float(np.sum((actual - expected) * np.log(actual / expected)))
        details.append({"feature": col, "psi": round(psi, 4)})

    max_psi = max((d["psi"] for d in details), default=0.0)
    mean_psi = round(float(np.mean([d["psi"] for d in details])), 4) if details else 0.0
    if max_psi >= 0.20:
        status = "Mặt bằng điểm số thay đổi lớn so với dữ liệu cũ — Nên huấn luyện lại AI để chấm sát hơn"
        needs_retrain = True
    elif max_psi >= 0.10:
        status = "Mặt bằng điểm số biến động nhẹ — AI vẫn đang hoạt động ổn định"
        needs_retrain = False
    else:
        status = "Mặt bằng điểm số hoàn toàn ổn định — AI hoạt động chính xác"
        needs_retrain = False

    return {
        "status": status,
        "max_psi": round(max_psi, 4),
        "mean_psi": mean_psi,
        "needs_retrain": needs_retrain,
        "details": sorted(details, key=lambda x: x["psi"], reverse=True),
    }
