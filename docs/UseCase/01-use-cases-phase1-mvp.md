# Đặc tả Use Case & Acceptance Criteria (Gherkin) — Pha 1 (MVP)

| Thuộc tính | Giá trị |
| :--- | :--- |
| **Phiên bản** | `1.0` |
| **Ngày lập** | `2026-12-22` |
| **Căn cứ** | [01-vision-and-scope.md](../SRS/01-vision-and-scope.md), [02-srs-phase1-mvp.md](../SRS/02-srs-phase1-mvp.md) |

---

## 1. Sơ đồ tổng quan Use Case Pha 1

```mermaid
flowchart LR
    Admin["Admin"]
    Rec["Lễ tân / Học vụ"]
    Inst["Huấn luyện viên"]
    Acc["Kế toán"]
    Parent["Phụ huynh / HV >= 16"]
    Sys["Scheduler / Webhook"]

    subgraph System["Hệ thống Quản lý CLB Taekwondo (Pha 1 - MVP)"]
        UC01["UC-01: Đăng nhập & Quản lý phân quyền"]
        UC02["UC-02: Đăng ký & Duyệt hồ sơ võ sinh"]
        UC03["UC-03: Quản lý lớp học, lịch & ghi danh"]
        UC04["UC-04: Điểm danh & Cảnh báo vắng liên tiếp"]
        UC05["UC-05: Sinh hóa đơn định kỳ & Xử lý nợ quá hạn"]
        UC06["UC-06: Thanh toán học phí Offline & Online"]
    end

    Admin --> UC01
    Admin --> UC02
    Admin --> UC03
    Rec --> UC02
    Rec --> UC03
    Rec --> UC06
    Inst --> UC04
    Acc --> UC05
    Acc --> UC06
    Parent --> UC02
    Parent --> UC06
    Sys --> UC04
    Sys --> UC05
    Sys --> UC06
```

---

## 2. Vòng đời trạng thái Võ sinh (`Student Lifecycle`)

```mermaid
stateDiagram-v2
    [*] --> pending: Đăng ký mới
    pending --> trial: Duyệt tập thử
    pending --> active: Duyệt chính thức (có consent nếu < 16)
    trial --> active: Chuyển chính thức (BR-04)
    trial --> archived: Không tiếp tục học (BR-05)
    active --> on_hold: Yêu cầu bảo lưu (BR-13)
    on_hold --> active: Kích hoạt học lại
    active --> locked: Quá hạn học phí 30 ngày (BR-03)
    locked --> active: Đã xử lý nợ & mở khóa (OQ-09)
    active --> archived: Nghỉ học chính thức (BR-05)
    on_hold --> archived: Nghỉ học trong thời gian bảo lưu
    locked --> archived: Nghỉ học khi đang khóa
```

---

## 3. Chi tiết các Use Case lõi

### UC-01 — Đăng nhập & Quản lý phân quyền (`FR-01`, `FR-02`, `FR-04`)
- **Tác nhân chính:** Tất cả vai trò (đăng nhập), `Admin` (quản lý tài khoản & quyền).
- **Trigger:** Người dùng gửi thông tin đăng nhập hoặc Admin tạo/cập nhật phân quyền tài khoản.
- **Tiền điều kiện:** Tài khoản tồn tại và ở trạng thái `active`.
- **Hậu điều kiện thành công:** Phiên đăng nhập hợp lệ được cấp (`Access Token` + `Refresh Token`); thay đổi phân quyền được lưu và ghi `Audit Log`.
- **Hậu điều kiện thất bại:** Không cấp token; không thay đổi quyền; lỗi xác thực/phân quyền được trả về đúng mã HTTP (`401`/`403`).
- **Luồng chính (Đăng nhập):**
  1. Người dùng nhập email/SĐT và mật khẩu.
  2. Hệ thống kiểm tra giới hạn thử sai (`NFR-02`), đối chiếu mật khẩu băm (`Argon2id`/`bcrypt`) và trạng thái tài khoản.
  3. Hệ thống cấp `Access Token` + `Refresh Token` (lưu phiên trong Redis) và điều hướng về Dashboard tương ứng vai trò.
