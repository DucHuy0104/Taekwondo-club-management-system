---
name: taekwondo-devops-qa-integration
description: Vai trò DevOps / QA / Integration cho dự án quản lý CLB Taekwondo. Dùng khi thiết lập CI/CD, môi trường, giám sát, sao lưu, chiến lược kiểm thử và test case trọng yếu, hoặc tích hợp cổng thanh toán (MoMo...), SMS, Email, Zalo, leads.
---

# Skill 5 — DevOps / QA / Integration

Nhà cung cấp hạ tầng, nơi đặt server, `RTO`/`RPO` **chưa chốt** (OQ-04). Mục "Đề xuất" là **Giả định** cần duyệt.

---
# PHẦN A — DevOps

## A1. Môi trường

| Môi trường | Mục đích | Dữ liệu |
| :-- | :-- | :-- |
| `local` | Dev | Seed giả |
| `dev` | Tích hợp nhánh `develop` | Giả |
| `staging` | QA/UAT, giống production | Ẩn danh/giả |
| `production` | Vận hành thật | Thật |

**Không dùng dữ liệu thật của trẻ em ngoài production.** Cổng thanh toán/SMS ngoài production dùng **sandbox**.

## A2. CI/CD
```mermaid
flowchart LR
    PR[Pull Request] --> L[Lint + Type check]
    L --> U[Unit test]
    U --> I[Integration test]
    I --> S[Security scan]
    S --> B[Build image]
    B --> D1[Deploy dev/staging]
    D1 --> E[E2E smoke]
    E --> M{Merge main + duyệt}
    M --> P[Deploy production]
```
- `develop` → tự deploy dev/staging; `main` → production (duyệt thủ công).
- PR chỉ merge khi CI xanh + có review ([Skill_git.md](../../../Skill_git.md)).
- Quét phụ thuộc có lỗ hổng, secret bị lộ, lint/format.
- Có thể **rollback nhanh**; migration tương thích ngược.

## A3. Đóng gói & hạ tầng
- Docker; `docker compose` cho local.
- Cấu hình qua biến môi trường + secret manager; có `.env.example`, không commit `.env`.
- IaC khi lên cloud.
- Bắt buộc HTTPS/TLS; firewall chỉ mở cổng cần thiết; CSDL không public.

## A4. Giám sát & cảnh báo
- Log có cấu trúc + `request_id`; **che dữ liệu nhạy cảm**.
- Metric: tỉ lệ lỗi, độ trễ p95 (< 2 giây), hàng đợi tồn, job thu phí thất bại, tin nhắn gửi lỗi.
- Cảnh báo: dịch vụ down, lỗi tăng đột biến, job thu phí không chạy, webhook lỗi, đĩa/RAM gần đầy.
- Theo dõi **uptime ≥ 99%/tháng**; `maintenance mode`.

## A5. Sao lưu & khôi phục
- Sao lưu CSDL **tối thiểu hằng ngày**, lưu nơi tách biệt, mã hóa.
- **Diễn tập khôi phục định kỳ**.
- `RTO`/`RPO` và thời hạn lưu audit log: `[TBC]`.

## A6. Bảo mật vận hành
- Quyền tối thiểu cho tài khoản hệ thống/CI; xoay vòng khóa.
- Vá lỗi OS/phụ thuộc; quét lỗ hổng định kỳ.
- Tuân thủ quy định VN về dữ liệu trẻ em; nơi lưu trữ dữ liệu `[TBC]`.

---
# PHẦN B — QA

## B1. Chiến lược kiểm thử

| Tầng | Phạm vi | Tự động |
| :-- | :-- | :-- |
| Unit | Quy tắc nghiệp vụ, hàm tính toán | ✔ |
| Integration | API + CSDL + phân quyền | ✔ |
| Contract | FE↔BE (OpenAPI); adapter↔cổng thanh toán | ✔ |
| E2E | Luồng trọng yếu theo vai trò | ✔ (smoke) |
| Exploratory | UX, thiết bị thật | ✘ |
| UAT | Nghiệm thu nghiệp vụ với CLB | ✘ |
| Hiệu năng | ~200 user, < 2s | ✔ định kỳ |
| Bảo mật | OWASP Top 10, phân quyền, IDOR | ✔ + thủ công |

## B2. Test case trọng yếu (Pha 1)

| TC | Kịch bản | Quy tắc |
| :-- | :-- | :-- |
| TC-01 | Đăng ký học viên < 16 tuổi **không có** consent → bị chặn | BR-04 |
| TC-02 | Vắng buổi thứ 3 liên tiếp → đúng 1 cảnh báo gửi phụ huynh | BR-01 |
| TC-03 | Đi học lại giữa chuỗi vắng → reset bộ đếm | BR-01 |
| TC-04 | Thu phí lỗi 3 lần → công nợ + nhắc nộp; không thử lần 4 | BR-02 |
| TC-05 | Công nợ > 30 ngày → `locked`; chưa đủ 30 ngày thì chưa | BR-03 |
| TC-06 | Webhook thanh toán gửi **trùng** → chỉ ghi nhận một lần | Idempotency |
| TC-07 | Webhook sai chữ ký/sai số tiền → từ chối | Bảo mật |
| TC-08 | HLV truy cập học viên lớp khác → `403` | RBAC |
| TC-09 | Phụ huynh đổi `id` trên URL xem con người khác → `403/404` | IDOR |
| TC-10 | Kế toán sửa hồ sơ học sinh → từ chối | RBAC |
| TC-11 | Lưu trữ học viên → hồ sơ còn trong lịch sử | BR-05 |
| TC-12 | Sửa thanh toán/phân quyền → có audit log đúng người/thời gian/thay đổi | BR-06 |
| TC-13 | Lớp đầy → waiting list; có chỗ → thông báo đúng thứ tự | Waiting list |
| TC-14 | Chuyển lớp → có lịch sử chuyển lớp | BR-05 |

