# Thiết kế ERD & Lược đồ Dữ liệu — Pha 1 (MVP)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **CSDL mục tiêu** | PostgreSQL (`Prisma ORM 6.x`) — Đã xác nhận (`OQ-04`) |
| **Phiên bản** | `1.0` |
| **Ngày lập** | `2026-12-22` |
| **Căn cứ** | [01-vision-and-scope.md](../SRS/01-vision-and-scope.md), [02-srs-phase1-mvp.md](../SRS/02-srs-phase1-mvp.md), [01-use-cases-phase1-mvp.md](../UseCase/01-use-cases-phase1-mvp.md) |

---

## 1. Nguyên tắc thiết kế dữ liệu bắt buộc
1. **Đa chi nhánh ngay từ đầu:** Mọi bảng nghiệp vụ chính đều có `branch_id NOT NULL` (`BR-12`).
2. **Tiền tệ chính xác:** Toàn bộ cột tiền tệ dùng `BIGINT` (đơn vị `VND`), ràng buộc `CHECK (amount >= 0)` — không dùng `FLOAT`/`DOUBLE` (`BR-14`).
3. **Thời gian chuẩn hóa:** Mọi mốc thời gian dùng `TIMESTAMPTZ` lưu `UTC`; ngày sinh, ngày buổi học, kỳ thu dùng kiểu `DATE` (`NFR-06`).
4. **Không xóa cứng võ sinh:** Dùng `status = 'archived'` (`BR-05`).
5. **Bảng lịch sử bất biến (`append-only`):** `audit_logs`, `payment_attempts`, `class_transfer_history`, `belt_history` chỉ thêm mới (`BR-06`).
6. **Cấu hình động:** Các tham số nghiệp vụ (ngưỡng vắng `3` buổi, chế độ `unexcused_only`, ngưỡng tuổi `16`, hạn khóa `30` ngày…) lưu trong bảng `system_settings`, không hard-code.

---

## 2. Sơ đồ ERD cốt lõi (`erDiagram`)

```mermaid
erDiagram
    branches ||--o{ users : "has"
    branches ||--o{ classes : "hosts"
    branches ||--o{ students : "registers"
    branches ||--o{ tuition_plans : "offers"

    roles ||--o{ user_roles : "assigned"
    users ||--o{ user_roles : "holds"
    users ||--o| instructors : "profile"
    users ||--o| family_accounts : "owns"
    users ||--o| students : "independent_account"
    users ||--o{ audit_logs : "performs"

    family_accounts ||--o{ students : "manages"
    belt_ranks ||--o{ students : "current_belt"
    students ||--o{ belt_history : "records"
    belt_ranks ||--o{ belt_history : "target_belt"

    instructors ||--o{ class_schedules : "teaches"
    classes ||--o{ class_schedules : "has_weekly_slots"
    classes ||--o{ class_sessions : "generates"
    instructors ||--o{ class_sessions : "leads_or_subs"

    classes ||--o{ enrollments : "contains"
    students ||--o{ enrollments : "joins"
    classes ||--o{ waiting_lists : "queues"
    students ||--o{ waiting_lists : "waits_in"
    students ||--o{ class_transfer_history : "transfers"

    class_sessions ||--o{ attendances : "tracks"
    students ||--o{ attendances : "marked_in"

    tuition_plans ||--o{ student_subscriptions : "defines"
    students ||--o{ student_subscriptions : "subscribes"
    family_accounts ||--o{ invoices : "billed_to"
    students ||--o{ invoices : "for_student"
    invoices ||--o{ payments : "settled_by"
    invoices ||--o{ payment_attempts : "tracks_attempts"

    users ||--o{ notifications : "receives"
```

---

## 3. Bảng tổng hợp Thực thể & Ràng buộc CSDL

