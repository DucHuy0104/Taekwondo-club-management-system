# Đặc tả Yêu cầu Phần mềm (SRS) — Pha 1 (MVP)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Hệ thống** | Hệ thống Quản lý CLB Võ thuật Taekwondo |
| **Phiên bản** | `1.0` (Baseline Pha 1 – MVP) |
| **Ngày lập** | `2026-12-22` |
| **Căn cứ** | [01-vision-and-scope.md](./01-vision-and-scope.md), [tong-quan-he-thong.md](../doc/tong-quan-he-thong.md), [tech-stack.md](../doc/tech-stack.md) |
| **Chuẩn áp dụng** | IEEE 29148 / BABOK v3 |

---

## 1. Danh mục Yêu cầu Chức năng (`FR-##`)

### 1.1. Tài khoản, Xác thực, Phân quyền & Cấu hình (`identity-access`, `audit`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-01` | Đăng nhập & Quản lý phiên | `Must` | Tất cả vai trò | Hệ thống phải xác thực tài khoản bằng email/SĐT và mật khẩu mã hóa (`Argon2id`/`bcrypt`), cấp `JWT Access Token` + `Refresh Token` (`HttpOnly` cookie hoặc bearer theo ADR), hỗ trợ đăng xuất, thu hồi phiên và đổi/quên mật khẩu. | `BR-07`, `NFR-02`, `UC-01` | **Đã xác nhận** |
| `FR-02` | Quản lý tài khoản & Phân quyền (`RBAC`) | `Must` | `Admin` | Hệ thống phải cho phép Admin tạo/sửa/khóa/mở khóa tài khoản, gán vai trò và phạm vi chi nhánh/lớp. Mọi API phải kiểm tra quyền và phạm vi dữ liệu ở tầng Backend (không chỉ ẩn nút UI). | `BR-07`, `BR-08`, `UC-01` | **Đã xác nhận** |
| `FR-03` | Quản lý chi nhánh & Cài đặt hệ thống | `Must` | `Admin` | Hệ thống phải cho phép quản lý danh sách chi nhánh (`branch_id`), phòng/sân tập và bảng cấu hình động: ngưỡng số buổi vắng liên tiếp (mặc định `3`), loại vắng tính vào chuỗi (mặc định chỉ `vắng không phép`), ngưỡng tuổi tài khoản học sinh riêng (mặc định `>= 16`), thời hạn khóa nợ quá hạn (mặc định `30` ngày), bật/tắt `maintenance mode`. | `BR-01`, `BR-03`, `BR-04`, `BR-12` | **Có cấu hình** |
| `FR-04` | Ghi nhận & Tra cứu `Audit Log` | `Must` | `Admin`, Hệ thống | Hệ thống phải tự động ghi nhận nhật ký bất biến (`append-only`) gồm: `actor_id`, `role`, `action`, `entity_type`, `entity_id`, `before_data`, `after_data`, `ip_address`, `created_at (UTC)` cho mọi thao tác tạo/sửa/xóa/khóa tài khoản, đổi quyền, sửa hồ sơ võ sinh, ghi nhận/điều chỉnh thanh toán, xuất báo cáo nhạy cảm. | `BR-06`, `NFR-03` | **Đã xác nhận** |

