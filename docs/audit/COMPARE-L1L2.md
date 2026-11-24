# Đối chiếu L1/L2 — 12 mẫu đã duyệt

Ngày chạy: 2026-11-25 (Asia/Saigon). Nguồn reference: **code gốc** (`C:\Users\THHTP\vls247\tools\golden\golden-make.js` →
`entry.bundle.js` bundle từ `src\server`), đọc DB `vls`. Candidate: `packages/engine` của ta, đọc DB `vls2`.
Cùng hộ `5e77f928cbd52004309293d1`, cùng `lang` mặc định của từng template, cùng `VLS_FONTS_DIR`.
Phương pháp + điều khiển tất định: `docs/audit/REFERENCE-METHOD.md`.

## 1. Kết quả

Bộ so đã tự kiểm trước khi dùng (`node scripts/audit/compare-html.mjs --self-test`):
bắt được đổi 1 ký tự nội dung và đổi `font-size` 18→19px; **không** bắt nhầm khi chỉ đổi thứ tự attribute/style.

| # | Tên | Phủ nhánh | worship | HTML (byte) | sha256 (ref = cand) | Kết luận |
|---|-----|-----------|---------|-------------|---------------------|----------|
| 22 | Trừ Tịch | songngữ, 943 cell | 1 | 1 020 876 | `068059cfed2ef28b…` | **PASS (byte-identical)** |
| 512 | Trừ Tịch | qn thuần, 943 cell | 1 | 374 580 | `21076046ea4d61f8…` | **PASS** |
| 270 | Trừ Tịch | nôm thuần, 943 cell | 1 | 383 548 | `a19616bb1283dc77…` | **PASS** |
| 119 | Tấu Âm Độ Âm 6 | 24 placeholder, autoAlign 360 | 1 | 669 047 | `39dd78790df038dd…` | **PASS** |
| 8 | Gia Tiên Âm | 23 placeholder, songngữ | 1 | 558 637 | `c6d87e1930c44ed0…` | **PASS** |
| 1 | Hà Bá Thủy Quan | fontSize null | 1 | 625 971 | `ae6c711aa495e123…` | **PASS** |
| 601 | Biểu Tấu 4 | 2 bộ sớ (mismatch C) | 1 | 163 829 | `3dcc880cd6a69973…` | **PASS** |
| 565 | Minh Dương Thục Án | 724 cell qn | 1 | 291 278 | `f272f2bc2f2f6561…` | **PASS** |
| 743 | Vu Lan 2 | modern HTML blob 7664 (mismatch E) | 1 | 7 633 | `85e9206e9935ac80…` | **PASS** |
| 732 | Cầu Công Danh | modern HTML blob 3827 | 1 | 3 824 | `aa65e0a4796f39e4…` | **PASS** |
| 102 | Sắc Thổ Thần | super_long phóng 26.95→30.8 | 1 | 435 827 | `02a5b8f2f9a12b96…` | **PASS** |
| 245 | Cầu Bán Đất | super_long thu 44→35 (+auto-scale runtime) | 1 | 280 423 | `08e6d8d37fc38d35…` | **PASS** |

12/12 khớp **từng byte** (`sha256(JSON.stringify(worships))` bằng nhau), không phải "gần đúng":
`docs/audit/compare-l1l2.json`, `docs/audit/ref/*.json`, `docs/audit/cand/*.json`, log `docs/audit/{ref,cand}-run.log`.
Thời gian render (không tính khởi tạo): gốc 64–1049 ms/mẫu, ta 32–1180 ms/mẫu; khởi tạo mỗi tiến trình gốc ~4 s.

## 2. Cái này chứng minh gì — và không chứng minh gì