### 3.1. Nhóm Tổ chức, Cấu hình & Phân quyền
| Bảng | Định nghĩa nghiệp vụ | Khóa & Ràng buộc chính (`DB-level`) | Ghi chú |
| :--- | :--- | :--- | :--- |
| `branches` | Chi nhánh / võ đường (mặc định khởi đầu 2 chi nhánh) | `PK(id)`, `UNIQUE(code)`, `status` | Hỗ trợ mở rộng đa chi nhánh |
| `system_settings` | Tham số cấu hình nghiệp vụ linh hoạt | `PK(id)`, `UNIQUE(branch_id, key)` | Lưu `absence_alert_threshold`, `absence_count_mode`, `min_independent_student_age`, `overdue_lock_days`, `maintenance_mode` |
| `roles` | Danh mục 7 vai trò chuẩn RBAC | `PK(id)`, `UNIQUE(code)` | `ADMIN`, `INSTRUCTOR`, `RECEPTIONIST`, `ACCOUNTANT`, `PARENT`, `STUDENT`, `EXAMINER` |
| `users` | Tài khoản đăng nhập hệ thống | `PK(id)`, `UNIQUE(email)`, `UNIQUE(phone)`, `password_hash`, `status` | Không chứa dữ liệu nhạy cảm thừa |
| `user_roles` | Gán vai trò & phạm vi chi nhánh cho tài khoản | `PK(id)`, `UNIQUE(user_id, role_id, branch_id)` | Hỗ trợ 1 người có nhiều vai trò/chi nhánh |
| `audit_logs` | Nhật ký kiểm toán bất biến (**append-only**) | `PK(id)`, `INDEX(entity_type, entity_id)`, `INDEX(created_at)` | `actor_id`, `action`, `before_data (JSONB)`, `after_data (JSONB)`, `ip_address` |

### 3.2. Nhóm Võ sinh, Phụ huynh & Cấp đai
| Bảng | Định nghĩa nghiệp vụ | Khóa & Ràng buộc chính (`DB-level`) | Ghi chú |
| :--- | :--- | :--- | :--- |
| `family_accounts` | Tài khoản gia đình của phụ huynh quản lý nhiều con | `PK(id)`, `FK(user_id)`, `FK(branch_id)` | Dùng thanh toán gộp & xem hồ sơ các con |
| `belt_ranks` | Danh mục cấp đai Taekwondo (trắng → đen/đẳng) | `PK(id)`, `UNIQUE(code)`, `sort_order` | Bảng cấu hình, không hard-code |
| `students` | Hồ sơ võ sinh tập trung | `PK(id)`, `UNIQUE(student_code)`, `FK(branch_id)`, `FK(family_account_id)`, `FK(user_id NULL)`, `FK(current_belt_id)`, `date_of_birth (DATE)`, `health_note (TEXT NULL)`, `consent_guardian_at (TIMESTAMPTZ NULL)`, `status` | `status`: `pending`, `trial`, `active`, `on_hold`, `locked`, `archived` (**không xóa cứng — `BR-05`**) |
| `belt_history` | Lịch sử thăng cấp đai (**append-only**) | `PK(id)`, `FK(student_id)`, `FK(from_belt_id)`, `FK(to_belt_id)`, `promoted_date (DATE)` | Sẵn sàng cho Pha 2 thi lên đai |

### 3.3. Nhóm Lớp học, Lịch học, HLV & Điểm danh
| Bảng | Định nghĩa nghiệp vụ | Khóa & Ràng buộc chính (`DB-level`) | Ghi chú |
| :--- | :--- | :--- | :--- |
| `instructors` | Hồ sơ huấn luyện viên | `PK(id)`, `FK(user_id)`, `FK(branch_id)`, `FK(belt_rank_id)`, `certificates (JSONB)` | Lễ tân chỉ được đọc (`BR-08`) |
| `classes` | Danh mục lớp học (tạo không giới hạn) | `PK(id)`, `FK(branch_id)`, `max_capacity CHECK (> 0)`, `color_hex`, `status` | Lưu phân loại độ tuổi/cấp đai mục tiêu |
| `class_schedules` | Lịch lặp cố định hằng tuần của lớp | `PK(id)`, `FK(class_id)`, `FK(instructor_id)`, `day_of_week (1..7)`, `start_time`, `end_time`, `room_name` | 1 lớp có nhiều ca/tuần |
| `class_sessions` | Từng buổi học cụ thể theo ngày để điểm danh | `PK(id)`, `FK(class_id)`, `session_date (DATE)`, `FK(instructor_id)`, `FK(substitute_instructor_id NULL)`, `status` | `status`: `scheduled`, `completed`, `cancelled_by_club` |
| `enrollments` | Ghi danh võ sinh vào lớp | `PK(id)`, `FK(class_id)`, `FK(student_id)`, `Partial UNIQUE(class_id, student_id) WHERE status = 'active'` | `status`: `active`, `transferred`, `completed`, `dropped` |
| `waiting_lists` | Danh sách chờ khi lớp đạt `max_capacity` | `PK(id)`, `FK(class_id)`, `FK(student_id)`, `priority_order`, `status` | `status`: `waiting`, `offered`, `enrolled`, `cancelled` |
| `class_transfer_history` | Lịch sử chuyển lớp (**append-only**) | `PK(id)`, `FK(student_id)`, `FK(from_class_id)`, `FK(to_class_id)`, `transferred_at` | Truy vết chuyển lớp (`BR-06`) |
| `attendances` | Bản ghi điểm danh từng buổi | `PK(id)`, `UNIQUE(session_id, student_id)`, `FK(marked_by_user_id)`, `status`, `training_note` | `status`: `present`, `absent_unexcused`, `absent_excused`, `late` (`BR-10`) |