- **Luồng thay thế:**
  - `A1` *(Tại bước 3 — Quản lý quyền bởi Admin)*: Admin gán vai trò và phạm vi chi nhánh/lớp cho tài khoản → Hệ thống lưu, thu hồi phiên cũ nếu cần và ghi `Audit Log` (`BR-06`).
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 2 — Sai thông tin)*: Trả `401 Unauthorized` với thông báo chung (không tiết lộ email hay mật khẩu sai).
  - `E2` *(Tại bước 2 — Tài khoản bị khóa)*: Trả `403 Forbidden` (`ACCOUNT_LOCKED`).
  - `E3` *(Tại `A1` — Không phải Admin)*: Trả `403 Forbidden` (`INSUFFICIENT_PERMISSION`).
- **Quy tắc liên quan:** `BR-06`, `BR-07`, `BR-08`, `NFR-02`.

#### User Story & Acceptance Criteria (`US-01`, `AC-01`)
> **US-01:** Với vai trò **Admin**, tôi muốn tạo tài khoản và gán đúng vai trò/phạm vi lớp cho HLV, Lễ tân và Kế toán, để mỗi nhân sự chỉ truy cập đúng dữ liệu được phép.

```gherkin
Scenario: AC-01.1 — HLV bị chặn khi truy cập danh sách học viên lớp không được phân công (BR-07)
  Given HLV "Nguyen Van A" chỉ được phân công dạy lớp "Thieu Nhi T2-T4"
  When HLV "Nguyen Van A" gọi API xem danh sách học viên của lớp "Nguoi Lon T3-T5"
  Then hệ thống trả mã lỗi 403 Forbidden với mã "SCOPE_FORBIDDEN"
  And không trả về dữ liệu học viên nào của lớp "Nguoi Lon T3-T5"

Scenario: AC-01.2 — Kế toán không thể chỉnh sửa hồ sơ cá nhân võ sinh (BR-08)
  Given người dùng đăng nhập với vai trò "Kế toán"
  When người dùng gửi yêu cầu cập nhật số điện thoại của võ sinh "VS-001"
  Then hệ thống trả mã lỗi 403 Forbidden với mã "INSUFFICIENT_PERMISSION"
  And hồ sơ võ sinh "VS-001" giữ nguyên dữ liệu cũ
```

---

### UC-02 — Đăng ký học & Duyệt hồ sơ võ sinh (`FR-05`, `FR-06`, `FR-07`, `FR-08`)
- **Tác nhân chính:** Phụ huynh / Học viên (`>= 16` tuổi), Lễ tân, Admin.
- **Trigger:** Phụ huynh/HV điền form đăng ký trực tuyến hoặc Lễ tân tạo hồ sơ trực tiếp tại quầy.
- **Tiền điều kiện:** Chi nhánh và lớp/gói học đang ở trạng thái mở tuyển sinh.
- **Hậu điều kiện thành công:** Hồ sơ võ sinh được tạo/kích hoạt (`active` hoặc `trial`), gắn `Family Account` (nếu dưới ngưỡng tuổi cấu hình), có `consent_guardian_at`, ghi `Audit Log` và gửi email xác nhận.
- **Luồng chính:**
  1. Phụ huynh điền thông tin võ sinh (họ tên, ngày sinh, giới tính, SĐT liên hệ, ghi chú sức khỏe tùy chọn), chọn chi nhánh, lớp mong muốn và hình thức (`chính thức` hoặc `tập thử`).
  2. Hệ thống tính tuổi theo ngày sinh và so sánh với ngưỡng `min_independent_student_age` (mặc định `16` — `BR-04`).
  3. Nếu võ sinh `< 16` tuổi, hệ thống yêu cầu thông tin phụ huynh (`Family Account`) và xác nhận đồng ý (`consent`) của phụ huynh.
  4. Hệ thống lưu hồ sơ ở trạng thái `pending` và gửi email xác nhận đã tiếp nhận.
  5. Lễ tân xem hàng chờ, kiểm tra thông tin, chọn duyệt và xếp lớp.
  6. Hệ thống kích hoạt võ sinh (`active` hoặc `trial`), tạo `enrollment`, ghi `Audit Log` và gửi thông báo xác nhận.
- **Luồng thay thế:**
  - `A1` *(Tại bước 2 — Võ sinh `>= 16` tuổi)*: Cho phép cấp tài khoản học sinh độc lập (không bắt buộc `Family Account`).
  - `A2` *(Tại bước 5 — Lớp đã đầy sĩ số)*: Hệ thống đưa võ sinh vào `waiting_list` (`BR-09`) và thông báo trạng thái chờ xếp lớp.
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 5 — Duyệt võ sinh `< 16` tuổi nhưng thiếu `consent`)*: Hệ thống chặn kích hoạt, trả `422 Unprocessable Entity` (`CONSENT_REQUIRED`).
  - `E2` *(Tại bước 1 — Trùng hồ sơ nghi ngờ: cùng họ tên + ngày sinh + SĐT)*: Hệ thống cảnh báo trùng lặp để Lễ tân kiểm tra trước khi tạo mới.
