# UI/UX PARITY — BÁO CÁO ĐIỀU TRA (chỉ khảo sát, không implement)

Chỉ thị: chủ sở hữu dự án yêu cầu biết **bản gốc có gì, bản Next có gì, thiếu/đổi gì** trước khi quyết định khôi phục. Toàn bộ thư mục này **không sửa** `packages/**`, không đổi DB, không redesign.

Cập nhật: 2026-11-26. Dữ liệu nền: `d329c9d` (cây sạch; phần UI-parity là tài liệu chưa commit).

## 6 kết quả bắt buộc

| # | Kết quả | File | Quy mô |
|---|---|---|---|
| 1 | ORIGINAL UI MAP | [`ORIGINAL-UI-MAP.md`](ORIGINAL-UI-MAP.md) | 58 KB, 9 mục, 51 dòng bằng chứng |
| 2 | ORIGINAL VS NEXT MATRIX | [`MATRIX.md`](MATRIX.md) | 97 dòng, 6 cột, đếm nhãn tự động |
| 3 | MISSING FUNCTIONALITY | [`MISSING-FUNCTIONALITY.md`](MISSING-FUNCTIONALITY.md) | 35 MISSING + 3 HIDDEN + 16 PARTIAL |
| 4 | UNAPPROVED CHANGES | [`UNAPPROVED-CHANGES.md`](UNAPPROVED-CHANGES.md) | 8 câu trả lời, 7 nhóm thay đổi |
| 5 | BLIND SPOTS | [`BLIND-SPOTS.md`](BLIND-SPOTS.md) | 10 vùng mù + ranh giới đã VERIFIED |
| 6 | RESTORATION ORDER | [`RESTORATION-ORDER.md`](RESTORATION-ORDER.md) | 7 bước, có phụ thuộc + ước lượng |

Phụ: [`NEXT-UI-INVENTORY.md`](NEXT-UI-INVENTORY.md) — kiểm kê bản Next (41 KB); `_tools/scan.mjs` — decode mojibake CP1252 khi đọc source gốc.

---

# 1. Đánh giá lại mức độ hiểu app gốc (8 câu)

**1. Đã kiểm kê bao nhiêu màn hình, tab, menu, dialog, chức năng?**

| Hạng mục | Số lượng | Nguồn |
|---|---|---|
| Route | **7** (+2 container không route: `ChonInPage`, `SettingPrint`; +1 path chết `/search`) | `containers/App/index.js:64-70` |
| Tab con (trong route) | **25** | `ORIGINAL-UI-MAP.md` §2 |
| Dialog | **19** (+3 popup chỉ hiện theo điều kiện, +1 banner license) | `ORIGINAL-UI-MAP.md` §5 |
| Bảng (table/grid) | **16** | `ORIGINAL-UI-MAP.md` §6 |
| Context-menu item | **17** trên **7** bảng | `ORIGINAL-UI-MAP.md` §6.3 |
| Khối Settings (control) | **6** khối / **26** control | `SettingPage/TabTongQuan/index.js:87-123` |
| Loại từ điển | **12** | `TaiNguyenPage/TabTuDien/config.js:1-139` |
| Route backend | **141** | `WAVE-B2-FEATURE-MATRIX.md` |
| Hotkey toàn cục | **0** (chỉ menu OS: Ctrl+R, F11) | `ORIGINAL-UI-MAP.md` §6 |

Bản Next để so: **8 màn** (6 hash route + picker + login), 57 button, 39 input, 12 select, **0 bảng**, 7 modal, 48 route API (42 có UI / 6 HIDDEN).

**2. Phần nào đã quan sát trực tiếp trên app gốc đang chạy?**
**Không phần nào.** Trong toàn bộ chiến dịch này app gốc chưa từng được khởi động. Cái đã chạy thật: engine gốc headless qua `C:\Users\THHTP\vls247\tools\golden\golden-make.js` (744 mẫu), truy vấn DB gốc `vls`, và bản Next trên Chrome. ⇒ Mọi mô tả UI gốc là **đọc từ source/bundle**, không phải quan sát.

