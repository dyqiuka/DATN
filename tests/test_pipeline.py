"""
Kiểm thử tự động toàn bộ hệ thống HR-Insight AI (Data, ML, SHAP < 3s, FastAPI, JWT RBAC, BM.01 Bounds, Copilot).
"""

from __future__ import annotations

import base64
import json
import time
from pathlib import Path

import pandas as pd
from fastapi.testclient import TestClient

from src.api.auth import AuthenticatedUser, create_access_token
from src.api.main import app

ROOT_DIR = Path(__file__).resolve().parents[1]
DEMO_CSV = ROOT_DIR / "data" / "demo" / "demo_180_nhan_su_T12_2026.csv"
META_JSON = ROOT_DIR / "models" / "metadata.json"


def _login_headers(client: TestClient, username: str = "admin", password: str = "123456") -> dict[str, str]:
    r = client.post("/api/login", json={"username": username, "password": password})
    assert r.status_code == 200, f"Login failed for {username}: {r.text}"
    token = r.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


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

        headers = _login_headers(client, "admin")
        r_meta = client.get("/metadata", headers=headers)
        assert r_meta.status_code == 200
        meta_json = r_meta.json()
        assert len(meta_json["model_comparison"]) >= 5
        assert "fairness_audit" in meta_json
        assert "groups" in meta_json["fairness_audit"]


def test_api_batch_200_under_3_seconds():
    assert DEMO_CSV.exists(), "Chưa có file demo 200 nhân sự"
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        t0 = time.perf_counter()
        with open(DEMO_CSV, "rb") as f:
            resp = client.post("/predict/batch", files={"file": ("demo.csv", f, "text/csv")}, headers=headers)
        total_s = time.perf_counter() - t0
        assert resp.status_code == 200
        data = resp.json()
        assert data["total_employees"] == 200
        assert total_s < 3.0, f"Batch 200 nhân sự mất {total_s:.2f}s (> 3s)"
        assert len(data["results"][0]["top_factors"]) > 0


def test_api_single_and_assistant():
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        r_single = client.post(
            "/predict/single",
            headers=headers,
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
            headers=headers,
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
            headers=headers,
            json={"ma_nv": "HC00001", "question": "Tổng kết phong độ cả năm 2026?"},
        )
        assert r_ask.status_code == 200
        assert "HC00001" in r_ask.json()["answer"]


def test_crud_criteria_and_employees():
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        # Criteria CRUD
        r_c = client.post(
            "/criteria",
            headers=headers,
            json={"nhom": "Phần I - Tác phong (20%)", "ten_tieu_chi": "Tiêu chí Test", "trong_so": 3},
        )
        assert r_c.status_code == 200
        cid = r_c.json()["id"]

        r_u = client.put(
            f"/criteria/{cid}",
            headers=headers,
            json={"nhom": "Phần I - Tác phong (20%)", "ten_tieu_chi": "Tiêu chí Test Sửa", "trong_so": 4, "is_active": True},
        )
        assert r_u.status_code == 200

        r_d = client.delete(f"/criteria/{cid}", headers=headers)
        assert r_d.status_code == 200

        # Employees list & HR fields
        r_e = client.get("/employees", headers=headers)
        assert r_e.status_code == 200
        emps = r_e.json()
        assert len(emps) >= 180
        assert "email" in emps[0] and "so_dien_thoai" in emps[0]