### 3.4. Nhóm Học phí, Thanh toán & Thông báo
| Bảng | Định nghĩa nghiệp vụ | Khóa & Ràng buộc chính (`DB-level`) | Ghi chú |
| :--- | :--- | :--- | :--- |
| `tuition_plans` | Danh mục gói học (tháng/quý/năm/gia đình) | `PK(id)`, `FK(branch_id)`, `billing_cycle`, `price_vnd BIGINT CHECK (>= 0)`, `is_active` | Không hard-code giá |
| `student_subscriptions` | Gói học đang áp dụng cho võ sinh | `PK(id)`, `FK(student_id)`, `FK(tuition_plan_id)`, `start_date (DATE)`, `end_date (DATE NULL)`, `status` | Nguồn để job sinh hóa đơn định kỳ |
| `invoices` | Hóa đơn định kỳ hoặc khoản thu một lần | `PK(id)`, `UNIQUE(invoice_code)`, `FK(branch_id)`, `FK(student_id)`, `FK(family_account_id NULL)`, `invoice_type`, `billing_period (VARCHAR NULL)`, `Partial UNIQUE(student_id, billing_period) WHERE invoice_type = 'recurring'`, `subtotal_vnd`, `discount_vnd`, `final_amount_vnd CHECK (>= 0)`, `due_date (DATE)`, `retry_count`, `status` | `status`: `unpaid`, `partial`, `paid`, `overdue`, `void` (**nền tảng idempotent — `BR-02`**) |
| `payments` | Khoản tiền thực thu hợp lệ cho hóa đơn | `PK(id)`, `FK(invoice_id)`, `amount_vnd BIGINT CHECK (> 0)`, `method`, `provider_tx_id UNIQUE NULL`, `paid_at`, `recorded_by_user_id` | `method`: `cash`, `bank_transfer`, `vnpay_qr`, `momo` (`BR-14`, `BR-15`) |
| `payment_attempts` | Nhật ký mọi lần thử/webhook thanh toán (**append-only**) | `PK(id)`, `FK(invoice_id)`, `provider`, `provider_tx_id`, `status`, `raw_payload_masked (JSONB)` | Phục vụ đối soát & retry (`BR-06`) |
| `notifications` | Lịch sử gửi thông báo Email / Zalo OA | `PK(id)`, `FK(recipient_user_id)`, `channel`, `event_type`, `dedupe_key UNIQUE NULL`, `status`, `retry_count`, `sent_at` | `dedupe_key` chống gửi trùng cảnh báo (`BR-11`) |

---

## 4. Index ưu tiên cho hiệu năng (`NFR-01 < 2s`)
- `students`: `(branch_id, status)`, `(family_account_id)`, `(full_name)` (trigram/search)
- `class_sessions`: `(class_id, session_date)`, `(instructor_id, session_date)`
- `attendances`: `(student_id, created_at DESC)` (tính nhanh chuỗi vắng liên tiếp `BR-01`)
- `invoices`: `(branch_id, status, due_date)` (job quét công nợ & báo cáo), `(student_id, billing_period)`
- `payments`: `(invoice_id)`, `(paid_at)` (báo cáo doanh thu)
- `audit_logs`: `(entity_type, entity_id, created_at DESC)`
