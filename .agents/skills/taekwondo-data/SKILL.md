---
name: taekwondo-data
description: Vai trò Data cho dự án quản lý CLB Taekwondo. Dùng khi thiết kế lược đồ CSDL và migration, chuẩn hóa dữ liệu danh mục (cấp đai, gói học), import/chuyển đổi dữ liệu từ Excel/hệ thống cũ, chất lượng dữ liệu, báo cáo & Dashboard (doanh thu, công nợ, tỷ lệ đậu đai, duy trì học viên), xuất Excel/PDF, ẩn danh dữ liệu trẻ em, lưu trữ/xóa dữ liệu và sao lưu/khôi phục ở mức dữ liệu.
---

# Skill 6 — Data

## 1. Mục tiêu
Bảo đảm dữ liệu **đúng, nhất quán, truy vết được, an toàn** và **dùng được cho báo cáo**. Skill này phối hợp với Backend (lược đồ, migration), DevOps (sao lưu), BA (định nghĩa chỉ số) và Frontend (Dashboard/xuất file). Tech stack/CSDL **chưa chốt** (Cần xác nhận); mục "Đề xuất" là **Giả định** cần Lead duyệt.

## 2. Nguyên tắc cốt lõi
1. **Một nguồn sự thật:** mỗi dữ kiện (cấp đai hiện tại, công nợ, sĩ số) có một nơi ghi gốc; số liệu báo cáo **suy ra** từ đó, không nhập tay lại.
2. **Lịch sử là append-only:** `belt_history`, `class_transfer_history`, `payment_attempt`, `audit_log` chỉ thêm, không sửa/xóa (BR-05, BR-06).
3. **Không xóa cứng** hồ sơ học viên — dùng `status = archived` (BR-05).
4. **Tiền dùng kiểu số thập phân/số nguyên nhỏ nhất (VND), không dùng float**; luôn lưu tiền tệ và thời điểm tính.
5. **Thời gian lưu UTC**, hiển thị theo múi giờ Việt Nam; ngày học/kỳ thu dùng kiểu `date` rõ ràng, không suy từ timestamp.
6. **Dữ liệu trẻ em là nhạy cảm** — tối thiểu hóa thu thập, che/ẩn danh ngoài production (BR-04).
7. **Mọi thay đổi lược đồ qua migration** có `up` + `down`, review như code.

## 3. Thiết kế lược đồ & migration
- Mọi bảng: `id`, `created_at`, `updated_at`; bảng nghiệp vụ có `branch_id` (sẵn sàng đa chi nhánh Pha 3).
- Khóa ngoại + ràng buộc `NOT NULL`/`UNIQUE`/`CHECK` ở **tầng CSDL**, không chỉ ở ứng dụng. Ví dụ:
  - `UNIQUE (class_id, student_id)` đang hoạt động trong `enrollment`.
  - `UNIQUE (session_id, student_id)` trong `attendance`.
  - `UNIQUE (student_id, billing_period)` trong `invoice` định kỳ → nền tảng cho job thu phí **idempotent**.
  - `CHECK (amount >= 0)`.
- Enum trạng thái: `student.status` (`active`, `on_hold`, `locked`, `archived`); `invoice.status`; `payment.status` — danh sách chuẩn do Backend/BA chốt, không tự thêm tùy tiện.
- Danh mục (cấp đai, gói học, chính sách giảm) là **bảng cấu hình**, không hard-code; cấp đai theo chuẩn WT/ITF hay khung riêng CLB: `[TBC]`.
- Migration an toàn: thêm cột → backfill → chuyển code → mới xóa cột cũ (**tương thích ngược**, có thể rollback).
- Index theo truy vấn thật: `student_id`, `class_id`, `session_date`, `status`, `due_date`; kiểm tra bằng `EXPLAIN` trước khi thêm.
- Seed dữ liệu: danh mục thật (cấp đai, gói học) + dữ liệu **giả** cho dev/staging.

## 4. Chất lượng dữ liệu
| Nhóm | Quy tắc kiểm tra (ví dụ) |
| :-- | :-- |
| Toàn vẹn | Không có `invoice` mồ côi; mọi `student < 16 tuổi` active phải có `consent_guardian_at` (BR-04) |
| Nhất quán | Tổng `payment` ≤ `invoice.amount`; công nợ = hóa đơn − thanh toán |
| Trùng lặp | Phát hiện hồ sơ học viên/phụ huynh trùng (tên + ngày sinh + SĐT) — **gợi ý gộp, người duyệt xác nhận** |
| Hợp lệ | SĐT/email đúng định dạng; ngày sinh hợp lý; cấp đai nằm trong danh mục |
| Đầy đủ | Học viên active có ít nhất một liên hệ phụ huynh/giám hộ |
| Lịch sử | `belt_history` liên tục, không lùi cấp trừ khi có ghi chú được duyệt |