def test_demo_200_and_workflow_roundtrip():
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        # Demo 200 endpoint + PSI drift report
        r_demo = client.post("/predict/demo", headers=headers)
        assert r_demo.status_code == 200
        d = r_demo.json()
        assert d["total_employees"] == 200
        assert d["elapsed_ms"] < 3000.0
        assert "drift_report" in d and "max_psi" in d["drift_report"]

        # Submit form for a fresh period (Lần 1) -> submit revision (Lần 2) -> server keeps ONLY Lần 2 as latest & preserves history
        r_sub = client.post(
            "/predict/single",
            headers=headers,
            json={
                "ma_nv": "HC00001",
                "ho_ten": "Hoàng Minh Hằng",
                "thang": 2,
                "nam": 2028,
                "ty_le_hoan_thanh_kpi": 90.0,
                "ty_le_tre_han": 15.0,
                "trang_thai_duyet": "Chờ kiểm tra",
                "save_to_db": True,
            },
        )
        assert r_sub.status_code == 200
        assert r_sub.json()["lan_danh_gia"] == 1
        assert r_sub.json()["is_latest"] is True
        rec_id_1 = r_sub.json()["saved_id"]
        assert rec_id_1 is not None

        # Lần nộp thứ 2 trong cùng kỳ: được phép lưu làm Lần 2 (is_latest=True), Lần 1 thành lịch sử (is_latest=False, Đã thay thế)
        r_rev2 = client.post(
            "/predict/single",
            headers=headers,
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
        assert r_rev2.status_code == 200
        assert r_rev2.json()["lan_danh_gia"] == 2
        assert r_rev2.json()["is_latest"] is True
        rec_id = r_rev2.json()["saved_id"]
        assert rec_id != rec_id_1

        # Mặc định GET /records chỉ trả bản mới nhất (Lần 2); include_history=true trả đủ cả Lần 1 & Lần 2
        recs_latest = [r for r in client.get("/records?ma_nv=HC00001&thang=2", headers=headers).json() if r["nam"] == 2028]
        assert len(recs_latest) == 1 and recs_latest[0]["id"] == rec_id and recs_latest[0]["lan_danh_gia"] == 2
        recs_all = [r for r in client.get("/records?ma_nv=HC00001&thang=2&include_history=true", headers=headers).json() if r["nam"] == 2028]
        assert len(recs_all) == 2
        old_row = next(r for r in recs_all if r["id"] == rec_id_1)
        assert old_row["is_latest"] is False and old_row["trang_thai_duyet"] == "Đã thay thế"

        r_wf = client.patch(
            f"/forms/{rec_id}/workflow",
            headers=headers,
            json={"trang_thai_moi": "Đã xác nhận", "ghi_chu": "Test duyệt OK", "vai_tro": "CBQL"},
        )
        assert r_wf.status_code == 200
        assert r_wf.json()["trang_thai_duyet"] == "Đã xác nhận"

        # Dọn sạch cả 2 bản ghi test để không làm trùng dữ liệu thật trong SQLite
        from src.db.database import EvaluationRecord, SessionLocal
        with SessionLocal() as db:
            db.query(EvaluationRecord).filter(EvaluationRecord.id.in_([rec_id_1, rec_id])).delete(synchronize_session=False)
            db.commit()


def test_six_point_ai_workflow_qa():
    """QA End-to-End cho đủ 6 mục: Draft kèm nguồn, Precheck, Manager Assist + Mismatch, Enriched Counterfactual, Commitments."""
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        # 1. Draft kèm nguồn
        r1 = client.get("/assistant/draft/HC00001", headers=headers)
        assert r1.status_code == 200
        d1 = r1.json()
        assert len(d1["tasks"]) >= 1 and d1["tasks"][0].get("source")

        # 2. Precheck: bắt lỗi phiếu yếu & duyệt phiếu chuẩn
        r2_bad = client.post(
            "/forms/precheck",
            headers=headers,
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
            headers=headers,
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
        recs = client.get("/records?limit=20", headers=headers).json()
        assert len(recs) > 0
        r3 = client.get(f"/forms/{recs[0]['id']}/assist", headers=headers)
        assert r3.status_code == 200
        a3 = r3.json()
        assert 45.0 <= a3["suggested_cbql_score"] <= 98.0
        assert a3["draft_comment"] and a3["summary_vi"]

        # 5. Enriched Counterfactual (deadline + manager_support)
        r5 = client.post(
            "/predict/counterfactual",
            headers=headers,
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
                headers=headers,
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
            r6_p = client.patch(f"/commitments/{cid}", headers=headers, json={"status": "Hoàn thành"})
            assert r6_p.status_code == 200 and r6_p.json()["status"] == "Hoàn thành"
            r6_s = client.get("/commitments/summary", headers=headers)
            assert r6_s.status_code == 200 and len(r6_s.json()["departments"]) >= 1
        finally:
            _save_commitments(orig_commits)


def test_company_scoped_retrain():
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        r_ret = client.post("/model/retrain", headers=headers, json={"don_vi": "Công ty CPĐT Hacom Holdings"})
        assert r_ret.status_code == 200
        data = r_ret.json()
        assert data["total_records"] >= 500
        assert data["accuracy"] >= 0.80
        assert "hitl_weighted_records" in data


def test_wave1_zero_tasks_rejected_on_save():
    """A01: Không cho phép lưu phiếu đánh giá với 0 đầu việc chuyên môn."""
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        r = client.post(
            "/predict/single",
            headers=headers,
            json={
                "ma_nv": "HC00001",
                "ho_ten": "Hoàng Minh Hằng",
                "thang": 3,
                "nam": 2028,
                "so_dau_viec_chuyen_mon": 0,
                "save_to_db": True,
            },
        )
        assert r.status_code == 422


def test_wave1_workflow_state_machine_and_cycle_lock():
    """A02: Kiểm tra State Machine hợp lệ, khóa trạng thái cuối và khóa kỳ khi đóng."""
    from src.api.main import _load_cycle_config, _save_cycle_config
    from src.db.database import EvaluationRecord, SessionLocal

    orig_cycle = _load_cycle_config()
    rec_id = None
    try:
        _save_cycle_config({**orig_cycle, "is_open": True})
        with TestClient(app) as client:
            headers = _login_headers(client, "admin")
            r_sub = client.post(
                "/predict/single",
                headers=headers,
                json={
                    "ma_nv": "HC00001",
                    "ho_ten": "Hoàng Minh Hằng",
                    "thang": 4,
                    "nam": 2028,
                    "diem_phan_1": 90.0,
                    "diem_phan_2": 88.0,
                    "diem_cbql": 88.4,
                    "trang_thai_duyet": "Chờ kiểm tra",
                    "save_to_db": True,
                },
            )
            assert r_sub.status_code == 200
            rec_id = r_sub.json()["saved_id"]

            # Bước nhảy không hợp lệ: Chờ kiểm tra -> Đã đưa vào tổng hợp phải trả 422
            r_bad = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={"trang_thai_moi": "Đã đưa vào tổng hợp", "vai_tro": "CBQL"},
            )
            assert r_bad.status_code == 422

            # Khi kỳ bị đóng -> workflow phải trả 403
            _save_cycle_config({**orig_cycle, "is_open": False})
            r_closed = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={"trang_thai_moi": "Đã xác nhận", "vai_tro": "CBQL"},
            )
            assert r_closed.status_code == 403

            # Mở lại kỳ -> duyệt tới trạng thái cuối "Đã đưa vào tổng hợp" -> sửa lại phải trả 409
            _save_cycle_config({**orig_cycle, "is_open": True})
            r_ok1 = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={"trang_thai_moi": "Đã xác nhận", "vai_tro": "CBQL"},
            )
            assert r_ok1.status_code == 200
            r_ok2 = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={"trang_thai_moi": "Đã đưa vào tổng hợp", "vai_tro": "HR"},
            )
            assert r_ok2.status_code == 200
            r_final = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={"trang_thai_moi": "Trả lại", "vai_tro": "CBQL"},
            )
            assert r_final.status_code == 409
    finally:
        _save_cycle_config(orig_cycle)
        if rec_id is not None:
            with SessionLocal() as db:
                db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).delete()
                db.commit()


