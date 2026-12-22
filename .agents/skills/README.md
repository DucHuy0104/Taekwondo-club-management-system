# Bộ Skill lập trình cho dự án Quản lý CLB Taekwondo

Mỗi file là một skill (có frontmatter `name`/`description` theo định dạng SKILL.md) mô tả **vai trò, trách nhiệm, quy tắc làm việc, checklist và định nghĩa hoàn thành (DoD)**.

| # | Skill | Thư mục skill | Khi nào dùng |
| :-- | :-- | :-- | :-- |
| 1 | Full-stack Lead | `taekwondo-fullstack-lead` | Kiến trúc, chia việc, review, quyết định kỹ thuật, tích hợp FE–BE |
| 2 | Backend | `taekwondo-backend` | API, nghiệp vụ, CSDL, bảo mật, job nền |
| 3 | Frontend | `taekwondo-frontend` | Giao diện web responsive, form, lịch, phân quyền UI |
| 4 | Business Analyst | `taekwondo-business-analyst` | Yêu cầu, Use Case, Business Rules, UAT |
| 5 | DevOps / QA / Integration | `taekwondo-devops-qa-integration` | CI/CD, hạ tầng, kiểm thử, cổng thanh toán, SMS/Email/Zalo |
| 6 | Data | `taekwondo-data` | Lược đồ & migration, chất lượng dữ liệu, import, báo cáo/Dashboard, ẩn danh dữ liệu trẻ em |

Quy trình Git dùng chung: [Skill_git.md](../../Skill_git.md).

---

## Bối cảnh dự án dùng chung

Nguồn: [README.md](../../README.md) (**đang ở giai đoạn đặc tả, chưa có mã nguồn**).

**Vai trò người dùng (RBAC):** `Admin`, `Instructor` (HLV), Quản lý học vụ/Lễ tân, Kế toán, `Parents` (có `Family Account`), Học sinh (>16 tuổi có tài khoản riêng), Ban giám khảo (nếu cần).

**Phân hệ chính:** Hồ sơ võ sinh & lớp & điểm danh · Tài chính (gói học, hóa đơn, công nợ, `Recurring Billing`) · Cấp đai & thi lên đai · HLV & cơ sở vật chất · Thông báo đa kênh · Tuyển sinh trực tuyến.

**Lộ trình:** Pha 1 (lõi vận hành + 1 cổng thanh toán + Email/SMS) → Pha 2 (đai, cửa hàng, sự kiện, chat, cổng phụ huynh) → Pha 3 (mobile, thêm cổng thanh toán, Zalo, AI, đa chi nhánh, đa ngôn ngữ).

### Quy tắc nghiệp vụ đã có trong tài liệu (Đã xác nhận)

| ID | Quy tắc |
| :-- | :-- |
| BR-01 | Vắng **3 buổi liên tiếp** → cảnh báo Email/SMS cho phụ huynh |
| BR-02 | Thanh toán định kỳ thất bại → thử lại tối đa **3 lần**, sau đó chuyển công nợ + nhắc nộp |
| BR-03 | Quá hạn **30 ngày** chưa đóng → **khóa tài khoản** học viên |
| BR-04 | Dữ liệu trẻ em **< 16 tuổi** chỉ thu thập/lưu khi có đồng ý của phụ huynh; không dùng hình ảnh/giọng nói ra ngoài CLB |
| BR-05 | Hồ sơ nghỉ học được **lưu trữ**, không xóa khỏi lịch sử; chuyển lớp lưu lịch sử |
| BR-06 | Thao tác quan trọng (hồ sơ, thanh toán, phân quyền) phải có **Audit Log** |

> `BR-##` là ID tạm do bộ skill gán; hãy đồng bộ với tài liệu BA chính thức khi có.

### Yêu cầu phi chức năng đã có (Đã xác nhận)
- Phản hồi **< 2 giây**; ~**200** user đồng thời; sẵn sàng nhân đôi.
- **99%** uptime/tháng; có `maintenance mode`.
- Giao diện **tiếng Việt**, đơn giản, responsive.
- HTTPS, phân quyền chặt, `2FA` nếu cần, sao lưu tối thiểu hằng ngày.

### Còn mở (Cần xác nhận - TBC)
- **Tech stack chưa chốt** — các mục "Đề xuất" là **Giả định**, cần Lead/PO duyệt.
- `RTO`/`RPO`, nơi đặt server, đồng bộ kế toán/ERP, dữ liệu y tế, đa môn võ, danh mục báo cáo và định dạng xuất.