**3. Phần nào mới chỉ phân tích qua source?**
Toàn bộ 7 route, 25 tab, 19 dialog, 17 context-menu item, 6 khối Settings, 12 loại từ điển, luồng in, luồng license. Bằng chứng là `file:line` trong `ORIGINAL-UI-MAP.md` và `MATRIX.md`.

**4. Phần nào chưa đọc, chưa hiểu hoặc chưa thể chạy?**
- 16 chunk renderer: đã trích đủ **255 file** (`C:\Users\THHTP\vls247\src-renderer`) nhưng chỉ đọc phần liên quan; 12 loại từ điển mới biết tên, chỉ `GioiTinh`/`XungHo` kiểm dữ liệu thật.
- 170 DLL / 16 EXE: `printer.dll`, `vlslicense.dll` đọc một phần; `edge-js`/`edge-cs` native chưa rõ vai trò runtime.
- Elasticsearch (`server/es/services.js`) chưa chạy; license 247 chưa gọi (bị cấm); `isVirtual` chặn boot chưa kiểm.
- Chi tiết: `BLIND-SPOTS.md` §2–§9.

**5. Báo cáo forensic trước đây có bao phủ toàn bộ UI/UX không?**
**Không.** `UI-SCREEN-CATALOG.md` chỉ ở mức route (7 màn, cách vào, thành phần chính) và `WAVE-B3-FORM-FIELDS.md` phủ 6 tab form (51 field). Thiếu hoàn toàn: 19 dialog, 17 context-menu item, bề mặt chỉ hiện theo điều kiện (tab 6 chỉ khi xem trước, nút xoá nhóm chỉ khi >3 nhóm), 26 control Settings, 12 loại từ điển, và **không có đối chiếu hành vi** (autosave vs nút Lưu).
Báo cáo này bổ sung đúng các lỗ đó và ghi rõ chỗ nào vẫn mù.

**6. Bao nhiêu tính năng đã phát hiện nhưng chưa đưa vào Next?**
**35 MISSING + 3 HIDDEN = 38/97 dòng matrix.** Chi tiết `MISSING-FUNCTIONALITY.md`. Nặng nhất: chọn hộ để in (A5/A6), in nhiều hộ (C16), in danh sách (C17), màn chọn in (C1), cài đặt in (C12/C13), nhóm khách hàng (B3/B4), màn Cài đặt (D1–D3), quản trị từ điển (D6), tạo mẫu sớ (C5).

**7. Có tính năng viết rồi mà không có đường truy cập UI?**
**Có.** 6 route API không UI: `GET /v1/templates/:id/rules` (`app.mjs:762`), `GET /v1/templates/:id/payload` (`:774`), `DELETE /v1/overrides/:templateId` (`:689`), `GET /v1/print/jobs/:id` (`:1049`), `POST /v1/print/agent/claim` (`:1058`), `POST /v1/print/jobs/:id/result` (`:1098`). 4 hàm client chết: `api.js:195,229,230,270`. Dữ liệu nhận mà không hiển thị: `phapDanh`, `ngachSoRieng`, engine `astro`.

**8. Phần nào được đánh dấu hoàn thành dù chưa kiểm thử thao tác thực tế?**