**Chứng minh (L1 + L2)**: với 12 nhánh render đã chọn, **code port của ta sinh ra đúng chuỗi HTML mà code gốc sinh ra** —
tức nội dung chữ (Quốc ngữ + Nôm), số/thứ tự ô, `class`/`style`, `cellType`, thuộc tính ô, và cả các nhánh đặc biệt:
943 ô nhiều trang, 24 placeholder, `fontSize=null`, 2 bộ sớ, `modern` HTML blob, `super_long` phóng/thu cỡ chữ, và ô bị
auto-scale ở runtime (#245 có log "fontsize giảm 44 → 32.60714285714286").

**Không chứng minh**:
- **L3 (hình ảnh)**: chưa có ảnh nào từ Chromium của app gốc ⇒ `UNVERIFIED`. HTML giống byte thì hình phải giống, nhưng
  đó là suy luận, chưa phải bằng chứng đo được.
- **L4 (in)**: chưa có PDF/bản in từ app gốc ⇒ `UNVERIFIED`. Lý do bị chặn ghi ở `REFERENCE-METHOD.md` §1
  (app cần admin để cài service mongod; nhánh PDF gốc chỉ bật `%LOCALAPPDATA%\Chromium\Application\chrome.exe`, máy này không có).
- **748 mẫu còn lại**: **chưa chạy** ⇒ không có kết luận nào. 12/12 PASS **không** được dùng để nói "thư viện đã khớp".
- **Workflow đầy đủ**: đây là so engine, không phải so app (không có UI, không có luồng in, không có phân quyền).

## 3. 18 mismatch ZIP↔DB đã được xử lý thế nào

Reference đọc **DB `vls`** — đúng nguồn app gốc dùng (không có code path nào trong `src\server` mở `longsogoc/*.zip`).
Vì vậy kết luận "app gốc dùng bản DB" giờ có bằng chứng vận hành, không chỉ suy luận:
`#601` (2 bộ sớ) và `#743` (margin-top 80px) render ra giống hệt nhau giữa code gốc và code ta ⇒ **bản DB là bản đúng**,
ZIP là export cũ ngày 2026-07-20. Không sửa ZIP, không sửa DB.

## 4. Đề xuất xác minh **toàn bộ** 744 lòng sớ (không lấy mẫu)

Đo thực tế ở trên cho phép chạy **phủ 100% ở L1/L2 ngay**, không cần app gốc chạy:

1. `capture-ref.mjs --ids 1..744` (mỗi mẫu ~4,3–8,7 s do khởi tạo lại; chạy 4 tiến trình song song ⇒ **~20 phút**).
   Bỏ qua id không có trong DB (`9, 82–99` — 19 ZIP mồ côi, giữ riêng).
2. `capture-ours.mjs --ids 1..744` trong **một** tiến trình (engine khởi tạo 1 lần, ~0,2 s/mẫu ⇒ **~3 phút**).
3. `compare-html.mjs --ids 1..744` (~**1 phút**), xuất bảng 744 dòng: PASS (byte-identical) / FAIL (kèm trang, token, diff đầu tiên).
4. Với mẫu FAIL: xem diff, xác định do dữ liệu (DB đổi sau export) hay do port sai; **không** tự sửa để khớp.

Chi phí: ~25 phút máy, 0 dependency mới, không đổi code app, không đổi DB. Điều kiện: mongod 7102 + `VLS_FONTS_DIR`.

Phần **không** phủ được bằng cách này, phải làm trên máy chạy được app gốc:

5. **L3**: app gốc render → chụp iframe/preview ở cùng khổ, cùng DPI; so pixel với ảnh do ta rasterize từ HTML đã PASS.
   Ưu tiên chạy cho 744 mẫu (tự động), không chỉ 12.
6. **L4**: app gốc `POST /print-cac-long-so` → vớt PDF trong thư mục tạm → so `/MediaBox` theo mm, số trang, font nhúng,
   vị trí triện với PDF của ta. Đây là mức duy nhất chứng minh "tờ sớ in ra đúng".
7. **Ground truth cuối**: bản in thật của thầy (scan) cho các mẫu đã in — chỉ số ít, dùng để phát hiện lệch mà cả hai
   phía đều sai (ví dụ font thiếu glyph).

## 5. Trạng thái

| Mức | Phạm vi | Trạng thái |
|-----|---------|-----------|
| L1/L2 | 12/12 mẫu duyệt | **PASS** (byte-identical với code gốc) |
| L1/L2 | 744 lòng sớ | **CHƯA CHẠY** — có phương án 25 phút, chờ duyệt |
| L3 | mọi mẫu | **UNVERIFIED** — thiếu ảnh từ app gốc |
| L4 | mọi mẫu | **UNVERIFIED** — thiếu PDF/bản in từ app gốc |
| Workflow/UI | toàn app | **UNVERIFIED** — ngoài phạm vi đối chiếu engine |
