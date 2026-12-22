# Hệ thống Quản lý CLB Võ thuật Taekwondo

Hệ thống phần mềm quản lý toàn diện giúp tự động hóa các nghiệp vụ vận hành hằng ngày của Câu lạc bộ Taekwondo — từ quản lý hồ sơ võ sinh, phân lớp, điểm danh, thu học phí định kỳ đến theo dõi tiến độ kỹ thuật, tổ chức thi lên đai, giao tiếp đa kênh với phụ huynh và báo cáo quản trị.

> **Trạng thái dự án:** Đã hoàn thiện đặc tả Pha 1 (`Vision & Scope`, `SRS`, `Use Case`, `ERD`, `ADR`), dựng khung `Backend (NestJS + Prisma)` + `Frontend (Next.js + Tailwind)` + `Docker Compose` + `GitHub Actions CI`, và triển khai xong **Lát cắt #1 (`Auth + RBAC + Audit Log`)**.

### Cấu trúc thư mục & Tài liệu chính
- **Đặc tả & Kiến trúc:** [Vision & Scope](docs/SRS/01-vision-and-scope.md) · [SRS & RBAC Pha 1](docs/SRS/02-srs-phase1-mvp.md) · [Use Case & Gherkin AC](docs/UseCase/01-use-cases-phase1-mvp.md) · [ERD Pha 1](docs/ERD/01-erd-phase1-mvp.md) · [ADR](docs/adr/001-modular-monolith-backend.md) · [Tech Stack](docs/doc/tech-stack.md)
- **Mã nguồn & Dữ liệu:** `backend/` (NestJS + Prisma + PostgreSQL + Redis) · `frontend/` (Next.js + Tailwind + i18n) · `data/seed-catalog.json`

### Khởi chạy nhanh ở Local
```bash
docker compose up -d postgres redis
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
cd backend && npx prisma migrate deploy && npm run prisma:seed && npm run start:dev
# Terminal mới:
cd frontend && npm run dev
```
- Web: `http://localhost:3000` · Swagger API: `http://localhost:4000/api/docs` · Admin Dev: `admin@taekwondo.local` / `Admin@123456`

---

## 1. Vai trò người dùng & Phân quyền (`RBAC`)

Hệ thống hỗ trợ phân quyền cấp chi tiết theo module và phạm vi lớp học phụ trách:

| Vai trò                                               | Phạm vi & trách nhiệm chính                                                                                                                                                                                                                  |
| :----------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Chủ CLB / Quản lý hệ thống (`Admin`)**  | Toàn quyền thêm/sửa/xóa dữ liệu, cấu hình hệ thống, phân quyền chi tiết, duyệt tài khoản HLV/học viên và xem toàn bộ báo cáo.                                                                                            |
| **Huấn luyện viên (`Instructor`)**          | Quản lý danh sách học sinh thuộc lớp được phân công, điểm danh, ghi chú luyện tập, nhập kết quả thi lên đai, nhận thông báo CLB và trao đổi với học viên/phụ huynh.                                               |
| **Quản lý học vụ / Lễ tân**                | Tiếp nhận và duyệt đăng ký học viên, xếp lớp, hỗ trợ thu học phí tại quầy, xem báo cáo doanh thu sơ bộ *(chỉ truy cập module học viên, lớp học, tài chính; không sửa hồ sơ HLV)*.                             |
| **Kế toán**                                    | Theo dõi công nợ, tạo/gửi hóa đơn và biên nhận, xem báo cáo thu chi – doanh thu *(không chỉnh sửa hồ sơ cá nhân học sinh)*.                                                                                              |
| **Phụ huynh (`Parents`)**                     | Đăng nhập cổng riêng xem lịch học của con, tiến độ luyện tập/cấp đai, lịch sử thanh toán và nhận thông báo; hỗ trợ **tài khoản gia đình (`Family Account`)** để quản lý nhiều con và thanh toán gộp. |
| **Học sinh**                                    | Học sinh trên 16 tuổi có tài khoản riêng xem lớp đã đăng ký, lịch thi đai, thanh toán học phí và tải tài liệu luyện tập; học sinh vị thành niên dùng tài khoản phụ huynh kèm phân quyền hạn chế.            |
| **Ban giám khảo kỳ thi đai** *(nếu cần)* | Chỉ xem danh sách thí sinh và cập nhật kết quả thi đai.                                                                                                                                                                                 |

---

## 2. Các phân hệ chức năng chính

