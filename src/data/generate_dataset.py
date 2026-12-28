"""
Bộ sinh dữ liệu mô phỏng đánh giá nhân sự định kỳ 12 tháng (HR-Insight AI).

Kết hợp sát nghiệp vụ biểu mẫu BM.ĐGXLNS.01 / BM02 (Hacom Holdings):
- Phần I (20%): Tinh thần, tác phong làm việc (5 tiêu chí kỷ luật/chuyên cần)
- Phần II (80%): Các công việc chuyên môn (KPI, tỷ lệ trễ hạn, số đầu việc)
- Luồng 3 cấp: Tự đánh giá -> Người kiểm tra -> CBQL + Đánh giá chéo 360 độ
- Chuỗi 12 tháng (Tháng 01/2026 - 12/2026) cho 180 nhân sự (2.160 bản ghi)
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd


ROOT_DIR = Path(__file__).resolve().parents[2]
RAW_DIR = ROOT_DIR / "data" / "raw"
PROCESSED_DIR = ROOT_DIR / "data" / "processed"
DEMO_DIR = ROOT_DIR / "data" / "demo"

UNITS = [
    ("Công ty CPĐT Hacom Holdings", ["Ban Đầu tư", "Ban Kinh tế Kỹ thuật", "Văn phòng TCT", "Ban Tổng giám đốc"]),
    ("Công ty CP Năng lượng Hacom", ["Phòng Hành chính Nhân sự", "Phòng Kỹ thuật Vận hành"]),
    ("Công ty CP Đầu tư và Xây lắp Bình Sơn", ["Phòng Vật tư Thiết bị", "BCH Công trường K2"]),
]

HO_LIST = [
    "Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ",
    "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Đậu", "Cao", "Hà",
]
DEM_NAM = ["Văn", "Minh", "Đức", "Quốc", "Xuân", "Hoàng", "Tuấn", "Khương", "Trung"]
TEN_NAM = ["Duy", "Quang", "Thủy", "Nhật", "Đại", "Thắng", "Quyết", "Thịnh", "Hùng", "Long", "Nam", "Lâm"]
DEM_NU = ["Thị", "Ngọc", "Phương", "Khánh", "Thanh", "Như", "Minh"]
TEN_NU = ["Thảo", "Hằng", "Mai", "Hoa", "Dung", "Linh", "Quỳnh", "Thắm", "Trang", "Lan"]

FEATURE_COLUMNS = [
    "diem_phan_1",
    "diem_phan_2",
    "ty_le_hoan_thanh_kpi",
    "ty_le_tre_han",
    "ty_le_dung_han",
    "so_ngay_di_muon",
    "so_ngay_nghi_khong_phep",
    "vi_pham_ky_luat",
    "so_dau_viec_chuyen_mon",
    "gio_dao_tao",
    "diem_tu_danh_gia",
    "diem_nguoi_kiem_tra",
    "diem_cbql",
    "diem_360_dong_nghiep",
    "diem_ky_truoc",
    "bien_dong_diem_1t",
    "xu_huong_3_thang",
    "do_lech_tu_cham_cbql",
    "do_lech_quan_ly_360",
    "don_vi",
    "phong_ban",
    "cap_bac",
]

NUMERIC_FEATURES = [
    "diem_phan_1",
    "diem_phan_2",
    "ty_le_hoan_thanh_kpi",
    "ty_le_tre_han",
    "ty_le_dung_han",
    "so_ngay_di_muon",
    "so_ngay_nghi_khong_phep",
    "vi_pham_ky_luat",
    "so_dau_viec_chuyen_mon",
    "gio_dao_tao",
    "diem_tu_danh_gia",
    "diem_nguoi_kiem_tra",
    "diem_cbql",
    "diem_360_dong_nghiep",
    "diem_ky_truoc",
    "bien_dong_diem_1t",
    "xu_huong_3_thang",
    "do_lech_tu_cham_cbql",
    "do_lech_quan_ly_360",
]

CATEGORICAL_FEATURES = ["don_vi", "phong_ban", "cap_bac"]


def _traditional_grade(score: float) -> str:
    if score >= 85:
        return "A"
    if score >= 75:
        return "B"
    if score >= 65:
        return "C"
    return "D"


def _compute_true_ai_grade(row: dict) -> tuple[str, float]:
    """
    Tính điểm năng lực thực chất phi tuyến (ground-truth cho bài toán phân loại A/B/C/D).
    Phản ánh các tương tác đa chiều phi tuyến mà công thức cộng tuyến tính bỏ sót.
    """
    # Tương tác phi tuyến: KPI chỉ phát huy giá trị thực khi tỷ lệ đúng hạn & 360° đồng đều
    kpi_effective = row["ty_le_hoan_thanh_kpi"] * (1.0 - 0.008 * max(0.0, row["ty_le_tre_han"] - 12.0))
    synergy_360 = np.sqrt(max(1.0, row["diem_phan_2"] * row["diem_360_dong_nghiep"]))

    base = (
        0.30 * kpi_effective
        + 0.28 * synergy_360
        + 0.22 * row["diem_cbql"]
        + 0.20 * row["diem_phan_1"]
    )

    # Phạt tương tác đa điều kiện (phi tuyến)
    penalty = 0.0
    if row["ty_le_tre_han"] > 18 and row["diem_360_dong_nghiep"] < 78:
        penalty += 9.5  # KPI ảo: chạy số nhưng trễ hạn & đồng nghiệp đánh giá thấp
    elif row["ty_le_tre_han"] > 22:
        penalty += 6.0

    if row["do_lech_tu_cham_cbql"] > 6 and row["diem_360_dong_nghiep"] < 76:
        penalty += 6.5  # Ngộ nhận tự chấm cao trong khi tập thể đánh giá thấp

    if row["so_ngay_di_muon"] >= 3 or row["so_ngay_nghi_khong_phep"] >= 1:
        penalty += 5.5 + 2.5 * row["so_ngay_nghi_khong_phep"]

    if row["vi_pham_ky_luat"] == 1:
        penalty += 15.0

    if row["xu_huong_3_thang"] < -3.5 and row["bien_dong_diem_1t"] < -3.0:
        penalty += 6.0  # Tụt phong độ liên tiếp

    bonus = 2.5 if (row["gio_dao_tao"] >= 8 and row["ty_le_tre_han"] <= 12) else 0.0
    if row["ty_le_hoan_thanh_kpi"] >= 96 and row["diem_360_dong_nghiep"] >= 86 and row["so_ngay_di_muon"] <= 1:
        bonus += 3.0

    latent_score = base - penalty + bonus
    if latent_score >= 87.0:
        return "A", round(latent_score, 2)
    if latent_score >= 78.0:
        return "B", round(latent_score, 2)
    if latent_score >= 67.5:
        return "C", round(latent_score, 2)
    return "D", round(latent_score, 2)


def generate_employees(n_employees: int = 180, seed: int = 42) -> list[dict]:
    rng = np.random.default_rng(seed)
    employees = []
    # Phân nhóm hồ sơ thực tế: 30% xuất sắc ổn định, 35% khá tốt, 20% tụt phong độ/ẩn rủi ro, 15% cần cải thiện
    archetypes = rng.choice(
        ["high_performer", "solid_b", "hidden_risk_or_slump", "struggling"],
        size=n_employees,
        p=[0.30, 0.35, 0.20, 0.15],
    )

    for idx in range(n_employees):
        unit_idx = idx % len(UNITS)
        don_vi, depts = UNITS[unit_idx]
        phong_ban = depts[idx % len(depts)]
        is_male = rng.random() < 0.55
        if is_male:
            ho_ten = f"{rng.choice(HO_LIST)} {rng.choice(DEM_NAM)} {rng.choice(TEN_NAM)}"
        else:
            ho_ten = f"{rng.choice(HO_LIST)} {rng.choice(DEM_NU)} {rng.choice(TEN_NU)}"

        prefix = "HC" if unit_idx == 0 else ("EN" if unit_idx == 1 else "BS")
        ma_nv = f"{prefix}{idx + 1:05d}"
        cap_bac = "Phó phòng/Ban trở lên" if rng.random() < 0.18 else "Nhân viên/Chuyên viên"
        mau_bieu = "BM02" if cap_bac == "Phó phòng/Ban trở lên" else "BM.ĐGXLNS.01"

        employees.append(
            {
                "ma_nv": ma_nv,
                "ho_ten": ho_ten,
                "don_vi": don_vi,
                "phong_ban": phong_ban,
                "cap_bac": cap_bac,
                "mau_bieu": mau_bieu,
                "archetype": str(archetypes[idx]),
                "slump_start_month": int(rng.integers(5, 10)),
            }
        )
    return employees


def generate_12_months_dataset(n_employees: int = 180, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    employees = generate_employees(n_employees=n_employees, seed=seed)
    rows = []

    for emp in employees:
        arch = emp["archetype"]
        slump_m = emp["slump_start_month"]
        history_scores: list[float] = []

        for month in range(1, 13):
            if arch == "high_performer":
                kpi = rng.normal(99.0, 4.0)
                tre_han = rng.normal(6.0, 3.5)
                di_muon = rng.poisson(0.4)
                nghi_kp = 0
                vi_pham = 0
                p1 = rng.normal(93.0, 3.0)
                p2 = rng.normal(92.0, 3.5)
                peer_360 = rng.normal(89.0, 4.0)
                dao_tao = rng.normal(10.0, 3.0)
                tu_cham_bias = rng.normal(1.5, 1.8)
            elif arch == "solid_b":
                kpi = rng.normal(87.0, 5.0)
                tre_han = rng.normal(13.0, 4.5)
                di_muon = rng.poisson(1.1)
                nghi_kp = 1 if rng.random() < 0.05 else 0
                vi_pham = 0
                p1 = rng.normal(84.0, 4.5)
                p2 = rng.normal(83.0, 4.5)
                peer_360 = rng.normal(80.0, 5.0)
                dao_tao = rng.normal(7.0, 3.0)
                tu_cham_bias = rng.normal(3.5, 2.5)
            elif arch == "hidden_risk_or_slump":
                # Trước tháng slump_m làm tốt, sau đó tụt dần hoặc giữ KPI cao nhưng trễ hạn/360 xấu
                decay = max(0, month - slump_m) * 2.3
                kpi = rng.normal(93.0 - decay * 0.7, 5.5)
                tre_han = rng.normal(17.0 + decay * 1.4, 5.0)
                di_muon = rng.poisson(1.6 + decay * 0.15)
                nghi_kp = 1 if (month >= slump_m and rng.random() < 0.18) else 0
                vi_pham = 1 if (month >= slump_m + 2 and rng.random() < 0.10) else 0
                p1 = rng.normal(86.0 - decay * 0.8, 4.5)
                p2 = rng.normal(88.0 - decay * 0.7, 4.5)
                peer_360 = rng.normal(74.0 - decay * 1.1, 6.0)
                dao_tao = rng.normal(4.5, 2.5)
                tu_cham_bias = rng.normal(7.5, 3.0)  # Tự chấm cao hơn thực tế
            else:  # struggling
                kpi = rng.normal(69.0, 6.5)
                tre_han = rng.normal(29.0, 6.5)
                di_muon = rng.poisson(3.2)
                nghi_kp = rng.choice([0, 1, 2], p=[0.6, 0.3, 0.1])
                vi_pham = 1 if rng.random() < 0.18 else 0
                p1 = rng.normal(68.0, 6.0)
                p2 = rng.normal(67.0, 6.0)
                peer_360 = rng.normal(64.0, 6.0)
                dao_tao = rng.normal(2.5, 2.0)
                tu_cham_bias = rng.normal(9.0, 3.5)

            kpi = float(np.clip(kpi, 50, 115))
            tre_han = float(np.clip(tre_han, 0, 50))
            dung_han = float(round(100.0 - tre_han, 2))
            di_muon = int(np.clip(di_muon, 0, 10))
            nghi_kp = int(np.clip(nghi_kp, 0, 4))
            p1 = float(np.clip(p1, 45, 100))
            p2 = float(np.clip(p2, 45, 100))
            peer_360 = float(np.clip(peer_360, 40, 100))
            dao_tao = float(np.clip(dao_tao, 0, 24))
            so_dau_viec = int(rng.integers(4, 10))

            diem_cbql = float(np.clip(0.2 * p1 + 0.8 * p2 + rng.normal(0, 1.5), 45, 99))
            diem_nguoi_kiem_tra = float(np.clip(diem_cbql + rng.normal(1.2, 1.5), 45, 99))
            diem_tu_danh_gia = float(np.clip(diem_cbql + tu_cham_bias, 50, 100))

            # Truyền thống: thiên kiến cào bằng (cộng cơ học + nương tay)
            diem_truyen_thong = float(np.clip(0.2 * p1 + 0.8 * p2 + 2.5, 50, 99))
            xep_loai_truyen_thong = _traditional_grade(diem_truyen_thong)

            diem_ky_truoc = history_scores[-1] if history_scores else diem_cbql
            bien_dong_1t = diem_cbql - diem_ky_truoc
            avg_3t = float(np.mean(history_scores[-3:])) if history_scores else diem_cbql
            xu_huong_3t = diem_cbql - avg_3t
            history_scores.append(diem_cbql)

            record = {
                "ma_nv": emp["ma_nv"],
                "ho_ten": emp["ho_ten"],
                "don_vi": emp["don_vi"],
                "phong_ban": emp["phong_ban"],
                "cap_bac": emp["cap_bac"],
                "mau_bieu": emp["mau_bieu"],
                "thang": month,
                "nam": 2026,
                "ky_danh_gia": f"{month:02d}/2026",
                "diem_phan_1": round(p1, 2),
                "diem_phan_2": round(p2, 2),
                "ty_le_hoan_thanh_kpi": round(kpi, 2),
                "ty_le_tre_han": round(tre_han, 2),
                "ty_le_dung_han": dung_han,
                "so_ngay_di_muon": di_muon,
                "so_ngay_nghi_khong_phep": nghi_kp,
                "vi_pham_ky_luat": int(vi_pham),
                "so_dau_viec_chuyen_mon": so_dau_viec,
                "gio_dao_tao": round(dao_tao, 1),
                "diem_tu_danh_gia": round(diem_tu_danh_gia, 2),
                "diem_nguoi_kiem_tra": round(diem_nguoi_kiem_tra, 2),
                "diem_cbql": round(diem_cbql, 2),
                "diem_360_dong_nghiep": round(peer_360, 2),
                "diem_ky_truoc": round(diem_ky_truoc, 2),
                "bien_dong_diem_1t": round(bien_dong_1t, 2),
                "xu_huong_3_thang": round(xu_huong_3t, 2),
                "do_lech_tu_cham_cbql": round(diem_tu_danh_gia - diem_cbql, 2),
                "do_lech_quan_ly_360": round(diem_cbql - peer_360, 2),
                "diem_truyen_thong": round(diem_truyen_thong, 2),
                "xep_loai_truyen_thong": xep_loai_truyen_thong,
            }

            grade_ai, latent_score = _compute_true_ai_grade(record)
            record["diem_thuc_chat_ai"] = latent_score
            record["xep_loai_ai"] = grade_ai
            record["canh_bao_phong_do"] = int(
                bien_dong_1t <= -4.5
                or xu_huong_3t <= -4.0
                or grade_ai == "D"
                or (grade_ai == "C" and tre_han > 24)
            )
            rows.append(record)

    return pd.DataFrame(rows)


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    DEMO_DIR.mkdir(parents=True, exist_ok=True)

    df = generate_12_months_dataset(n_employees=180, seed=42)
    raw_path = RAW_DIR / "hr_eval_12months_raw.csv"
    proc_path = PROCESSED_DIR / "hr_eval_12months_processed.csv"
    demo_path = DEMO_DIR / "demo_180_nhan_su_T12_2026.csv"

    df.to_csv(raw_path, index=False, encoding="utf-8-sig")
    df.to_csv(proc_path, index=False, encoding="utf-8-sig")

    # File demo cuối kỳ (Tháng 12/2026 + thêm 20 nhân sự biến động để tròn 200 hồ sơ kiểm thử < 3s)
    df_t12 = df[df["thang"] == 12].copy()
    df_extra = df[df["thang"] == 11].sample(n=20, random_state=42).copy()
    df_extra["ma_nv"] = [f"HC{181 + i:05d}" for i in range(20)]
    df_extra["thang"] = 12
    df_extra["ky_danh_gia"] = "12/2026"
    df_demo_200 = pd.concat([df_t12, df_extra], ignore_index=True)
    df_demo_200.to_csv(demo_path, index=False, encoding="utf-8-sig")

    print(f"Generated dataset: {len(df)} rows ({df['ma_nv'].nunique()} employees x 12 months)")
    print("AI Grade distribution:\n", df["xep_loai_ai"].value_counts().sort_index())
    print("Traditional Grade distribution:\n", df["xep_loai_truyen_thong"].value_counts().sort_index())
    print(f"Saved demo 200 rows -> {demo_path}")


if __name__ == "__main__":
    main()
