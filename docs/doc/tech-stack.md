# Công nghệ sử dụng — Hệ thống Quản lý CLB Taekwondo

> **Tài liệu nguồn:** [Đề xuất công nghệ tổng thể.md](https://docs.google.com/document/d/1OwdlHIJ4AwlNGvP6WoPEbkI_ZPHl8G3a/edit?usp=drivesdk&ouid=112753600721752915828&rtpof=true&sd=true)  
> **Trạng thái:** Đề xuất công nghệ tổng thể (dùng làm cơ sở chốt kiến trúc cho giai đoạn MVP và mở rộng).

---

## 1. Tổng quan & Định hướng kiến trúc

Đối với hệ thống quản lý câu lạc bộ Taekwondo quy mô nhỏ–vừa, định hướng ưu tiên xây dựng **Web Application** dạng Responsive/PWA trước, sau đó mở rộng sang ứng dụng di động (Android/iOS).

- **Kiến trúc đề xuất:** **Modular Monolith** (tất cả các module nghiệp vụ đóng gói trong một backend duy nhất).
  - **Lý do:** Ít thành phần vận hành (*moving parts*), dễ phát triển, dễ triển khai, tiết kiệm chi phí hạ tầng ban đầu so với microservices, đồng thời vẫn phân tách ranh giới module rõ ràng (học viên, lớp học, điểm danh, thu học phí, đai/thi đai…) để có thể tách thành microservice khi quy mô tăng lớn.
- **Chiến lược phiên bản (LTS):** Ưu tiên các phiên bản ổn định lâu dài như `Node.js 22 LTS`, `NestJS 10.x`, `Next.js 15.x`, `Prisma 6.x`.

---

## 2. Bảng tổng hợp Tech Stack đề xuất

| Lớp công nghệ | Công nghệ đề xuất | Vai trò chính |
| :--- | :--- | :--- |
| **Frontend (Web)** | Next.js (`15.x`) + React + TypeScript | Web app Responsive/PWA, SSR/SSG, tối ưu SEO & hiệu năng |
| **UI Framework** | Tailwind CSS + shadcn/ui (Radix UI) | Xây dựng giao diện nhanh, đồng bộ cho admin/dashboard |
| **State Management** | React Query / Zustand / React Context | Quản lý dữ liệu server-state và trạng thái giao diện |
| **Mobile (Giai đoạn 2)** | React Native + Expo | Ứng dụng Android/iOS cho phụ huynh và huấn luyện viên |
| **Backend** | NestJS (`10.x`) + TypeScript | Xử lý nghiệp vụ theo kiến trúc module, Dependency Injection |
| **API** | RESTful API + WebSocket (`Socket.IO`) | Giao tiếp FE–BE chuẩn hóa và trao đổi thời gian thực |
| **Cơ sở dữ liệu** | PostgreSQL | Lưu trữ dữ liệu quan hệ, đảm bảo ACID và truy vấn báo cáo phức tạp |
| **ORM** | Prisma (`6.x`) | Truy vấn type-safe với TypeScript, quản lý schema & migration |
| **Xác thực & Phân quyền** | JWT (Access + Refresh Token) + Passport.js + RBAC | Xác thực phiên và kiểm soát quyền theo vai trò |
| **Thời gian thực** | Socket.IO (WebSockets) + Redis Queue | Chat lớp/CLB, thông báo đẩy thời gian thực |
| **Cache / Session** | Redis | Lưu cache, phiên đăng nhập, hàng đợi/pub-sub |
| **Thanh toán** | VNPay, MoMo, QR Code ngân hàng | Thanh toán học phí online & hỗ trợ ghi nhận offline |
| **Thông báo** | Zalo OA (ZNS) + Email (SMTP) | Nhắc lịch học, nhắc học phí, kết quả thi đai |
| **Lưu trữ tệp & Media** | Amazon S3 (hoặc Google Cloud Storage) + Cloudinary | Lưu hồ sơ, tài liệu PDF, video bài giảng và tối ưu ảnh |
| **Triển khai (Deploy)** | Docker / Docker Compose + VPS/Cloud + Nginx | Đóng gói đồng nhất, reverse-proxy, HTTPS (Let's Encrypt) |
| **CI/CD** | GitHub Actions / GitLab CI | Tự động kiểm thử, build image và triển khai |
| **Kiểm thử (Testing)** | Jest / Vitest, React Testing Library, Playwright / Cypress, Postman, OWASP ZAP | Unit/Integration test, API test, E2E test và quét bảo mật |

---

## 3. Chi tiết công nghệ theo từng lớp

### 3.1. Frontend (Giao diện người dùng)
- **Next.js + React + TypeScript:** Hỗ trợ **SSR** (Server-Side Rendering), **SSG** (Static Site Generation), React Server Components, Streaming HTML và tối ưu hình ảnh/font. TypeScript giúp phát hiện lỗi sớm ngay lúc biên dịch.
- **Tailwind CSS + shadcn/ui (Radix UI):** Thiết kế giao diện responsive nhanh chóng trên máy tính, máy tính bảng và điện thoại; phù hợp cho cả trang quản trị (dashboard) và cổng phụ huynh.
- **State Management:** Dùng **React Query** (quản lý dữ liệu API, cache) kết hợp **Zustand** hoặc **React Context** cho trạng thái cục bộ (danh sách lớp, điểm danh…).

### 3.2. Backend (Xử lý nghiệp vụ)
- **NestJS + TypeScript:** Kiến trúc module rõ ràng, tích hợp sẵn Dependency Injection, Pipes, Guards, Interceptors và hỗ trợ sẵn WebSocket Gateway, sẵn sàng tách microservice trong tương lai nếu cần.
- **RESTful API & Phân quyền (`RBAC`):**
  - Xác thực bằng **JWT** (Access Token + Refresh Token) thông qua **Passport.js** (`@nestjs/passport`).
  - Phân quyền theo vai trò (`Admin`, `Huấn luyện viên`, `Nhân viên/Kế toán`, `Học viên`, `Phụ huynh`), đảm bảo kiểm soát phạm vi dữ liệu (ví dụ: HLV chỉ quản lý lớp phụ trách, phụ huynh chỉ xem hồ sơ con).
- **Cấu trúc module nghiệp vụ đề xuất:**
  - `StudentModule`, `ClassModule`, `EnrollmentModule`, `AttendanceModule`, `TuitionModule`, `PaymentModule`, `BeltModule`, `ExamModule`, `MessageModule`, `ReportModule`, …
  - Mỗi module tổ chức theo lớp: **Controller** (API) → **Service** (logic nghiệp vụ) → **Repository** (Prisma).

### 3.3. Cơ sở dữ liệu & ORM
- **PostgreSQL:** Hệ quản trị CSDL quan hệ mã nguồn mở, tuân thủ **ACID**, ổn định cao, xử lý tốt các truy vấn phân tích/báo cáo nhiều bảng, hỗ trợ JSON và full-text search.
- **Prisma ORM (`6.x`):** Sinh client TypeScript **type-safe**, quản lý schema tập trung và hỗ trợ migration thuận tiện.
- **Các thực thể dữ liệu chính cấp cao:**
  - `Users`, `Students`, `Parents`, `Instructors`
  - `Classes`, `Enrollments`, `Attendance`
  - `Tuition`, `Payments`
  - `BeltRanks`, `BeltExams`, `ExamResults`

### 3.4. Giao tiếp thời gian thực & Thông báo
- **WebSocket (`Socket.IO`):** Tích hợp trực tiếp qua **NestJS WebSocket Gateway** phục vụ chat nhóm, thông báo tức thời (nhắc lịch học, công nợ, kết quả thi đai, nghỉ học) và tự động fallback qua HTTP long-polling khi cần.
- **Server-Sent Events (`SSE`):** Có thể dùng cho luồng thông báo một chiều (server → client) như cập nhật tin tức, lịch tập.
- **Zalo Official Account (`Zalo OA` / `ZNS`) & Email:** Gửi thông báo nhắc học phí, lịch tập, kết quả thi đến phụ huynh/học viên tại Việt Nam (tiết kiệm chi phí hơn so với SMS truyền thống).

### 3.5. Thanh toán
- **Cổng thanh toán nội địa:** Tích hợp **VNPay-QR**, **MoMo**, thẻ ngân hàng và hỗ trợ ghi nhận thủ công đối với **tiền mặt / chuyển khoản ngân hàng**.
- **An toàn giao dịch & Đối soát:**
  - Bắt buộc xác minh **chữ ký bảo mật (signature / MAC)** từ callback/webhook của cổng thanh toán trước khi cập nhật trạng thái thành công (không tin cậy kết quả redirect từ trình duyệt).
  - Thiết lập cơ chế đối soát (**reconciliation**), lưu log giao dịch đầy đủ để tránh ghi nhận trùng/sai và xuất hóa đơn điện tử (PDF).

### 3.6. Lưu trữ tệp (`Files & Media`)
- **Amazon S3 / Google Cloud Storage:** Lưu trữ ảnh hồ sơ, tài liệu PDF, video bài giảng với độ bền dữ liệu cao; có thể kết hợp **CloudFront** có xác thực cho nội dung riêng tư.
- **Cloudinary:** Tùy chọn tối ưu, nén, resize và gắn watermark tự động cho hình ảnh (logo, ảnh võ sinh).

### 3.7. Bảo mật
- **Mã hóa mật khẩu:** Dùng `Argon2id` hoặc `bcrypt`.
- **Bảo mật truyền tải:** Bắt buộc `HTTPS/TLS` (chứng chỉ tự động gia hạn qua Let's Encrypt).
- **Bảo vệ API:** Rate-limiting chống brute-force, kiểm tra đầu vào bằng DTO validation (tránh SQL Injection / XSS).
- **Dữ liệu & Truy vết:** Sao lưu PostgreSQL định kỳ (snapshot tự động) và ghi nhận **Audit Log** cho các thao tác nhạy cảm (sửa học phí, xóa/chỉnh sửa dữ liệu, thay đổi quyền).

### 3.8. Kiểm thử (`Testing`)
- **Unit & Integration Test:** `Jest` (Backend NestJS); `Jest` hoặc `Vitest` + `React Testing Library` (Frontend Next.js).
- **API Test:** `Postman` / `Insomnia` với collection chạy regression.
- **E2E Test:** `Playwright` hoặc `Cypress` cho các luồng trọng yếu (đăng nhập, đăng ký học viên, điểm danh, thanh toán).
- **Bảo mật:** Quét lỗ hổng định kỳ với `OWASP ZAP` trước khi phát hành production.

### 3.9. Triển khai & Vận hành (`DevOps`)
- **Container hóa:** Đóng gói toàn bộ thành phần (`Next.js`, `NestJS`, `PostgreSQL`, `Redis`) bằng **Docker** và **Docker Compose** (có thể nâng cấp lên Kubernetes khi mở rộng lớn).
- **Hosting & Proxy:** Khởi đầu trên **VPS** (Viettel IDC, FPT, DigitalOcean, Vultr) với **Nginx** làm reverse-proxy, xử lý SSL và load balancing cơ bản.
- **CI/CD & Giám sát:** Tự động hóa build/test/deploy qua **GitHub Actions** hoặc **GitLab CI**; giám sát tài nguyên và log qua **Prometheus/Grafana**, **Grafana Cloud** hoặc **CloudWatch**.

---

## 4. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart TB
    subgraph Frontend
      A1["Next.js (Web/Admin)"]
      A2["React Native (Mobile)"]
    end
    subgraph Backend
      B1["NestJS REST API"]
      B2["WebSocket Gateway"]
    end
    A1 -->|HTTP/REST| B1
    A2 -->|HTTP/REST| B1
    A1 -->|"WS (Socket.IO)"| B2
    A2 -->|"WS (Socket.IO)"| B2
    B1 --> C["PostgreSQL (Prisma ORM)"]
    B1 --> D["Redis Cache/Session"]
    B1 --> E["Cloudinary/S3 Storage"]
    B1 --> F["Payment Gateways (VNPay/MoMo)"]
    B1 --> G["Zalo OA API"]
    B1 --> H["Messaging (Socket.IO Broker/Queue)"]
    classDef storage fill:#E3F2FD,stroke:#2196F3,color:#000;
    class C,E storage;
```

**Luồng hoạt động chính:**
- Frontend (`Next.js` web hoặc `React Native` mobile) giao tiếp nghiệp vụ với Backend (`NestJS`) qua **REST API** và trao đổi trực tuyến qua **Socket.IO**.
- Backend sử dụng **Prisma ORM** kết nối **PostgreSQL** làm nguồn dữ liệu chính; dùng **Redis** cho cache, phiên đăng nhập và hàng đợi; dùng **S3/Cloudinary** lưu tệp đa phương tiện; tích hợp **VNPay/MoMo** và **Zalo OA** cho thanh toán & thông báo.

---

## 5. So sánh & Lý do lựa chọn chính

| Hạng mục | Lựa chọn | Phương án thay thế đã cân nhắc | Lý do chọn |
| :--- | :--- | :--- | :--- |
| **Frontend** | Next.js (React) | React CRA, Angular, Vue/Nuxt | Hỗ trợ SSR/SSG tích hợp, hiệu năng & SEO tốt, cộng đồng React/Next tại Việt Nam lớn |
| **Backend** | NestJS (Node + TS) | Python/Django, PHP/Laravel | Thống nhất ngôn ngữ TypeScript toàn stack với Frontend, kiến trúc module sạch |
| **CSDL** | PostgreSQL | MySQL/MariaDB, MongoDB | Dữ liệu mang tính quan hệ chặt chẽ; PostgreSQL mạnh hơn cho truy vấn báo cáo phức tạp & ACID |
| **Realtime** | Socket.IO (WebSocket) | Polling, Pusher/Ably | Độ trễ thấp, giao tiếp hai chiều, tiết kiệm băng thông và không phụ thuộc phí bên thứ ba |
| **Thanh toán & Thông báo** | VNPay/MoMo + Zalo OA | SMS truyền thống | Phù hợp thói quen người dùng tại Việt Nam, hỗ trợ QR Code và tối ưu chi phí thông báo |

---

## 6. Lộ trình triển khai công nghệ theo giai đoạn

### Giai đoạn 1 — MVP (3–4 tháng)
- Xây dựng Web Responsive/PWA bằng Next.js + NestJS + PostgreSQL + Prisma.
- Hoàn thiện các nghiệp vụ lõi: hồ sơ học viên, lớp học, đăng ký, điểm danh, học phí & công nợ, thi lên đai, báo cáo cơ bản.
- Tích hợp thanh toán mức tối giản (ví dụ: VNPay-QR / MoMo) và thử nghiệm thông báo qua Email/Zalo OA, chat đơn giản qua Socket.IO.

### Giai đoạn 2 — Mở rộng (4–6 tháng)
- Phát triển ứng dụng di động (**React Native + Expo**) cho phụ huynh và huấn luyện viên kèm push notification.
- Hoàn thiện tính năng thời gian thực (chat đầy đủ, điểm danh mã QR).
- Mở rộng cổng thanh toán (MoMo/VNPay, OTP SMS, Zalo OA), báo cáo thống kê nâng cao, tối ưu hiệu năng/bảo mật và mở rộng hạ tầng cloud khi cần.

---

## 7. Rủi ro kỹ thuật & Biện pháp kiểm soát

- **Quản lý nhiều phiên bản công nghệ:** Cố định phiên bản LTS (`Node.js 22 LTS`, `NestJS 10.x`, `Next.js 15.x`, `Prisma 6.x`) và đồng bộ môi trường bằng Docker.
- **Bảo mật dữ liệu cá nhân & hồ sơ trẻ em:** Áp dụng HTTPS, mã hóa mật khẩu, RBAC chặt chẽ, Audit Log và phân quyền truy cập tệp lưu trữ trên S3/Cloudinary.
- **Phụ thuộc bên thứ ba (VNPay, MoMo, Zalo OA) & phí giao dịch:** Thiết kế lớp tích hợp dạng adapter tách biệt, xác minh chữ ký webhook chặt chẽ và có cơ chế đối soát giao dịch.