- **Hồ sơ võ sinh, đăng ký & lớp học:**

  - Hồ sơ võ sinh tập trung: thông tin cá nhân, liên hệ phụ huynh, tình trạng sức khỏe (nếu cần), ảnh/CMND, cấp đai hiện tại, lịch sử thăng đai, điểm danh, ghi chú huấn luyện và lịch sử thanh toán.
  - Đăng ký trực tiếp & trực tuyến qua trang landing page thương hiệu CLB, hỗ trợ chọn gói học linh hoạt, tự động tạo tài khoản tạm, theo dõi đăng ký tập thử (`trial`) và quản lý danh sách chờ (`waiting list`) khi lớp đầy.
  - Quản lý lớp học, ca học theo lịch trực quan phân màu, phân công HLV theo ca và thông báo tự động khi có thay đổi lịch.
  - Điểm danh qua app, máy tính bảng hoặc mã QR; tự động gửi cảnh báo email/SMS cho phụ huynh khi học sinh vắng **3 buổi liên tiếp**. Hỗ trợ **bảo lưu tư cách** (tạm ngưng tính học phí), chuyển lớp có lưu lịch sử và lưu trữ hồ sơ khi nghỉ học (không xóa khỏi lịch sử).
- **Quản lý tài chính (Học phí, Gói học, Hóa đơn, Công nợ):**

  - Thiết lập gói học định kỳ (hàng tháng, quý, năm, không giới hạn, gói gia đình), áp dụng chính sách miễn giảm, voucher và **tài khoản gia đình (`Family Account`)**.
  - Hỗ trợ thanh toán offline (tiền mặt, chuyển khoản) và online (MoMo, ZaloPay, Ngân Lượng, thẻ ngân hàng); tự động sinh hóa đơn/phiếu thu điện tử và hỗ trợ khoản phí một lần (`one-off fee`) cho kỳ thi đai.
  - **Thu phí định kỳ tự động (`Recurring Billing`):** tự động thu phí/nhắc hạn thanh toán; khi thanh toán thất bại sẽ thử lại tối đa **3 lần**, sau đó chuyển công nợ và gửi thông báo nhắc nộp; nếu quá hạn **30 ngày** chưa đóng thì khóa tài khoản học viên.
  - Theo dõi công nợ chi tiết/tổng hợp và xuất báo cáo doanh thu theo tháng/quý, lớp học, HLV.
- **Hệ thống cấp bậc đai & thi lên đai *(Đặc thù Taekwondo)*:**

  - Cấu hình danh sách cấp đai (trắng, vàng, cam, tím, xanh, đỏ, đen và các cấp con/đẳng đai) theo chuẩn Liên đoàn (`WT`/`ITF`) hoặc khung chương trình riêng của CLB.
  - Theo dõi tiến độ kỹ thuật (`skill tracking`: bài quyền, đối kháng, kỹ thuật) để đánh giá mức độ sẵn sàng lên đai.
  - Tổ chức kỳ thi định kỳ (VD: 2–3 tháng/lần), tự động lọc danh sách học viên đủ điều kiện dự thi, quản lý giám khảo, nhập kết quả đạt/không đạt và cập nhật tự động lịch sử thăng cấp đai vào hồ sơ.
- **Quản lý huấn luyện viên & cơ sở vật chất:**

  - Hồ sơ HLV (cấp đai hiện tại, chứng chỉ huấn luyện, lịch sử công tác và giảng dạy).
  - Lập lịch dạy theo tuần dạng kéo-thả (`drag-and-drop`), đổi HLV thay thế khi bận và tự động gửi thông báo lịch dạy mới qua email/SMS.
  - Quản lý đa chi nhánh/võ đường, phòng tập, sức chứa, trang thiết bị và hỗ trợ tạo "cơ sở sự kiện" tạm thời.
- **Trao đổi trực tuyến & thông báo (`Omni-channel`):**

  - Phát thông báo từ CLB và thông báo tự động theo ngữ cảnh (nhắc đóng học phí, sắp tới kỳ thi đai, vắng học) qua App, Email, SMS và Zalo.
  - Chat nội bộ một chiều (HLV → cả lớp) hoặc hai chiều theo nhóm lớp, toàn CLB hoặc gia đình.
  - Chia sẻ tài liệu luyện tập (video kỹ thuật, giáo án bài quyền), nộp bài tập/phản hồi từ phụ huynh và khảo sát đánh giá chất lượng dạy học định kỳ.
