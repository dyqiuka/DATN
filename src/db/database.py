"""
Cơ sở dữ liệu SQLAlchemy (hỗ trợ kép: PostgreSQL Cloud qua DATABASE_URL và SQLite cục bộ).

Bao gồm đầy đủ các bảng nghiệp vụ của hệ thống đánh giá nhân sự doanh nghiệp:
1. evaluation_criteria: Quản trị tiêu chí đánh giá (Thêm/Sửa/Xóa động)
2. employee_profiles: Hồ sơ nhân sự & cấu trúc đơn vị/phòng ban (Thêm/Sửa/Xóa)
3. evaluation_records: Phiếu đánh giá định kỳ 12 tháng + kết quả AI & SHAP
4. evaluation_task_items: Chi tiết các đầu việc chuyên môn Phần II trong từng phiếu
5. app_kv_store: Kho lưu trữ cấu hình bền vững (kỳ đánh giá, audit logs, cam kết) trên Cloud DB
"""

from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Generator

import pandas as pd
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, inspect
from sqlalchemy.orm import Session, declarative_base, relationship, sessionmaker

ROOT_DIR = Path(__file__).resolve().parents[2]
DB_PATH = ROOT_DIR / "data" / "hr_insight.db"
PROCESSED_CSV = ROOT_DIR / "data" / "processed" / "hr_eval_12months_processed.csv"