- Chạy các kiểm tra trên thành **job/báo cáo định kỳ** (vd hằng đêm), kết quả vào danh sách cần xử lý; **không tự sửa dữ liệu** nghiệp vụ nếu chưa có quy tắc đã duyệt.
- Mỗi vi phạm có mã (`DQ-##`), mức độ, người chịu trách nhiệm.

## 5. Import / chuyển đổi dữ liệu (Excel, hệ thống cũ)
Hiện chưa biết CLB có dữ liệu cũ hay ERP/kế toán cần đồng bộ (`[TBC]` — README mục 5). Nếu có:

```mermaid
flowchart LR
    S[File nguồn] --> A[Staging - nhập nguyên bản]
    A --> V[Validate + làm sạch]
    V --> R{Báo cáo lỗi}
    R -- có lỗi --> F[Sửa nguồn/duyệt ngoại lệ]
    F --> V
    R -- sạch --> L[Nạp vào bảng chính - transaction]
    L --> C[Đối soát số lượng/tổng tiền]
```
- Luôn nạp vào bảng **staging** trước; validate; chạy thử (dry-run) trên staging.
- Import **idempotent** (khóa tự nhiên hoặc `source_id`) để chạy lại không nhân đôi.
- Đối soát sau nạp: số học viên, số hóa đơn, tổng công nợ khớp nguồn; lưu biên bản.
- Giữ `source_system` + `source_id` để truy vết.
- Dữ liệu học viên < 16 tuổi chỉ nạp khi xác nhận được **consent**; thiếu consent → đánh dấu chờ xử lý, không kích hoạt.

## 6. Báo cáo & Dashboard
### 6.1 Danh mục báo cáo (theo README; **thứ tự ưu tiên và định dạng xuất `[TBC]`**)
| Nhóm | Chỉ số gợi ý | Nguồn chính |
| :-- | :-- | :-- |
| Tài chính | Doanh thu theo tháng/quý/lớp/HLV, công nợ, tỷ lệ thanh toán thành công | `invoice`, `payment`, `payment_attempt` |
| Vận hành | Sĩ số, tỷ lệ chuyên cần, học viên vắng ≥ 3 buổi liên tiếp | `attendance`, `session` |
| Đào tạo | Số/tỷ lệ đậu kỳ thi đai, thời gian trung bình giữa các đai | `exam_result`, `belt_history` |
| Duy trì | Học viên mới, nghỉ, bảo lưu, tỷ lệ duy trì | `student`, `enrollment` |
| Tuyển sinh | Lead → tập thử → chính thức (tỷ lệ chuyển đổi) | `lead`, `trial`, `enrollment` |

### 6.2 Định nghĩa chỉ số — bắt buộc ghi rõ
Mỗi chỉ số có: **tên, công thức, nguồn, bộ lọc, kỳ thời gian, người duyệt**. Ví dụ:
- *Tỷ lệ duy trì* = số học viên active cuối kỳ còn active từ đầu kỳ ÷ số học viên active đầu kỳ. Học viên **bảo lưu** có tính là còn duy trì không? → `[TBC]`.
- *Doanh thu* tính theo **ngày thu** hay **kỳ học phí**? → `[TBC]` (ảnh hưởng số liệu).
- Đừng tự chốt định nghĩa; nêu giả định và chờ BA/PO xác nhận.

### 6.3 Cách xây
- **Phân quyền dữ liệu báo cáo ở server:** ban quản lý xem toàn CLB; HLV chỉ lớp mình; Kế toán xem tài chính; không rò dữ liệu cá nhân qua báo cáo tổng hợp.
- Quy mô ~300 học viên: **truy vấn trực tiếp CSDL/view** là đủ; **không** dựng data warehouse từ đầu. Chỉ dùng bảng tổng hợp/materialized view khi đo được vấn đề hiệu năng (đích < 2 giây).
- Báo cáo nặng chạy nền, lưu kết quả, tải khi xong.
- Xuất `Excel` (`.xlsx`) / `PDF` — định dạng cuối cùng `[TBC]`; file xuất chứa dữ liệu nhạy cảm phải **ghi audit log** (ai xuất, lúc nào).
- Chống **CSV/Excel injection**: ô bắt đầu bằng `=`, `+`, `-`, `@` phải được thoát.
- Số liệu Dashboard phải **đối soát được** với báo cáo chi tiết (cùng một truy vấn gốc).

## 7. Bảo vệ dữ liệu cá nhân & trẻ em
- **Phân loại dữ liệu:** (1) nhạy cảm cao — giấy tờ, ảnh, sức khỏe (nếu có `[TBC]`); (2) cá nhân — họ tên, ngày sinh, SĐT, email; (3) vận hành — lớp, điểm danh, hóa đơn.
- Mã hóa dữ liệu nhạy cảm khi lưu; che dữ liệu trong log, ảnh chụp lỗi và file xuất.
- **Không dùng dữ liệu thật ngoài production.** Với staging/dev:
  - Ẩn danh/giả lập: thay tên, SĐT, email, ngày sinh (giữ phân phối hợp lý), băm khóa liên kết.
  - Script ẩn danh có kiểm thử; **không** để chạy nhầm trên production.