- **Tuyển sinh trực tuyến (Marketing & Quảng bá):**

  - Thu thập thông tin khách hàng tiềm năng (`leads`) từ landing page, website CLB và fanpage Facebook.
  - Tự động gửi email chào mừng, nhắc lịch tập thử (`trial follow-up`), gắn tag theo chiến dịch tuyển sinh (Tết, hè, khai giảng) và đo lường tỷ lệ chuyển đổi thành học viên chính thức.
- **Quản lý thiết bị – đồng phục & vật tư:**

  - Cửa hàng CLB (bán tại quầy và đặt mua online) cho võ phục (`dobok`), đai, dụng cụ bảo hộ và phụ kiện; hỗ trợ gộp hóa đơn mua đai khi đóng học phí.
  - Quản lý nhập/xuất tồn kho, cảnh báo sắp hết hàng và theo dõi bảo trì trang thiết bị chung của võ đường.
- **Sự kiện, giải đấu & thành tích:**

  - Tạo và quản lý đăng ký sự kiện (giải đấu nội bộ/quốc gia, biểu diễn, trại hè, seminar, lễ xuất đai).
  - Lưu huy chương, thứ hạng vào hồ sơ học viên, hỗ trợ phát hành giấy chứng nhận (`certificate`) và thống kê thành tích CLB.
- **Báo cáo & `Dashboard`:**

  - Báo cáo vận hành, tài chính (doanh thu, chi phí, công nợ, tỷ lệ thanh toán thành công) và đào tạo (số lượng/tỷ lệ đậu kỳ thi đai, duy trì học viên) cắt theo nhiều chiều (lớp, HLV, chi nhánh).
  - `Dashboard` trực quan phân quyền: ban quản lý xem tổng hợp toàn CLB, HLV chỉ xem dữ liệu lớp mình phụ trách.

> **Xử lý ngoại lệ trọng yếu:** Hỗ trợ tạm dừng tính học phí và điểm danh toàn hệ thống theo khoảng thời gian quy định trong tình huống bất khả kháng (`force majeure`, ví dụ: dịch bệnh), đồng thời ghi nhận lịch sử chuyển lớp, chỉnh sửa dữ liệu có `Audit Log` và quy trình khôi phục truy cập.

---

## 3. Phân loại ưu tiên & Lộ trình triển khai

### Mức độ ưu tiên yêu cầu

- **Bắt buộc (`Must-have`):** Quản lý học viên, điểm danh, thu học phí, báo cáo thu chi, theo dõi cấp đai & điều kiện thi đai, phân quyền người dùng cơ bản.
- **Nên có (`Should-have`):** Trao đổi trực tuyến (chat lớp, thông báo Email/SMS), ghi chú huấn luyện, bán đồng phục, báo cáo nâng cao, tích hợp ứng dụng di động.
- **Tùy chọn (`Nice-to-have`):** Livestream lớp học, game/ứng dụng di động học võ, AI nhắc luyện tập, đa ngôn ngữ, đặt phòng tập online.

### Lộ trình phân kỳ 3 giai đoạn

| Giai đoạn                                         | Phạm vi chính                                                                                                                                                                                                                                                    |
| :-------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pha 1 – `MVP` (Yêu cầu cốt lõi)**    | Hồ sơ học viên/HLV, tạo và phân lớp, điểm danh, tính & thu học phí định kỳ kèm hóa đơn/biên nhận, báo cáo doanh thu & công nợ cơ bản, phân quyền người dùng, tích hợp 1 cổng thanh toán (VD: MoMo) và thông báo Email/SMS. |
| **Pha 2 – Mở rộng (Đặc thù Taekwondo)** | Quản lý cấp đai – thi lên đai & lịch sử thăng cấp, cửa hàng bán đồng phục/thiết bị, quản lý sự kiện/giải đấu, chat nội bộ, thông báo nhóm, cổng phụ huynh và báo cáo nâng cao theo lớp/tiến độ đai.                      |
| **Pha 3 – Tối ưu nâng cao**               | Ứng dụng di động cho gia đình, mở rộng cổng thanh toán (ZaloPay, ngân hàng), tích hợp Zalo chatbot/notification, AI nhắc lịch thông minh, hỗ trợ đa chi nhánh và đa ngôn ngữ (tiếng Anh cho HLV nước ngoài).                          |

---

## 4. Yêu cầu phi chức năng, Bảo mật & Tích hợp