def test_wave1_rescore_updates_shap_and_syncs_scores():
    """A02 + A05: Khi Quản lý chấm lại diem_cbql, phải đồng bộ diem_phan_2, diem_truyen_thong, SHAP trong DB và invalidate cache."""
    from src.api.main import state
    from src.db.database import EvaluationRecord, SessionLocal

    rec_id = None
    try:
        with TestClient(app) as client:
            headers = _login_headers(client, "quanly")
            r_sub = client.post(
                "/predict/single",
                headers=headers,
                json={
                    "ma_nv": "EN00002",
                    "ho_ten": "Phan Thanh Dung",
                    "thang": 5,
                    "nam": 2028,
                    "diem_phan_1": 90.0,
                    "diem_phan_2": 90.0,
                    "diem_cbql": 90.0,
                    "ty_le_hoan_thanh_kpi": 95.0,
                    "ty_le_tre_han": 5.0,
                    "trang_thai_duyet": "Chờ kiểm tra",
                    "save_to_db": True,
                },
            )
            assert r_sub.status_code == 200
            rec_id = r_sub.json()["saved_id"]
            v_before = state.model_version

            # CBQL hạ điểm trực tiếp xuống 68.0 mà không gửi diem_phan_2
            r_wf = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={
                    "trang_thai_moi": "Đã xác nhận",
                    "vai_tro": "CBQL",
                    "diem_cbql": 68.0,
                    "ghi_chu": "Điều chỉnh sát thực tế",
                },
            )
            assert r_wf.status_code == 200
            body = r_wf.json()
            assert body["diem_cbql"] == 68.0
            assert abs(body["diem_truyen_thong"] - 68.0) <= 0.01
            assert abs(body["diem_cbql"] - (0.2 * body["diem_phan_1"] + 0.8 * body["diem_phan_2"])) <= 0.01
            assert body["shap_summary_vi"]
            assert state.model_version > v_before

            with SessionLocal() as db:
                row = db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).first()
                assert row is not None
                assert isinstance(row.canh_bao_phong_do, bool)
                assert row.shap_summary_vi == body["shap_summary_vi"]
    finally:
        if rec_id is not None:
            with SessionLocal() as db:
                db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).delete()
                db.commit()