### 1.2. Hồ sơ võ sinh, Phụ huynh & Đăng ký học (`students`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-05` | Quản lý hồ sơ võ sinh tập trung | `Must` | `Admin`, `Lễ tân` | Hệ thống phải cho phép tạo, cập nhật, tìm kiếm (theo tên, mã võ sinh, SĐT, lớp, cấp đai, trạng thái) và xem hồ sơ tập trung: thông tin cá nhân, liên hệ phụ huynh, ghi chú sức khỏe (**tùy chọn**), ảnh đại diện, cấp đai hiện tại, lịch sử thăng đai, điểm danh, ghi chú HLV, hóa đơn & công nợ. | `BR-04`, `BR-05`, `UC-02` | **Đã xác nhận** |
| `FR-06` | Quản lý Tài khoản gia đình (`Family Account`) & `Consent` | `Must` | `Admin`, `Lễ tân`, `Phụ huynh` | Hệ thống phải cho phép liên kết nhiều võ sinh vào một `Family Account` để theo dõi và thanh toán gộp. Với võ sinh dưới ngưỡng tuổi cấu hình (mặc định `< 16` tuổi), hệ thống bắt buộc ghi nhận bằng chứng đồng ý của phụ huynh (`consent_guardian_at`, `guardian_id`) trước khi kích hoạt hồ sơ. | `BR-04`, `UC-02` | **Đã xác nhận / Có cấu hình** |
| `FR-07` | Đăng ký học trực tuyến, Tập thử (`Trial`) & Duyệt hồ sơ | `Must` | `Khách/Phụ huynh`, `Lễ tân`, `Admin` | Hệ thống phải cung cấp form đăng ký trực tuyến (chọn chi nhánh, lớp/chương trình, gói học hoặc tập thử `trial`), tự động tạo yêu cầu ở trạng thái `pending`, gửi email xác nhận và hiển thị trong hàng chờ để Lễ tân/Admin duyệt, xếp lớp hoặc chuyển vào `waiting list` nếu lớp đầy. | `BR-09`, `UC-02` | **Đã xác nhận** |
| `FR-08` | Bảo lưu tư cách, Chuyển lớp & Nghỉ học | `Must` | `Admin`, `Lễ tân` | Hệ thống phải cho phép chuyển trạng thái võ sinh sang `on_hold` (bảo lưu — tạm ngưng sinh học phí định kỳ), chuyển lớp có ghi nhận `class_transfer_history`, và chuyển sang `archived` khi nghỉ học (không xóa cứng dữ liệu). | `BR-05`, `BR-06`, `BR-13` | **Đã xác nhận** |

### 1.3. Lớp học, Ca học & Huấn luyện viên (`classes`, `instructors`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-09` | Quản lý hồ sơ Huấn luyện viên | `Must` | `Admin` | Hệ thống phải cho phép tạo/sửa/xem hồ sơ HLV gồm: thông tin liên hệ, chi nhánh công tác, cấp đai hiện tại, chứng chỉ huấn luyện, lịch sử giảng dạy và trạng thái hoạt động. Lễ tân không được sửa hồ sơ HLV. | `BR-07`, `BR-08` | **Đã xác nhận** |
| `FR-10` | Tạo & Quản lý không giới hạn lớp học | `Must` | `Admin`, `Lễ tân` | Hệ thống phải cho phép tự do tạo mới, chỉnh sửa, nhân bản, tạm ngưng hoặc đóng **không giới hạn số lượng lớp học** theo từng chi nhánh (`branch_id`), cấu hình: tên lớp, phòng/sân, đối tượng theo độ tuổi hoặc cấp đai, sức chứa tối đa, màu hiển thị lịch và nhiều lịch học cố định trong tuần. | `BR-09`, `UC-03` | **Đã xác nhận** |
| `FR-11` | Sinh ca học (`Session`), Phân công & Đổi HLV | `Must` | `Admin`, `Lễ tân` | Từ lịch cố định của lớp, hệ thống phải sinh các buổi học (`Session`) theo ngày, hỗ trợ phân công HLV chính/phụ, đổi HLV dạy thay hoặc đánh dấu hủy buổi do CLB (`cancelled_by_club`), và gửi thông báo khi lịch dạy thay đổi. | `BR-10`, `UC-03` | **Đã xác nhận** |
| `FR-12` | Ghi danh lớp học & Danh sách chờ (`Waiting List`) | `Must` | `Admin`, `Lễ tân` | Hệ thống phải kiểm tra sức chứa lớp khi ghi danh. Nếu sĩ số `< max_capacity`, tạo bản ghi `enrollment (active)`; nếu đã đầy, tự động đưa vào `waiting_list` theo thứ tự đăng ký và thông báo cho Lễ tân khi có suất trống. | `BR-09`, `UC-03` | **Đã xác nhận** |

