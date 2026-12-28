"""
Kiểm thử tự động toàn bộ hệ thống HR-Insight AI (Data, ML, SHAP < 3s, FastAPI, Copilot).
"""

from __future__ import annotations

import json
import time
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

from src.api.main import app

ROOT_DIR = Path(__file__).resolve().parents[1]
DEMO_CSV = ROOT_DIR / "data" / "demo" / "demo_180_nhan_su_T12_2026.csv"
META_JSON = ROOT_DIR / "models" / "metadata.json"


def test_dataset_and_model_targets():
    assert META_JSON.exists(), "Chưa có models/metadata.json"
    with open(META_JSON, "r", encoding="utf-8") as f:
        meta = json.load(f)
    assert meta["test_metrics"]["accuracy"] >= 0.85
    assert meta["test_metrics"]["macro_f1"] >= 0.82


def test_api_health_and_metadata():
    with TestClient(app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "ok"

        r_meta = client.get("/metadata")
        assert r_meta.status_code == 200
        meta_json = r_meta.json()
        assert len(meta_json["model_comparison"]) >= 5
        assert "fairness_audit" in meta_json
        assert "groups" in meta_json["fairness_audit"]


def test_api_batch_200_under_3_seconds():
    assert DEMO_CSV.exists(), "Chưa có file demo 200 nhân sự"
    with TestClient(app) as client:
        t0 = time.perf_counter()
        with open(DEMO_CSV, "rb") as f:
            resp = client.post("/predict/batch", files={"file": ("demo.csv", f, "text/csv")})
        total_s = time.perf_counter() - t0
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_employees"] == 200
        assert total_s < 3.0, f"Batch 200 nhân sự mất {total_s:.2f}s (> 3s)"
        assert len(data["results"][0]["top_factors"]) > 0


def test_api_single_and_assistant():
    with TestClient(app) as client:
        r_single = client.post(
            "/predict/single",
            json={
                "ma_nv": "HC00999",
                "ho_ten": "Nguyễn Văn Test",
                "ty_le_hoan_thanh_kpi": 98.0,
                "ty_le_tre_han": 25.0,
                "diem_phan_1": 86.0,
                "diem_phan_2": 88.0,
                "diem_tu_danh_gia": 94.0,
                "diem_cbql": 85.0,
                "diem_360_dong_nghiep": 70.0,
            },
        )
        assert r_single.status_code == 200
        res = r_single.json()["result"]
        assert res["xep_loai_ai"] in {"A", "B", "C", "D"}
        assert "AI xếp loại" in res["shap_summary_vi"]
        assert "is_anomaly" in res and "anomaly_score" in res
        assert "predicted_next_score" in res and "predicted_next_delta" in res

        r_cf = client.post(
            "/predict/counterfactual",
            json={
                "ma_nv": "HC00999",
                "ho_ten": "Nguyễn Văn Test",
                "ty_le_hoan_thanh_kpi": 84.0,
                "ty_le_tre_han": 22.0,
                "diem_phan_1": 86.0,
                "diem_phan_2": 82.0,
                "diem_tu_danh_gia": 88.0,
                "diem_cbql": 82.0,
                "diem_360_dong_nghiep": 74.0,
            },
        )
        assert r_cf.status_code == 200
        cf_data = r_cf.json()
        assert "message_vi" in cf_data and "target_grade" in cf_data
        assert cf_data["elapsed_ms"] < 1500.0

        r_ask = client.post(
            "/assistant/ask",
            json={"ma_nv": "HC00001", "question": "Tổng kết phong độ cả năm 2026?"},
        )
        assert r_ask.status_code == 200
        assert "HC00001" in r_ask.json()["answer"]


def test_crud_criteria_and_employees():
    with TestClient(app) as client:
        # Criteria CRUD
        r_c = client.post(
            "/criteria",
            json={"nhom": "Phần I - Tác phong (20%)", "ten_tieu_chi": "Tiêu chí Test", "trong_so": 3},
        )
        assert r_c.status_code == 200
        cid = r_c.json()["id"]

        r_u = client.put(
            f"/criteria/{cid}",
            json={"nhom": "Phần I - Tác phong (20%)", "ten_tieu_chi": "Tiêu chí Test Sửa", "trong_so": 4, "is_active": True},
        )
        assert r_u.status_code == 200

        r_d = client.delete(f"/criteria/{cid}")
        assert r_d.status_code == 200

        # Employees list & HR fields
        r_e = client.get("/employees")
        assert r_e.status_code == 200
        emps = r_e.json()
        assert len(emps) >= 180
        assert "email" in emps[0] and "so_dien_thoai" in emps[0]


def test_demo_200_and_workflow_roundtrip():
    with TestClient(app) as client:
        # Demo 200 endpoint + PSI drift report
        r_demo = client.post("/predict/demo")
        assert r_demo.status_code == 200
        d = r_demo.json()
        assert d["total_employees"] == 200
        assert d["elapsed_ms"] < 3000.0
        assert "drift_report" in d and "max_psi" in d["drift_report"]

        # Submit form for a fresh period -> duplicate blocked (409) -> workflow transition
        r_sub = client.post(
            "/predict/single",
            json={
                "ma_nv": "HC00001",
                "ho_ten": "Hoàng Minh Hằng",
                "thang": 2,
                "nam": 2028,
                "ty_le_hoan_thanh_kpi": 96.0,
                "ty_le_tre_han": 8.0,
                "trang_thai_duyet": "Chờ kiểm tra",
                "save_to_db": True,
            },
        )
        assert r_sub.status_code == 200
        rec_id = r_sub.json()["saved_id"]
        assert rec_id is not None

        # Duplicate submit in same (ma_nv, thang, nam) must be rejected with 409
        r_dup = client.post(
            "/predict/single",
            json={
                "ma_nv": "HC00001",
                "ho_ten": "Hoàng Minh Hằng",
                "thang": 2,
                "nam": 2028,
                "ty_le_hoan_thanh_kpi": 96.0,
                "ty_le_tre_han": 8.0,
                "trang_thai_duyet": "Chờ kiểm tra",
                "save_to_db": True,
            },
        )
        assert r_dup.status_code == 409

        r_wf = client.patch(
            f"/forms/{rec_id}/workflow",
            json={"trang_thai_moi": "Đã xác nhận", "ghi_chu": "Test duyệt OK", "vai_tro": "CBQL"},
        )
        assert r_wf.status_code == 200
        assert r_wf.json()["trang_thai_duyet"] == "Đã xác nhận"

        # Dọn sạch bản ghi test để không làm trùng dữ liệu thật trong SQLite
        from src.db.database import EvaluationRecord, SessionLocal
        with SessionLocal() as db:
            db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).delete()
            db.commit()