- **Quy tắc liên quan:** `BR-04`, `BR-05`, `BR-06`, `BR-09`.

#### User Story & Acceptance Criteria (`US-02`, `AC-02`)
> **US-02:** Với vai trò **Lễ tân**, tôi muốn duyệt đăng ký võ sinh mới có kiểm tra điều kiện tuổi và xác nhận phụ huynh, để đảm bảo hồ sơ hợp lệ theo quy định bảo vệ trẻ em.

```gherkin
Scenario: AC-02.1 — Chặn kích hoạt võ sinh dưới 16 tuổi khi thiếu consent phụ huynh (BR-04)
  Given cấu hình "min_independent_student_age" là 16
  And hồ sơ võ sinh "Le Minh B" (10 tuổi) ở trạng thái "pending" chưa có "consent_guardian_at"
  When Lễ tân gửi yêu cầu kích hoạt võ sinh "Le Minh B" sang trạng thái "active"
  Then hệ thống trả mã lỗi 422 với mã "CONSENT_REQUIRED"
  And trạng thái võ sinh "Le Minh B" vẫn là "pending"

Scenario: AC-02.2 — Võ sinh đúng 16 tuổi được phép tạo tài khoản độc lập (BR-04)
  Given cấu hình "min_independent_student_age" là 16
  When Lễ tân tạo và kích hoạt hồ sơ cho võ sinh "Tran Quoc C" đúng 16 tuổi có chọn cấp tài khoản riêng
  Then hệ thống tạo tài khoản vai trò "Student" liên kết với võ sinh "Tran Quoc C"
  And ghi nhận bản ghi tương ứng vào "audit_logs"
```

---

### UC-03 — Quản lý lớp học, Ca học & Ghi danh (`FR-10`, `FR-11`, `FR-12`)
- **Tác nhân chính:** Admin, Lễ tân.
- **Trigger:** CLB mở lớp mới, điều chỉnh lịch/HLV hoặc ghi danh võ sinh vào lớp.
- **Tiền điều kiện:** Chi nhánh và danh sách HLV đã tồn tại.
- **Hậu điều kiện thành công:** Lớp học và các ca học (`Session`) được tạo/cập nhật; sĩ số không vượt `max_capacity`; HLV liên quan nhận thông báo nếu đổi lịch.
- **Luồng chính:**
  1. Admin/Lễ tân tạo lớp học mới thuộc một `branch_id` (tên lớp, phòng tập, độ tuổi/cấp đai mục tiêu, sức chứa tối đa `max_capacity`, lịch lặp trong tuần, HLV chính).
  2. Hệ thống kiểm tra hợp lệ (`max_capacity > 0`, khung giờ không rỗng) và lưu lớp học.
  3. Hệ thống sinh các buổi học (`Session`) theo lịch lặp tuần đã cấu hình.
  4. Lễ tân thực hiện ghi danh võ sinh vào lớp.
  5. Hệ thống kiểm tra sĩ số hiện tại `< max_capacity` và võ sinh chưa đang học lớp đó (`BR-09`), tạo bản ghi `enrollment (active)`.
- **Luồng thay thế:**
  - `A1` *(Tại bước 5 — Lớp đã đủ sĩ số)*: Hệ thống tạo bản ghi `waiting_list` và trả thông báo lớp đã đầy.
  - `A2` *(Tại bước 3 — Đổi HLV dạy thay hoặc hủy buổi do CLB)*: Admin cập nhật `session` → Hệ thống đánh dấu `cancelled_by_club` hoặc cập nhật `substitute_instructor_id`, gửi thông báo Email/Zalo OA cho HLV/phụ huynh liên quan.
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 5 — Võ sinh đã có `enrollment (active)` tại lớp này)*: Trả `409 Conflict` (`ALREADY_ENROLLED`).
- **Quy tắc liên quan:** `BR-09`, `BR-12`.

#### User Story & Acceptance Criteria (`US-03`, `AC-03`)
> **US-03:** Với vai trò **Admin / Lễ tân**, tôi muốn tự do tạo thêm nhiều lớp học theo từng chi nhánh và tự động đưa học viên vào danh sách chờ khi lớp đầy, để mở rộng lớp linh hoạt theo nhu cầu CLB.