### 1.4. Điểm danh & Cảnh báo vắng học (`attendance`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-13` | Điểm danh theo buổi học | `Must` | `HLV`, `Lễ tân`, `Admin` | Hệ thống phải cho phép điểm danh danh sách võ sinh của từng buổi học (`present`, `absent_unexcused`, `absent_excused`, `late`), lưu thời điểm và người điểm danh (`UTC`), hỗ trợ ghi chú luyện tập ngắn. Mỗi cặp `(session_id, student_id)` chỉ có tối đa 1 bản ghi. | `BR-01`, `BR-10`, `UC-04` | **Đã xác nhận** |
| `FR-14` | Cảnh báo tự động khi vắng liên tiếp | `Must` | Hệ thống | Sau khi chốt điểm danh, nếu số buổi vắng liên tiếp của võ sinh đạt ngưỡng cấu hình (mặc định `3` buổi **vắng không phép**, bỏ qua buổi hủy do CLB), hệ thống phải tạo sự kiện cảnh báo (chống trùng lặp trên cùng chuỗi vắng) và gửi thông báo qua `Email` / `Zalo OA` đến phụ huynh (hoặc học sinh `>= 16` tuổi). | `BR-01`, `BR-11`, `UC-04` | **Đã xác nhận / Có cấu hình** |

### 1.5. Gói học, Học phí định kỳ, Thanh toán & Công nợ (`billing`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-15` | Quản lý Gói học & Chính sách miễn giảm | `Must` | `Admin`, `Kế toán` | Hệ thống phải cho phép tạo/sửa gói học (`monthly`, `quarterly`, `yearly`, `unlimited`, `family`) với đơn giá (`VND` số nguyên), chu kỳ, trạng thái kích hoạt; hỗ trợ chính sách miễn giảm / voucher cơ bản. | `BR-14`, `OQ-11` | **Đã xác nhận** |
| `FR-16` | Sinh hóa đơn định kỳ & Hóa đơn một lần (`One-off`) | `Must` | `Hệ thống`, `Kế toán`, `Admin` | Hệ thống phải chạy job định kỳ (idempotent theo `(student_id, billing_period)`) tự động sinh hóa đơn cho võ sinh ở trạng thái `active` (bỏ qua `on_hold`, `archived`), hỗ trợ gộp hóa đơn theo `Family Account` và tạo khoản phí một lần (VD: phí thi đai, đồng phục). | `BR-02`, `BR-13`, `BR-14`, `UC-05` | **Đã xác nhận** |
| `FR-17` | Ghi nhận thanh toán Offline & Xuất phiếu thu | `Must` | `Kế toán`, `Lễ tân`, `Admin` | Hệ thống phải cho phép ghi nhận thanh toán tiền mặt / chuyển khoản ngân hàng (đủ hoặc một phần), cập nhật trạng thái hóa đơn (`paid` / `partial`), ghi `payment_attempt`, sinh phiếu thu/hóa đơn điện tử (`PDF`) và gửi email xác nhận. | `BR-06`, `BR-14`, `UC-06` | **Đã xác nhận** |
| `FR-18` | Thanh toán Online (1 cổng: `VNPay-QR` hoặc `MoMo`) | `Must` | `Phụ huynh`, `HV >= 16`, Hệ thống | Hệ thống phải tạo link/mã QR thanh toán từ cổng đã tích hợp, nhận callback/webhook và **chỉ cập nhật `paid` sau khi xác minh chữ ký số (`signature/MAC`) hợp lệ** và khớp số tiền/mã đơn (idempotent khi webhook gửi lặp). | `BR-15`, `OQ-07b`, `UC-06` | **Đã xác nhận** |
| `FR-19` | Xử lý thu phí thất bại, Công nợ & Khóa tài khoản quá hạn | `Must` | Hệ thống, `Kế toán`, `Admin` | Khi thanh toán định kỳ thất bại/quá hạn, hệ thống thực hiện nhắc/thử lại tối đa `3` lần, sau đó chuyển trạng thái `overdue` (công nợ) và gửi cảnh báo. Nếu quá hạn `30` ngày chưa thanh toán, hệ thống tự động khóa quyền truy cập tài khoản học viên (`status = locked`) và ghi `Audit Log`. | `BR-02`, `BR-03`, `OQ-09`, `OQ-10`, `UC-05` | **Đã xác nhận / TBC chi tiết mở khóa** |