def test_wave1_rbac_enforcement_and_employee_isolation():
    """A11 (JWT): Kiểm tra chặn RBAC 403 cho Nhân viên / Quản lý và cô lập đúng dữ liệu cá nhân."""
    with TestClient(app) as client:
        emp_headers = _login_headers(client, "cbcnv")
        mgr_headers = _login_headers(client, "quanly")

        # Nhân viên không được gọi API quản trị / HR / Manager
        assert client.get("/audit-logs", headers=emp_headers).status_code == 403
        assert client.delete("/records/999999", headers=emp_headers).status_code == 403
        assert client.post("/model/retrain", json={"don_vi": "Tất cả"}, headers=emp_headers).status_code == 403
        assert client.get("/commitments/summary", headers=emp_headers).status_code == 403
        assert client.put("/employees/EN00002", json={"ma_nv": "EN00002", "ho_ten": "X", "don_vi": "A", "phong_ban": "B"}, headers=emp_headers).status_code == 403

        # Quản lý không được xóa bản ghi hoặc xem Audit Log của HR
        assert client.get("/audit-logs", headers=mgr_headers).status_code == 403
        assert client.delete("/records/999999", headers=mgr_headers).status_code == 403

        # Nhân viên gọi GET /records chỉ nhận được đúng hồ sơ của mình
        r_rec = client.get("/records?limit=50", headers=emp_headers)
        assert r_rec.status_code == 200
        rows = r_rec.json()
        assert len(rows) > 0
        assert all(r["ma_nv"] == "HC00001" for r in rows)

        # Nhân viên gọi GET /employees chỉ nhận được đúng hồ sơ của mình
        r_emp = client.get("/employees", headers=emp_headers)
        assert r_emp.status_code == 200
        assert len(r_emp.json()) == 1 and r_emp.json()[0]["ma_nv"] == "HC00001"