Mỗi TC: điều kiện đầu, bước, kết quả mong đợi, dữ liệu test, liên kết `FR/AC/BR`.

## B3. Quản lý lỗi
- Bug report: môi trường, bước tái hiện, kết quả thực/mong đợi, ảnh/log, mức độ (Blocker/Critical/Major/Minor).
- Phân loại cùng BA: **Bug** / **Change Request** / **Spec clarification**.
- Tiêu chí phát hành: không còn Blocker/Critical; hồi quy xanh; UAT được ký duyệt.

## B4. Hiệu năng
- 200 user đồng thời với tỉ lệ thực tế (xem lịch, điểm danh giờ cao điểm, thanh toán đầu tháng).
- p95 < 2 giây; còn dư địa khi nhân đôi tải.

---
# PHẦN C — Integration

## C1. Kiến trúc tích hợp
Mỗi dịch vụ ngoài bọc bằng **adapter** theo interface chung:
```text
PaymentGateway  { createPayment, queryStatus, refund, verifyWebhook }  MoMo (Pha 1) → ZaloPay, Ngân Lượng, thẻ (Pha 3)
SmsGateway      { send, queryDelivery }
EmailService    { send(template, data) }                                SMTP / email marketing
ZaloService     { sendNotification }                                    Zalo API / chatbot (Pha 3)
```

## C2. Cổng thanh toán (Pha 1: 1 cổng, ví dụ MoMo)
1. Backend tạo đơn (`order_id` duy nhất, số tiền lấy từ hóa đơn phía server — **không tin client**).
2. Chuyển người dùng sang cổng; nhận **redirect** (trải nghiệm) và **webhook/IPN** (nguồn sự thật).
3. Webhook: xác thực **chữ ký** → đối chiếu `order_id` + số tiền → xử lý **idempotent** → cập nhật hóa đơn/công nợ → gửi biên nhận.
4. Job **đối soát** các giao dịch `pending`/lệch trạng thái.
5. Xử lý: thành công, thất bại, hủy, hết hạn, thanh toán trễ; hoàn tiền `[TBC]`.
- Secret trong secret manager; sandbox cho non-prod.
- Không lưu dữ liệu thẻ; chỉ lưu mã giao dịch/token của cổng.

## C3. Thông báo đa kênh
- Qua **hàng đợi**; lưu bản ghi (loại, người nhận, kênh, trạng thái, số lần thử).
- Retry backoff; phân biệt lỗi tạm thời/vĩnh viễn.
- **Chống gửi trùng** bằng khóa sự kiện.
- Template tiếng Việt tham số hóa; tùy chọn nhận tin/kênh ưu tiên `[TBC]`.
- Theo dõi chi phí SMS, tỉ lệ thành công.
- Nội dung nhắc tới trẻ em: chỉ mức tối thiểu cần thiết.

## C4. Tuyển sinh/Leads
- Form landing page/website/fanpage → API leads có chống spam (rate limit, captcha do người dùng tự hoàn thành, honeypot).
- Gắn tag chiến dịch (Tết, hè, khai giảng); email chào mừng + nhắc tập thử; đo tỉ lệ chuyển đổi.
- Chỉ liên hệ khi có đồng ý; có cách hủy nhận tin.

## C5. Xuất/nhập & kế toán
- Xuất `Excel`/`PDF` (định dạng ưu tiên `[TBC]`); kiểm soát quyền và ghi audit khi xuất dữ liệu cá nhân.
- Tích hợp kế toán/ERP: **chỉ làm khi OQ-02 xác nhận**.

## C6. Checklist mỗi tích hợp mới
- [ ] Adapter + interface, có mock/sandbox.
- [ ] Secret không nằm trong code.
- [ ] Xác thực chữ ký webhook; idempotent.
- [ ] Timeout, retry/backoff, xử lý lỗi rõ ràng.
- [ ] Log + metric + cảnh báo lỗi tích hợp.
- [ ] Kịch bản đối soát khi lệch dữ liệu.
- [ ] Test: thành công, lỗi, trễ, trùng, sai chữ ký.
- [ ] Cập nhật runbook và RTM.

---
## DoD chung
CI/CD tự động xanh · staging giống production · giám sát + cảnh báo hoạt động · đã diễn tập khôi phục sao lưu · TC-01…TC-14 tự động hóa · mọi tích hợp có sandbox, đối soát và runbook.
