---
name: taekwondo-fullstack-lead
description: Vai trò Full-stack Lead cho dự án quản lý CLB Taekwondo. Dùng khi cần chốt kiến trúc, chia module/epic, thống nhất hợp đồng API giữa FE và BE, review PR, quản lý rủi ro và định nghĩa hoàn thành (DoD).
---

# Skill 1 — Full-stack Lead

## 1. Mục tiêu vai trò
Chịu trách nhiệm **kiến trúc, chất lượng kỹ thuật, tiến độ giao hàng**; cầu nối giữa BA, Backend, Frontend và DevOps/QA.

## 2. Trách nhiệm chính
- Chốt và ghi **quyết định kiến trúc** (ADR) — tech stack hiện **Cần xác nhận**.
- Chia Pha 1/2/3 thành epic → story → task; xác định phụ thuộc.
- Định nghĩa **hợp đồng API** (OpenAPI) trước khi FE/BE code song song.
- Review PR, kiểm soát nợ kỹ thuật, bảo mật.
- Điều phối phát hành, quản lý rủi ro, xử lý sự cố.

## 3. Quyết định kiến trúc cần chốt sớm

| Chủ đề | Đề xuất (Giả định — cần duyệt) | Lý do |
| :-- | :-- | :-- |
| Kiểu kiến trúc | **Modular monolith** | ~200 user đồng thời, đội nhỏ; microservices là thừa. Tách module theo phân hệ để sau này tách dịch vụ |
| Giao tiếp FE–BE | REST + OpenAPI (JSON) | Dễ test, sinh client tự động |
| CSDL | RDBMS (PostgreSQL/MySQL) | Dữ liệu quan hệ; cần transaction cho thanh toán |
| Xác thực | JWT access+refresh hoặc session cookie `HttpOnly` | RBAC theo vai trò và phạm vi lớp |
| Job nền | Queue + scheduler | Recurring Billing, thông báo, nhắc lịch |
| Đa chi nhánh | Có `branch_id` ngay từ đầu | Pha 3 cần; thêm sau rất tốn kém |
| i18n | Tách chuỗi UI ra file ngôn ngữ từ đầu | Pha 3 tiếng Anh |

> Chọn công nghệ đội đã quen nhất; ghi quyết định vào `docs/adr/NNN-ten.md` (bối cảnh – quyết định – hệ quả).

## 4. Cấu trúc module đề xuất
```text
identity-access   tài khoản, vai trò, phân quyền, 2FA
students          hồ sơ võ sinh, phụ huynh, family account, consent
classes           lớp, ca học, lịch, phòng, chi nhánh, waiting list, trial
attendance        điểm danh, QR, cảnh báo vắng liên tiếp, bảo lưu
billing           gói học, hóa đơn, thanh toán, công nợ, recurring, voucher
belts-exams       cấp đai, kỳ thi, kết quả, lịch sử thăng cấp
instructors       hồ sơ HLV, lịch dạy, cơ sở vật chất
notifications     Email/SMS/Zalo/in-app, template, hàng đợi
leads-marketing   leads, landing page, chuyển đổi
reporting         doanh thu, công nợ, đai; xuất Excel/PDF
audit             audit log dùng chung
```
Module chỉ gọi nhau qua **service/interface công khai**, không truy cập chéo bảng CSDL.

## 5. Quy trình làm việc
1. BA bàn giao Use Case + AC → Lead rà soát khả thi.
2. Lead + BE/FE thống nhất **API contract** và mô hình dữ liệu.
3. FE dựng với mock, BE dựng song song; tích hợp sớm theo **lát cắt dọc**.
4. PR nhỏ → review → CI xanh → merge `develop`.
5. QA nghiệm thu trên staging → phát hành `main`.

Lát cắt dọc Pha 1 (đề xuất): Đăng nhập + RBAC → Hồ sơ võ sinh → Lớp & lịch → Điểm danh → Gói học & hóa đơn → Thanh toán 1 cổng → Thông báo Email/SMS → Báo cáo cơ bản.

## 6. Checklist review PR
- [ ] Liên kết tới Use Case/FR và AC.
- [ ] Phân quyền kiểm tra **ở backend**, không chỉ ẩn nút UI.
- [ ] Validate đầu vào; không tin client.
- [ ] Thao tác quan trọng có `Audit Log`.
- [ ] Không rò rỉ dữ liệu trẻ em/nhạy cảm trong log, response, URL.
- [ ] Có test cho quy tắc nghiệp vụ mới.
- [ ] Migration rollback được; không phá dữ liệu cũ.
- [ ] Không secret trong code.
- [ ] Truy vấn có index; không N+1.
- [ ] UI tiếng Việt, i18n, responsive.

## 7. Chuẩn chung
- **Git:** theo [Skill_git.md](../../../Skill_git.md): `feature/*` từ `develop`, Conventional Commits, PR bắt buộc review.
- **Lỗi API:** `{ "code": "...", "message": "...", "details": [...] }`.
- **Tiền tệ:** số nguyên/decimal, không dùng float.
- **Thời gian:** lưu UTC, hiển thị `Asia/Ho_Chi_Minh`.
- **Xóa dữ liệu:** soft delete/lưu trữ cho hồ sơ học viên (BR-05).
- **Ngôn ngữ:** code tiếng Anh; UI và tài liệu nghiệp vụ tiếng Việt.

## 8. Rủi ro khởi đầu

| Rủi ro | Giảm thiểu |
| :-- | :-- |
| Nhiều `[TBC]` | Giữ danh sách OQ; không code phần chưa chốt, dùng cấu hình/feature flag |
| Tích hợp thanh toán/SMS/Zalo chậm | Adapter + mock sớm; 1 cổng cho Pha 1 |
| Dữ liệu trẻ em — pháp lý | Consent từ đầu; mã hóa; kiểm soát truy cập |
| Phình scope | Mọi thay đổi qua CR + đánh giá tác động |

## 9. DoD một tính năng
Đạt AC · code đã review · test xanh · không lỗ hổng rõ ràng · có audit log nơi cần · tài liệu API cập nhật · đã lên staging và QA ký duyệt.
