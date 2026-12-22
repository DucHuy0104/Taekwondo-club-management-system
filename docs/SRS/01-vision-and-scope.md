# Vision & Scope — Hệ thống Quản lý CLB Võ thuật Taekwondo

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Phiên bản** | `1.0` (Chốt phạm vi khởi động Pha 1 – MVP) |
| **Ngày lập** | `2026-12-22` |
| **Người lập** | Business Analyst / Full-stack Lead |
| **Trạng thái** | Đã xác nhận khung Pha 1 (còn một số `OQ` chi tiết chờ chốt trước khi code module liên quan) |
| **Căn cứ** | [README.md](../../README.md), [tong-quan-he-thong.md](../doc/tong-quan-he-thong.md), [tech-stack.md](../doc/tech-stack.md), phiên chốt yêu cầu khởi động ngày `2026-12-22` |

---

## 1. Bối cảnh & Vấn đề nghiệp vụ (Problem Statement)

- **Hiện trạng (`As-Is`):** Hoạt động quản lý CLB Taekwondo (hồ sơ võ sinh, phân lớp, điểm danh, thu học phí, nhắc nợ, theo dõi cấp đai và giao tiếp phụ huynh) thường thực hiện thủ công qua sổ sách/Excel và tin nhắn rời rạc.
- **Vấn đề cốt lõi (`Pain Points`):**
  - Khó theo dõi đồng bộ hồ sơ võ sinh (cấp đai, điểm danh, học phí, công nợ) tại một nơi duy nhất.
  - Dễ sót học phí quá hạn, mất thời gian đối soát thu chi và nhắc phụ huynh thủ công.
  - Thiếu cảnh báo kịp thời khi võ sinh nghỉ nhiều buổi liên tiếp, ảnh hưởng tỷ lệ duy trì học viên.
  - Dữ liệu rời rạc giữa lễ tân, huấn luyện viên, kế toán và ban quản lý; khó phân quyền chặt chẽ và bảo vệ dữ liệu trẻ em dưới 16 tuổi.
- **Tác động nếu không xử lý:** Tăng chi phí vận hành thủ công, thất thoát/chậm thu học phí, giảm trải nghiệm phụ huynh và khó mở rộng quy mô nhiều chi nhánh.

---

## 2. Mục tiêu nghiệp vụ & Chỉ số thành công (`Business Objectives`)

| ID | Mục tiêu nghiệp vụ | Chỉ số đo lường (KPI) | Ngưỡng mục tiêu | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| `OBJ-01` | Số hóa tập trung hồ sơ võ sinh, lớp học và điểm danh cho quy mô CLB Taekwondo | Tỷ lệ lớp học & võ sinh vận hành trên hệ thống | `100%` lớp/võ sinh đang hoạt động (`~300` HV, `10` HLV, `2` chi nhánh) | **Đã xác nhận** |
| `OBJ-02` | Tự động hóa theo dõi học phí, công nợ và nhắc thanh toán | Tỷ lệ hóa đơn sinh tự động & đối soát khớp sổ sách | `100%` hóa đơn định kỳ sinh tự động; sai lệch đối soát `= 0` | **Đã xác nhận** |
| `OBJ-03` | Nâng cao tỷ lệ duy trì học viên qua cảnh báo vắng học và thông báo kịp thời | Thời gian phát cảnh báo sau khi vắng đủ ngưỡng (mặc định `3` buổi không phép liên tiếp) | Tự động gửi qua Email/Zalo OA trong vòng `[TBC]` phút sau khi chốt điểm danh | **Có cấu hình / TBC ngưỡng thời gian** |
| `OBJ-04` | Đảm bảo vận hành ổn định, an toàn dữ liệu và tuân thủ quyền riêng tư trẻ em | Thời gian phản hồi thao tác cơ bản, uptime, tuân thủ `consent` dưới 16 tuổi | Phản hồi `< 2 giây` ở `200` CCU; `SLA >= 99%`/tháng; `100%` hồ sơ `< 16` tuổi có xác nhận phụ huynh | **Đã xác nhận** |
| `OBJ-05` | Cung cấp báo cáo tài chính & vận hành minh bạch cho ban quản lý | Thời gian tổng hợp báo cáo doanh thu/công nợ tháng và xuất `Excel`/`PDF` | Xuất báo cáo `< 10 giây` `[TBC]`, đối chiếu khớp với giao dịch đã ghi nhận | **Giả định / TBC ngưỡng tốc độ** |