### 1.6. Thông báo & Báo cáo cơ bản (`notifications`, `reporting`)

| ID | Tên chức năng | Ưu tiên | Vai trò | Đặc tả hành vi hệ thống | Liên kết | Trạng thái |
| :--- | :--- | :---: | :--- | :--- | :--- | :---: |
| `FR-20` | Gửi thông báo đa kênh (`Email` & `Zalo OA / ZNS`) | `Must` | Hệ thống, `Admin` | Hệ thống phải gửi thông báo qua hàng đợi bất đồng bộ (`Redis Queue`) dùng mẫu cấu hình sẵn cho các sự kiện: đăng ký mới, đổi lịch học, cảnh báo vắng học, nhắc/xác nhận học phí, khóa tài khoản; lưu lịch sử gửi (`sent` / `failed`) và có cơ chế retry. | `BR-11`, `DEP-01` | **Đã xác nhận** |
| `FR-21` | Báo cáo Doanh thu, Công nợ & Chuyên cần cơ bản | `Must` | `Admin`, `Kế toán`, `Lễ tân`, `HLV` | Hệ thống phải cung cấp Dashboard và báo cáo cắt theo chi nhánh, thời gian (tháng/quý), lớp học, HLV gồm: tổng doanh thu, chi tiết/tổng hợp công nợ, tỷ lệ thanh toán thành công, sĩ số & tỷ lệ chuyên cần; hỗ trợ xuất file `Excel (.xlsx)` (chống formula injection) và `PDF`, có ghi `Audit Log` khi xuất. | `BR-06`, `BR-07`, `NFR-01` | **Đã xác nhận** |

---

## 2. Danh mục Quy tắc Nghiệp vụ (`Business Rules Catalog`)

