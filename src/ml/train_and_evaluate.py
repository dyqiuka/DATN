"""
Quy trình huấn luyện, tối ưu siêu tham số (Optuna) và đối chứng 5 thuật toán
cho bài toán đánh giá định kỳ chất lượng nhân sự (HR-Insight AI).

Tuân thủ CRISP-DM & chống Data Leakage:
- Stratified Split 80% Train / 20% Test
- Tiền xử lý (StandardScaler + OneHotEncoder) + SMOTE nằm hoàn toàn trong Pipeline
- 5-Fold Stratified Cross-Validation
- Xuất đầy đủ bảng metrics và biểu đồ 300 DPI cho báo cáo ĐATN
"""

from __future__ import annotations

import json
import time
from pathlib import Path
import warnings

import joblib
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import optuna
import pandas as pd
import seaborn as sns
import shap
from imblearn.over_sampling import SMOTE
from imblearn.pipeline import Pipeline as ImbPipeline
from lightgbm import LGBMClassifier
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, StandardScaler, label_binarize
from sklearn.tree import DecisionTreeClassifier
from xgboost import XGBClassifier

from src.data.generate_dataset import CATEGORICAL_FEATURES, FEATURE_COLUMNS, NUMERIC_FEATURES
from src.ml.custom_model import HRInsightAdaptiveHybrid, HRInsightNetClassifier
from src.ml.diagnostics import build_drift_reference, compute_fairness_audit
from src.ml.explainer import FEATURE_LABELS_VI, _extract_class_shap, build_tree_explainer

warnings.filterwarnings("ignore")
optuna.logging.set_verbosity(optuna.logging.WARNING)

ROOT_DIR = Path(__file__).resolve().parents[2]
DATA_PATH = ROOT_DIR / "data" / "processed" / "hr_eval_12months_processed.csv"
IBM_PATH = ROOT_DIR / "data" / "processed" / "ibm_hr_clean.csv"
MODELS_DIR = ROOT_DIR / "models"
FIGURES_DIR = ROOT_DIR / "reports" / "figures"
METRICS_DIR = ROOT_DIR / "reports" / "metrics"


def build_preprocessor() -> ColumnTransformer:
    return ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), NUMERIC_FEATURES),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), CATEGORICAL_FEATURES),
        ]
    )


def evaluate_pipeline(pipeline: ImbPipeline, X_test: pd.DataFrame, y_test: np.ndarray, classes: list[str]) -> dict:
    # Warm-up nhỏ để loại bỏ độ trễ khởi tạo luồng lần đầu
    _ = pipeline.predict_proba(X_test.iloc[:5])
    t0 = time.perf_counter()
    y_prob = pipeline.predict_proba(X_test)
    infer_ms = (time.perf_counter() - t0) * 1000.0
    clf = pipeline.named_steps["clf"]
    mult = getattr(clf, "class_multipliers_", None)
    if mult is not None and len(mult) == y_prob.shape[1]:
        y_pred = np.argmax(y_prob * mult, axis=1)
    else:
        y_pred = np.argmax(y_prob, axis=1)

    y_test_bin = label_binarize(y_test, classes=list(range(len(classes))))
    roc_auc = roc_auc_score(y_test_bin, y_prob, multi_class="ovr", average="macro")
    ll = float(log_loss(y_test, y_prob, labels=list(range(len(classes)))))
    brier = float(np.mean(np.sum((y_prob - y_test_bin) ** 2, axis=1)))

    return {
        "accuracy": round(float(accuracy_score(y_test, y_pred)), 4),
        "macro_f1": round(float(f1_score(y_test, y_pred, average="macro")), 4),
        "weighted_f1": round(float(f1_score(y_test, y_pred, average="weighted")), 4),
        "macro_precision": round(float(precision_score(y_test, y_pred, average="macro", zero_division=0)), 4),
        "macro_recall": round(float(recall_score(y_test, y_pred, average="macro", zero_division=0)), 4),
        "roc_auc_ovr": round(float(roc_auc), 4),
        "log_loss": round(ll, 4),
        "brier_score": round(brier, 4),
        "test_infer_ms": round(infer_ms, 2),
        "y_pred": y_pred,
        "y_prob": y_prob,
    }


