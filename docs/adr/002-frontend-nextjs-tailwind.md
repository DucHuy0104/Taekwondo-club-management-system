# ADR-002: Kiến trúc Frontend Next.js, TypeScript, Tailwind CSS & i18n

- **Trạng thái:** Đã duyệt (`Accepted`)
- **Ngày:** `2026-12-22`
- **Liên quan:** [02-srs-phase1-mvp.md](../SRS/02-srs-phase1-mvp.md), [tech-stack.md](../doc/tech-stack.md)

## 1. Bối cảnh
Hệ thống phục vụ đồng thời 4 không gian giao diện: Back-office (Admin, Lễ tân, Kế toán), giao diện Huấn luyện viên (ưu tiên tablet/mobile điểm danh nhanh), Cổng Phụ huynh/Học sinh (đơn giản, dễ dùng) và Trang đăng ký trực tuyến công khai (`NFR-05`). Pha 3 dự kiến bổ sung tiếng Anh cho HLV nước ngoài.

## 2. Quyết định
- Sử dụng **Next.js (App Router) + React + TypeScript** kết hợp **Tailwind CSS**.
- Tổ chức mã nguồn theo hướng tính năng (`src/features/*`) và thành phần dùng chung (`src/shared/ui`, `src/shared/api`, `src/shared/i18n`, `src/shared/utils`).
- Toàn bộ chuỗi giao diện tách ra từ điển ngôn ngữ `src/shared/i18n/vi.json` (mặc định tiếng Việt) và chuẩn bị sẵn cấu trúc mở rộng sang `en.json` ở Pha 3.
- Chuẩn định dạng hiển thị: tiền tệ `1.500.000 ₫` (`VND`), ngày `dd/MM/yyyy`, múi giờ `Asia/Ho_Chi_Minh`.
- Không lưu dữ liệu nhạy cảm của trẻ em vào `localStorage`, URL query hoặc console log (`BR-04`, `NFR-03`).

## 3. Hệ quả
- **Tích cực:** Hỗ trợ SSR/SEO cho trang đăng ký trực tuyến, responsive đồng bộ từ mobile (`360px`) đến desktop (`1280px+`), dễ mở rộng đa ngôn ngữ mà không phải sửa lại từng component.
- **Đánh đổi:** Cần kiểm soát chặt ranh giới Server Component / Client Component và chuẩn hóa API client theo OpenAPI.