def normalize_database_url(raw_url: str | None) -> str:
    """Chuẩn hóa chuỗi kết nối DB (tự đổi postgres:// -> postgresql:// cho SQLAlchemy 2)."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        return f"sqlite:///{DB_PATH.as_posix()}"
    if cleaned.startswith("postgres://"):
        return "postgresql://" + cleaned[len("postgres://") :]
    return cleaned


DATABASE_URL = normalize_database_url(os.getenv("DATABASE_URL"))
IS_SQLITE = DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
else:
    engine = create_engine(
        DATABASE_URL,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=10,
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

DEFAULT_PART1_CRITERIA = [
    ("Phần I - Tác phong (20%)", "1. Thực hiện công tác báo cáo theo quy định", "Hàng tháng", 3, "Nộp báo cáo định kỳ đúng hạn, đầy đủ nội dung."),
    ("Phần I - Tác phong (20%)", "2. Hợp tác, phối hợp trong công việc và với khách hàng", "Hàng tháng", 2, "Thái độ phối hợp nội bộ và hỗ trợ khách hàng."),
    ("Phần I - Tác phong (20%)", "3. Thực hiện quy định về giờ giấc làm việc", "Hàng tháng", 3, "Chấp hành giờ làm việc, không đi muộn về sớm."),
    ("Phần I - Tác phong (20%)", "4. Thực hiện quy định nghỉ phép", "Hàng tháng", 3, "Xin phép đúng quy trình, bàn giao công việc khi nghỉ."),
    ("Phần I - Tác phong (20%)", "5. Thực hiện các nội dung khác về nội quy lao động / kỷ luật", "Hàng tháng", 2, "Tuân thủ nội quy lao động và văn hóa doanh nghiệp."),
]


class EvaluationCriterion(Base):
    __tablename__ = "evaluation_criteria"

    id = Column(Integer, primary_key=True, index=True)
    nhom = Column(String(64), nullable=False, default="Phần I - Tác phong (20%)")
    ten_tieu_chi = Column(String(255), nullable=False)
    tan_suat = Column(String(32), default="Hàng tháng")
    trong_so = Column(Integer, default=2)
    mo_ta = Column(Text, default="")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class EmployeeProfile(Base):
    __tablename__ = "employee_profiles"

    id = Column(Integer, primary_key=True, index=True)
    ma_nv = Column(String(32), unique=True, index=True, nullable=False)
    ho_ten = Column(String(128), nullable=False)
    gioi_tinh = Column(String(16), default="Nam")
    ngay_sinh = Column(String(32), default="1995-05-15")
    email = Column(String(128), default="")
    so_dien_thoai = Column(String(32), default="")
    ngay_vao_lam = Column(String(32), default="2023-03-01")
    don_vi = Column(String(128), index=True, nullable=False)
    phong_ban = Column(String(128), index=True, nullable=False)
    chuc_danh = Column(String(128), default="Chuyên viên")
    cap_bac = Column(String(64), default="Nhân viên/Chuyên viên")
    trinh_do = Column(String(64), default="Đại học")
    trang_thai_lam_viec = Column(String(32), default="Đang làm việc")
    mau_bieu = Column(String(32), default="BM.ĐGXLNS.01")
    nguoi_kiem_tra = Column(String(128), default="Nguyễn Minh Quang")
    cbql_truc_tiep = Column(String(128), default="Đoàn Xuân Thủy")
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class EvaluationRecord(Base):
    __tablename__ = "evaluation_records"

    id = Column(Integer, primary_key=True, index=True)
    ma_nv = Column(String(32), index=True, nullable=False)
    ho_ten = Column(String(128), nullable=False)
    don_vi = Column(String(128), index=True, nullable=False)
    phong_ban = Column(String(128), index=True, nullable=False)
    cap_bac = Column(String(64), nullable=False)
    mau_bieu = Column(String(32), default="BM.ĐGXLNS.01")
    thang = Column(Integer, index=True, nullable=False)
    nam = Column(Integer, index=True, default=2026)
    ky_danh_gia = Column(String(16), index=True, nullable=False)

    diem_phan_1 = Column(Float, nullable=False)
    diem_phan_2 = Column(Float, nullable=False)
    ty_le_hoan_thanh_kpi = Column(Float, nullable=False)
    ty_le_tre_han = Column(Float, nullable=False)
    ty_le_dung_han = Column(Float, nullable=False)
    so_ngay_di_muon = Column(Integer, default=0)
    so_ngay_nghi_khong_phep = Column(Integer, default=0)
    vi_pham_ky_luat = Column(Integer, default=0)
    so_dau_viec_chuyen_mon = Column(Integer, default=5)
    gio_dao_tao = Column(Float, default=0.0)

    diem_tu_danh_gia = Column(Float, nullable=False)
    diem_nguoi_kiem_tra = Column(Float, nullable=False)
    diem_cbql = Column(Float, nullable=False)
    diem_360_dong_nghiep = Column(Float, nullable=False)

    diem_ky_truoc = Column(Float, nullable=False)
    bien_dong_diem_1t = Column(Float, default=0.0)
    xu_huong_3_thang = Column(Float, default=0.0)
    do_lech_tu_cham_cbql = Column(Float, default=0.0)
    do_lech_quan_ly_360 = Column(Float, default=0.0)

    diem_truyen_thong = Column(Float, nullable=False)
    xep_loai_truyen_thong = Column(String(4), nullable=False)
    xep_loai_ai = Column(String(4), index=True, nullable=False)
    canh_bao_phong_do = Column(Boolean, default=False)
    xac_suat_ai = Column(Float, default=0.0)
    shap_summary_vi = Column(Text, default="")
    shap_top_factors_json = Column(Text, default="[]")

    y_kien_tu_danh_gia = Column(Text, default="")
    y_kien_nguoi_kiem_tra = Column(Text, default="")
    y_kien_cbql = Column(Text, default="")
    trang_thai_duyet = Column(String(64), default="Đã đưa vào tổng hợp")
    lan_danh_gia = Column(Integer, default=1, nullable=False)
    is_latest = Column(Boolean, default=True, index=True, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    tasks = relationship("EvaluationTaskItem", back_populates="record", cascade="all, delete-orphan")


class EvaluationTaskItem(Base):
    __tablename__ = "evaluation_task_items"

    id = Column(Integer, primary_key=True, index=True)
    record_id = Column(Integer, ForeignKey("evaluation_records.id", ondelete="CASCADE"), nullable=False)
    noi_dung_cong_viec = Column(Text, nullable=False)
    han_ke_hoach = Column(String(32), default="30/12/2026")
    ket_qua_can_dat = Column(Text, default="")
    han_thuc_te = Column(String(32), default="30/12/2026")
    ket_qua_dat_duoc = Column(Text, default="")
    trong_so = Column(Integer, default=3)
    diem_tu_cham = Column(Float, default=4.0)
    diem_cbql = Column(Float, default=4.0)
    tre_han = Column(Boolean, default=False)

    record = relationship("EvaluationRecord", back_populates="tasks")


class AppKVStore(Base):
    """Lưu cấu hình kỳ đánh giá, nhật ký kiểm toán & cam kết trực tiếp trong DB để không mất khi container restart."""

    __tablename__ = "app_kv_store"

    key = Column(String(64), primary_key=True, index=True)
    value_json = Column(Text, nullable=False, default="{}")
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


_KV_CACHE_LOCK = threading.Lock()
_KV_CACHE: dict[str, Any] = {}


def _kv_write_db(key: str, payload: str) -> None:
    db = SessionLocal()
    try:
        row = db.query(AppKVStore).filter(AppKVStore.key == key).first()
        if row:
            row.value_json = payload
            row.updated_at = datetime.now(timezone.utc)
        else:
            db.add(AppKVStore(key=key, value_json=payload, updated_at=datetime.now(timezone.utc)))
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


def kv_get(key: str) -> Any | None:
    """Đọc giá trị JSON theo khóa từ RAM cache (0ms) hoặc bảng app_kv_store."""
    with _KV_CACHE_LOCK:
        if key in _KV_CACHE:
            return json.loads(_KV_CACHE[key])
    db = SessionLocal()
    try:
        row = db.query(AppKVStore).filter(AppKVStore.key == key).first()
        if not row:
            return None
        with _KV_CACHE_LOCK:
            _KV_CACHE[key] = row.value_json
        return json.loads(row.value_json)
    except Exception:
        return None
    finally:
        db.close()


def kv_set(key: str, value: Any, background: bool = False) -> None:
    """Ghi hoặc cập nhật giá trị JSON vào RAM cache và bảng app_kv_store (hỗ trợ ghi nền trên Cloud DB)."""
    payload = json.dumps(value, ensure_ascii=False)
    with _KV_CACHE_LOCK:
        _KV_CACHE[key] = payload
    if background and not IS_SQLITE:
        threading.Thread(target=_kv_write_db, args=(key, payload), daemon=True).start()
    else:
        _kv_write_db(key, payload)


def init_db() -> None:
    if IS_SQLITE:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(bind=engine)
    # Bảo đảm tương thích khi nâng cấp từ bản DB cũ (hỗ trợ cả SQLite & PostgreSQL)
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    default_true = "1" if IS_SQLITE else "TRUE"

    with engine.begin() as conn:
        if "evaluation_records" in existing_tables:
            cols = {c["name"] for c in inspector.get_columns("evaluation_records")}
            for new_col in ("y_kien_tu_danh_gia", "y_kien_nguoi_kiem_tra", "y_kien_cbql"):
                if new_col not in cols:
                    conn.exec_driver_sql(f"ALTER TABLE evaluation_records ADD COLUMN {new_col} TEXT DEFAULT ''")
            if "lan_danh_gia" not in cols:
                conn.exec_driver_sql("ALTER TABLE evaluation_records ADD COLUMN lan_danh_gia INTEGER DEFAULT 1")
            if "is_latest" not in cols:
                conn.exec_driver_sql(
                    f"ALTER TABLE evaluation_records ADD COLUMN is_latest BOOLEAN DEFAULT {default_true}"
                )

        if "employee_profiles" in existing_tables:
            emp_cols = {c["name"] for c in inspector.get_columns("employee_profiles")}
            emp_migrations = {
                "gioi_tinh": "TEXT DEFAULT 'Nam'",
                "ngay_sinh": "TEXT DEFAULT '1995-05-15'",
                "email": "TEXT DEFAULT ''",
                "so_dien_thoai": "TEXT DEFAULT ''",
                "ngay_vao_lam": "TEXT DEFAULT '2023-03-01'",
                "chuc_danh": "TEXT DEFAULT 'Chuyên viên'",
                "trinh_do": "TEXT DEFAULT 'Đại học'",
                "trang_thai_lam_viec": "TEXT DEFAULT 'Đang làm việc'",
            }
            for col_name, col_def in emp_migrations.items():
                if col_name not in emp_cols:
                    conn.exec_driver_sql(f"ALTER TABLE employee_profiles ADD COLUMN {col_name} {col_def}")


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def seed_database_if_empty() -> int:
    init_db()
    db = SessionLocal()
    try:
        # 1. Seed tiêu chí Phần I nếu chưa có
        if db.query(EvaluationCriterion).count() == 0:
            for nhom, ten, tan_suat, trong_so, mo_ta in DEFAULT_PART1_CRITERIA:
                db.add(
                    EvaluationCriterion(
                        nhom=nhom,
                        ten_tieu_chi=ten,
                        tan_suat=tan_suat,
                        trong_so=trong_so,
                        mo_ta=mo_ta,
                        is_active=True,
                    )
                )
            db.commit()

        # 2. Seed hồ sơ nhân sự nếu chưa có (hoặc cập nhật thông tin chi tiết nếu đang trống)
        if db.query(EmployeeProfile).count() == 0 and PROCESSED_CSV.exists():
            df_emp_src = pd.read_csv(PROCESSED_CSV)
            emp_df = df_emp_src[["ma_nv", "ho_ten", "don_vi", "phong_ban", "cap_bac", "mau_bieu"]].drop_duplicates("ma_nv")
            emp_objs = []
            for idx, (_, r) in enumerate(emp_df.iterrows()):
                ma = str(r["ma_nv"])
                is_nu = any(w in str(r["ho_ten"]) for w in ["Thị", "Ngọc", "Phương", "Khánh", "Thanh", "Như", "Thảo", "Hằng", "Mai", "Hoa", "Dung", "Linh", "Quỳnh", "Thắm", "Trang", "Lan"])
                emp_objs.append(
                    EmployeeProfile(
                        ma_nv=ma,
                        ho_ten=str(r["ho_ten"]),
                        gioi_tinh="Nữ" if is_nu else "Nam",
                        ngay_sinh=f"{1988 + (idx % 12)}-{1 + (idx % 12):02d}-{10 + (idx % 18):02d}",
                        email=f"{ma.lower()}@hacomholdings.com.vn",
                        so_dien_thoai=f"09{(10000000 + idx * 1379) % 89999999 + 10000000}",
                        ngay_vao_lam=f"{2019 + (idx % 6)}-{1 + (idx % 12):02d}-01",
                        don_vi=str(r["don_vi"]),
                        phong_ban=str(r["phong_ban"]),
                        chuc_danh="Phó phòng/Ban" if str(r["cap_bac"]) == "Phó phòng/Ban trở lên" else "Chuyên viên",
                        cap_bac=str(r["cap_bac"]),
                        trinh_do="Thạc sĩ" if idx % 5 == 0 else "Đại học",
                        trang_thai_lam_viec="Đang làm việc",
                        mau_bieu=str(r["mau_bieu"]),
                        nguoi_kiem_tra="Nguyễn Minh Quang",
                        cbql_truc_tiep="Đoàn Xuân Thủy",
                        is_active=True,
                    )
                )
            db.bulk_save_objects(emp_objs)
            db.commit()
        else:
            # Backfill nếu bản ghi cũ chưa có email/sđt
            empty_emps = db.query(EmployeeProfile).filter((EmployeeProfile.email == "") | (EmployeeProfile.email == None)).all()  # noqa: E711
            if empty_emps:
                for idx, e in enumerate(empty_emps):
                    is_nu = any(w in e.ho_ten for w in ["Thị", "Ngọc", "Phương", "Khánh", "Thanh", "Như", "Thảo", "Hằng", "Mai", "Hoa", "Dung", "Linh", "Quỳnh", "Thắm", "Trang", "Lan"])
                    e.gioi_tinh = "Nữ" if is_nu else "Nam"
                    e.ngay_sinh = f"{1988 + (idx % 12)}-{1 + (idx % 12):02d}-{10 + (idx % 18):02d}"
                    e.email = f"{e.ma_nv.lower()}@hacomholdings.com.vn"
                    e.so_dien_thoai = f"09{(10000000 + idx * 1379) % 89999999 + 10000000}"
                    e.ngay_vao_lam = f"{2019 + (idx % 6)}-{1 + (idx % 12):02d}-01"
                    e.chuc_danh = "Phó phòng/Ban" if e.cap_bac == "Phó phòng/Ban trở lên" else "Chuyên viên"
                    e.trinh_do = "Thạc sĩ" if idx % 5 == 0 else "Đại học"
                    e.trang_thai_lam_viec = "Đang làm việc"
                db.commit()

        # 3. Seed lịch sử 12 tháng nếu chưa có
        existing = db.query(EvaluationRecord).count()
        if existing > 0 or not PROCESSED_CSV.exists():
            return existing

        df = pd.read_csv(PROCESSED_CSV)

        objects = []
        for _, r in df.iterrows():
            objects.append(
                EvaluationRecord(
                    ma_nv=str(r["ma_nv"]),
                    ho_ten=str(r["ho_ten"]),
                    don_vi=str(r["don_vi"]),
                    phong_ban=str(r["phong_ban"]),
                    cap_bac=str(r["cap_bac"]),
                    mau_bieu=str(r["mau_bieu"]),
                    thang=int(r["thang"]),
                    nam=int(r["nam"]),
                    ky_danh_gia=str(r["ky_danh_gia"]),
                    diem_phan_1=float(r["diem_phan_1"]),
                    diem_phan_2=float(r["diem_phan_2"]),
                    ty_le_hoan_thanh_kpi=float(r["ty_le_hoan_thanh_kpi"]),
                    ty_le_tre_han=float(r["ty_le_tre_han"]),
                    ty_le_dung_han=float(r["ty_le_dung_han"]),
                    so_ngay_di_muon=int(r["so_ngay_di_muon"]),
                    so_ngay_nghi_khong_phep=int(r["so_ngay_nghi_khong_phep"]),
                    vi_pham_ky_luat=int(r["vi_pham_ky_luat"]),
                    so_dau_viec_chuyen_mon=int(r["so_dau_viec_chuyen_mon"]),
                    gio_dao_tao=float(r["gio_dao_tao"]),
                    diem_tu_danh_gia=float(r["diem_tu_danh_gia"]),
                    diem_nguoi_kiem_tra=float(r["diem_nguoi_kiem_tra"]),
                    diem_cbql=float(r["diem_cbql"]),
                    diem_360_dong_nghiep=float(r["diem_360_dong_nghiep"]),
                    diem_ky_truoc=float(r["diem_ky_truoc"]),
                    bien_dong_diem_1t=float(r["bien_dong_diem_1t"]),
                    xu_huong_3_thang=float(r["xu_huong_3_thang"]),
                    do_lech_tu_cham_cbql=float(r["do_lech_tu_cham_cbql"]),
                    do_lech_quan_ly_360=float(r["do_lech_quan_ly_360"]),
                    diem_truyen_thong=float(r["diem_truyen_thong"]),
                    xep_loai_truyen_thong=str(r["xep_loai_truyen_thong"]),
                    xep_loai_ai=str(r["xep_loai_ai"]),
                    canh_bao_phong_do=bool(int(r["canh_bao_phong_do"])),
                    xac_suat_ai=0.92,
                    shap_summary_vi="Hồ sơ lịch sử 12 tháng đã được chuẩn hóa.",
                    shap_top_factors_json=json.dumps([], ensure_ascii=False),
                    trang_thai_duyet="Đã đưa vào tổng hợp",
                )
            )
        db.bulk_save_objects(objects)
        db.commit()
        return len(objects)
    finally:
        db.close()
