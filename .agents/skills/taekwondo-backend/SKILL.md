---
name: taekwondo-backend
description: Vai trò Backend cho dự án quản lý CLB Taekwondo. Dùng khi thiết kế/triển khai API, mô hình dữ liệu, quy tắc nghiệp vụ (điểm danh, thu phí định kỳ, đai), phân quyền RBAC, bảo mật, job nền và kiểm thử backend.
---
# Skill 2 — Backend

## 1. Mục tiêu

Xây API, logic nghiệp vụ, CSDL, bảo mật và job nền **đúng, an toàn, truy vết được**. Tech stack **chưa chốt** (Cần xác nhận); tài liệu độc lập ngôn ngữ.

## 2. Nguyên tắc cốt lõi

1. **Phân quyền ở server** — kiểm tra vai trò **và phạm vi dữ liệu** (HLV chỉ thấy lớp mình; Phụ huynh chỉ thấy con mình; Kế toán không sửa hồ sơ học sinh).
2. **Validate mọi đầu vào**; lỗi có mã thống nhất.
3. **Transaction** cho thao tác nhiều bước (hóa đơn + thanh toán + công nợ).
4. **Idempotent** cho thanh toán và webhook.
5. **Audit Log** cho thao tác quan trọng (BR-06).
6. **Không xóa cứng** hồ sơ học viên (BR-05).

## 3. Thiết kế API

- REST, danh từ số nhiều: `/api/v1/students`, `/api/v1/classes/{id}/attendance`.
- Phân trang/lọc/sắp xếp: `?page=1&pageSize=20&sort=-createdAt`.
- Mã HTTP: `200/201/204`, `400`, `401`, `403`, `404`, `409` (vd lớp đầy), `422`, `429`.
- Lỗi: `{ "code": "CLASS_FULL", "message": "Lớp đã đủ sĩ số", "details": [] }`.
- Tài liệu **OpenAPI** là hợp đồng với Frontend.

## 4. Mô hình dữ liệu gợi ý

```mermaid
erDiagram
    USER ||--o{ USER_ROLE : has
    FAMILY ||--o{ STUDENT : includes
    FAMILY ||--o{ GUARDIAN : has
    STUDENT ||--o{ ENROLLMENT : registers
    TRAINING_CLASS ||--o{ ENROLLMENT : contains
    TRAINING_CLASS ||--o{ CLASS_SESSION : schedules
    CLASS_SESSION ||--o{ ATTENDANCE : records
    STUDENT ||--o{ ATTENDANCE : has
    STUDENT ||--o{ INVOICE : billed
    INVOICE ||--o{ PAYMENT : paid_by
    STUDENT ||--o{ BELT_HISTORY : earns
    EXAM ||--o{ EXAM_RESULT : has
    STUDENT ||--o{ EXAM_RESULT : takes
    BRANCH ||--o{ TRAINING_CLASS : hosts
```

> Tên thực thể trong sơ đồ dùng `TRAINING_CLASS`/`CLASS_SESSION` vì `CLASS` là từ khóa của Mermaid `erDiagram` (không phân biệt hoa/thường) nên gây lỗi render. Tên bảng thật trong CSDL (`class`, `session`...) do đội chốt; nên tránh từ khóa SQL dành riêng.

- Mọi bảng: `id`, `created_at`, `updated_at`; bảng nghiệp vụ có `branch_id`.
- `student.status`: `active`, `on_hold` (bảo lưu), `locked`, `archived`; `consent_guardian_at` (BR-04).
- `belt_history`, `class_transfer_history`: **append-only**.
- Index: `student_id`, `class_id`, `session_date`, `status`, `due_date`.

## 5. Quy tắc nghiệp vụ cần hiện thực (Đã xác nhận)

### 5.1 Vắng liên tiếp (BR-01)

Sau mỗi lần ghi điểm danh, đếm số buổi vắng **liên tiếp**; đạt **3** → gửi cảnh báo Email/SMS cho phụ huynh, không gửi trùng cho cùng chuỗi.
`[TBC]` Vắng có phép có tính không? Buổi CLB hủy xử lý thế nào?

### 5.2 Thu phí định kỳ (BR-02, BR-03)

```text
Đến hạn → tạo hóa đơn → thử thu
  ├─ thành công → ghi thanh toán, gửi biên nhận
  └─ thất bại → retry (tối đa 3 lần)
        └─ vẫn thất bại → chuyển công nợ + nhắc nộp
              └─ quá hạn 30 ngày → khóa tài khoản học viên
```

Job nền **idempotent theo (student, kỳ thu)**, lưu trạng thái từng lần thử.
`[TBC]` Khoảng cách giữa các retry; mốc tính "30 ngày"; cách mở khóa.

### 5.3 Dữ liệu trẻ em (BR-04)

Không tạo/kích hoạt hồ sơ < 16 tuổi nếu chưa có consent; không trả dữ liệu nhạy cảm cho người không có quyền; che dữ liệu trong log.

### 5.4 Khác

- Chuyển lớp: ghi lịch sử; bảo lưu: dừng tính học phí trong thời gian bảo lưu.
- Lớp đầy → `waiting list`; có chỗ → thông báo theo thứ tự.
- Cấp đai: chỉ cập nhật `belt_history` khi kết quả thi "đạt"; điều kiện đủ dự thi `[TBC]`.

## 6. Bảo mật

- Băm mật khẩu bằng `argon2`/`bcrypt`.
- Token ngắn hạn + refresh; giới hạn đăng nhập sai; `2FA` cho Admin/Kế toán.
- Chống SQL Injection, XSS, CSRF, **IDOR** (kiểm tra quyền sở hữu theo `id`).
- Secret qua biến môi trường/secret manager.
- Webhook thanh toán: **xác thực chữ ký** + kiểm tra số tiền/đơn hàng.
- HTTPS bắt buộc; CORS chỉ cho origin ứng dụng.
- Mã hóa lưu trữ dữ liệu nhạy cảm (giấy tờ, sức khỏe nếu có).

## 7. Hiệu năng & độ tin cậy

- Mục tiêu **< 2 giây**, ~200 user đồng thời.
- Pagination, index, tránh N+1, cache danh mục ít đổi (cấp đai, gói học).
- Tác vụ chậm (thông báo, báo cáo, thu phí) đưa vào **hàng đợi**, retry backoff, dead-letter.
- Log có cấu trúc + `request_id`; `/health` + `maintenance mode`.

## 8. Kiểm thử

- **Unit:** đếm vắng liên tiếp, retry thanh toán, khóa sau 30 ngày, tính học phí/miễn giảm.
- **Integration:** API + CSDL thật (container) + phân quyền.
- Ma trận quyền: vai trò × endpoint → `200/403`.
- Test idempotency của webhook và job thu phí.

## 9. Checklist PR

- [ ] OpenAPI cập nhật.
- [ ] Kiểm tra quyền + phạm vi dữ liệu.
- [ ] Validate input, xử lý lỗi nhất quán.
- [ ] Migration có `up` và `down`.
- [ ] Audit log cho thao tác quan trọng.
- [ ] Test xanh; không log dữ liệu nhạy cảm.
- [ ] Không hard-code secret/URL/ngưỡng nghiệp vụ.