def test_wave1_commitments_orphan_check_and_multi_company_summary():
    """A06 + A07: Chặn tạo cam kết cho mã NV không tồn tại & tách phòng ban theo (don_vi, phong_ban)."""
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        r_orphan = client.post(
            "/commitments",
            headers=headers,
            json={"ma_nv": "KHONG_TON_TAI_999", "ho_ten": "Ghost"},
        )
        assert r_orphan.status_code == 404

        r_sum = client.get("/commitments/summary?don_vi=Công ty CPĐT Hacom Holdings", headers=headers)
        assert r_sum.status_code == 200
        depts = r_sum.json()["departments"]
        assert len(depts) > 0
        assert all(d["don_vi"] == "Công ty CPĐT Hacom Holdings" for d in depts)


def test_wave1_whatif_cache_isolation():
    """A08: Mô phỏng What-If (SIM001) đi vào cache_sim riêng, không làm bẩn cache_single của hồ sơ thật."""
    from src.api.main import state

    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        client.post("/predict/single", headers=headers, json={"ma_nv": "SIM001", "ho_ten": "WhatIf", "save_to_db": False})
        assert len(state.cache_sim) >= 1
        assert all(":sim:" in k for k in state.cache_sim.keys())


def test_wave2_batch_csv_utf8_bom_and_422_validation():
    """A09: Batch CSV xử lý tốt UTF-8 BOM từ Excel và trả HTTP 422 rõ ràng khi thiếu cột / NaN / sai kiểu."""
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        # 1. File CSV có UTF-8 BOM + cột hợp lệ → 200 OK
        csv_bom = (
            "\ufeffma_nv,ho_ten,diem_phan_1,diem_phan_2,ty_le_hoan_thanh_kpi,ty_le_tre_han,diem_cbql\n"
            "BOM01,Nguyễn Văn BOM,88,90,92,5,89.6\n"
        ).encode("utf-8")
        r_ok = client.post("/predict/batch", files={"file": ("bom.csv", csv_bom, "text/csv")}, headers=headers)
        assert r_ok.status_code == 200
        assert r_ok.json()["total_employees"] == 1

        # 2. Thiếu cột bắt buộc → 422
        csv_missing = b"ma_nv,diem_phan_1\nNV1,80\n"
        r_miss = client.post("/predict/batch", files={"file": ("miss.csv", csv_missing, "text/csv")}, headers=headers)
        assert r_miss.status_code == 422

        # 3. Giá trị NaN / chuỗi sai kiểu số trong cột bắt buộc → 422 (không crash 500)
        csv_nan = (
            "ma_nv,diem_phan_1,diem_phan_2,ty_le_hoan_thanh_kpi,ty_le_tre_han,diem_cbql\n"
            "NV1,abc,90,92,5,89.6\n"
        ).encode("utf-8")
        r_nan = client.post("/predict/batch", files={"file": ("nan.csv", csv_nan, "text/csv")}, headers=headers)
        assert r_nan.status_code == 422

        # 4. File CSV rỗng → 422
        r_empty = client.post("/predict/batch", files={"file": ("empty.csv", b"", "text/csv")}, headers=headers)
        assert r_empty.status_code == 422


def test_wave2_arena_csv_422_edge_cases():
    """A09: Arena CSV báo 422 rõ ràng với file ít dòng hoặc lớp chỉ có 1 mẫu."""
    with TestClient(app) as client:
        headers = _login_headers(client, "admin")
        csv_small = b"f1,f2,target\n1,2,A\n3,4,B\n"
        r_small = client.post("/model/arena-csv", files={"file": ("small.csv", csv_small, "text/csv")}, headers=headers)
        assert r_small.status_code == 422

        rows = ["f1,f2,target"] + [f"{i},{i*2},A" for i in range(44)] + ["99,198,RARE_ONE"]
        r_rare = client.post(
            "/model/arena-csv",
            files={"file": ("rare.csv", ("\n".join(rows)).encode("utf-8"), "text/csv")},
            headers=headers,
        )
        assert r_rare.status_code == 422