| ID | Nhóm | Nội dung quy tắc | Tham số / Cấu hình | Xử lý vi phạm / Ngoại lệ | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: |
| `BR-01` | Điểm danh & Thông báo | Khi võ sinh đạt số buổi vắng liên tiếp theo ngưỡng, hệ thống tự động gửi cảnh báo cho phụ huynh (hoặc HV `>= 16` tuổi). Buổi hủy do CLB không tính vào chuỗi vắng. | `absence_alert_threshold = 3` (min `1`); `absence_count_mode = unexcused_only` (cấu hình được trong Cài đặt hệ thống) | Chống gửi trùng lặp bằng dedupe key theo `(student_id, streak_start_session_id)` | **Đã xác nhận / Có cấu hình** |
| `BR-02` | Tài chính & Lịch trình | Hóa đơn định kỳ sinh theo chu kỳ gói học (duy nhất 1 hóa đơn định kỳ cho mỗi `(student_id, billing_period)`). Thanh toán thất bại/quá hạn được thử lại/nhắc tối đa `3` lần trước khi chuyển công nợ (`overdue`). | `billing_max_retries = 3`; khoảng cách retry: `[TBC — OQ-10]` | Trả lỗi `409 Conflict` / bỏ qua idempotent nếu hóa đơn kỳ đó đã tồn tại | **Đã xác nhận / TBC lịch retry** |
| `BR-03` | Vòng đời & Tài chính | Hóa đơn quá hạn `30` ngày chưa thanh toán đủ sẽ kích hoạt khóa tài khoản học viên (`student.status = locked`). | `overdue_lock_days = 30` (cấu hình được); cơ chế mở khóa sau khi đóng đủ nợ: `[TBC — OQ-09]` | Tạm thời cho phép Admin/Kế toán mở khóa thủ công bắt buộc nhập lý do + ghi `Audit Log` | **Đã xác nhận / TBC mở khóa** |
| `BR-04` | Pháp lý & Dữ liệu trẻ em | Võ sinh dưới ngưỡng tuổi quy định không có tài khoản độc lập mà gắn với `Family Account` và bắt buộc có xác nhận đồng ý (`consent_guardian_at`) của phụ huynh/người giám hộ trước khi kích hoạt. | `min_independent_student_age = 16` (`>= 16` có tài khoản riêng; cấu hình được trong Cài đặt hệ thống) | Trả `422 Unprocessable Entity` (`CONSENT_REQUIRED`) nếu kích hoạt HV `< 16` tuổi chưa có consent | **Đã xác nhận / Có cấu hình** |
| `BR-05` | Lưu trữ dữ liệu | Không bao giờ xóa cứng (`DELETE`) hồ sơ võ sinh khi nghỉ học; chỉ chuyển `status = archived` để giữ lịch sử học tập, đai và tài chính. | Cố định (`soft-delete / archive`) | Chặn API xóa cứng; trả `405` / `403` | **Đã xác nhận** |
| `BR-06` | Toàn vẹn & Kiểm toán | Các bảng lịch sử (`audit_logs`, `payment_attempts`, `class_transfer_history`, `belt_history`) chỉ cho phép thêm mới (`append-only`), không cho sửa/xóa. | Cố định | Không cung cấp endpoint UPDATE/DELETE; ràng buộc ở tầng dịch vụ & quyền DB | **Đã xác nhận** |
| `BR-07` | Phân quyền (`RBAC`) | Mọi API phải kiểm tra vai trò và phạm vi dữ liệu ở Backend: HLV chỉ truy cập lớp được phân công; Phụ huynh chỉ truy cập võ sinh thuộc `Family Account`; HV `>= 16` chỉ truy cập dữ liệu của chính mình. | Theo Ma trận RBAC mục 4 | Trả `401 Unauthorized` (chưa đăng nhập) hoặc `403 Forbidden` (sai quyền/sai phạm vi) | **Đã xác nhận** |
| `BR-08` | Phân quyền (`RBAC`) | Lễ tân không được sửa hồ sơ HLV; Kế toán không được sửa thông tin cá nhân võ sinh. | Cố định theo vai trò | Trả `403 Forbidden` (`INSUFFICIENT_PERMISSION`) | **Đã xác nhận** |
| `BR-09` | Lớp học & Ghi danh | Tổng số `enrollment (status = active)` trong một lớp không vượt quá `max_capacity`. Khi đủ sĩ số, đăng ký mới được đưa vào `waiting_list`. Mỗi võ sinh chỉ có 1 `enrollment (active)` trên cùng 1 lớp. | `max_capacity > 0` cấu hình theo từng lớp | Trả `409 Conflict` (`CLASS_FULL` hoặc `ALREADY_ENROLLED`) | **Đã xác nhận** |
| `BR-10` | Điểm danh | Mỗi võ sinh chỉ có duy nhất 1 bản ghi điểm danh cho mỗi buổi học (`UNIQUE(session_id, student_id)`). Không thể điểm danh cho buổi học đã hủy (`cancelled_by_club`). | Cố định | Upsert khi cập nhật điểm danh hợp lệ; trả `400` nếu buổi học đã hủy | **Đã xác nhận** |
| `BR-11` | Thông báo | Không gửi trùng thông báo cho cùng sự kiện nghiệp vụ; mọi lần gửi phải lưu trạng thái và lỗi trả về từ nhà cung cấp (không lưu nội dung nhạy cảm của trẻ em vào log hệ thống). | Retry tối đa `3` lần qua Redis Queue | Đánh dấu `failed` để Admin xem và gửi lại | **Giả định** |
| `BR-12` | Đa chi nhánh | Mọi thực thể nghiệp vụ chính đều gắn `branch_id`; mặc định lọc theo chi nhánh được phân quyền của người dùng (Admin xem toàn CLB hoặc lọc từng chi nhánh). | `branch_id NOT NULL` | Trả `403 Forbidden` nếu truy cập chéo chi nhánh không được gán | **Đã xác nhận** |
| `BR-13` | Bảo lưu (`On Hold`) | Võ sinh ở trạng thái `on_hold` sẽ tạm ngưng sinh hóa đơn học phí định kỳ trong khoảng thời gian bảo lưu; khi kích hoạt lại (`active`), tiếp tục chu kỳ mới. | Thời gian bảo lưu tối đa: `[TBC — OQ-11]` | Không sinh hóa đơn cho kỳ nằm trọn trong khoảng bảo lưu | **Đã xác nhận / TBC thời hạn tối đa** |
| `BR-14` | Tiền tệ & Hóa đơn | Mọi số tiền lưu bằng số nguyên (`BIGINT` — đơn vị `VND`), bắt buộc `>= 0`. Tổng tiền đã thanh toán (`sum(payments.amount)`) không vượt quá tổng phải thu của hóa đơn (`invoice.final_amount`). | `currency = 'VND'`; `CHECK (amount >= 0)` | Trả `422 Unprocessable Entity` (`OVERPAYMENT_NOT_ALLOWED`) | **Đã xác nhận** |
| `BR-15` | Thanh toán Online | Không bao giờ tin kết quả redirect từ trình duyệt client. Chỉ ghi nhận giao dịch online thành công khi webhook/IPN từ cổng thanh toán có chữ ký số (`HMAC/Signature`) hợp lệ và mã giao dịch khớp. | `provider_tx_id` là `UNIQUE` (idempotent) | Từ chối `400`/`401` nếu sai chữ ký; trả `200 OK` bỏ qua nếu webhook trùng | **Đã xác nhận** |

