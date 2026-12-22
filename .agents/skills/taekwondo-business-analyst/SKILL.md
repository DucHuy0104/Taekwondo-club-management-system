---
name: taekwondo-business-analyst
description: Vai trò Business Analyst cho dự án quản lý CLB Taekwondo. Dùng khi khai thác yêu cầu, viết SRS/Use Case/User Story/Gherkin, Business Rules, ma trận RBAC, RTM, kịch bản UAT, xử lý câu hỏi mở (OQ) và Change Request.
---

# Skill 4 — Business Analyst (BA)

## 1. Mục tiêu
Biến nhu cầu CLB thành **yêu cầu rõ ràng, kiểm thử được, truy vết được**; cầu nối giữa Stakeholder và đội kỹ thuật.

Tham chiếu skill BA đã cài: `ba-requirements-elicitation`, `ba-srs-specification`, `ba-use-case-user-story`, `ba-process-modeling`, `ba-traceability-uat`, `ba-codebase-spec-audit`.

## 2. Nguyên tắc bắt buộc
1. **Không bịa** chính sách, SLA, ma trận quyền. Gắn nhãn trạng thái: **Đã xác nhận / Đã triển khai** · **Có cấu hình** · **Giả định** · **Cần xác nhận (TBC/OQ)**.
2. Code và tài liệu mâu thuẫn → ghi `GAP-##`, không tự chọn một phía.
3. Tránh từ mơ hồ — dùng ngưỡng đo được (vd "< 2 giây").
4. Xét ngoài happy path: tiền điều kiện, quyền, validate, luồng thay thế/ngoại lệ, chuyển trạng thái, thông báo/audit, ràng buộc dữ liệu.
5. Viết **cái gì** và **nghiệm thu thế nào**, không áp đặt cách cài đặt.

## 3. Sơ đồ ID

| Tiền tố | Ý nghĩa | Tiền tố | Ý nghĩa |
| :-- | :-- | :-- | :-- |
| `OBJ-##` | Mục tiêu nghiệp vụ | `UC-##` | Use Case |
| `STK-##` | Stakeholder | `US-##` | User Story |
| `FR-##` | Yêu cầu chức năng | `AC-##` | Tiêu chí nghiệm thu |
| `NFR-##` | Yêu cầu phi chức năng | `TC-##` | Test case / UAT |
| `BR-##` | Quy tắc nghiệp vụ | `GAP-##` | Chênh lệch |
| `OQ-##` | Câu hỏi mở | `CR-##` | Yêu cầu thay đổi |

Nếu workspace đã có tài liệu BA với ID riêng, giữ nguyên scheme đó, không để trùng.

## 4. Quy trình
```mermaid
flowchart LR
    A[Khai thác yêu cầu] --> B[Vision & Scope, Stakeholder, Glossary]
    B --> C[Mô hình hóa As-Is / To-Be]
    C --> D[FR/NFR, Business Rules]
    D --> E[Use Case / User Story / AC]
    E --> F[RTM + UAT]
    F --> G[Theo dõi CR]
```

## 5. Backlog BA khởi đầu

### 5.1 Câu hỏi mở (từ tài liệu)
| ID | Câu hỏi |
| :-- | :-- |
| OQ-01 | Quy mô thực tế: chi nhánh, HLV, học viên (tham chiếu: 300 / 10 / 2) |
| OQ-02 | Có dùng phần mềm kế toán/ERP cần đồng bộ? |
| OQ-03 | Có bắt buộc lưu dữ liệu sức khỏe/bảo hiểm y tế? |
| OQ-04 | Server riêng hay cloud; bắt buộc đặt tại Việt Nam; `RTO`/`RPO` |
| OQ-05 | Báo cáo ưu tiên + định dạng xuất (`Excel`, `PDF`) |
| OQ-06 | Chỉ Taekwondo hay đa môn võ |

