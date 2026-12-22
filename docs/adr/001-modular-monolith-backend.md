# ADR-001: Kiến trúc Modular Monolith với NestJS & TypeScript cho Backend

- **Trạng thái:** Đã duyệt (`Accepted`)
- **Ngày:** `2026-12-22`
- **Liên quan:** [01-vision-and-scope.md](../SRS/01-vision-and-scope.md), [tech-stack.md](../doc/tech-stack.md)

## 1. Bối cảnh
Hệ thống Quản lý CLB Taekwondo hướng đến quy mô ban đầu `~300` học viên, `10` HLV, `2` chi nhánh và `~200` người dùng đồng thời (`NFR-01`). Hệ thống có nhiều phân hệ nghiệp vụ gắn kết chặt chẽ (hồ sơ võ sinh, lớp học, điểm danh, học phí định kỳ, công nợ, phân quyền RBAC, audit log) và cần giao nhanh bản MVP với đội ngũ nhỏ.

## 2. Quyết định
- Sử dụng kiến trúc **Modular Monolith** trên nền **NestJS (TypeScript)**.
- Giao tiếp FE–BE qua **RESTful API** có tiền tố `/api/v1` và tài liệu hợp đồng **OpenAPI / Swagger** tại `/api/docs`.
- Tổ chức code theo ranh giới module nghiệp vụ rõ ràng:
  `identity-access`, `students`, `classes`, `attendance`, `billing`, `notifications`, `reporting`, `audit`, `health`.
- Các module chỉ tương tác qua service/interface công khai, không truy cập chéo bảng nghiệp vụ tùy tiện.
- Chuẩn định dạng lỗi API thống nhất toàn hệ thống:
  `{ "code": "ERROR_CODE", "message": "Thông báo tiếng Việt", "details": [] }`.
- Mọi kiểm tra phân quyền (`RBAC` + phạm vi dữ liệu `branch_id` / lớp / `Family Account`) thực thi bắt buộc ở Backend (`BR-07`, `BR-08`).

## 3. Hệ quả
- **Tích cực:** Triển khai đơn giản, transaction ACID xuyên module dễ dàng (đặc biệt cho hóa đơn + thanh toán + công nợ), chia sẻ cùng ngôn ngữ TypeScript với Frontend, dễ tách thành microservice khi quy mô tăng lớn.
- **Đánh đổi:** Cần kỷ luật review PR để giữ ranh giới module sạch, tránh phụ thuộc vòng tròn.