def test_six_point_ai_workflow_qa():
    """QA End-to-End cho đủ 6 mục: Draft kèm nguồn, Precheck, Manager Assist + Mismatch, Enriched Counterfactual, Commitments."""
    with TestClient(app) as client:
        # 1. Draft kèm nguồn
        r1 = client.get("/assistant/draft/HC00001")
        assert r1.status_code == 200
        d1 = r1.json()
        assert len(d1["tasks"]) >= 1 and d1["tasks"][0].get("source")

        # 2. Precheck: bắt lỗi phiếu yếu & duyệt phiếu chuẩn
        r2_bad = client.post(
            "/forms/precheck",
            json={
                "kpi": 70,
                "preview_total": 95,
                "y_kien_tu_danh_gia": "ok",
                "tasks": [
                    {
                        "noi_dung_cong_viec": "làm việc",
                        "han_ke_hoach": "",
                        "han_thuc_te": "",
                        "tre_han": True,
                        "trong_so": 4,
                        "diem_tu_cham": 4,
                        "diem_cbql": 4,
                    }
                ],
            },
        )
        assert r2_bad.status_code == 200
        assert r2_bad.json()["issue_count"] >= 4
        assert r2_bad.json()["readiness_score"] < 65

        r2_ok = client.post(
            "/forms/precheck",
            json={
                "kpi": 95,
                "preview_total": 94,
                "y_kien_tu_danh_gia": "Em hoàn thành đầy đủ các đầu việc theo đúng kế hoạch tháng này.",
                "tasks": [
                    {
                        "noi_dung_cong_viec": "Hoàn thành báo cáo tổng hợp tiến độ tháng 12 đúng hạn",
                        "han_ke_hoach": "25/12/2026",
                        "han_thuc_te": "24/12/2026",
                        "tre_han": False,
                        "trong_so": 4,
                        "diem_tu_cham": 4,
                        "diem_cbql": 4,
                    }
                ],
            },
        )
        assert r2_ok.status_code == 200
        assert r2_ok.json()["issue_count"] == 0
        assert r2_ok.json()["readiness_score"] == 100

        # 3 & 4. Manager Assist + Mismatch detection
        recs = client.get("/records?limit=20").json()
        assert len(recs) > 0
        r3 = client.get(f"/forms/{recs[0]['id']}/assist")
        assert r3.status_code == 200
        a3 = r3.json()
        assert 45.0 <= a3["suggested_cbql_score"] <= 98.0
        assert a3["draft_comment"] and a3["summary_vi"]

        # 5. Enriched Counterfactual (deadline + manager_support)
        r5 = client.post(
            "/predict/counterfactual",
            json={
                "ma_nv": "BS00003",
                "ho_ten": "Test",
                "diem_phan_1": 76,
                "diem_phan_2": 74,
                "ty_le_hoan_thanh_kpi": 78,
                "ty_le_tre_han": 25,
                "so_ngay_di_muon": 3,
                "vi_pham_ky_luat": 0,
                "diem_tu_danh_gia": 80,
                "diem_nguoi_kiem_tra": 75,
                "diem_cbql": 75,
                "diem_360_dong_nghiep": 70,
                "diem_ky_truoc": 82,
                "save_to_db": False,
            },
        )
        assert r5.status_code == 200
        d5 = r5.json()
        assert len(d5["available_targets"]) >= 2
        first_plan = d5["plans_by_grade"][d5["available_targets"][0]][0]
        assert first_plan.get("deadline") and first_plan.get("manager_support")

        # 6. Commitments CRUD + Department Summary (with cleanup)
        from src.api.main import _load_commitments, _save_commitments
        orig_commits = _load_commitments()
        try:
            r6_c = client.post(
                "/commitments",
                json={
                    "ma_nv": "BS00003",
                    "ho_ten": "Phan Ngọc Thảo",
                    "don_vi": "Công ty CP Đầu tư và Xây lắp Bình Sơn",
                    "phong_ban": "Phòng Vật tư Thiết bị",
                    "current_grade": "D",
                    "target_grade": "B",
                    "strategy": "Ưu tiên đúng hạn",
                    "actions": ["Giảm trễ hạn xuống dưới 10%"],
                    "deadline": "Trong 30 ngày",
                    "manager_support": "Rà soát tiến độ giữa tuần",
                },
            )
            assert r6_c.status_code == 200
            cid = r6_c.json()["id"]
            r6_p = client.patch(f"/commitments/{cid}", json={"status": "Hoàn thành"})
            assert r6_p.status_code == 200 and r6_p.json()["status"] == "Hoàn thành"
            r6_s = client.get("/commitments/summary")
            assert r6_s.status_code == 200 and len(r6_s.json()["departments"]) >= 1
        finally:
            _save_commitments(orig_commits)


def test_company_scoped_retrain():
    with TestClient(app) as client:
        r_ret = client.post("/model/retrain", json={"don_vi": "Công ty CPĐT Hacom Holdings"})
        assert r_ret.status_code == 200
        data = r_ret.json()
        assert data["total_records"] >= 500
        assert data["accuracy"] >= 0.80
        assert "hitl_weighted_records" in data