---

## 3. Phạm vi sản phẩm (`Scope Boundaries`)

### 3.1. Trong phạm vi (`In-Scope` — Pha 1: MVP)

| Mã hạng mục | Hạng mục / Phân hệ | Ưu tiên (`MoSCoW`) | Phạm vi cụ thể & Ghi chú | Trạng thái |
| :--- | :--- | :---: | :--- | :--- |
| `SCP-01` | Tài khoản, Xác thực & Phân quyền (`RBAC`) | `Must` | Đăng nhập (JWT Access + Refresh), phân quyền chi tiết theo 7 vai trò và phạm vi dữ liệu (lớp phân công / `Family Account`), `Audit Log` cho thao tác trọng yếu | **Đã xác nhận** |
| `SCP-02` | Cấu hình hệ thống & Đa chi nhánh nền | `Must` | Cấu trúc hỗ trợ sẵn `branch_id` (mục tiêu ban đầu `2` chi nhánh), bảng tham số cấu hình linh hoạt (ngưỡng vắng, ngưỡng tuổi tài khoản riêng, chính sách học phí…) | **Đã xác nhận / Có cấu hình** |
| `SCP-03` | Hồ sơ võ sinh, Phụ huynh & Đăng ký học | `Must` | Hồ sơ võ sinh tập trung (ghi chú sức khỏe là **tùy chọn**, không bắt buộc BHYT), `Family Account`, `consent` cho học viên `< 16` tuổi, tài khoản riêng cho học viên `>= 16` tuổi (có cấu hình), đăng ký trực tiếp/trực tuyến, `trial`, `waiting list`, soft-delete/lưu trữ lịch sử | **Đã xác nhận** |
| `SCP-04` | Quản lý lớp học, Ca học & Huấn luyện viên | `Must` | Tạo lớp, ca học, lịch tuần, sức chứa, phân công HLV theo ca/lớp, ghi nhận lịch sử chuyển lớp | **Đã xác nhận** |
| `SCP-05` | Điểm danh, Bảo lưu & Cảnh báo vắng | `Must` | Điểm danh theo buổi (web/tablet, hỗ trợ mở rộng QR), trạng thái bảo lưu tư cách (tạm ngưng tính phí), tự động cảnh báo khi vắng liên tiếp (mặc định `3` buổi **vắng không phép**, cho phép cấu hình trong Cài đặt hệ thống) | **Đã xác nhận / Có cấu hình** |
| `SCP-06` | Gói học, Học phí định kỳ, Hóa đơn & Công nợ | `Must` | Thiết lập gói học (tháng/quý/năm/gia đình), miễn giảm/voucher cơ bản, sinh hóa đơn/phiếu thu điện tử, theo dõi công nợ chi tiết/tổng hợp, thu phí định kỳ (`retry 3 lần`, quá hạn `30` ngày khóa tài khoản) | **Đã xác nhận** *(chi tiết mở khóa & retry: xem `OQ`)* |
| `SCP-07` | Thanh toán Offline & 1 Cổng Online | `Must` | Ghi nhận tiền mặt/chuyển khoản thủ công + tích hợp **1 cổng thanh toán online** (`VNPay-QR` hoặc `MoMo`) có xác minh chữ ký webhook và đối soát giao dịch | **Đã xác nhận** *(chọn 1 cổng cụ thể: `OQ-07`)* |
| `SCP-08` | Thông báo tự động (`Email` & `Zalo OA / ZNS`) | `Must` | Gửi thông báo nhắc học phí, cảnh báo vắng học, xác nhận đăng ký/thay đổi lịch qua **Email (SMTP)** và **Zalo OA (ZNS)** (kiến trúc adapter + mock khi dev) | **Đã xác nhận** |
| `SCP-09` | Báo cáo cơ bản & Xuất tệp | `Must` | Báo cáo doanh thu theo tháng/quý/lớp/HLV, báo cáo công nợ, thống kê học viên & điểm danh; xuất **Excel** và **PDF** | **Đã xác nhận** |

