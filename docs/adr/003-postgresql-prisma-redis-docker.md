# ADR-003: PostgreSQL, Prisma ORM, Redis & Hạ tầng Docker trên VPS Việt Nam

- **Trạng thái:** Đã duyệt (`Accepted`)
- **Ngày:** `2026-12-22`
- **Liên quan:** [01-erd-phase1-mvp.md](../ERD/01-erd-phase1-mvp.md), [tech-stack.md](../doc/tech-stack.md)

## 1. Bối cảnh
Dữ liệu quản lý CLB Taekwondo mang tính quan hệ chặt chẽ (võ sinh, phụ huynh, lớp học, buổi học, điểm danh, hóa đơn, thanh toán, lịch sử đai) và đòi hỏi tính toàn vẹn ACID, đặc biệt ở các nghiệp vụ tài chính và chống trùng lặp (`idempotency`). Ngoài ra, hệ thống cần hàng đợi job nền cho thông báo Email/Zalo OA và thu phí định kỳ, đồng thời tối ưu chi phí triển khai trên VPS tại Việt Nam (`OQ-04`).

## 2. Quyết định
- **CSDL chính:** **PostgreSQL 16** với **Prisma ORM** quản lý schema & migration (`up`/`down`), đảm bảo type-safety cho NestJS.
- **Quy ước dữ liệu bắt buộc:**
  - Mọi bảng nghiệp vụ chính gắn `branch_id` (`BR-12`).
  - Tiền tệ lưu `BIGINT` (đơn vị `VND`), không dùng `float` (`BR-14`).
  - Timestamp lưu `UTC`, ngày học/kỳ thu dùng kiểu `DATE` (`NFR-06`).
  - Không xóa cứng võ sinh (`status = archived` — `BR-05`); bảng lịch sử (`audit_logs`, `payment_attempts`, `class_transfer_history`, `belt_history`) là `append-only` (`BR-06`).
- **Cache & Queue:** **Redis 7** cho phiên đăng nhập, rate-limit và hàng đợi thông báo/job định kỳ.
- **Đóng gói & CI/CD:** **Docker & Docker Compose** cho môi trường local/staging/VPS; **GitHub Actions** kiểm tra lint, typecheck, build và test tự động trên mỗi PR vào `develop`/`main`.

## 3. Hệ quả
- **Tích cực:** Môi trường dev và production đồng nhất, truy vấn báo cáo phức tạp hiệu quả ở quy mô `~300–1.000` học viên mà chưa cần Data Warehouse, dễ sao lưu hằng ngày và triển khai trên VPS Việt Nam.
- **Đánh đổi:** Cần theo dõi tài nguyên RAM/Disk của VPS khi chạy chung DB + Redis + App và thiết lập sao lưu tách biệt ngoài VPS (`OQ-12`).
