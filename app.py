"""
Entry point triển khai Backend FastAPI lên Hugging Face Spaces (Gradio SDK Free — 2 vCPU / 16GB RAM).
Giữ nguyên toàn bộ đường dẫn REST API (/health, /api/login, /predict/*, /records, /forms/*, /docs).
"""

from __future__ import annotations

import os

import uvicorn

from src.api.main import app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", os.environ.get("GRADIO_SERVER_PORT", "7860")))
    uvicorn.run(app, host="0.0.0.0", port=port)
