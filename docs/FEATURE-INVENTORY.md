# Feature Inventory — VLS247 gốc ↔ VLS247 Next

Cập nhật: 2026-11-25 21:20 (+07). Nguồn chức năng gốc: `docs/re/re-uiux.md` (§1.1–1.9 screen map, §3 journeys) + `docs/re/re-backend.md`.
Trạng thái: ✅ có và đã kiểm bằng test tự động · 🟡 một phần · ⛔ thiếu · N/A không áp dụng cho Next.

Web đang chạy: https://agree-dresses-glance-empty.trycloudflare.com (LAN: `http://127.0.0.1:3110`, chỉ loopback).

## 1. Shell / điều hướng

| ID | Chức năng gốc | Next | Route | Bằng chứng |
|---|---|---|---|---|
| A1 | Toolbar 4 tab: Danh sách / In sớ / Tài nguyên / Cài đặt | 🟡 nav khác: Hộ · Lòng sớ · Việc in · Tài khoản | `#/households` … | smoke 19/19 |
| A2 | Nút "Quay lại" theo độ sâu | ✅ | `#btn-back` | smoke browser |
| A3 | Ba ngôn ngữ sớ: Quốc ngữ / Nôm / Song ngữ | ✅ | preview `lang` | L1/L2 744 mẫu |

## 2. Home — danh sách khách hàng

| ID | Chức năng gốc | Next | Route / API | Bằng chứng |
|---|---|---|---|---|
| B1 | Danh sách hộ + tìm kiếm | ✅ | `#/households`, `GET /v1/households?q=` | api 29 pass, smoke |
| B2 | Tạo hộ mới | ✅ | `POST /v1/households` | smoke |
| B3 | Xoá hộ (có xác nhận) | ✅ | `DELETE /v1/households/:id` | api tests |
| B4 | Xem chi tiết hộ | ✅ | `#/households/<id>` | smoke |
| B5 | Chọn nhiều hộ + popover khách đang chọn | ⛔ | — | — |
| B6 | In hàng loạt nhiều hộ / nhiều sớ | ⛔ | — | — |
| B7 | Xuất danh sách (dâng sao giải hạn / cúng lễ đầu năm) | ⛔ | — | — |
| B8 | Bảng con: thành viên + sao/hạn/bát quái | 🟡 tab Tín chủ có danh sách; chưa hiện sao/hạn/bát quái | `#/households/<id>` | — |
| B9 | Nhóm cột / kéo thả / đổi thứ tự cột | ⛔ | — | — |
| B10 | Banner "bản quyền sắp hết hạn" | N/A | — | Next không dùng license |

## 3. ThongTinSo — soạn sớ cho một hộ (6 tab gốc)

| ID | Tab gốc | Next | Bằng chứng |
|---|---|---|---|
| C1 | Thông tin chung (ttc) | ⛔ | — |
| C2 | Tín chủ – Gia quyến (tc) | ✅ | smoke + e2e 13 |
| C3 | Địa chỉ (dc) | ✅ | smoke + e2e |
| C4 | Cúng (cung) | ✅ | api tests |
| C5 | Chính tiến (ct) | ⛔ engine có hàm thuần `ChinhTien`, chưa có API/UI | — |
| C6 | Gia tiên (gt) | ⛔ engine có hàm thuần `GiaTien`, chưa có API/UI | — |

## 4. In sớ / PDF

| ID | Chức năng gốc | Next | Bằng chứng |
|---|---|---|---|
| D1 | Chọn mẫu sớ (lọc theo bộ sớ / loại / khổ) | 🟡 danh sách 744 mẫu + chọn trong trình soạn; chưa lọc theo bộ/loại | api 29, smoke |
| D2 | Preview lòng sớ | ✅ | 676 ms / 575 KB HTML qua tunnel |
| D3 | Sửa chữ từng ô (cellsConfigRuntime) | ✅ | e2e 13 |
| D4 | Xuất PDF đúng mm | ✅ | PDF 2,5 MB, A3s 470×300 mm |
| D5 | In qua Print Agent (hàng đợi, dry-run) | ✅ Windows agent | print tests 2/2 |
| D6 | Chọn máy in / số bản / khổ / DPI | 🟡 API có `paper`; agent in theo máy in mặc định + `copies`; chưa có UI cấu hình | — |
| D7 | Trạng thái in theo thời gian thực | ✅ | `#/jobs`, polling |
| D8 | In nhiều hộ / nhiều sớ một lệnh | ⛔ | — |

