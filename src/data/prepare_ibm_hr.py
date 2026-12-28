"""
Chuẩn bị tập dữ liệu đối chứng chuẩn quốc tế IBM HR Analytics (1.470 bản ghi).

Nếu không tải được từ mạng hoặc chưa có sẵn file cục bộ, script thông báo rõ
và không giả mạo dữ liệu.
"""

from __future__ import annotations

from pathlib import Path
import urllib.request
import pandas as pd


ROOT_DIR = Path(__file__).resolve().parents[2]
IBM_RAW_PATH = ROOT_DIR / "data" / "raw" / "WA_Fn-UseC_-HR-Employee-Attrition.csv"
IBM_CLEAN_PATH = ROOT_DIR / "data" / "processed" / "ibm_hr_clean.csv"

IBM_MIRRORS = [
    "https://raw.githubusercontent.com/IBM/employee-attrition-aif360/master/data/emp_attrition.csv",
    "https://raw.githubusercontent.com/nileshely/IBM-HR-Employee-Attrition/master/WA_Fn-UseC_-HR-Employee-Attrition.csv",
]


def prepare_ibm_hr() -> Path | None:
    IBM_RAW_PATH.parent.mkdir(parents=True, exist_ok=True)
    IBM_CLEAN_PATH.parent.mkdir(parents=True, exist_ok=True)

    if not IBM_RAW_PATH.exists():
        downloaded = False
        for url in IBM_MIRRORS:
            try:
                print(f"Downloading IBM HR Analytics from {url} ...")
                urllib.request.urlretrieve(url, IBM_RAW_PATH)
                downloaded = True
                break
            except Exception as exc:
                print(f"Mirror failed ({url}): {exc}")
        if not downloaded:
            print("WARNING: Could not download IBM HR Analytics dataset automatically.")
            return None

    df = pd.read_csv(IBM_RAW_PATH)
    # Loại bỏ các cột hằng số không mang thông tin
    drop_cols = [c for c in ["EmployeeCount", "StandardHours", "Over18", "EmployeeNumber"] if c in df.columns]
    df_clean = df.drop(columns=drop_cols).drop_duplicates().reset_index(drop=True)
    df_clean.to_csv(IBM_CLEAN_PATH, index=False, encoding="utf-8-sig")
    print(f"IBM HR clean saved: {df_clean.shape} -> {IBM_CLEAN_PATH}")
    return IBM_CLEAN_PATH


if __name__ == "__main__":
    prepare_ibm_hr()