```gherkin
Scenario: AC-03.1 — Ghi danh vào lớp đã đạt sức chứa tối đa tự động chuyển sang Waiting List (BR-09)
  Given lớp "Thieu Nhi Ca 1" có "max_capacity" là 20 và hiện có 20 enrollment trạng thái "active"
  When Lễ tân ghi danh võ sinh "Pham Anh D" vào lớp "Thieu Nhi Ca 1"
  Then hệ thống không tạo enrollment "active" vượt quá 20
  And hệ thống thêm võ sinh "Pham Anh D" vào "waiting_list" với thứ tự ưu tiên kế tiếp
```

---

### UC-04 — Điểm danh buổi học & Cảnh báo vắng liên tiếp (`FR-13`, `FR-14`)
- **Tác nhân chính:** Huấn luyện viên (HLV), Lễ tân, Hệ thống.
- **Trigger:** Đến giờ hoặc sau buổi học, HLV thực hiện điểm danh lớp mình phụ trách.
- **Tiền điều kiện:** Buổi học (`Session`) tồn tại và không ở trạng thái `cancelled_by_club`; HLV được phân công dạy buổi học đó.
- **Hậu điều kiện thành công:** Trạng thái điểm danh của từng võ sinh được lưu (`UTC`); nếu đạt ngưỡng vắng liên tiếp, thông báo cảnh báo được đẩy vào hàng đợi gửi phụ huynh/HV.
- **Luồng chính:**
  1. HLV mở danh sách buổi học (`Session`) thuộc lớp mình phụ trách.
  2. HLV đánh dấu trạng thái cho từng võ sinh (`present`, `absent_unexcused`, `absent_excused`, `late`), nhập ghi chú luyện tập (tùy chọn) và nhấn lưu.
  3. Hệ thống kiểm tra quyền phạm vi lớp (`BR-07`), lưu/cập nhật bản ghi điểm danh (`BR-10`).
  4. Hệ thống tính chuỗi buổi vắng liên tiếp gần nhất của từng võ sinh theo cấu hình `absence_count_mode` (mặc định chỉ đếm `absent_unexcused`, bỏ qua buổi `cancelled_by_club` — `BR-01`).
  5. Nếu chuỗi vắng `>= absence_alert_threshold` (mặc định `3`) và chưa gửi cảnh báo cho chuỗi này, hệ thống tạo job gửi thông báo qua Email/Zalo OA và lưu lịch sử thông báo (`BR-11`).
- **Luồng thay thế:**
  - `A1` *(Tại bước 4 — Võ sinh nghỉ có phép `absent_excused` trong khi cấu hình là `unexcused_only`)*: Không tính tăng chuỗi vắng không phép; không phát cảnh báo.
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 2 — Buổi học đã bị hủy `cancelled_by_club`)*: Trả `400 Bad Request` (`SESSION_CANCELLED`).
  - `E2` *(Tại bước 3 — HLV điểm danh lớp không được phân công)*: Trả `403 Forbidden` (`SCOPE_FORBIDDEN`).
- **Quy tắc liên quan:** `BR-01`, `BR-07`, `BR-10`, `BR-11`, `OQ-13`.

#### User Story & Acceptance Criteria (`US-04`, `AC-04`)
> **US-04:** Với vai trò **HLV**, tôi muốn điểm danh nhanh từng buổi học để hệ thống tự động cảnh báo phụ huynh khi võ sinh vắng không phép đủ số buổi cấu hình.

```gherkin
Scenario: AC-04.1 — Gửi cảnh báo khi võ sinh vắng không phép 3 buổi liên tiếp (BR-01)
  Given cấu hình "absence_alert_threshold" là 3 và "absence_count_mode" là "unexcused_only"
  And võ sinh "Nguyen Gia E" đã có 2 buổi liên tiếp gần nhất trạng thái "absent_unexcused"
  When HLV điểm danh võ sinh "Nguyen Gia E" là "absent_unexcused" ở buổi thứ 3
  Then hệ thống lưu bản ghi điểm danh với timestamp UTC
  And đẩy 1 sự kiện cảnh báo vắng học vào hàng đợi Email/Zalo OA cho phụ huynh của "Nguyen Gia E"
  And không tạo thêm cảnh báo trùng nếu HLV nhấn lưu lại điểm danh của cùng buổi học đó

Scenario: AC-04.2 — Không cảnh báo nếu buổi thứ 3 là vắng có phép theo cấu hình mặc định (BR-01)
  Given cấu hình "absence_alert_threshold" là 3 và "absence_count_mode" là "unexcused_only"
  And võ sinh "Nguyen Gia E" đã có 2 buổi liên tiếp gần nhất trạng thái "absent_unexcused"
  When HLV điểm danh võ sinh "Nguyen Gia E" là "absent_excused" ở buổi thứ 3
  Then hệ thống lưu bản ghi điểm danh là "absent_excused"
  And không phát cảnh báo vắng liên tiếp
```

