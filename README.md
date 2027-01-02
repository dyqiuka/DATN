---
title: HR-Insight AI API
emoji: 📊
colorFrom: blue
colorTo: indigo
sdk: gradio
sdk_version: 5.23.0
python_version: "3.12"
app_file: app.py
pinned: false
---

# HR-Insight AI

**Hệ thống AI Hỗ trợ Đánh giá Định kỳ Chất lượng Nhân sự Doanh nghiệp (Explainable People Analytics)**

- **Đề tài ĐATN:** Xây dựng AI Model trong đánh giá định kỳ chất lượng nhân sự của doanh nghiệp
- **Sinh viên thực hiện:** Bùi Khương Duy (MSV: 1771020212 – Lớp CNTT17-13, Trường Đại học Đại Nam)
- **Giảng viên hướng dẫn:** TS. Trần Đăng Công

## Kiến trúc thư mục

```text
HR-Insight AI/
├── data/
│   ├── raw/            # Dữ liệu gốc (IBM HR Analytics & dữ liệu mô phỏng thô)
│   ├── processed/      # Dữ liệu sạch đã trích xuất đặc trưng 12 tháng
│   └── demo/           # Tệp CSV mẫu (200 nhân sự) để demo trước Hội đồng
├── models/             # Mô hình tối ưu (.joblib), Pipeline & Metadata
├── reports/
│   ├── figures/        # Biểu đồ EDA, Confusion Matrix, ROC, SHAP (chèn vào LaTeX)
│   └── metrics/        # Bảng so sánh 5 thuật toán (.csv, .json)
├── src/
│   ├── data/           # Bộ sinh dữ liệu 12 tháng (BM.ĐGXLNS.01) & tiền xử lý IBM HR
│   ├── ml/             # Huấn luyện, Optuna tuning, đánh giá & SHAP Explainer
│   ├── db/             # SQLite + SQLAlchemy ORM lưu kỳ đánh giá & lịch sử AI
│   ├── api/            # FastAPI RESTful Service
│   └── assistant/      # HR-Insight Copilot (hỏi đáp nhân sự offline + tùy chọn LLM API)
├── frontend/           # Web Dashboard Streamlit 4 màn hình
└── tests/              # Kiểm thử tự động Pytest
```

## Hướng dẫn chạy nhanh

```bash
# 1. Cài đặt thư viện
pip install -r requirements.txt

# 2. Sinh dữ liệu mô phỏng 12 tháng & chuẩn bị dữ liệu
python -m src.data.generate_dataset

# 3. Huấn luyện đối chứng 5 mô hình + tối ưu Optuna + xuất biểu đồ SHAP
python -m src.ml.train_and_evaluate

# 4. Khởi động FastAPI Backend
uvicorn src.api.main:app --reload --port 8000

# 5. Khởi động Web Dashboard Streamlit
streamlit run frontend/app.py
```