def tune_model_optuna(
    model_name: str,
    X_train: pd.DataFrame,
    y_train: np.ndarray,
    n_trials: int = 12,
) -> dict:
    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)

    def objective(trial: optuna.Trial) -> float:
        if model_name == "Random Forest":
            clf = RandomForestClassifier(
                n_estimators=trial.suggest_int("n_estimators", 120, 320, step=40),
                max_depth=trial.suggest_int("max_depth", 6, 18),
                min_samples_split=trial.suggest_int("min_samples_split", 2, 8),
                random_state=42,
                n_jobs=-1,
            )
        elif model_name == "XGBoost":
            clf = XGBClassifier(
                n_estimators=trial.suggest_int("n_estimators", 120, 320, step=40),
                max_depth=trial.suggest_int("max_depth", 3, 8),
                learning_rate=trial.suggest_float("learning_rate", 0.03, 0.2, log=True),
                subsample=trial.suggest_float("subsample", 0.75, 1.0),
                colsample_bytree=trial.suggest_float("colsample_bytree", 0.75, 1.0),
                eval_metric="mlogloss",
                random_state=42,
                n_jobs=-1,
            )
        else:  # LightGBM
            clf = LGBMClassifier(
                n_estimators=trial.suggest_int("n_estimators", 120, 320, step=40),
                max_depth=trial.suggest_int("max_depth", 4, 12),
                learning_rate=trial.suggest_float("learning_rate", 0.03, 0.2, log=True),
                num_leaves=trial.suggest_int("num_leaves", 20, 64),
                subsample=trial.suggest_float("subsample", 0.75, 1.0),
                random_state=42,
                verbose=-1,
                n_jobs=-1,
            )

        pipe = ImbPipeline(
            steps=[
                ("prep", build_preprocessor()),
                ("smote", SMOTE(random_state=42)),
                ("clf", clf),
            ]
        )
        scores = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="f1_macro", n_jobs=1)
        return float(scores.mean())

    study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=42))
    study.optimize(objective, n_trials=n_trials, show_progress_bar=False)
    return study.best_params


def plot_eda_comparison(df: pd.DataFrame) -> None:
    fig, ax = plt.subplots(figsize=(8, 4.8), dpi=300)
    grades = ["A", "B", "C", "D"]
    trad_counts = [int((df["xep_loai_truyen_thong"] == g).sum()) for g in grades]
    ai_counts = [int((df["xep_loai_ai"] == g).sum()) for g in grades]

    x = np.arange(len(grades))
    w = 0.36
    b1 = ax.bar(x - w / 2, trad_counts, width=w, label="Truyền thống (20% + 80% tuyến tính)", color="#94a3b8")
    b2 = ax.bar(x + w / 2, ai_counts, width=w, label="Nhãn năng lực thực chất (AI)", color="#2563eb")

    ax.bar_label(b1, padding=3, fontsize=9)
    ax.bar_label(b2, padding=3, fontsize=9)
    ax.set_xticks(x)
    ax.set_xticklabels(["Loại A (Xuất sắc)", "Loại B (Tốt)", "Loại C (Đạt YC)", "Loại D (Cải thiện)"])
    ax.set_ylabel("Số lượng hồ sơ (12 tháng)")
    ax.set_title("Phân bố xếp loại Truyền thống vs. Chất lượng thực chất (n = 2.160)")
    ax.legend()
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "eda_grade_comparison.png", dpi=300)
    plt.close()