---

### UC-05 — Sinh hóa đơn định kỳ & Xử lý công nợ quá hạn (`FR-16`, `FR-19`)
- **Tác nhân chính:** Hệ thống (Scheduler), Kế toán, Admin.
- **Trigger:** Job định kỳ chạy theo chu kỳ thu phí (đầu tháng/ngày đến hạn) hoặc chạy quét hóa đơn quá hạn hằng ngày.
- **Tiền điều kiện:** Võ sinh đang ở trạng thái `active` và có gói học định kỳ đang hiệu lực.
- **Hậu điều kiện thành công:** Hóa đơn định kỳ được sinh duy nhất 1 lần mỗi kỳ; hóa đơn quá hạn được nhắc/retry đủ 3 lần rồi chuyển `overdue`; quá `30` ngày khóa tài khoản võ sinh và ghi `Audit Log`.
- **Luồng chính:**
  1. Job sinh hóa đơn quét danh sách võ sinh `status = active` (bỏ qua `on_hold`, `archived` — `BR-13`) có gói học đến kỳ thu.
  2. Với mỗi võ sinh, hệ thống kiểm tra khóa duy nhất `(student_id, billing_period)` (`BR-02`); nếu chưa có thì tính `final_amount` (sau miễn giảm/voucher) và tạo `invoice (status = unpaid)` cùng thông báo nhắc nộp.
  3. Job quét quá hạn hằng ngày kiểm tra hóa đơn chưa thanh toán đủ:
     - Thực hiện nhắc/thử lại tối đa `3` lần (`payment_attempts` / notification log — `OQ-10`).
     - Sau lần thứ `3` vẫn chưa thu được, chuyển trạng thái hóa đơn sang `overdue` và thông báo công nợ.
  4. Nếu hóa đơn ở trạng thái quá hạn vượt `overdue_lock_days` (`30` ngày — `BR-03`), hệ thống chuyển `student.status = locked`, ghi `Audit Log` và gửi thông báo cho phụ huynh/Kế toán.
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 2 — Job chạy lại lần 2 cho cùng kỳ thu)*: Bỏ qua các bản ghi đã tồn tại `(student_id, billing_period)` (idempotent — không tạo trùng hóa đơn).
- **Quy tắc liên quan:** `BR-02`, `BR-03`, `BR-06`, `BR-13`, `BR-14`, `OQ-09`, `OQ-10`.

#### User Story & Acceptance Criteria (`US-05`, `AC-05`)
> **US-05:** Với vai trò **Kế toán**, tôi muốn hệ thống tự động sinh hóa đơn định kỳ không bị trùng lặp và khóa tài khoản quá hạn 30 ngày, để kiểm soát công nợ chính xác.

```gherkin
Scenario: AC-05.1 — Job sinh hóa đơn định kỳ là idempotent và bỏ qua võ sinh bảo lưu (BR-02, BR-13)
  Given võ sinh "VS-010" ở trạng thái "active" và võ sinh "VS-011" ở trạng thái "on_hold"
  When job sinh hóa đơn kỳ "2026-12" chạy 2 lần liên tiếp
  Then hệ thống chỉ tạo đúng 1 hóa đơn định kỳ cho "VS-010" trong kỳ "2026-12"
  And không tạo hóa đơn định kỳ cho "VS-011"

Scenario: AC-05.2 — Khóa tài khoản khi hóa đơn quá hạn đủ 30 ngày (BR-03)
  Given võ sinh "VS-012" đang ở trạng thái "active" có hóa đơn trạng thái "overdue" quá hạn 30 ngày
  When job kiểm tra quá hạn hằng ngày chạy
  Then trạng thái võ sinh "VS-012" chuyển sang "locked"
  And hệ thống ghi 1 bản ghi vào "audit_logs" với lý do quá hạn học phí
```

---