### 3.2. Ngoài phạm vi (`Out-of-Scope` — Không thực hiện ở Pha 1)

- Quản lý đa môn võ ngoài Taekwondo (hệ thống chỉ phục vụ **Taekwondo**).
- Tích hợp đồng bộ hai chiều với phần mềm kế toán/ERP bên thứ ba (MISA, Fast, SAP…) — chỉ hỗ trợ xuất file `Excel`/`PDF`.
- Lưu trữ bắt buộc hồ sơ bệnh án/y tế chuyên sâu hoặc bảo hiểm y tế (chỉ có trường ghi chú sức khỏe tùy chọn).
- Ứng dụng di động native (`React Native` / iOS / Android).
- Livestream lớp học, game hóa học võ, AI nhắc lịch tự động, đa ngôn ngữ giao diện (chỉ chuẩn bị sẵn khung `i18n` trong code cho Pha 3).

### 3.3. Lộ trình giai đoạn sau (`Deferred / Future Releases`)

- **Pha 2 (Mở rộng đặc thù Taekwondo):** Quản lý hệ thống cấp đai & tổ chức kỳ thi lên đai đầy đủ, theo dõi tiến độ kỹ thuật (`skill tracking`), cửa hàng bán đồng phục/thiết bị (`dobok`, đai, bảo hộ), sự kiện/giải đấu & chứng nhận, chat nội bộ (`Socket.IO`), cổng phụ huynh đầy đủ, báo cáo nâng cao.
- **Pha 3 (Tối ưu nâng cao):** Ứng dụng di động (`React Native + Expo`), bổ sung thêm cổng thanh toán, Zalo chatbot nâng cao, AI nhắc lịch thông minh, đa ngôn ngữ (Việt/Anh), mở rộng quy mô đa chi nhánh lớn.

---

## 4. Giả định, Ràng buộc & Phụ thuộc

### 4.1. Giả định (`Assumptions`)
- `ASM-01`: Người dùng truy cập Pha 1 qua trình duyệt web responsive (máy tính, máy tính bảng, điện thoại) có kết nối internet.
- `ASM-02`: CLB sẽ cung cấp tài khoản sandbox/merchant hợp lệ cho cổng thanh toán (`VNPay-QR` hoặc `MoMo`) và tài khoản `Zalo OA` đã xác thực trước khi lên UAT/Production.
- `ASM-03`: Dữ liệu danh mục ban đầu (cấp đai Taekwondo, gói học, danh sách lớp/HLV) được chuẩn bị dưới dạng mẫu chuẩn để nạp (`seed`/import).

