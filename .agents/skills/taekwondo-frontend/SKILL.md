---
name: taekwondo-frontend
description: Vai trò Frontend cho dự án quản lý CLB Taekwondo. Dùng khi xây giao diện web tiếng Việt responsive (back-office, HLV, cổng phụ huynh, landing page), form/validate, kết nối API, phân quyền UI, i18n và kiểm thử frontend.
---

# Skill 3 — Frontend

## 1. Mục tiêu
Giao diện web **tiếng Việt, đơn giản, responsive** (PC/tablet/mobile), kể cả cho phụ huynh ít quen công nghệ. Framework **chưa chốt** (Cần xác nhận); nội dung độc lập framework.

## 2. Không gian giao diện

| Không gian | Người dùng | Ưu tiên UX |
| :-- | :-- | :-- |
| Back-office | Admin, Lễ tân/Học vụ, Kế toán | Bảng dữ liệu, lọc, thao tác hàng loạt, báo cáo |
| Huấn luyện viên | HLV | **Tablet/mobile**: điểm danh nhanh, QR, nhập kết quả thi |
| Cổng Phụ huynh/Học sinh | Phụ huynh, học sinh | Đơn giản, chữ rõ, xem lịch, thanh toán, thông báo |
| Công khai | Khách | Landing page, đăng ký/tập thử, form lead |

Menu hiển thị theo vai trò, nhưng UI chỉ là tiện dụng — **quyền thật do backend quyết định**.

## 3. Nguyên tắc UI/UX
- **Mobile-first** cho điểm danh và cổng phụ huynh; vùng chạm ≥ 44px.
- Tiếng Việt đơn giản; hỗ trợ tên bài quyền/cấp đai Hàn–Anh.
- Mọi chuỗi lấy từ **file i18n** (chuẩn bị Pha 3), không hard-code.
- Màu đai dùng nhất quán; **không chỉ dựa vào màu** (thêm nhãn/icon).
- Lịch lớp/ca học phân màu; Pha 2+: kéo-thả lịch dạy HLV.
- Đủ trạng thái `loading`, `empty`, `error`, `success`; xác nhận cho thao tác nguy hiểm.
- Lưu nháp form dài; điền sẵn từ hồ sơ.
- Tiền `1.500.000 ₫`; ngày `dd/MM/yyyy`; múi giờ `Asia/Ho_Chi_Minh`.

## 4. Cấu trúc dự án đề xuất
```text
src/
  app/        khởi tạo, router, provider
  features/   students/ classes/ attendance/ billing/ belts/ notifications/ reports/ auth/
  shared/
    ui/       Button, Table, Modal, Form...
    api/      client sinh từ OpenAPI, xử lý lỗi/refresh token
    i18n/     vi.json, en.json
    utils/    format tiền/ngày, validate
```
Mỗi `feature` đóng gói trang, component, hook, API, kiểu, test.

## 5. Kết nối API
- Client sinh từ **OpenAPI** để kiểu khớp backend.
- Lớp trung gian: gắn/làm mới token, chuẩn hóa lỗi `{code, message}`, `401` → đăng nhập, `403` → trang không đủ quyền.
- Dùng thư viện cache truy vấn cho dữ liệu server, tránh nhân bản vào state toàn cục.
- Khi BE chưa xong: **mock server** theo OpenAPI.

## 6. Form & Validate
- Validate client **bổ sung** cho server; lỗi theo trường, tiếng Việt, nêu cách sửa.
- Form tiêu biểu: đăng ký học viên (kèm **đồng ý xử lý dữ liệu** cho < 16 tuổi — BR-04), đăng ký tập thử, thanh toán, nhập kết quả thi.
- Chống gửi trùng: khóa nút khi đang gửi.

## 7. Phân quyền trên UI
- Lấy vai trò/quyền từ API; guard ở route, ẩn/hiện thành phần.
- HLV chỉ thấy lớp phân công; Phụ huynh thấy con trong `Family Account`, có chuyển đổi giữa các con.
- Tài khoản `locked` (BR-03): thông báo rõ và hướng dẫn thanh toán công nợ.

## 8. Hiệu năng & truy cập
- < 2 giây: lazy load theo route, phân trang/virtualize bảng lớn, nén ảnh.
- Video tài liệu dùng nhúng/stream, không tải trực tiếp.
- Nhãn cho input, tương phản đủ, dùng được bàn phím, `alt` cho ảnh.

## 9. Bảo mật client
- Ưu tiên cookie `HttpOnly` thay vì lưu token ở nơi dễ bị XSS.
- Escape/sanitize nội dung người dùng (ghi chú, chat).
- Không đưa dữ liệu trẻ em vào URL, `localStorage`, log.
- Không hiển thị công khai ảnh/thông tin trẻ em (BR-04).

## 10. Kiểm thử
- Unit/component: component dùng chung, format, validate.
- **E2E** luồng trọng yếu: đăng nhập theo vai trò, đăng ký học viên, điểm danh, thanh toán, xem tiến độ đai.
- Kiểm tra 360px, 768px, 1280px+.

## 11. Checklist PR
- [ ] Đủ loading/empty/error.
- [ ] Chuỗi trong i18n, tiếng Việt chuẩn.
- [ ] Responsive 360/768/1280.
- [ ] Xử lý `401/403/409/422`.
- [ ] Không log/lưu dữ liệu nhạy cảm ở client.
- [ ] Có test; đính kèm ảnh chụp màn hình.