def test_wave2_llm_copilot_header_key_and_fast_fallback(monkeypatch):
    """A10: Gemini API key gửi qua header x-goog-api-key (không lộ trên URL) và fallback mượt khi lỗi mạng."""
    from src.assistant import copilot
    captured = {}

    def fake_post(url, headers=None, json=None, timeout=None):
        captured["url"] = url
        captured["headers"] = headers or {}
        captured["timeout"] = timeout
        raise RuntimeError("Simulated timeout")

    monkeypatch.setattr(copilot.httpx, "post", fake_post)
    sample_records = [
        {
            "ma_nv": "HC00001",
            "ho_ten": "Test User",
            "nam": 2026,
            "thang": 12,
            "diem_cbql": 88.0,
            "ty_le_hoan_thanh_kpi": 90.0,
            "ty_le_tre_han": 8.0,
            "xep_loai_ai": "A",
            "xep_loai_truyen_thong": "A",
            "canh_bao_phong_do": False,
        }
    ]
    res = copilot.answer_hr_question("Tổng hợp hồ sơ", sample_records, api_key="SECRET_TEST_KEY")
    assert res["mode"] == "offline_fallback"
    assert "SECRET_TEST_KEY" not in captured["url"]
    assert captured["headers"].get("x-goog-api-key") == "SECRET_TEST_KEY"


# ---------------------------------------------------------------------------
# WAVE 6: Security Hardening (HS256 JWT Anti-Spoofing) & BM.01 Math Bounds
# ---------------------------------------------------------------------------
def test_wave6_jwt_missing_token_returns_401():
    """Wave 6.1: Mọi API bảo vệ gọi khi thiếu Authorization Bearer token đều trả 401 (cấm fallback header thô)."""
    with TestClient(app) as client:
        spoof_only = {"X-User-Role": "hr", "X-User-MaNv": "HC00001"}
        assert client.get("/records").status_code == 401
        assert client.get("/records", headers=spoof_only).status_code == 401
        assert client.get("/employees", headers=spoof_only).status_code == 401
        assert client.get("/audit-logs", headers=spoof_only).status_code == 401
        assert client.patch("/forms/1/workflow", json={"trang_thai_moi": "Đã xác nhận"}, headers=spoof_only).status_code == 401
        assert client.post("/model/retrain", json={"don_vi": "Tất cả"}, headers=spoof_only).status_code == 401


def test_wave6_jwt_tampered_and_expired_token_returns_401():
    """Wave 6.1: Token bị sửa payload (leo thang role), sai chữ ký hoặc hết hạn đều trả 401."""
    with TestClient(app) as client:
        r_login = client.post("/api/login", json={"username": "cbcnv", "password": "123456"})
        assert r_login.status_code == 200
        orig_token = r_login.json()["access_token"]
        h_b64, p_b64, s_b64 = orig_token.split(".")

        # Sửa payload role từ employee -> hr nhưng giữ chữ ký cũ
        pad = "=" * (-len(p_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(p_b64 + pad).decode("utf-8"))
        payload["role"] = "hr"
        tampered_p = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).rstrip(b"=").decode("ascii")
        tampered_token = f"{h_b64}.{tampered_p}.{s_b64}"

        assert client.get("/audit-logs", headers={"Authorization": f"Bearer {tampered_token}"}).status_code == 401
        assert client.get("/records", headers={"Authorization": f"Bearer {h_b64}.{p_b64}.invalid_sig"}).status_code == 401

        # Token đã hết hạn -> 401
        expired_user = AuthenticatedUser("cbcnv", "employee", "HC00001", "Hoàng Minh Hằng", "Hoàng Minh Hằng", "NV", "Nhân viên")
        expired_token = create_access_token(expired_user, expires_in=-10)
        assert client.get("/records", headers={"Authorization": f"Bearer {expired_token}"}).status_code == 401