### UC-06 — Thanh toán học phí Offline & Online (`FR-17`, `FR-18`)
- **Tác nhân chính:** Phụ huynh / HV (`>= 16` tuổi), Lễ tân, Kế toán, Cổng thanh toán (`VNPay-QR` / `MoMo`).
- **Trigger:** Phụ huynh/HV chọn thanh toán online hóa đơn hoặc Lễ tân/Kế toán ghi nhận thanh toán tiền mặt/chuyển khoản tại quầy.
- **Tiền điều kiện:** Hóa đơn tồn tại ở trạng thái `unpaid`, `partial` hoặc `overdue` và `remaining_amount > 0`.
- **Hậu điều kiện thành công:** Bản ghi `payment` & `payment_attempt` được lưu, cập nhật trạng thái hóa đơn (`paid` / `partial`), ghi `Audit Log`, sinh phiếu thu `PDF` và gửi email xác nhận.
- **Luồng chính (Thanh toán Online):**
  1. Phụ huynh chọn 1 hoặc nhiều hóa đơn trong `Family Account` và chọn thanh toán online.
  2. Hệ thống tạo giao dịch chờ (`payment_attempt: pending`) và trả về link/mã QR từ cổng thanh toán (`VNPay-QR`/`MoMo`).
  3. Phụ huynh hoàn tất thanh toán trên ứng dụng ngân hàng/ví.
  4. Cổng thanh toán gọi Webhook/IPN tới Backend kèm chữ ký số (`signature/MAC`).
  5. Hệ thống xác minh chữ ký số, kiểm tra `provider_tx_id` chưa xử lý (idempotent) và số tiền khớp (`BR-14`, `BR-15`).
  6. Trong một database transaction: lưu `payment`, cập nhật `payment_attempt = succeeded`, cập nhật `invoice.status = paid`, ghi `Audit Log`, đẩy job sinh phiếu thu `PDF` và gửi Email/Zalo xác nhận.
- **Luồng thay thế:**
  - `A1` *(Thanh toán Offline tại quầy)*: Lễ tân/Kế toán nhập số tiền thu (`<= remaining_amount`), phương thức (`cash` / `bank_transfer`), mã tham chiếu → Hệ thống cập nhật `paid`/`partial`, ghi `Audit Log` và xuất phiếu thu `PDF`.
- **Luồng ngoại lệ:**
  - `E1` *(Tại bước 5 — Sai chữ ký webhook)*: Trả `401`/`400`, ghi log cảnh báo bảo mật, không cập nhật hóa đơn (`BR-15`).
  - `E2` *(Tại bước 5 — Webhook gửi lặp cùng `provider_tx_id`)*: Trả `200 OK` (idempotent), không tạo bản ghi `payment` thứ hai.
  - `E3` *(Tại `A1` — Nhập số tiền vượt `remaining_amount`)*: Trả `422 Unprocessable Entity` (`OVERPAYMENT_NOT_ALLOWED` — `BR-14`).
- **Quy tắc liên quan:** `BR-06`, `BR-14`, `BR-15`, `OQ-07b`, `OQ-09`.

#### User Story & Acceptance Criteria (`US-06`, `AC-06`)
> **US-06:** Với vai trò **Phụ huynh**, tôi muốn thanh toán học phí trực tuyến và nhận biên nhận điện tử tự động, để không phải đến quầy đóng tiền mặt.

```gherkin
Scenario: AC-06.1 — Từ chối webhook thanh toán có chữ ký không hợp lệ (BR-15)
  Given hóa đơn "INV-2026-001" có trạng thái "unpaid" số tiền 500000 VND
  When một webhook giả mạo gửi trạng thái thành công với chữ ký số không hợp lệ
  Then hệ thống trả mã lỗi 401
  And hóa đơn "INV-2026-001" giữ nguyên trạng thái "unpaid"
  And không tạo bản ghi "payment" mới

Scenario: AC-06.2 — Webhook thanh toán hợp lệ gửi lặp 2 lần chỉ ghi nhận 1 giao dịch (BR-15)
  Given hóa đơn "INV-2026-001" có trạng thái "unpaid" số tiền 500000 VND
  When cổng thanh toán gửi webhook hợp lệ với "provider_tx_id" là "TXN-999" 2 lần liên tiếp
  Then hệ thống chỉ tạo đúng 1 bản ghi "payment" số tiền 500000 VND
  And hóa đơn "INV-2026-001" có trạng thái "paid"
```