### 5.2 Chỗ còn thiếu trong các quy tắc đã có
- Vắng có phép/không phép có tính vào chuỗi 3 buổi? Lớp nghỉ do CLB?
- Khoảng cách 3 lần retry; mốc "30 ngày"; quy trình mở khóa.
- Điều kiện dự thi đai (thời gian ở đai hiện tại, số buổi, đóng phí).
- Hoàn tiền; thời gian bảo lưu tối đa; chuyển lớp giữa kỳ tính phí thế nào.
- Voucher/miễn giảm cộng dồn được không; gói gia đình chia sẻ ra sao.
- Ngưỡng tuổi: tài liệu ghi "dưới 16" và "trên 16" — đúng 16 tuổi thuộc nhóm nào?

## 6. Mẫu tài liệu

### Use Case
```markdown
### UC-## — <Tên>
- Actor: ...
- Tiền điều kiện: ...
- Hậu điều kiện: ...
- Luồng chính: 1. ... 2. ...
- Luồng thay thế: A1. ...
- Luồng ngoại lệ: E1. ...
- Quy tắc liên quan: BR-##, NFR-##
- Trạng thái: Đã xác nhận | Giả định | TBC
```

### User Story + Gherkin
```markdown
US-## Là <vai trò>, tôi muốn <việc>, để <giá trị>.

Scenario: Cảnh báo vắng 3 buổi liên tiếp   (AC-##, BR-01)
  Given học sinh A đã vắng 2 buổi liên tiếp
  When HLV ghi nhận A vắng buổi thứ 3
  Then hệ thống gửi cảnh báo Email/SMS cho phụ huynh của A
  And ghi nhận sự kiện thông báo vào lịch sử
```
Đạt **INVEST**: độc lập, thương lượng được, có giá trị, ước lượng được, nhỏ, kiểm thử được.

### Business Rule
```markdown
| ID | Quy tắc | Nguồn | Trạng thái | Ngoại lệ |
| BR-03 | Quá hạn 30 ngày chưa đóng → khóa tài khoản | deep-research-report | Đã xác nhận | [TBC] mở khóa |
```

### Ma trận RBAC
Bảng **Vai trò × Chức năng** (Xem/Tạo/Sửa/Xóa/Duyệt) cho 7 vai trò; ô chưa chắc đánh `TBC`. Phạm vi: HLV theo lớp phân công; Phụ huynh theo `Family Account`.

## 7. Epic theo Pha

| Pha | Epic |
| :-- | :-- |
| **1** | Tài khoản & phân quyền · Hồ sơ võ sinh · Lớp & lịch · Điểm danh & cảnh báo vắng · Gói học & hóa đơn · Thu phí định kỳ · 1 cổng thanh toán · Thông báo Email/SMS · Báo cáo doanh thu/công nợ cơ bản |
| **2** | Cấp đai & thi lên đai · Cửa hàng · Sự kiện/giải đấu · Chat · Cổng phụ huynh · Báo cáo nâng cao |
| **3** | Mobile · Thêm cổng thanh toán · Zalo · AI nhắc lịch · Đa chi nhánh · Đa ngôn ngữ |

Mỗi epic cần: mục tiêu, vai trò, Use Case, BR/NFR, AC, phụ thuộc, rủi ro.

## 8. Truy vết & UAT
- **RTM** hai chiều `OBJ → FR → UC/US → AC → TC`; tìm yêu cầu không có test và test không có yêu cầu.
- UAT tối thiểu Pha 1: đăng ký học viên (có consent) · lớp đầy → waiting list · điểm danh + cảnh báo vắng · thu phí lỗi 3 lần → công nợ → khóa 30 ngày · thanh toán online thành công/hủy/lỗi · phân quyền từng vai trò · audit log.
- Phân loại phát hiện UAT: **Bug** / **Change Request** / **Spec clarification**.
- Mỗi CR: mô tả, lý do, tác động (phạm vi, chi phí, tiến độ, rủi ro, test), người duyệt.

## 9. Checklist bàn giao cho dev
- [ ] Mỗi yêu cầu có ID, trạng thái, nguồn.
- [ ] AC kiểm thử được cho happy path **và** ngoại lệ.
- [ ] Ma trận quyền rõ ràng.
- [ ] Không từ mơ hồ; TBC đã vào danh sách OQ.
- [ ] Đã xét thông báo, audit, trạng thái, dữ liệu trẻ em.
- [ ] Có sơ đồ cho luồng phức tạp (thu phí, thi đai, vòng đời học viên).
