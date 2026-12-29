"""
Module xác thực JWT (HS256 chuẩn RFC 7519) và phân quyền RBAC cho HR-Insight AI.

Đặc điểm bảo mật:
- Tự cài đặt HS256 thuần bằng stdlib (hmac + hashlib + base64) chuẩn RFC 7519,
  so sánh chữ ký hằng thời gian (hmac.compare_digest) để chống timing attack.
- Secret key đọc từ biến môi trường HR_INSIGHT_JWT_SECRET (không bao giờ ghi ra log/Audit Log).
- Tuyệt đối không tin tưởng bất kỳ header thô nào từ client (như X-User-Role, X-User-MaNv).
  Mọi vai trò (role) và mã nhân viên (ma_nv) chỉ được đọc từ payload JWT đã xác thực chữ ký.
- Chế độ Microservice (Production): Khi tích hợp vào hệ sinh thái ERP/HRM doanh nghiệp,
  chỉ cần cấu hình chung HR_INSIGHT_JWT_SECRET (hoặc thay đổi hàm xác thực sang RS256/JWKS)
  với API Gateway trung tâm để xác thực chéo không cần chia sẻ phiên.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from dataclasses import dataclass
from typing import Any, Callable

from fastapi import Depends, Header, HTTPException

_DEV_FALLBACK_SECRET = "hr-insight-dev-jwt-secret-change-in-production-2026"
JWT_EXPIRES_SECONDS = int(os.environ.get("HR_INSIGHT_JWT_EXPIRES", "43200"))  # 12 giờ


def _get_jwt_secret() -> bytes:
    secret = os.environ.get("HR_INSIGHT_JWT_SECRET") or _DEV_FALLBACK_SECRET
    return secret.encode("utf-8")


@dataclass(frozen=True)
class AuthenticatedUser:
    username: str
    role: str  # "employee" | "manager" | "hr"
    ma_nv: str | None
    ho_ten: str
    display_name: str
    title: str
    short_role: str


# Danh sách tài khoản demo phục vụ triển khai & bảo vệ ĐATN
DEMO_USER_RECORDS: dict[str, dict[str, Any]] = {
    "cbcnv": {
        "username": "cbcnv",
        "password_hash": hashlib.sha256("123456".encode("utf-8")).hexdigest(),
        "role": "employee",
        "ma_nv": "HC00001",
        "ho_ten": "Hoàng Minh Hằng",
        "display_name": "Hoàng Minh Hằng (HC00001)",
        "title": "Cán bộ nhân viên · Ban Đầu tư",
        "short_role": "Nhân viên",
    },
    "quanly": {
        "username": "quanly",
        "password_hash": hashlib.sha256("123456".encode("utf-8")).hexdigest(),
        "role": "manager",
        "ma_nv": "EN00002",
        "ho_ten": "Phan Thanh Dung",
        "display_name": "Phan Thanh Dung (EN00002)",
        "title": "Phó phòng Kỹ thuật Vận hành · CBQL (BM02)",
        "short_role": "Quản lý",
    },
    "admin": {
        "username": "admin",
        "password_hash": hashlib.sha256("123456".encode("utf-8")).hexdigest(),
        "role": "hr",
        "ma_nv": "EN00023",
        "ho_ten": "Đặng Văn Hùng",
        "display_name": "Đặng Văn Hùng (EN00023)",
        "title": "Phó phòng Hành chính Nhân sự · HR Admin (BM02)",
        "short_role": "HR Admin",
    },
}


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def create_access_token(
    user: AuthenticatedUser,
    expires_in: int = JWT_EXPIRES_SECONDS,
) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": user.username,
        "role": user.role,
        "ma_nv": user.ma_nv,
        "ho_ten": user.ho_ten,
        "display_name": user.display_name,
        "title": user.title,
        "short_role": user.short_role,
        "iat": now,
        "exp": now + int(expires_in),
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(_get_jwt_secret(), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> AuthenticatedUser:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=401,
            detail="Token xác thực không đúng định dạng. Vui lòng đăng nhập lại.",
        )
    header_b64, payload_b64, sig_b64 = parts
    try:
        header = json.loads(_b64url_decode(header_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Header của token xác thực không hợp lệ. Vui lòng đăng nhập lại.",
        )
    if header.get("alg") != "HS256" or header.get("typ") != "JWT":
        raise HTTPException(
            status_code=401,
            detail="Thuật toán ký token không được hỗ trợ.",
        )

    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = hmac.new(_get_jwt_secret(), signing_input, hashlib.sha256).digest()
    try:
        actual_sig = _b64url_decode(sig_b64)
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Chữ ký token không hợp lệ. Vui lòng đăng nhập lại.",
        )
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise HTTPException(
            status_code=401,
            detail="Chữ ký token không hợp lệ hoặc đã bị thay đổi. Vui lòng đăng nhập lại.",
        )

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=401,
            detail="Nội dung token xác thực bị lỗi. Vui lòng đăng nhập lại.",
        )

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or int(time.time()) >= int(exp):
        raise HTTPException(
            status_code=401,
            detail="Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
        )

    role = str(payload.get("role") or "").strip().lower()
    if role not in {"employee", "manager", "hr"}:
        raise HTTPException(
            status_code=401,
            detail="Vai trò trong token không hợp lệ.",
        )

    return AuthenticatedUser(
        username=str(payload.get("sub") or ""),
        role=role,
        ma_nv=str(payload["ma_nv"]).strip() if payload.get("ma_nv") else None,
        ho_ten=str(payload.get("ho_ten") or ""),
        display_name=str(payload.get("display_name") or payload.get("ho_ten") or ""),
        title=str(payload.get("title") or ""),
        short_role=str(payload.get("short_role") or ""),
    )


def authenticate_demo_user(username: str, password: str) -> AuthenticatedUser | None:
    rec = DEMO_USER_RECORDS.get((username or "").strip().lower())
    if not rec:
        return None
    pw_hash = hashlib.sha256((password or "").encode("utf-8")).hexdigest()
    if not hmac.compare_digest(rec["password_hash"], pw_hash):
        return None
    return AuthenticatedUser(
        username=rec["username"],
        role=rec["role"],
        ma_nv=rec["ma_nv"],
        ho_ten=rec["ho_ten"],
        display_name=rec["display_name"],
        title=rec["title"],
        short_role=rec["short_role"],
    )


def get_current_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
) -> AuthenticatedUser:
    """
    FastAPI Dependency bắt buộc xác thực JWT Bearer token.
    Tuyệt đối không fallback sang các header thô (X-User-Role / X-User-MaNv).
    """
    if not authorization or not authorization.strip():
        raise HTTPException(
            status_code=401,
            detail="Yêu cầu đăng nhập (thiếu Authorization Bearer token).",
        )
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=401,
            detail="Định dạng Authorization phải là 'Bearer <token>'.",
        )
    return decode_access_token(parts[1].strip())


def require_roles(*allowed_roles: str) -> Callable[[AuthenticatedUser], AuthenticatedUser]:
    allowed_set = {r.strip().lower() for r in allowed_roles}

    def _checker(current_user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if current_user.role not in allowed_set:
            raise HTTPException(
                status_code=403,
                detail="Tài khoản của bạn không có quyền thực hiện thao tác này.",
            )
        return current_user

    return _checker