---

## 3. Yêu cầu Phi chức năng (`NFR-##`)

| ID | Nhóm | Yêu cầu đo lường được | Trạng thái |
| :--- | :--- | :--- | :---: |
| `NFR-01` | Hiệu năng & Tải | Thời gian phản hồi p95 `< 2 giây` cho các thao tác CRUD/điểm danh/tra cứu cơ bản ở mức tải `200` người dùng đồng thời (`CCU`); thiết kế sẵn sàng mở rộng lên `400` CCU. | **Đã xác nhận** |
| `NFR-02` | Bảo mật xác thực | Mật khẩu băm bằng `Argon2id` hoặc `bcrypt`; toàn bộ traffic bắt buộc `HTTPS/TLS`; áp dụng rate-limit cho API đăng nhập (mặc định tối đa `5` lần sai / `15` phút theo IP/tài khoản — `Giả định`). | **Đã xác nhận / Giả định ngưỡng rate-limit** |
| `NFR-03` | Quyền riêng tư & Kiểm toán | Dữ liệu trẻ em `< 16` tuổi được che (`mask`) trong application logs và báo cáo không có quyền; mọi thao tác nhạy cảm có `Audit Log` bất biến. | **Đã xác nhận** |
| `NFR-04` | Tính sẵn sàng & Sao lưu | `SLA >= 99%` uptime/tháng; hỗ trợ `maintenance mode`; sao lưu PostgreSQL tự động tối thiểu **1 lần/ngày**, mã hóa và lưu tách biệt (`RTO`/`RPO`: `[TBC — OQ-12]`). | **Đã xác nhận / TBC RTO-RPO** |
| `NFR-05` | Giao diện & Đa ngôn ngữ | Giao diện web tiếng Việt responsive trên desktop (`>= 1280px`), tablet (`768px–1279px`) và mobile (`360px–767px`); toàn bộ chuỗi hiển thị tách ra file `i18n` sẵn cho tiếng Anh ở Pha 3. | **Đã xác nhận** |
| `NFR-06` | Thời gian & Tiền tệ | Toàn bộ timestamp lưu `UTC` trong DB, hiển thị theo `Asia/Ho_Chi_Minh (UTC+7)`; ngày học/kỳ thu dùng kiểu `DATE`; tiền tệ dùng kiểu số nguyên `VND` (`BIGINT`). | **Đã xác nhận** |
| `NFR-07` | Chuẩn hóa API & Xuất file | REST API theo đặc tả OpenAPI 3.x; định dạng lỗi thống nhất `{ "code", "message", "details" }`; xuất file `Excel` bắt buộc escape ký tự công thức (`=`, `+`, `-`, `@`) chống CSV/Excel injection. | **Đã xác nhận** |
| `NFR-08` | Khả năng vận hành | Có endpoint `/health` kiểm tra kết nối DB & Redis; migration CSDL qua Prisma có khả năng rollback an toàn; toàn bộ dịch vụ đóng gói qua Docker Compose trên VPS tại Việt Nam. | **Đã xác nhận** |