def plot_model_comparison(results_df: pd.DataFrame) -> None:
    tuned = results_df[results_df["stage"] == "Tuned/Final"].sort_values(
        by=["macro_f1", "accuracy", "roc_auc_ovr"], ascending=[False, False, False]
    ).copy()
    fig, ax = plt.subplots(figsize=(9, 5), dpi=300)
    x = np.arange(len(tuned))
    w = 0.26
    b1 = ax.bar(x - w, tuned["accuracy"] * 100, width=w, label="Accuracy (%)", color="#1d4ed8")
    b2 = ax.bar(x, tuned["macro_f1"] * 100, width=w, label="Macro F1 (%)", color="#059669")
    b3 = ax.bar(x + w, tuned["roc_auc_ovr"] * 100, width=w, label="ROC-AUC (%)", color="#d97706")

    ax.bar_label(b1, fmt="%.1f", padding=2, fontsize=8)
    ax.bar_label(b2, fmt="%.1f", padding=2, fontsize=8)
    ax.bar_label(b3, fmt="%.1f", padding=2, fontsize=8)
    ax.set_xticks(x)
    ax.set_xticklabels(tuned["model"], rotation=12)
    ax.set_ylim(50, 106)
    ax.set_ylabel("Điểm đánh giá (%)")
    ax.set_title("Đối chứng hiệu năng 5 thuật toán trên tập Test độc lập (20%)")
    ax.legend()
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "model_comparison.png", dpi=300)
    plt.close()


def plot_confusion_and_roc(y_test: np.ndarray, y_pred: np.ndarray, y_prob: np.ndarray, classes: list[str], best_name: str) -> None:
    cm = confusion_matrix(y_test, y_pred)
    fig, ax = plt.subplots(figsize=(6.2, 5.2), dpi=300)
    sns.heatmap(cm, annot=True, fmt="d", cmap="Blues", xticklabels=classes, yticklabels=classes, ax=ax)
    ax.set_xlabel("AI Dự đoán")
    ax.set_ylabel("Nhãn thực tế")
    ax.set_title(f"Ma trận nhầm lẫn – {best_name}")
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "confusion_matrix_best.png", dpi=300)
    plt.close()

    y_bin = label_binarize(y_test, classes=list(range(len(classes))))
    fig, ax = plt.subplots(figsize=(6.8, 5.2), dpi=300)
    for idx, cls in enumerate(classes):
        fpr, tpr, _ = roc_curve(y_bin[:, idx], y_prob[:, idx])
        auc_val = roc_auc_score(y_bin[:, idx], y_prob[:, idx])
        ax.plot(fpr, tpr, lw=2, label=f"Lớp {cls} (AUC = {auc_val:.3f})")
    ax.plot([0, 1], [0, 1], "k--", alpha=0.5)
    ax.set_xlabel("False Positive Rate")
    ax.set_ylabel("True Positive Rate")
    ax.set_title(f"Đường cong ROC đa lớp (One-vs-Rest) – {best_name}")
    ax.legend(loc="lower right")
    ax.grid(alpha=0.3)
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "roc_curves_best.png", dpi=300)
    plt.close()