def test_wave6_jwt_anti_header_spoofing_returns_403():
    """Wave 6.1: Dùng JWT của nhân viên cbcnv nhưng cố gắn header giả X-User-Role: admin/hr → bắt buộc trả 403."""
    with TestClient(app) as client:
        emp_auth = _login_headers(client, "cbcnv")
        spoofed = {**emp_auth, "X-User-Role": "admin", "X-User-MaNv": "EN00002"}
        spoofed_hr = {**emp_auth, "X-User-Role": "hr"}

        assert client.patch("/forms/1/workflow", json={"trang_thai_moi": "Đã xác nhận"}, headers=spoofed).status_code == 403
        assert client.get("/audit-logs", headers=spoofed_hr).status_code == 403
        assert client.post("/model/retrain", json={"don_vi": "Tất cả"}, headers=spoofed_hr).status_code == 403
        assert client.get("/commitments/summary", headers=spoofed_hr).status_code == 403


def test_wave6_jwt_employee_cross_account_blocked_403():
    """Wave 6.1: Dùng JWT của cbcnv (HC00001) cố đọc hoặc nộp phiếu/cam kết của mã nhân viên khác → bắt buộc 403."""
    with TestClient(app) as client:
        emp_auth = _login_headers(client, "cbcnv")

        assert client.get("/records?ma_nv=EN00002", headers=emp_auth).status_code == 403
        assert client.get("/assistant/draft/EN00002", headers=emp_auth).status_code == 403
        assert client.post("/assistant/ask", json={"ma_nv": "EN00002", "question": "Xem giúp"}, headers=emp_auth).status_code == 403
        assert client.post(
            "/predict/single",
            headers=emp_auth,
            json={"ma_nv": "EN00002", "ho_ten": "Other", "thang": 12, "nam": 2026, "save_to_db": True},
        ).status_code == 403
        assert client.post(
            "/commitments",
            headers=emp_auth,
            json={"ma_nv": "EN00002", "ho_ten": "Other"},
        ).status_code == 403


def test_wave6_bm01_math_upper_boundary_p1_zero_cbql_max():
    """Wave 6.2 (Biên trên): Phần I = 0% nhưng Quản lý sửa CBQL = 100% → khóa Phần II = 100%, CBQL = Tổng = 80.0%."""
    from src.db.database import EvaluationRecord, SessionLocal

    rec_id = None
    try:
        with TestClient(app) as client:
            headers = _login_headers(client, "quanly")
            r_sub = client.post(
                "/predict/single",
                headers=headers,
                json={
                    "ma_nv": "EN00002",
                    "ho_ten": "Phan Thanh Dung",
                    "thang": 6,
                    "nam": 2028,
                    "diem_phan_1": 80.0,
                    "diem_phan_2": 80.0,
                    "diem_cbql": 80.0,
                    "trang_thai_duyet": "Chờ kiểm tra",
                    "save_to_db": True,
                },
            )
            assert r_sub.status_code == 200
            rec_id = r_sub.json()["saved_id"]

            r_wf = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={
                    "trang_thai_moi": "Đã xác nhận",
                    "vai_tro": "CBQL",
                    "diem_phan_1": 0.0,
                    "diem_cbql": 100.0,
                    "ghi_chu": "Test biên trên P1=0, CBQL=100",
                },
            )
            assert r_wf.status_code == 200
            body = r_wf.json()
            assert body["diem_phan_1"] == 0.0
            assert body["diem_phan_2"] == 100.0
            assert body["diem_cbql"] == 80.0
            assert body["diem_truyen_thong"] == 80.0
            assert abs(body["diem_cbql"] - (0.2 * body["diem_phan_1"] + 0.8 * body["diem_phan_2"])) <= 0.01
            assert body["score_sync_note"] is not None
    finally:
        if rec_id is not None:
            with SessionLocal() as db:
                db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).delete()
                db.commit()