### 4.2. Ràng buộc (`Constraints`)
- `CON-01` **(Kiến trúc & Công nghệ — Đã xác nhận):** Kiến trúc **Modular Monolith** với `Next.js` + `React` + `TypeScript` + `Tailwind CSS` + `shadcn/ui` (FE), `NestJS` + `TypeScript` + `Prisma` (BE), `PostgreSQL`, `Redis`, `Docker / Docker Compose`.
- `CON-02` **(Hạ tầng — Đã xác nhận):** Triển khai trên **VPS đặt tại Việt Nam** (Nginx reverse-proxy, HTTPS/Let's Encrypt).
- `CON-03` **(Pháp lý & Dữ liệu trẻ em — Đã xác nhận):** Tuân thủ Luật Trẻ em & Luật An toàn Thông tin Mạng Việt Nam — học viên dưới 16 tuổi bắt buộc có sự đồng ý (`consent`) của phụ huynh/người giám hộ; không log/lộ dữ liệu cá nhân trẻ em; hồ sơ nghỉ học chỉ lưu trữ (soft-delete), không xóa cứng.
- `CON-04` **(Kỹ thuật chung — Đã xác nhận):** Tiền tệ lưu số nguyên/decimal (không dùng `float`); thời gian lưu `UTC` và hiển thị theo `Asia/Ho_Chi_Minh`; kiểm tra phân quyền bắt buộc tại Backend; code tiếng Anh, giao diện & tài liệu nghiệp vụ tiếng Việt.

### 4.3. Phụ thuộc (`Dependencies`)
- `DEP-01`: Dịch vụ bên thứ ba: Cổng thanh toán (`VNPay-QR` / `MoMo`), `Zalo OA (ZNS)`, máy chủ `SMTP` gửi Email, dịch vụ lưu trữ file (`S3` / `Cloudinary`).
- `DEP-02`: Quy trình Git & CI/CD trên GitHub (`main` / `develop` / `feature/*`, Conventional Commits, PR review và GitHub Actions CI bắt buộc xanh trước khi merge).

---

## 5. Danh mục Stakeholder & Ma trận RACI

### 5.1. Danh mục Stakeholder & Vai trò (`STK-##`)

| ID | Vai trò / Tác nhân | Loại | Mục tiêu chính | Phạm vi dữ liệu & quyền hạn | Tần suất sử dụng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `STK-01` | Chủ CLB / Quản trị hệ thống (`Admin`) | Primary User | Giám sát toàn bộ vận hành, doanh thu, cấu hình chính sách & phân quyền | Toàn bộ chi nhánh, cấu hình hệ thống, duyệt tài khoản, xem `Audit Log` | Hằng ngày |
| `STK-02` | Huấn luyện viên (`Instructor`) | Primary User | Điểm danh nhanh, theo dõi chuyên cần và tiến độ học viên | Chỉ lớp & học viên được phân công | Hằng ngày |
| `STK-03` | Quản lý học vụ / Lễ tân (`Receptionist`) | Primary User | Tiếp nhận đăng ký, xếp lớp, hỗ trợ thu phí tại quầy | Module học viên, lớp học, thu phí tại quầy; **không** sửa hồ sơ HLV | Hằng ngày |
| `STK-04` | Kế toán (`Accountant`) | Primary User | Quản lý hóa đơn, công nợ, đối soát thanh toán và xuất báo cáo thu chi | Module tài chính & báo cáo; **không** sửa thông tin cá nhân học viên | Hằng ngày / Tuần |
| `STK-05` | Phụ huynh (`Parent`) | Primary User | Theo dõi lịch học, điểm danh, học phí của các con qua `Family Account` | Chỉ hồ sơ các con thuộc `Family Account` của mình | Hằng tuần |
| `STK-06` | Học sinh (`Student >= 16` tuổi) | Primary User | Xem lịch học, học phí, lịch sử học tập của bản thân | Chỉ dữ liệu của chính mình *(học sinh `< 16` tuổi dùng tài khoản phụ huynh)* | Hằng tuần |
| `STK-07` | Ban giám khảo kỳ thi đai (`Examiner`) | Secondary User *(Pha 2)* | Xem danh sách thí sinh và nhập kết quả thi đai | Chỉ kỳ thi được phân công | Định kỳ (2–3 tháng/lần) |
| `STK-08` | Cổng thanh toán (`VNPay-QR` / `MoMo`) | External System | Xử lý thanh toán học phí online & gửi webhook xác nhận | API thanh toán & webhook ký số | Theo giao dịch |
| `STK-09` | Kênh thông báo (`Email SMTP` / `Zalo OA`) | External System | Chuyển phát thông báo tự động đến phụ huynh/học viên/HLV | API gửi template thông báo | Tự động theo sự kiện |

### 5.2. Ma trận RACI cho các quy trình cốt lõi Pha 1
*(Quy ước: `R` = Responsible / Thực hiện, `A` = Accountable / Chịu trách nhiệm cuối cùng — đúng 1 `A` mỗi dòng, `C` = Consulted / Tham vấn, `I` = Informed / Được thông báo)*

| Quy trình nghiệp vụ | Admin (`STK-01`) | Lễ tân (`STK-03`) | HLV (`STK-02`) | Kế toán (`STK-04`) | Phụ huynh / HV (`STK-05/06`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Cấu hình hệ thống, chi nhánh & phân quyền | **R/A** | I | I | C | I |
| Tiếp nhận đăng ký, duyệt hồ sơ & xếp lớp | **A** | **R** | C | I | I |
| Lập lịch lớp học & phân công HLV | **R/A** | C | C | I | I |
| Điểm danh buổi học & xử lý vắng học | **A** | C | **R** | I | I |
| Thiết lập gói học, chính sách miễn giảm | **A** | C | I | **R** | I |
| Thu học phí, xuất hóa đơn & đối soát công nợ | **A** | R *(tại quầy)* | I | **R** | I |
| Bảo lưu tư cách / Chuyển lớp / Nghỉ học | **A** | **R** | C | I | C |
| Nghiệm thu báo cáo doanh thu & công nợ kỳ | **A** | I | I | **R** | I |

---

## 6. Từ điển thuật ngữ nghiệp vụ (`Domain Glossary`)

| Thuật ngữ chuẩn | Thuật ngữ tránh dùng / dễ nhầm | Định nghĩa nghiệp vụ | Ghi chú |
| :--- | :--- | :--- | :--- |
| **Võ sinh / Học viên (`Student`)** | Khách hàng, thành viên chung | Người đăng ký theo học Taekwondo tại CLB, có hồ sơ tập trung và mã định danh duy nhất | Không xóa cứng khi nghỉ học |
| **Tài khoản gia đình (`Family Account`)** | Tài khoản nhóm | Tài khoản của phụ huynh liên kết với một hoặc nhiều võ sinh (con/anh chị em) để theo dõi chung và thanh toán gộp | Bắt buộc dùng cho võ sinh `< 16` tuổi |
| **Đồng ý của phụ huynh (`Parental Consent`)** | Xác nhận đăng ký | Bản ghi xác nhận đồng ý của phụ huynh/người giám hộ cho phép lưu trữ và xử lý dữ liệu võ sinh dưới 16 tuổi | Bắt buộc theo pháp lý VN |
| **Lớp học (`Class`) & Ca học (`Session`)** | Buổi tập chung | `Class` là lớp cố định (tên, cấp đai/độ tuổi, lịch lặp tuần, sức chứa); `Session` là từng buổi học cụ thể phát sinh theo ngày để điểm danh | 1 lớp có nhiều ca/buổi học |
| **Tập thử (`Trial`)** | Học tạm | Trạng thái đăng ký học thử trước khi chuyển đổi thành võ sinh chính thức | Có luồng nhắc lịch & follow-up |
| **Danh sách chờ (`Waiting List`)** | Hàng đợi lớp | Danh sách võ sinh đăng ký vào lớp đã đạt sức chứa tối đa, chờ ưu tiên khi có chỗ trống | Thông báo khi có suất trống |
| **Bảo lưu tư cách (`Membership Hold`)** | Tạm khóa, nghỉ học | Trạng thái tạm ngưng học có thời hạn theo yêu cầu hợp lệ, tạm dừng tính học phí định kỳ nhưng giữ nguyên hồ sơ | Phân biệt với khóa do nợ quá hạn |
| **Thu phí định kỳ (`Recurring Billing`)** | Thu tiền tự động chung | Cơ chế tự động sinh hóa đơn theo chu kỳ gói học, nhắc hạn và thực hiện thử lại khi thanh toán thất bại | Liên kết với trạng thái công nợ |
| **Vắng không phép (`Unexcused Absence`)** | Nghỉ học chung | Buổi học võ sinh không có mặt và không có đơn/xác nhận xin phép hợp lệ | Mặc định dùng để tính chuỗi cảnh báo vắng |
| **Nhật ký hệ thống (`Audit Log`)** | Log server | Bản ghi nghiệp vụ không thể sửa xóa (ai, lúc nào, hành động gì, giá trị cũ/mới) cho các thao tác nhạy cảm | Bắt buộc cho tài chính, quyền, hồ sơ |

---

## 7. Sổ theo dõi Quyết định & Câu hỏi mở (`Open Questions Log`)

### 7.1. Các `OQ` đã được chốt (ngày `2026-12-22`)

| ID | Nội dung câu hỏi | Quyết định đã chốt | Trạng thái |
| :--- | :--- | :--- | :---: |
| `OQ-01` | Quy mô thực tế mục tiêu | `~300` học viên, `10` HLV, `2` chi nhánh (thiết kế sẵn `branch_id`) | **Đã xác nhận** |
| `OQ-02` | Có tích hợp phần mềm kế toán/ERP ngoài không? | **Không** tích hợp ERP ngoài; hỗ trợ xuất báo cáo `Excel`/`PDF` | **Đã xác nhận** |
| `OQ-03` | Có bắt buộc lưu dữ liệu sức khỏe/BHYT không? | **Không bắt buộc** (chỉ có trường ghi chú sức khỏe tùy chọn) | **Đã xác nhận** |
| `OQ-04` | Hạ tầng triển khai & Tech Stack | `Next.js + NestJS + PostgreSQL + Prisma + Redis + Docker` (Modular Monolith) trên **VPS tại Việt Nam** | **Đã xác nhận** |
| `OQ-05` | Định dạng xuất báo cáo ưu tiên | Xuất **`Excel` và `PDF`** | **Đã xác nhận** |
| `OQ-06` | Chỉ Taekwondo hay đa môn võ? | **Chỉ Taekwondo** | **Đã xác nhận** |
| `OQ-07a` | Kênh thông báo Pha 1 | **Email (SMTP) + Zalo OA (ZNS)** | **Đã xác nhận** |
| `OQ-08` | Chuỗi cảnh báo vắng 3 buổi & ngưỡng tuổi 16 | Chỉ tính **vắng không phép**; **`>= 16` tuổi** có tài khoản riêng; **cả hai đều cho phép cấu hình linh hoạt** trong Cài đặt hệ thống | **Đã xác nhận / Có cấu hình** |

### 7.2. Các `OQ` còn mở cần chốt trước khi code module tương ứng (`[TBC]`)

| ID | Câu hỏi / Điểm mở | Ảnh hưởng nếu chưa chốt | Chủ sở hữu | Hạn chốt đề xuất |
| :--- | :--- | :--- | :--- | :--- |
| `OQ-07b` | Chọn cụ thể **VNPay-QR** hay **MoMo** làm cổng thanh toán online đầu tiên cho Pha 1? | Ảnh hưởng đăng ký tài khoản merchant, SDK/webhook signature khi vào Lát cắt 6 | Chủ CLB / Tech Lead | Trước Lát cắt 6 (Thanh toán) |
| `OQ-09` | Cơ chế **mở khóa tài khoản** sau khi khóa do quá hạn 30 ngày & đã đóng đủ nợ (tự động mở ngay hay Admin/Kế toán duyệt)? | Tạm thời cho phép mở khóa thủ công có `Audit Log`; cần chốt để thiết kế webhook/luồng tự động | Chủ CLB / Kế toán | Trước Lát cắt 6 (Recurring) |
| `OQ-10` | Khoảng cách giữa **3 lần retry** thu phí định kỳ (VD: ngày T+1, T+3, T+7?) và mốc tính `30` ngày quá hạn (từ ngày đến hạn hóa đơn hay từ lần retry cuối)? | Ảnh hưởng cấu hình scheduler & thông báo nhắc nợ | Chủ CLB / Kế toán | Trước Lát cắt 6 (Recurring) |
| `OQ-11` | Chính sách **hoàn tiền**, **thời gian bảo lưu tối đa**, **chuyển lớp giữa kỳ** (bù trừ chênh lệch học phí) và **cộng dồn voucher/giảm giá gia đình** | Ảnh hưởng logic tính tiền trong module `billing` | Chủ CLB / BA | Trước Lát cắt 5 (Học phí) |
| `OQ-12` | Ngưỡng **`RTO` / `RPO`** cụ thể cho sao lưu dữ liệu trên VPS | Ảnh hưởng tần suất backup tự động và chi phí lưu trữ dự phòng | Chủ CLB / DevOps | Trước khi deploy Staging |
| `OQ-13` | Chi tiết lịch nghỉ lễ / buổi hủy lớp do CLB có được loại trừ tự động khỏi chuỗi vắng không? | Ảnh hưởng truy vấn tính chuỗi vắng trong module `attendance` *(Giả định mặc định: buổi hủy do CLB không tính là vắng)* | BA / HLV | Trước Lát cắt 4 (Điểm danh) |
