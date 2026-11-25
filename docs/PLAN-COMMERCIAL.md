# VLS247 Next — kế hoạch sản phẩm thương mại (áp dụng directive 2026-11-25)

Tài liệu này thay cho roadmap P0–P5 cũ ở các điểm: môi trường kiểm thử luôn mở, platform matrix, security backlog, feature coverage, backup/restore. Kiến trúc kỹ thuật (engine port + Fastify + vanilla Web + print agent) không đổi.

## 1. Đang có gì (đã kiểm chứng)

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Engine Hán–Nôm port | 737/744 lòng sớ byte-identical với code gốc | `docs/audit/L1L2-FULL.md`, commit `085df0b` |
| 7 mẫu không khả dụng | liệt kê ở §6 | 7 ID, lỗi ở cả app gốc |
| API + Web (login, hộ, tín chủ, địa chỉ, chọn mẫu, preview, PDF, job in) | chạy thật, backend thật, DB `vls2` | `npm test` 69/69, e2e 13/13 |
| Print agent Windows | dry-run + in thật qua spooler | `packages/print-agent` |
| PWA | app shell offline, cài được khi có HTTPS | chưa kiểm chứng trên máy thật |
| Môi trường test | `VLS_HOST=0.0.0.0` cổng 3110, DB `vls2` | URL LAN bên dưới |

**URL kiểm thử:** http://192.168.206.108:3110 (Windows + Android cùng Wi-Fi). Tài khoản test: `uat@vlso247.test` / `UatTest2026!` (tenant riêng `t_6b05…`, không đụng dữ liệu khách).

## 2. Platform compatibility matrix

| Nền tảng | Hình thức | Trạng thái | Ghi chú |
|---|---|---|---|
| Windows 10/11 | Browser (Chrome/Edge) | ✅ chạy thật | kiểm bằng HTTP + Playwright headless |
| Windows | Print agent (Node) | ✅ | cần quyền in của user, không cần admin |
| Android | Browser (Chrome) | ⚠ chưa kiểm máy thật | chỉ mới kiểm viewport 390×844 |
| Android | PWA cài đặt | ⛔ BLOCKED | cần secure origin (HTTPS) — xem §7 Q1 |
| macOS | Safari/Chrome | ⛔ chưa kiểm | không có máy macOS trong phiên này |
| iOS/iPadOS | Safari + PWA | ⛔ chưa kiểm | cần HTTPS + thử download PDF, font Hán/Nôm |
| macOS/iOS | Packaged app / App Store | ⛔ chưa quyết | phải duyệt công nghệ + điều kiện phát hành |

Nguyên tắc: không đánh dấu "đã hỗ trợ macOS/iOS" khi chỉ mới thử viewport mô phỏng.

## 3. Kiến trúc không được phụ thuộc Windows

Đã tách sẵn: engine thuần JS (không native), API là HTTP thuần, PDF sinh bằng Chrome headless (đa nền tảng), chỉ **print agent** là Windows-specific. Để chạy macOS/iOS chỉ cần: (a) HTTPS + domain, (b) kiểm font Hán/Nôm trên Safari, (c) thay print agent bằng CUPS/`lp` nếu cần in từ máy Mac. Không phải viết lại engine/frontend.

## 4. Feature coverage so với bản gốc

Có trong Web hiện tại: đăng nhập/tài khoản/tenant, hộ gia đình, tín chủ, địa chỉ cúng, nghi lễ/ngày cúng, chọn bộ sớ + mẫu, sửa nội dung ô (qn/nôm), preview, tải PDF, hàng đợi việc in, agent in.

**Thiếu so với app gốc (phải làm trước khi coi là "đầy đủ tính năng"):**

1. Tab **Chính tiến** và **Gia tiên** (engine đã có hàm thuần, chưa có endpoint + UI).
2. **Cài đặt** in: khổ giấy, lề, DPI, thông tin cúng mặc định, định nghĩa sao hạn.
3. **Từ điển** 13 bộ (địa chỉ, họ tên, ngạch sớ…).
4. **Ngạch sớ** (chính/riêng) trên hộ và tín chủ.
5. **Cài đặt lòng sớ** (liêm luật / bộ quy tắc của thầy).
6. **In nhiều hộ một lần** (`isPrintAllInOne`, in danh sách).
7. **Xuất danh sách** hộ/tín chủ.
8. **Sửa họ tên Quốc ngữ ↔ Nôm** bằng dialog (bản gốc có, bản mới chỉ sửa từng ô).
9. Trạng thái mẫu dùng chung: hiện khoá sửa template (`allowTemplateWrite=false`).

## 5. Security backlog (xếp theo mức, chưa sửa gì)