def plot_shap_figures(best_pipeline: ImbPipeline, X_test: pd.DataFrame, classes: list[str]) -> None:
    prep = best_pipeline.named_steps["prep"]
    clf = best_pipeline.named_steps["clf"]
    X_sample = X_test.iloc[:200].copy()
    X_trans = prep.transform(X_sample)
    if hasattr(X_trans, "toarray"):
        X_trans = X_trans.toarray()
    raw_names = list(prep.get_feature_names_out())
    if hasattr(clf, "augment_features"):
        X_trans = clf.augment_features(X_trans)
        raw_names = raw_names + list(getattr(clf, "DOMAIN_FEATURE_NAMES", []))
    feat_names = [FEATURE_LABELS_VI.get(n.split("__", 1)[-1], n.split("__", 1)[-1]) for n in raw_names]

    explainer = build_tree_explainer(clf)
    shap_vals = explainer.shap_values(X_trans)

    # Global bar chart across all classes
    mean_abs = np.zeros(X_trans.shape[1])
    for c_idx in range(len(classes)):
        c_mat = _extract_class_shap(shap_vals, c_idx, X_trans.shape[0], X_trans.shape[1])
        mean_abs += np.abs(c_mat).mean(axis=0)
    mean_abs /= len(classes)

    imp_df = pd.DataFrame({"feature": feat_names, "importance": mean_abs}).sort_values("importance", ascending=True).tail(15)
    fig, ax = plt.subplots(figsize=(8.5, 5.5), dpi=300)
    ax.barh(imp_df["feature"], imp_df["importance"], color="#2563eb")
    ax.set_xlabel("Trung bình |SHAP value| (Mức độ ảnh hưởng toàn cục)")
    ax.set_title("Top 15 yếu tố ảnh hưởng lớn nhất đến xếp loại nhân sự (SHAP Global)")
    ax.grid(axis="x", linestyle="--", alpha=0.35)
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "shap_global_summary.png", dpi=300)
    plt.close()

    # Sample Waterfall-style bar for 1 employee
    pred_0 = int(best_pipeline.predict(X_sample.iloc[[0]])[0])
    c_mat0 = _extract_class_shap(shap_vals, pred_0, X_trans.shape[0], X_trans.shape[1])[0]
    wf_df = pd.DataFrame({"feature": feat_names, "shap": c_mat0})
    wf_df["abs_shap"] = wf_df["shap"].abs()
    wf_df = wf_df.sort_values("abs_shap", ascending=False).head(10).iloc[::-1]

    fig, ax = plt.subplots(figsize=(8.2, 4.8), dpi=300)
    colors = ["#16a34a" if v >= 0 else "#dc2626" for v in wf_df["shap"]]
    ax.barh(wf_df["feature"], wf_df["shap"], color=colors)
    ax.axvline(0, color="#334155", linewidth=1)
    ax.set_xlabel(f"Đóng góp SHAP cho dự đoán Loại {classes[pred_0]}")
    ax.set_title(f"Giải thích cá nhân (SHAP Local) – Hồ sơ mẫu xếp loại {classes[pred_0]}")
    ax.grid(axis="x", linestyle="--", alpha=0.35)
    plt.tight_layout()
    plt.savefig(FIGURES_DIR / "shap_waterfall_sample.png", dpi=300)
    plt.close()


def benchmark_ibm_hr() -> pd.DataFrame | None:
    if not IBM_PATH.exists():
        return None
    df_ibm = pd.read_csv(IBM_PATH)
    y = (df_ibm["Attrition"] == "Yes").astype(int).values
    X = df_ibm.drop(columns=["Attrition"])
    num_cols = X.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = [c for c in X.columns if c not in num_cols]

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, stratify=y, random_state=42)
    prep = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), num_cols),
            ("cat", OneHotEncoder(handle_unknown="ignore", sparse_output=False), cat_cols),
        ]
    )

    models = {
        "Logistic Regression": LogisticRegression(max_iter=1000, random_state=42),
        "Decision Tree": DecisionTreeClassifier(max_depth=6, random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=200, max_depth=10, random_state=42, n_jobs=-1),
        "XGBoost": XGBClassifier(n_estimators=200, max_depth=4, learning_rate=0.05, eval_metric="logloss", random_state=42, n_jobs=-1),
        "LightGBM": LGBMClassifier(n_estimators=200, max_depth=6, learning_rate=0.05, random_state=42, verbose=-1, n_jobs=-1),
        "HR-Insight Net (Tự xây dựng)": HRInsightNetClassifier(hidden_1=144, hidden_2=72, lr=0.005, epochs=120, random_state=42),
        "HR-Insight Adaptive Hybrid": HRInsightAdaptiveHybrid(random_state=42),
    }
    rows = []
    for name, clf in models.items():
        pipe = ImbPipeline([("prep", prep), ("smote", SMOTE(random_state=42)), ("clf", clf)])
        pipe.fit(X_train, y_train)
        pred = pipe.predict(X_test)
        prob = pipe.predict_proba(X_test)[:, 1]
        rows.append(
            {
                "dataset": "IBM HR Analytics (n=1470)",
                "model": name,
                "accuracy": round(float(accuracy_score(y_test, pred)), 4),
                "macro_f1": round(float(f1_score(y_test, pred, average="macro")), 4),
                "roc_auc": round(float(roc_auc_score(y_test, prob)), 4),
            }
        )
    ibm_df = pd.DataFrame(rows).sort_values(by=["accuracy", "macro_f1"], ascending=[False, False]).reset_index(drop=True)
    ibm_df.to_csv(METRICS_DIR / "ibm_hr_benchmark.csv", index=False, encoding="utf-8-sig")
    return ibm_df