- **Hiệu năng & Khả năng mở rộng:** Thời gian phản hồi `< 2 giây` cho các thao tác cơ bản với tải dự kiến ban đầu khoảng `200` người dùng đồng thời; thiết kế sẵn sàng mở rộng khi quy mô tăng gấp đôi; giao diện web/web-app responsive trên máy tính, máy tính bảng và điện thoại.
- **Tính sẵn sàng (`Availability`):** Đảm bảo `SLA` đạt `99%` uptime/tháng; hỗ trợ chế độ cảnh báo bảo trì (`maintenance mode`).
- **Giao diện & Ngôn ngữ:** Giao diện tiếng Việt đơn giản, dễ sử dụng với phụ huynh phổ thông; có thể bổ sung thuật ngữ chuyên ngành Hàn – Anh cho tên bài quyền và cấp đai.
- **Bảo mật, Sao lưu & Quyền riêng tư trẻ em:**
  - Mã hóa kết nối (`HTTPS`/`SSL`), xác thực an toàn (hỗ trợ `2FA` nếu cần) và phân quyền chặt chẽ theo vai trò.
  - Ghi nhận **Nhật ký hệ thống (`Audit Log`)** đầy đủ (ai, lúc nào, thay đổi gì) cho các thao tác quan trọng như thêm/sửa/xóa hồ sơ, cập nhật thanh toán, thay đổi quyền.
  - Sao lưu dữ liệu định kỳ tối thiểu hằng ngày lên máy chủ dự phòng hoặc cloud *(ngưỡng `RTO`/`RPO` cụ thể: `[TBC]`)*.
  - Tuân thủ quy định Việt Nam về bảo vệ dữ liệu trẻ em (Luật Trẻ em, Luật An toàn Thông tin Mạng): dữ liệu trẻ em dưới 16 tuổi chỉ được thu thập/lưu trữ khi có sự đồng ý của phụ huynh/người giám hộ và không sử dụng hình ảnh/tiếng nói ra ngoài CLB.
- **Tích hợp dự kiến:** Cổng thanh toán (`MoMo`, `ZaloPay`, `Ngân Lượng`, thẻ ngân hàng), `SMS Gateway`, `Zalo API`, `SMTP` / dịch vụ Email Marketing.

---

## 5. Giả định & Điểm cần làm rõ (`Assumptions` & `TBC`)

### Giả định ban đầu

- Hệ thống vận hành trên nền web, truy cập qua trình duyệt; người dùng có thiết bị kết nối internet (học viên dưới 16 tuổi sử dụng thông qua tài khoản phụ huynh).
- Quy mô tham chiếu ban đầu trong tài liệu: khoảng `300` học viên, `10` huấn luyện viên, `2` chi nhánh.
- CLB có nguồn lực IT tối thiểu để vận hành/bảo trì hoặc thuê ngoài qua hợp đồng dịch vụ.
- Hệ thống tuân thủ quy định pháp luật hiện hành tại Việt Nam về bảo vệ dữ liệu cá nhân và trẻ em.

### Trạng thái các câu hỏi khởi động (`OQ`)
- Các mục **đã chốt** (`OQ-01..08`, `2026-12-22`): Chỉ Taekwondo (`~300` HV / `10` HLV / `2` chi nhánh, sẵn `branch_id`); không tích hợp ERP ngoài (xuất `Excel`/`PDF`); ghi chú sức khỏe tùy chọn; stack `Next.js + NestJS + PostgreSQL + Prisma + Redis + Docker` trên VPS tại Việt Nam; thông báo `Email + Zalo OA`; vắng `3` buổi không phép & mốc `>= 16` tuổi đều cấu hình được trong hệ thống.
- Các mục **còn mở (`[TBC]`)** được theo dõi chi tiết tại [01-vision-and-scope.md](docs/SRS/01-vision-and-scope.md#72-các-oq-còn-mở-cần-chốt-trước-khi-code-module-tương-ứng-tbc) (`OQ-07b`, `OQ-09..13`).

---

## 6. Tài liệu nguồn

- [deep-research-report.md](https://docs.google.com/document/d/18sN6cV-rr8B92QEAu3uKRFju7AgQJfGh/edit?usp=drivesdk&ouid=112753600721752915828&rtpof=true&sd=true) — Tài liệu yêu cầu nghiệp vụ chi tiết Hệ thống quản lý CLB võ thuật Taekwondo.