---

## 4. Ma trận Phân quyền Chi tiết (`RBAC Matrix`)

*(Quy ước: `C` = Tạo, `R` = Xem, `U` = Sửa, `D` = Lưu trữ/Vô hiệu hóa, `A` = Duyệt, `E` = Xuất file, `—` = Không có quyền)*

| Phân hệ / Chức năng | Admin | Lễ tân | HLV | Kế toán | Phụ huynh | HV (`>= 16`) | Giám khảo *(Pha 2)* | Phạm vi dữ liệu (`Scope`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Chi nhánh & Cài đặt hệ thống** | `C,R,U,D` | `R` | `—` | `R` | `—` | `—` | `—` | Admin: toàn CLB; vai trò khác: chỉ đọc cấu hình cần thiết |
| **Tài khoản & Phân quyền** | `C,R,U,D,A` | `—` | `—` | `—` | `—` | `—` | `—` | Admin toàn quyền |
| **Hồ sơ Võ sinh** | `C,R,U,D` | `C,R,U,D` | `R` *(+ghi chú tập)* | `R` *(chỉ xem)* | `R` *(con)* | `R` *(bản thân)* | `R` *(thí sinh)* | HLV: lớp phụ trách; PH: `Family Account`; HV: bản thân |
| **Đăng ký mới / `Trial` / `Waiting List`** | `C,R,U,A` | `C,R,U,A` | `—` | `—` | `C,R` *(con)* | `C,R` *(bản thân)* | `—` | Lễ tân/Admin theo chi nhánh |
| **Hồ sơ Huấn luyện viên** | `C,R,U,D` | `R` *(không sửa)* | `R` *(bản thân)* | `—` | `—` | `—` | `—` | Theo `BR-08` |
| **Lớp học, Ca học & Lịch học** | `C,R,U,D` | `C,R,U` | `R` | `R` | `R` *(lớp con)* | `R` *(lớp mình)* | `—` | HLV: lớp phụ trách |
| **Điểm danh buổi học** | `C,R,U` | `C,R,U` | `C,R,U` | `—` | `R` *(con)* | `R` *(bản thân)* | `—` | HLV: chỉ buổi học của lớp được phân công |
| **Gói học & Miễn giảm** | `C,R,U,D` | `R` | `—` | `C,R,U` | `R` *(gói công khai)* | `R` *(gói công khai)* | `—` | Admin/Kế toán theo chi nhánh |
| **Hóa đơn & Công nợ** | `C,R,U,A` | `R` *(+thu quầy)* | `—` | `C,R,U,A` | `R` *(gia đình)* | `R` *(bản thân)* | `—` | PH/HV chỉ xem hóa đơn của mình |
| **Thanh toán (Offline / Online)** | `C,R,A` | `C,R` *(tại quầy)* | `—` | `C,R,A` | `C,R` *(online)* | `C,R` *(online)* | `—` | Kế toán/Admin đối soát toàn chi nhánh |
| **Báo cáo Doanh thu & Công nợ** | `R,E` | `R` *(sơ bộ)* | `—` | `R,E` | `—` | `—` | `—` | Lễ tân chỉ xem doanh thu sơ bộ tại quầy (`[TBC]` cột chi tiết) |
| **Báo cáo Chuyên cần & Sĩ số** | `R,E` | `R,E` | `R` *(lớp mình)* | `—` | `—` | `—` | `—` | HLV chỉ xem lớp phụ trách |
| **`Audit Log`** | `R,E` | `—` | `—` | `—` | `—` | `—` | `—` | Chỉ Admin; bất biến (`append-only`) |