def main() -> None:
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    METRICS_DIR.mkdir(parents=True, exist_ok=True)

    df = pd.read_csv(DATA_PATH)
    plot_eda_comparison(df)

    le = LabelEncoder()
    le.fit(["A", "B", "C", "D"])
    classes = list(le.classes_)

    X = df[FEATURE_COLUMNS].copy()
    y = le.transform(df["xep_loai_ai"])

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, stratify=y, random_state=42
    )

    base_models = {
        "Logistic Regression": LogisticRegression(max_iter=1500, random_state=42),
        "Decision Tree": DecisionTreeClassifier(max_depth=8, random_state=42),
        "Random Forest": RandomForestClassifier(n_estimators=150, random_state=42, n_jobs=-1),
        "XGBoost": XGBClassifier(n_estimators=150, eval_metric="mlogloss", random_state=42, n_jobs=-1),
        "LightGBM": LGBMClassifier(n_estimators=150, random_state=42, verbose=-1, n_jobs=-1),
        "HR-Insight Net (Tự xây dựng)": HRInsightNetClassifier(hidden_1=128, hidden_2=64, lr=0.004, epochs=120, random_state=42),
        "HR-Insight Adaptive Hybrid": HRInsightAdaptiveHybrid(random_state=42),
    }

    records = []
    fitted_final: dict[str, tuple[ImbPipeline, dict]] = {}
    tuned_params_cache: dict[str, dict] = {}

    for name, clf in base_models.items():
        if name == "HR-Insight Adaptive Hybrid":
            clf = HRInsightAdaptiveHybrid(feature_names=NUMERIC_FEATURES, random_state=42)
        pipe = ImbPipeline([("prep", build_preprocessor()), ("smote", SMOTE(random_state=42)), ("clf", clf)])
        pipe.fit(X_train, y_train)
        metrics_base = evaluate_pipeline(pipe, X_test, y_test, classes)
        records.append(
            {
                "model": name,
                "stage": "Baseline",
                "accuracy": metrics_base["accuracy"],
                "macro_f1": metrics_base["macro_f1"],
                "macro_precision": metrics_base["macro_precision"],
                "macro_recall": metrics_base["macro_recall"],
                "roc_auc_ovr": metrics_base["roc_auc_ovr"],
                "test_infer_ms": metrics_base["test_infer_ms"],
            }
        )

        if name in {"Random Forest", "XGBoost", "LightGBM"}:
            best_params = tune_model_optuna(name, X_train, y_train, n_trials=12)
            tuned_params_cache[name] = best_params
            if name == "Random Forest":
                tuned_clf = RandomForestClassifier(**best_params, random_state=42, n_jobs=-1)
            elif name == "XGBoost":
                tuned_clf = XGBClassifier(**best_params, eval_metric="mlogloss", random_state=42, n_jobs=-1)
            else:
                tuned_clf = LGBMClassifier(**best_params, random_state=42, verbose=-1, n_jobs=-1)

            tuned_pipe = ImbPipeline([("prep", build_preprocessor()), ("smote", SMOTE(random_state=42)), ("clf", tuned_clf)])
            tuned_pipe.fit(X_train, y_train)
            metrics_tuned = evaluate_pipeline(tuned_pipe, X_test, y_test, classes)
            records.append(
                {
                    "model": name,
                    "stage": "Tuned/Final",
                    "accuracy": metrics_tuned["accuracy"],
                    "macro_f1": metrics_tuned["macro_f1"],
                    "macro_precision": metrics_tuned["macro_precision"],
                    "macro_recall": metrics_tuned["macro_recall"],
                    "roc_auc_ovr": metrics_tuned["roc_auc_ovr"],
                    "test_infer_ms": metrics_tuned["test_infer_ms"],
                }
            )
            fitted_final[name] = (tuned_pipe, metrics_tuned)
        else:
            records.append(
                {
                    "model": name,
                    "stage": "Tuned/Final",
                    "accuracy": metrics_base["accuracy"],
                    "macro_f1": metrics_base["macro_f1"],
                    "macro_precision": metrics_base["macro_precision"],
                    "macro_recall": metrics_base["macro_recall"],
                    "roc_auc_ovr": metrics_base["roc_auc_ovr"],
                    "test_infer_ms": metrics_base["test_infer_ms"],
                }
            )
            fitted_final[name] = (pipe, metrics_base)

    results_df = pd.DataFrame(records).sort_values(
        by=["stage", "macro_f1", "accuracy", "roc_auc_ovr"], ascending=[False, False, False, False]
    ).reset_index(drop=True)
    results_df.to_csv(METRICS_DIR / "model_comparison.csv", index=False, encoding="utf-8-sig")
    plot_model_comparison(results_df)

    # Chọn mô hình tốt nhất theo Macro F1-Score
    best_name = max(fitted_final.keys(), key=lambda k: fitted_final[k][1]["macro_f1"])
    best_pipe, best_metrics = fitted_final[best_name]

    plot_confusion_and_roc(y_test, best_metrics["y_pred"], best_metrics["y_prob"], classes, best_name)
    if best_name in {"Random Forest", "XGBoost", "LightGBM", "HR-Insight Adaptive Hybrid"}:
        plot_shap_figures(best_pipe, X_test, classes)

    joblib.dump(best_pipe, MODELS_DIR / "best_model_pipeline.joblib")
    joblib.dump(le, MODELS_DIR / "label_encoder.joblib")

    # Lưu Kiểm định công bằng (Fairness Audit) & Phân phối chuẩn phát hiện Trôi dữ liệu (PSI)
    fairness = compute_fairness_audit(X_test, y_test, best_metrics["y_pred"], classes)
    with open(METRICS_DIR / "fairness_audit.json", "w", encoding="utf-8") as f:
        json.dump(fairness, f, ensure_ascii=False, indent=2)

    drift_ref = build_drift_reference(X_train)
    with open(MODELS_DIR / "drift_reference.json", "w", encoding="utf-8") as f:
        json.dump(drift_ref, f, ensure_ascii=False, indent=2)

    best_clf = best_pipe.named_steps["clf"]
    cls_report = classification_report(y_test, best_metrics["y_pred"], target_names=classes, output_dict=True)
    metadata = {
        "best_model": best_name,
        "classes": classes,
        "feature_columns": FEATURE_COLUMNS,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "calibration": {
            "temperature": round(float(getattr(best_clf, "temperature_", 1.0)), 4),
            "class_multipliers": [round(float(x), 4) for x in getattr(best_clf, "class_multipliers_", [1, 1, 1, 1])],
            "log_loss": best_metrics["log_loss"],
            "brier_score": best_metrics["brier_score"],
        },
        "test_metrics": {
            "accuracy": best_metrics["accuracy"],
            "macro_f1": best_metrics["macro_f1"],
            "macro_precision": best_metrics["macro_precision"],
            "macro_recall": best_metrics["macro_recall"],
            "roc_auc_ovr": best_metrics["roc_auc_ovr"],
            "log_loss": best_metrics["log_loss"],
            "brier_score": best_metrics["brier_score"],
        },
        "classification_report": cls_report,
    }
    with open(MODELS_DIR / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)

    ibm_df = benchmark_ibm_hr()

    print("\n=== MODEL COMPARISON (FINAL STAGE) ===")
    print(results_df[results_df["stage"] == "Tuned/Final"].to_string(index=False))
    print(f"\nBEST MODEL SELECTED: {best_name} | Accuracy={best_metrics['accuracy']:.4f} | Macro-F1={best_metrics['macro_f1']:.4f}")
    if ibm_df is not None:
        print("\n=== IBM HR ANALYTICS BENCHMARK ===")
        print(ibm_df.to_string(index=False))


if __name__ == "__main__":
    main()
