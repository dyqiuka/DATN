# Hướng dẫn Triển khai Miễn phí 100% — Phương án A (Không cần thẻ tín dụng)

Kiến trúc triển khai Production hoàn toàn miễn phí cho **HR-Insight AI**:

- **Database (PostgreSQL Cloud):** **Neon** (512MB miễn phí) hoặc **Supabase** (500MB miễn phí).
- **Backend FastAPI + AI (LightGBM / CatBoost / SHAP / Retrain):** **Hugging Face Spaces** (Docker SDK — **2 vCPU, 16GB RAM miễn phí**, không lo tràn RAM như Render 512MB).
- **Frontend Next.js 15:** **Vercel** (Hobby miễn phí, HTTPS tự động, CDN toàn cầu).
- **Chạy trên máy cá nhân:** Vẫn tự động dùng SQLite cục bộ nếu không đặt biến `DATABASE_URL`.

---

## Bước 1: Tạo Database PostgreSQL miễn phí (chọn 1 trong 2 — khuyên dùng Neon)

### Cách 1A — Neon (Khuyên dùng, không bị tạm dừng sau 7 ngày)
1. Truy cập https://neon.tech → Đăng nhập bằng GitHub.
2. Bấm **New Project** → Đặt tên `hr-insight-db` → Chọn Region gần Việt Nam nhất (ví dụ **Singapore / AWS ap-southeast-1**) → **Create project**.
3. Copy chuỗi **Connection string** (dạng `postgresql://neondb_owner:...@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).
4. Lưu lại chuỗi này làm biến môi trường `DATABASE_URL` cho Bước 2.

### Cách 1B — Supabase (Dự phòng)
1. Truy cập https://supabase.com → Đăng nhập GitHub → **New Project** (Region: Singapore).
2. Vào **Project Settings → Database → Connection string → URI (Transaction Pooler hoặc Session Pooler port 6543 / 5432)** → Copy chuỗi `postgresql://...` (nhớ thay `[YOUR-PASSWORD]` bằng mật khẩu DB bạn đặt).

> **Lưu ý:** Ngay lần khởi động đầu tiên trên server, hệ thống tự tạo đủ 5 bảng (`evaluation_criteria`, `employee_profiles`, `evaluation_records`, `evaluation_task_items`, `app_kv_store`) và tự nạp sẵn 180 nhân sự + 2.160 hồ sơ đánh giá 12 tháng vào PostgreSQL.

---

## Bước 2: Deploy Backend AI lên Hugging Face Spaces (16GB RAM miễn phí)

1. Truy cập https://huggingface.co/new-space (đăng ký/đăng nhập miễn phí).
2. Điền thông tin:
   - **Space name:** `hr-insight-ai-api`
   - **License:** `mit`
   - **Select the Space SDK:** chọn **Gradio** → chọn template **Blank** *(hoàn toàn miễn phí, không cần gói Paid như Docker; file `app.py` tự chạy FastAPI ở cổng 7860)*.
   - **Space hardware:** chọn **CPU Basic** *(2 vCPU · 16 GB RAM · FREE)*.
   - **Visibility:** chọn **Public** (để Frontend Vercel gọi API tự do).
   - Bấm **Create Space**.
3. Vào tab **Settings → Variables and secrets → New secret** và thêm **2 Secret bắt buộc**:
   - `DATABASE_URL` = *(dán chuỗi PostgreSQL bạn copy ở Bước 1)*
   - `HR_INSIGHT_JWT_SECRET` = *(chuỗi ngẫu nhiên dài tối thiểu 32 ký tự, ví dụ `hr-insight-2026-super-secret-jwt-key-9x8y7z`)*
   - *(Tùy chọn)* `CORS_ORIGINS` = `*` (hoặc sau khi xong Bước 3 thì điền đúng domain Vercel của bạn, ví dụ `https://hr-insight-ai.vercel.app`).
4. Đẩy mã nguồn từ máy lên Hugging Face Space (dùng PowerShell tại thư mục `E:\Do An Tot Nghiep\HR-Insight AI`):
   ```powershell
   # Thay <HF_USERNAME> bằng tên tài khoản Hugging Face của bạn
   git remote add hf https://huggingface.co/spaces/<HF_USERNAME>/hr-insight-ai-api
   git push hf main --force
   ```
   *(Khi Git hỏi mật khẩu, nhập **Hugging Face Access Token** có quyền `Write` tạo tại https://huggingface.co/settings/tokens — file `README.md` đã có sẵn cấu hình `sdk: docker` & `app_port: 7860` nên Hugging Face sẽ tự nhận diện và build ngay lập tức).*
5. Đợi khoảng **3–5 phút** cho Docker build xong (xem tiến trình tại tab **Logs**). Khi trạng thái chuyển xanh **Running**, mở đường dẫn sau để kiểm tra:
   - `https://<HF_USERNAME>-hr-insight-ai-api.hf.space/health`
   - Kết quả chuẩn phải thấy: `{"status":"ok","model":"HR-Insight Adaptive Hybrid","database":"postgresql"}`.

---

## Bước 3: Deploy Frontend Next.js lên Vercel (Miễn phí)

1. Truy cập https://vercel.com/new → Đăng nhập bằng GitHub.
2. Chọn repository **`dyqiuka/DATN`** → bấm **Import**.
3. Cấu hình dự án:
   - **Root Directory:** bấm **Edit** → chọn **`frontend-web`**.
   - **Framework Preset:** tự nhận **Next.js**.
   - Mở mục **Environment Variables**, thêm đúng 1 biến:
     - Name: `NEXT_PUBLIC_API_URL`
     - Value: `https://<HF_USERNAME>-hr-insight-ai-api.hf.space` *(không có dấu `/` ở cuối)*
4. Bấm **Deploy** và đợi ~1–2 phút.
5. Xong! Bạn sẽ có đường link web chính thức dạng `https://datn-xxx.vercel.app` để mở trên mọi máy tính, điện thoại hoặc gửi giảng viên chấm đồ án!

---

## Tài khoản đăng nhập Demo trên môi trường Cloud

- **HR Admin:** `admin` / `123456`
- **Cán bộ Quản lý:** `quanly` / `123456`
- **Cán bộ Nhân viên:** `cbcnv` / `123456`

## Lưu ý nhỏ khi đi bảo vệ đồ án
- Hugging Face Space bản miễn phí sẽ tự ngủ nếu **48 giờ** không có ai truy cập. Trước giờ bảo vệ 5 phút, bạn chỉ cần mở link `/health` (hoặc đăng nhập web 1 lần) để đánh thức container dậy là toàn bộ hệ thống chạy mượt tức thì (< 1 giây/lệnh)!
