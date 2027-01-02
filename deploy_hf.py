"""
Script đẩy Backend HR-Insight AI lên Hugging Face Spaces bằng API chính thức (tự động xử lý Xet/LFS cho file .joblib).
Chạy: python deploy_hf.py
"""

from __future__ import annotations

import getpass
from pathlib import Path

from huggingface_hub import HfApi, get_token, login

REPO_ID = "khuongduyhltb/hr-insight-ai-api"
ROOT_DIR = Path(__file__).resolve().parent

ALLOW_PATTERNS = [
    "README.md",
    "app.py",
    "requirements.txt",
    "packages.txt",
    "src/**",
    "models/**",
    "backend/**",
    "reports/metrics/**",
    "data/processed/**",
    "data/demo/**",
    "data/evaluation_cycle.json",
    "data/commitments.json",
]

IGNORE_PATTERNS = [
    "**/__pycache__/**",
    "**/*.pyc",
    "data/hr_insight.db",
    "data/audit_logs.json",
    "frontend-web/**",
    "tests/**",
    ".git/**",
    "*.pptx",
]


def main() -> None:
    print(f"=== Đẩy Backend HR-Insight AI lên Hugging Face Space: {REPO_ID} ===")
    token = get_token()
    if not token:
        token = getpass.getpass("Dán Hugging Face Write Token (hf_...) rồi nhấn Enter (sẽ lưu cho lần sau): ").strip()
        if not token:
            print("Lỗi: Bạn chưa nhập token.")
            return
        try:
            login(token=token, add_to_git_credential=False)
        except Exception:
            pass
    else:
        print("Đã tự động dùng lại Hugging Face Token đã lưu trên máy.")

    api = HfApi(token=token)
    print("Đang tải mã nguồn & mô hình (.joblib qua Xet/LFS) lên Hugging Face Space...")
    commit = api.upload_folder(
        folder_path=str(ROOT_DIR),
        repo_id=REPO_ID,
        repo_type="space",
        allow_patterns=ALLOW_PATTERNS,
        ignore_patterns=IGNORE_PATTERNS,
        commit_message="Deploy HR-Insight AI Backend (FastAPI + ML + PostgreSQL)",
    )
    print("\nTHÀNH CÔNG! Link commit:", commit.commit_url)
    print(f"Theo dõi build tại: https://huggingface.co/spaces/{REPO_ID}")
    print("Khi chuyển xanh Running, kiểm tra API tại: https://khuongduyhltb-hr-insight-ai-api.hf.space/health")


if __name__ == "__main__":
    main()