## 5. Tài nguyên (TaiNguyenPage)

| ID | Chức năng gốc | Next | API có sẵn |
|---|---|---|---|
| E1 | Lòng sớ: xem, preview | ✅ `#/templates` | `/v1/templates` |
| E2 | Lòng sớ: sửa nội dung mẫu | ⛔ cố ý khoá (dùng chung nhiều tenant) | — |
| E3 | Bộ sớ (26 bộ) | ⛔ chưa có UI | `/v1/template-sets` |
| E4 | Từ điển 13 bộ | ⛔ chưa có UI | `/v1/dict/:kind` |
| E5 | Ngạch sớ | ⛔ | — |
| E6 | Cài đặt lòng sớ / liêm luật | ⛔ | `/v1/templates/:id/rules` |
| E7 | Import / export mẫu | ⛔ | — |

## 6. Cài đặt (SettingPage)

| ID | Chức năng gốc | Next |
|---|---|---|
| F1 | Khổ giấy, lề, DPI, số bản, thứ tự ưu tiên in, font mặc định | ⛔ |
| F2 | Thông tin cúng toàn cục | ⛔ |
| F3 | Định nghĩa sao hạn | ⛔ |
| F4 | Danh sách máy in online | ⛔ (agent tự lấy máy in) |

## 7. Không có ở bản gốc, Next thêm (đã hoạt động)

| ID | Chức năng | Bằng chứng |
|---|---|---|
| G1 | Đăng ký / đăng nhập / session JWT | api tests, smoke |
| G2 | Mỗi tài khoản một tenant riêng, cách ly dữ liệu | smoke: 3 tenant, chỉ thấy dữ liệu mình |
| G3 | Allowlist email khi mở ra Internet | 403 `EMAIL_NOT_ALLOWED` |
| G4 | Hàng đợi việc in có tenant + khoá nội dung | print tests |
| G5 | PWA: manifest + service worker + offline shell | web tests 6/6 (chưa cài trên máy thật) |

## 8. Trạng thái kiểm thử theo nền tảng

| Nền tảng | Trạng thái | Bằng chứng |
|---|---|---|
| Windows desktop browser (Chrome) | ✅ kiểm thật | smoke qua URL công khai, 19/19 API |
| Windows độ phân giải khác nhau | 🟡 chỉ 390×844 và desktop mặc định | — |
| Windows PDF download + print workflow | 🟡 PDF ✅, print agent dry-run ✅, in máy in thật ⛔ | print tests |
| Android Chrome máy thật | ⛔ **chưa kiểm** | chỉ giả lập viewport 390×844 |
| Android touch / bàn phím ảo / xoay màn hình | ⛔ | — |
| Android mất mạng / khôi phục / background | 🟡 có test offline shell trên desktop | web tests |
| macOS Safari / iOS Safari | ⛔ chưa có thiết bị | — |
| PWA cài đặt (Android/iOS) | ⛔ cần HTTPS ổn định + kiểm trên máy thật | — |

## 9. Nhóm chức năng đề xuất làm tiếp (chọn 1)

- **Nhóm A — Soạn sớ đầy đủ (ưu tiên nghiệp vụ):** C1 Thông tin chung · C5 Chính tiến · C6 Gia tiên · B8 sao/hạn/bát quái. Lý do: đây là phần "viết sớ" hằng ngày, thiếu thì thầy vẫn phải quay lại app cũ.
- **Nhóm B — Cài đặt in + in nhiều (ổn định vận hành):** F1 khổ/lề/DPI/font · D6 chọn máy in/số bản · D8 in nhiều hộ · B6/B7 in & xuất danh sách. Lý do: dùng thật là phải in đúng khổ, in cả bộ cho nhiều hộ.
- **Nhóm C — Kho tài nguyên (quản trị thư viện):** E3 bộ sớ · E4 từ điển 13 bộ · E5 ngạch sớ · E6 liêm luật. Lý do: cho phép thầy tự chỉnh thư viện; nặng nhất về UI.

Khuyến nghị: **A trước, B sau, C cuối** — vì A quyết định "dùng được hằng ngày", B quyết định "in được", C chỉ cần khi muốn tự sửa thư viện.
