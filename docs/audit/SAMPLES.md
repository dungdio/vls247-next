# 10 mẫu đề xuất (+2 bổ sung) cho đối chiếu hình ảnh L3/L4 — CHỜ DUYỆT

Chọn từ toàn bộ 744 mẫu trong `vls.longsos` (thống kê đầy đủ: `docs/audit/data-audit.json` → `sampleStats`, `docs/audit/paper-shape.json`).
Không có mẫu nào bị chọn vì "đẹp"; mỗi mẫu đại diện một nhánh render có thể sai độc lập.

Trạng thái cột cuối = kết quả kiểm dữ liệu ở `docs/audit/DATA-AUDIT.md` (exact = ZIP và DB khớp tuyệt đối).

## Danh sách

| # | ID | Tên | Lang/Kind | Nội dung | Lý do chọn | Trạng thái dữ liệu |
|---|---|---|---|---|---|---|
| 1 | **22** | Trừ Tịch | songngu / tradition | 943 cell (max), 10 placeholder, autoAlign 100, 12 cellType, seal 6, 1 bộ | Dài nhất toàn bộ + song ngữ: kiểm phân trang, dòng cuối, tràn trang | exact |
| 2 | **512** | Trừ Tịch | qn / tradition | 943 cell, 10 placeholder | Cùng nội dung #22 nhưng **quốc ngữ thuần** → kiểm nhánh chỉ-QN | exact |
| 3 | **270** | Trừ Tịch | nom / tradition | 943 cell, 10 placeholder | Cùng nội dung #22 nhưng **Nôm thuần** → kiểm glyph Nôm ở mật độ cao | exact |
| 4 | **119** | Tấu Âm Độ Âm 6 | songngu / tradition | 621 cell, **24 placeholder (max)**, autoAlign 360, fontSize null ×4 | Nhiều placeholder động nhất + auto-fit chữ | exact |
| 5 | **8** | Gia Tiên Âm | songngu / tradition | 513 cell, 23 placeholder, autoAlign 360, null ×4 | Thuộc nhóm bị **đổi tên placeholder** (`can/chi năm trước` → `năm cúng`, xem #23/#271/#513) + autoAlign | exact |
| 6 | **1** | Hà Bá Thủy Quan | songngu / tradition | 552 cell, 11 placeholder, null ×4 | `fontSize = null` (auto-fit) ở mẫu nhỏ, kiểm co chữ cục bộ | exact |
| 7 | **601** | Biểu Tấu 4 | qn / tradition | 368 cell, 12 placeholder | **Mẫu nằm trong 2 bộ sớ** (`cacBoSo` length 2) + là ca DB thêm bộ sau export → kiểm ảnh hưởng bộ sớ | mismatch (nhóm C) |
| 8 | **565** | Minh Dương Thục Án | qn / tradition | 724 cell, 19 placeholder, autoAlign 260 | QN dài (700+), nhiều placeholder, dễ tràn trang | exact |
| 9 | **743** | Vu Lan 2 | qn / **modern** | **HTML blob 7 664 ký tự**, seal **5 trường** | Khổ modern (HTML blob, không phải cell array) + ca sửa thật `margin-top 50→80px` và lệch số thực 1e-13 | mismatch (nhóm D) |
| 10 | **732** | Cầu Công Danh | qn / modern | HTML blob **3 827 ký tự** (ngắn nhất), seal 5 | Đối chứng modern ngắn với #743, kiểm định dạng `modern` tối thiểu | exact |
| **+11** | **102** | Sắc Thổ Thần | songngu / tradition | cỡ chữ 26.95 → `super_long` **30.8 (phóng to)** | Nhánh `super_long` **phóng** chữ (35 mẫu) — ngược với nhánh thu nhỏ | exact |
| **+12** | **245** | Cầu Bán Đất | qn / tradition | cỡ chữ 44 → `super_long` 35 | Nhánh cỡ chữ lớn nhất (53 mẫu), kiểm thu nhỏ mạnh | exact |

Hai mẫu **+11, +12** là bổ sung bắt buộc: nhánh `super_long` phóng/thu chữ là quy tắc dữ liệu riêng (không suy ra từ A3s), 10 mẫu trên chỉ phủ nhánh 18→13 và 10.78→10.

## Ma trận phủ tiêu chí

| Tiêu chí (charter) | Mẫu phủ |
|---|---|
| Song ngữ | 1, 4, 5, 6, 11 |
| Quốc ngữ thuần | 2, 7, 8, 9, 10, 12 |
| Nôm thuần | 3 |
| Có triện | tất cả; seal 6 trường (1–8, 11, 12), seal 5 trường (9, 10) |
| Nhiều placeholder động | 4 (24), 5 (23), 8 (19) |
| Cấu trúc cell phức tạp | 4, 5, 1 (autoAlign 360/360/80 + null-size), 12 cellType ở 1–8 |
| Dài nhất / dễ tràn trang | 1, 2, 3 (943), 8 (724), 9 (7 664 ký tự) |
| Khổ giấy đặc biệt | 9, 10 (HTML blob) + 11, 12 (`super_long` phóng/thu) + mọi mẫu (5 khổ) |
| Mẫu trong bộ sớ | 7 (2 bộ) |
| Font/quy tắc định dạng đặc biệt | 4, 5, 6 (`fontSize=null`), 11, 12 (scale `super_long`) |
| Ca dữ liệu bất thường | 9 (`margin-top` 50→80, padding lệch 1e-13), 7 (`cacBoSo` thêm bộ) |

## Mỗi mẫu chứng minh được gì ở 4 cấp

| Cấp | Áp dụng | Ghi chú |
|---|---|---|
| L1 nội dung | tất cả 12 | so `qn/nom.word`, placeholder, bộ sớ — **đã xong** ở cấp dữ liệu (ZIP↔DB), chỉ còn đối chiếu với output app gốc |
| L2 template | tất cả 12 | cell count/order, style, anchor, cellType, seal, padding — **đã xong** ZIP↔DB; L2 với app gốc chưa có reference |
| L3 hình ảnh | 1–12 | cần rasterize **cùng** bề rộng/DPI cho output gốc và output mới |
| L4 PDF/in | 1, 2, 3, 9, 10, 11, 12 | kiểm mediabox mm, phân trang, vị trí triện, glyph nhúng; không dùng "số font nhúng" làm bằng chứng |

## Điều kiện bắt buộc trước khi chạy L3/L4

Reference **phải độc lập** với engine đã port: output từ ứng dụng VLS247 gốc đang chạy, hoặc PDF/bản in gốc có nguồn gốc xác minh. Hai output cùng đi qua `packages/engine` không được dùng để chứng minh parity.

Hiện **chưa có** reference nào như vậy trong repo. Vì vậy, nếu được duyệt danh sách này mà chưa cấp reference, L3/L4 sẽ được ghi **UNVERIFIED**, không PASS.

## Chưa làm (chờ duyệt)

- Không rasterize, không so ảnh, không sinh PDF so sánh.
- Không sửa code ứng dụng, không sửa dữ liệu, không đổi UI.
- 19 ZIP mồ côi không thay thế mẫu đang hoạt động trong DB (đã kiểm riêng ở `DATA-AUDIT.md` §6).
