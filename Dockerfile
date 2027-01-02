# Dockerfile tối ưu cho Hugging Face Spaces (CPU Basic 2 vCPU / 16GB RAM - Miễn phí)
# Đồng thời tương thích Render / Railway / Docker cục bộ qua biến môi trường PORT
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=7860

# Thư viện hệ thống cho LightGBM / XGBoost (OpenMP) và PostgreSQL (libpq)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    libpq5 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Tạo user không phải root (bắt buộc theo chuẩn Hugging Face Spaces UID 1000)
RUN useradd -m -u 1000 user
WORKDIR /app

# Cài đặt thư viện Python trước để tận dụng Docker build cache
COPY --chown=user:user requirements-server.txt /app/requirements-server.txt
RUN pip install --upgrade pip && pip install -r /app/requirements-server.txt

# Copy mã nguồn backend, mô hình đã huấn luyện, dữ liệu chuẩn hóa và báo cáo benchmark
COPY --chown=user:user src /app/src
COPY --chown=user:user models /app/models
COPY --chown=user:user data /app/data
COPY --chown=user:user reports /app/reports
COPY --chown=user:user backend /app/backend

# Bảo đảm không dùng file SQLite cục bộ cũ khi khởi động trên cloud
RUN rm -f /app/data/hr_insight.db \
    && mkdir -p /app/data /app/models /app/reports \
    && chown -R user:user /app

USER user
EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=10s --start-period=45s --retries=3 \
    CMD curl -f http://localhost:${PORT:-7860}/health || exit 1

CMD ["sh", "-c", "uvicorn src.api.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