- Quyền truy cập trực tiếp CSDL production: tối thiểu, có nhật ký; không dùng chung tài khoản.
- Quyền của chủ thể (xem, sửa, yêu cầu xóa): quy trình xử lý yêu cầu `[TBC]` — cân bằng với BR-05 (giữ hồ sơ lịch sử).
- Dữ liệu lưu tại Việt Nam hay cloud nước ngoài: `[TBC]` (OQ hạ tầng).

## 8. Lưu trữ, xóa & sao lưu (phối hợp DevOps)
| Dữ liệu | Chính sách đề xuất (Giả định) |
| :-- | :-- |
| Hồ sơ học viên nghỉ học | Lưu trữ `archived`, không xóa (BR-05, Đã xác nhận) |
| `audit_log` | Append-only; thời hạn lưu `[TBC]` |
| Hóa đơn/thanh toán | Theo yêu cầu kế toán/thuế; thời hạn `[TBC]` |
| Hình ảnh/giấy tờ | Chỉ lưu khi có consent; xóa khi hết mục đích `[TBC]` |
| Bản sao lưu | **Tối thiểu hằng ngày**, mã hóa, lưu tách biệt (Đã xác nhận); `RTO`/`RPO` `[TBC]` |

- Sao lưu phải **diễn tập khôi phục** và kiểm tra tính toàn vẹn sau khôi phục (số bản ghi, tổng công nợ).
- Khi khôi phục, xử lý **quyền xóa đã thực hiện** sau thời điểm sao lưu (không đưa lại dữ liệu đã bị yêu cầu xóa).

## 9. Câu hỏi cần xác nhận (liên quan Data)
- Có dữ liệu cũ/Excel/ERP cần nhập hay đồng bộ? Khối lượng, định dạng, chất lượng?
- Lưu dữ liệu sức khỏe/bảo hiểm y tế bắt buộc không?
- Định nghĩa chính thức: doanh thu, tỷ lệ duy trì, tỷ lệ đậu; học viên bảo lưu tính thế nào?
- Danh mục báo cáo ưu tiên, định dạng xuất; thời hạn lưu hóa đơn/audit log; `RTO`/`RPO`.
- Đa môn võ trong tương lai? (ảnh hưởng thiết kế danh mục `discipline`).

## 10. Checklist
**Migration / PR có thay đổi dữ liệu**
- [ ] Migration có `up` + `down`, tương thích ngược, thử trên bản sao dữ liệu staging.
- [ ] Ràng buộc/index đặt ở CSDL; đã kiểm tra `EXPLAIN` cho truy vấn chính.
- [ ] Bảng lịch sử vẫn append-only; không xóa cứng hồ sơ.
- [ ] Không log/xuất dữ liệu nhạy cảm; thoát ký tự công thức khi xuất Excel.
- [ ] Tiền dùng kiểu số chính xác; thời gian UTC.

**Báo cáo mới**
- [ ] Có định nghĩa chỉ số (công thức, nguồn, kỳ) được BA/PO duyệt.
- [ ] Phân quyền dữ liệu theo vai trò/phạm vi lớp.
- [ ] Đối soát được với dữ liệu chi tiết; đạt < 2 giây hoặc chạy nền.
- [ ] Xuất file có audit log.

**Import / ẩn danh**
- [ ] Dry-run trên staging, idempotent, có biên bản đối soát.
- [ ] Ẩn danh trước khi đưa dữ liệu ra ngoài production.

## 11. Định nghĩa hoàn thành (DoD) cho tác vụ Data
Lược đồ/migration đã review và chạy được lên/xuống; kiểm tra chất lượng dữ liệu liên quan xanh; chỉ số/báo cáo có định nghĩa được duyệt và đối soát; không rò dữ liệu cá nhân; tài liệu (ERD, từ điển dữ liệu) cập nhật.

## 12. Phối hợp với các skill khác
- **Backend** (`taekwondo-backend`): sở hữu mô hình dữ liệu nghiệp vụ & API; Data bổ sung ràng buộc, chất lượng, báo cáo.
- **Business Analyst** (`taekwondo-business-analyst`): định nghĩa chỉ số, quy tắc giữ dữ liệu, OQ.
- **DevOps/QA** (`taekwondo-devops-qa-integration`): sao lưu, môi trường, dữ liệu kiểm thử.
- **Frontend** (`taekwondo-frontend`): Dashboard, bộ lọc, xuất file.
- **Full-stack Lead** (`taekwondo-fullstack-lead`): duyệt quyết định công nghệ dữ liệu (CSDL, công cụ báo cáo) qua ADR.
