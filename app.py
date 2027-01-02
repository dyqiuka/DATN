"""
Entry point triển khai Backend FastAPI lên Hugging Face Spaces (Gradio + ZeroGPU Free).
Giữ nguyên toàn bộ đường dẫn REST API (/health, /api/login, /predict/*, /records, /forms/*, /docs).
"""

from __future__ import annotations

import os

import uvicorn

try:
    import spaces  # type: ignore

    @spaces.GPU
    def _zerogpu_ready() -> str:
        return "HR-Insight AI Ready"
except Exception:
    def _zerogpu_ready() -> str:
        return "HR-Insight AI Ready"

from src.api.main import app as fastapi_app

try:
    import gradio as gr  # type: ignore

    with gr.Blocks(title="HR-Insight AI API") as _status_ui:
        gr.Markdown(
            "## HR-Insight AI API\n"
            "Backend FastAPI + PostgreSQL đang hoạt động. Kiểm tra `/health` hoặc mở `/docs`."
        )
        _btn = gr.Button("Kiểm tra")
        _out = gr.Textbox(label="Trạng thái")
        _btn.click(fn=_zerogpu_ready, outputs=_out)

    app = gr.mount_gradio_app(fastapi_app, _status_ui, path="/ui")
except Exception:
    app = fastapi_app


if __name__ == "__main__":
    # Cố định cổng 7860 theo chuẩn Hugging Face Spaces (tránh biến môi trường PORT=7861 nội bộ của ZeroGPU)
    uvicorn.run(app, host="0.0.0.0", port=7860)