| Mức | Vấn đề | Trạng thái |
|---|---|---|
| High | Print agent dùng **một** token dùng chung; chưa ràng buộc device | cần thiết kế |
| High | Chưa có HTTPS/TLS cho môi trường thật | chờ Q1 |
| High | Chưa có backup/restore đã kiểm thử cho production | chưa làm |
| Medium | Chưa có rate limit / chống brute-force cho `/v1/auth/login` | chưa làm |
| Medium | Chưa có CSP, `X-Frame-Options`, HSTS | chưa làm |
| Medium | Preview HTML render từ dữ liệu người dùng — cần sandbox iframe (hiện đã iframe nhưng chưa siết `sandbox`) | chưa làm |
| Medium | Job in kẹt `claimed` không có sweeper → treo vô hạn | đã ghi backlog |
| Medium | PDF phụ thuộc Chrome hệ thống (version drift) | đã ghi backlog |
| Low | `url.parse` deprecated trong dependency của engine | theo dõi |
| Low | Token/session lifecycle: chưa có refresh + revoke | chưa làm |

Đã có: JWT + scrypt, tenant filter ở mọi truy vấn, `tenantId` không lấy từ client, soft delete, optimistic concurrency (`rev` → 409), agent claim lọc theo tenant, service worker không cache `/v1/*`.

## 6. 7 lòng sớ chưa khả dụng (liệt kê theo yêu cầu §6 của directive)

Không tính là completed. Lỗi xảy ra ở **cả app gốc**, không phải bản port:

| ID | Tên | Lý do |
|---|---|---|
| 737 | Dâng Sao Giải Hạn 2 (qn) | thiếu placeholder `<danh sách tín chủ (quốc ngữ)>` |
| 738 | Dâng Sao Giải Hạn (qn) | cùng lý do |
| 741 | Sao (qn) | cùng lý do |
| 754 | Dâng Sao Giải Hạn 2 A3S (qn) | cùng lý do |
| 755 | Dâng Sao Giải Hạn A3S (qn) | cùng lý do |
| 758 | Sao A3S (qn) | cùng lý do |
| 763 | Đảo Bệnh A3S | rule cấu hình null (`Cannot destructure 'config'`) |

Cần anh quyết: sửa 6 mẫu (thêm placeholder) và mẫu 763 (tạo rule) — đây là **sửa nội dung mẫu**, phải được duyệt.

## 7. Quyết định cần anh duyệt

- **Q1 — HTTPS/PWA:** chọn (a) domain thật + VPS (Let's Encrypt, PWA cài được, truy cập từ xa), (b) chỉ LAN + self-signed (phải cài cert tin cậy trên từng máy, PWA vẫn hạn chế), (c) chưa làm, chỉ dùng HTTP trong LAN. Đề xuất (a) khi bán sản phẩm.
- **Q2 — macOS/iOS bản cập nhật đầu:** (a) Web/PWA Safari (rẻ nhất, cần Q1), (b) packaged app (Electron/Tauri cho macOS) + hướng dẫn cài, (c) App Store (cần Apple Developer, review, sandbox). Đề xuất (a) trước, đo Safari rồi mới quyết (b)/(c).
- **Q3 — Phạm vi increment tiếp theo:** đề xuất làm §4 mục 1–4 (Chính tiến/Gia tiên, Cài đặt in, Từ điển, Ngạch sớ) vì thiếu chúng thì chưa gọi là "đầy đủ chức năng bản gốc".
- **Q4 — Backup/restore:** chốt đích (ổ ngoài? NAS? cloud?) và tần suất; cần anh chọn vì liên quan dữ liệu khách.
- **Q5 — 7 mẫu §6:** sửa mẫu (cần duyệt) hay giữ nguyên trạng thái "không khả dụng".

## 8. Môi trường

| Môi trường | DB | Cổng | Dữ liệu |
|---|---|---|---|
| dev | `vls2` | 3100 (127.0.0.1) | dữ liệu test, có thể xoá |
| test (đang mở) | `vls2` | 3110 (0.0.0.0) | tài khoản `uat@…`, tenant riêng |
| production | DB riêng, chưa tạo | — | chưa có, sẽ tách khi Q1/Q4 chốt |

Bí mật: JWT secret + agent token sinh ngẫu nhiên mỗi lần khởi động test, **không** nằm trong repo; production phải dùng biến môi trường của máy chủ.

## 9. Quality gates áp dụng từ nay

Mỗi increment chỉ báo xong khi: (1) có trong Web, backend thật, không mock; (2) readiness OK; (3) test desktop; (4) test mobile khi có thiết bị; (5) URL để nghiệm thu; (6) lỗi ghi vào `docs/UAT-ISSUES.md`; (7) regression `npm test` xanh.