def test_wave6_bm01_math_lower_boundary_p1_max_cbql_min():
    """Wave 6.2 (Biên dưới): Phần I = 100% nhưng Quản lý sửa CBQL = 0% → khóa Phần II = 0%, CBQL = Tổng = 20.0%."""
    from src.db.database import EvaluationRecord, SessionLocal

    rec_id = None
    try:
        with TestClient(app) as client:
            headers = _login_headers(client, "quanly")
            r_sub = client.post(
                "/predict/single",
                headers=headers,
                json={
                    "ma_nv": "EN00002",
                    "ho_ten": "Phan Thanh Dung",
                    "thang": 7,
                    "nam": 2028,
                    "diem_phan_1": 80.0,
                    "diem_phan_2": 80.0,
                    "diem_cbql": 80.0,
                    "trang_thai_duyet": "Chờ kiểm tra",
                    "save_to_db": True,
                },
            )
            assert r_sub.status_code == 200
            rec_id = r_sub.json()["saved_id"]

            r_wf = client.patch(
                f"/forms/{rec_id}/workflow",
                headers=headers,
                json={
                    "trang_thai_moi": "Đã xác nhận",
                    "vai_tro": "CBQL",
                    "diem_phan_1": 100.0,
                    "diem_cbql": 0.0,
                    "ghi_chu": "Test biên dưới P1=100, CBQL=0",
                },
            )
            assert r_wf.status_code == 200
            body = r_wf.json()
            assert body["diem_phan_1"] == 100.0
            assert body["diem_phan_2"] == 0.0
            assert body["diem_cbql"] == 20.0
            assert body["diem_truyen_thong"] == 20.0
            assert abs(body["diem_cbql"] - (0.2 * body["diem_phan_1"] + 0.8 * body["diem_phan_2"])) <= 0.01
            assert body["score_sync_note"] is not None
    finally:
        if rec_id is not None:
            with SessionLocal() as db:
                db.query(EvaluationRecord).filter(EvaluationRecord.id == rec_id).delete()
                db.commit()


def test_cloud_database_url_normalization():
    """Plan A Cloud DB: Chuẩn hóa chuỗi postgres:// -> postgresql:// và fallback SQLite cục bộ."""
    from src.db.database import normalize_database_url

    assert normalize_database_url(None).startswith("sqlite:///")
    assert normalize_database_url("   ").startswith("sqlite:///")
    assert (
        normalize_database_url("postgres://user:pass@ep-demo.neon.tech/neondb?sslmode=require")
        == "postgresql://user:pass@ep-demo.neon.tech/neondb?sslmode=require"
    )
    assert (
        normalize_database_url("postgresql://user:pass@host:5432/db")
        == "postgresql://user:pass@host:5432/db"
    )


def test_cloud_kv_store_persistence_and_health_db_field():
    """Plan A Cloud DB: Kiểm chứng AppKVStore đọc/ghi bền vững trong DB và /health báo đúng loại DB."""
    from src.db.database import AppKVStore, SessionLocal, kv_get, kv_set

    test_key = "_pytest_kv_roundtrip"
    try:
        kv_set(test_key, {"ok": True, "items": [1, 2, 3], "note": "Bền vững trên PostgreSQL"})
        loaded = kv_get(test_key)
        assert loaded == {"ok": True, "items": [1, 2, 3], "note": "Bền vững trên PostgreSQL"}

        with TestClient(app) as client:
            r_root = client.get("/")
            assert r_root.status_code == 200
            assert r_root.json()["database"] in ("sqlite", "postgresql")

            r_health = client.get("/health")
            assert r_health.status_code == 200
            assert r_health.json()["status"] == "ok"
            assert r_health.json()["database"] in ("sqlite", "postgresql")
    finally:
        with SessionLocal() as db:
            db.query(AppKVStore).filter(AppKVStore.key == test_key).delete()
            db.commit()