| Tuyên bố cũ | Thực tế | Bằng chứng |
|---|---|---|
| P3 "Web UI + PWA hoàn thành" | chỉ có E2E test, **không có** kiểm thử hành trình người dùng; PWA chưa cài trên máy thật | báo cáo P3; `BLIND-SPOTS.md` §10 |
| ORIGINAL-VS-NEXT C1 "nền giấy MISSING" | đổi 3 lần: MISSING → "đã sửa" → red-team nói REFUTED (thực ra đúng là thiếu, rồi mới sửa) | `RED-TEAM-FINDINGS.md`, `WAVE-C1-REDTEAM.md` §11 |
| `PHUC-THO-ACCEPTANCE.md` §4 "ngạch sớ cố định đã render" | **sai** — mới port xong 26/11 sau khi `mongo-data` phát hiện port thiếu switch case | `TEAM-mongo-data.md` #1; commit `d329c9d` |
| In/print "đã kiểm" | chỉ dry-run + PDF 200; chưa in thật, chưa chốt printBackground | `PRINT-AUDIT.md`; `BLIND-SPOTS.md` §6 |
| "Golden 10/10 = parity" | baseline cũ do chính candidate sinh (self-generated), không phải reference | `TEAM-re-runtime.md` Q4 |

Đây là danh sách **đã tự bác bỏ**, không phải danh sách để bào chữa.

---

# 5. Đối chiếu trực quan và thao tác — tách 3 loại parity

**Không có screenshot bản gốc.** Vì vậy cột Visual dưới đây chỉ ghi được khi có bằng chứng gián tiếp; mặc định là UNVERIFIED.

| Màn | Visual parity | Behavioral parity | Functional parity |
|---|---|---|---|
| Danh sách hộ | **UNVERIFIED** (không ảnh gốc) | **MODIFIED** — card + nút, không lưới autosave, không selection (A5, B1) | **PARTIAL** — thiếu nhóm/lọc/panel chi tiết (B3–B5) |
| Hộ → Tín chủ | UNVERIFIED | **MODIFIED** — form + Lưu thay lưới autosave (B11, E1) | **PARTIAL** — thiếu undo/context menu/sửa từ Hán–Nôm (B18–B20) |
| Hộ → Địa chỉ/Cúng | UNVERIFIED | MODIFIED (modal vs lưới) | PARTIAL (B21/B22 EXACT ở field) |
| Hộ → Chính tiến / Gia tiên | UNVERIFIED | **MODIFIED + không nhất quán** (3 ô tên riêng ở đây, 1 ô ở tín chủ) | PARTIAL/UNVERIFIED (B24/B25) |
| Màn in (`PrintPage`) | UNVERIFIED | **MISSING** (không có màn) | **MISSING** phần lớn (C1, C12, C13, C16, C17) |
| Soạn sớ / preview | **PARTIAL có bằng chứng** — nền a3s 97.711 B khớp md5, pixel vàng 35,7% | MODIFIED — sửa ô qua modal thay vì gõ trực tiếp (C7) | PARTIAL — thiếu zoom, không sửa dữ liệu tại chỗ, không guard rời màn (C6, C9, C10) |
| Tài nguyên (mẫu/bộ sớ/từ điển) | UNVERIFIED | MISSING quản trị (D6–D10) | PARTIAL (chỉ đọc) |
| Cài đặt | UNVERIFIED | **MISSING** | **MISSING** (D1–D3, C12/C13) |
| Việc in (`#/jobs`) | không có ở gốc | **ADDED** | ADDED nhưng BROKEN >50 job (E11) |
| Tài khoản | không có ở gốc | ADDED | ADDED |

Ghi chú: visual của **nền giấy** là mục duy nhất có chuỗi bằng chứng 3 chiều (ảnh md5 ↔ bundle offset ↔ pixel histogram), nên được phép ghi EXACT trong matrix; mọi visual khác phải chờ reference thật (Bước 0 của `RESTORATION-ORDER.md`).

---

# Những gì báo cáo này KHÔNG làm

- Không sửa `packages/**`, không đổi DB, không redesign, không thêm route.
- Không dựng mockup hay ảnh gốc tự tạo.
- Không tuyên bố UI/UX đầy đủ: **83/97 dòng chưa EXACT** (14 EXACT).
- Không đánh dấu bất kỳ mục nào là "đã xong" — chờ anh duyệt thứ tự khôi phục ở `RESTORATION-ORDER.md`.
