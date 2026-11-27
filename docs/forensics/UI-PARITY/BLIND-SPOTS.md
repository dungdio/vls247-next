# BLIND SPOTS — phần chưa kiểm chứng và lý do

Nguyên tắc: không có dòng nào dưới đây được coi là "đã đủ". Mỗi mục ghi rõ **đã biết gì** (bằng chứng) và **thiếu gì** (lý do không kiểm được).

---

## 1. Không có bất kỳ ảnh chụp nào của app gốc

- **Đã biết**: bản cài gốc tồn tại (`C:\Users\THHTP\Downloads\vlso247\x\VLSo247`), có `.exe`, `app.asar`, Chromium đi kèm.
- **Thiếu**: chưa từng chạy GUI app gốc trong toàn bộ chiến dịch này ⇒ **0 screenshot reference**. Mọi so sánh visual với gốc hiện là **UNVERIFIED**; ảnh duy nhất có là của Next (`docs/uat/phuctho6/*.png`).
- **Vì sao**: chạy app gốc cần license/GPG call ra server bản quyền (bị cấm), cần service Windows + Mongo service (không có quyền admin), và có `isVirtual` chặn cứng (`RUNTIME-AUDIT.md`).
- **Hệ quả**: **Visual parity = UNVERIFIED 100%**. Chỉ mục C8 (nền giấy) có bằng chứng gián tiếp 3 chiều (asset md5 ↔ bundle ↔ pixel histogram 35,7% vàng của chính Next).
- **Cách gỡ** (nếu anh cho phép): chạy app gốc trên máy có license hợp lệ, chụp 7 route + 19 dialog; hoặc dùng `editor.min.js` + HTML engine dựng lại view trong Chromium để chụp "gần gốc" (khác môi trường, phải ghi rõ).

## 2. App gốc chưa từng được chạy trong chiến dịch này

- **Đã biết**: engine gốc chạy headless qua harness `C:\Users\THHTP\vls247\tools\golden\golden-make.js` (DB `vls`), 744 mẫu render được; DB đọc trực tiếp.
- **Thiếu**: hành vi runtime của Electron (IPC, license gate, service start, Chromium bundled version, đường in thực tế) **chưa chạy** — chỉ đọc mã.
- **Vì sao**: xem §1 + không được làm gián đoạn UAT/cài service.

## 3. Bề mặt UI chỉ đọc qua source, chưa thao tác

Đã kiểm kê bằng source: 7 route · 25 tab con · 19 dialog · 17 context-menu item / 7 bảng · 16 bảng · 6 khối Settings (26 control) · 12 loại từ điển (`ORIGINAL-UI-MAP.md`).
**Chưa kiểm**: (a) toàn bộ 19 dialog mới đọc phần lớn khung + vài dialog chi tiết; (b) điều kiện enable/disable của 17 context-menu item; (c) giá trị mặc định + hiệu ứng lưu của 26 control Settings; (d) 12 loại từ điển — chỉ `GioiTinh` (4 bản ghi) và `XungHo` (280) được kiểm dữ liệu thật; 10 loại còn lại mới biết tên.
**Vì sao**: không có runtime (§2) ⇒ chỉ suy từ mã.

## 4. Elasticsearch / search

- Mã có `src/server/es/services.js` (đã bị sửa tay, xem `SOURCE-COVERAGE.md` CONFLICT) + 2 route search; Next thay bằng query Mongo.
- **Chưa kiểm**: hành vi search thật, cách index, cờ `es_indexed`.
- **Vì sao**: cần cluster ES + dữ liệu index, không có.

## 5. License 247 (network)

- Đã đọc đủ chuỗi: `getSystemInfo → POST /api/v1/GPG → HMAC-SHA512 → AES-256-CBC decodeKey → GET /api/v1/VlsLicense/<keyID>`, điều kiện hợp lệ 3 phần (`LICENSE-SERVICE-AUDIT.md`).
- **Chưa kiểm**: response thật của server, hành vi khi offline, thời điểm gọi lại.
- **Vì sao**: bị cấm gọi server bản quyền.

## 6. `printer.dll` và in thật

- **Đã biết**: .NET 4.5.2 + PdfiumViewer, `PrintDocument` + `PaperSize` theo `PaperSizes`; không WMI. Chuỗi PDF = puppeteer `page.setContent` + `page.pdf` **không** `printBackground`.
- **Chưa kiểm**: (a) nội dung thực của `printer.dll` (mới đọc qua chuỗi/decompile một phần); (b) một bản in thật của app gốc; (c) ảnh hưởng của việc **gốc không in nền vàng** (sớ in trên giấy vàng in sẵn?) — đây là câu hỏi nghiệp vụ, không phải kỹ thuật.
- **Vì sao**: không có máy in + không chạy app gốc.

## 7. Warm-drift ảnh hưởng người dùng thật

- **Đã biết**: nguyên nhân (`style.margin = marginValue` alias + `scaleCell` sửa tại chỗ + write-back bù fontSize nhưng không bù margin), và DB có `margin.top == 0` ở 95,7% cell.
- **Chưa kiểm**: người dùng gốc có gặp lỗi nhìn thấy được hay không (app gốc luôn render trong 1 tiến trình dài ⇒ trạng thái drift là trạng thái thường trực).
- **Vì sao**: cần chạy app gốc nhiều lần và so ảnh — không có (§1).

## 8. Dữ liệu bẩn trong DB gốc

- **Đã biết**: 19.963/21.160 tín chủ mồ côi; 420/1.132 tín chủ active có ngày/tháng cúng **không phải số** (`"cát"`, `"kim"`); 5/155 hộ đủ ngạch sớ.
- **Chưa kiểm**: các giá trị đó có làm render lỗi ở app gốc hay gốc cũng bỏ qua — mới kiểm ở Next (không lỗi, in sai ngày).
- **Vì sao**: cần chạy app gốc trên chính dữ liệu đó.

## 9. Native `edge-js` / Chromium bundled

- `app.asar.unpacked` có 3 package native (`edge-js`, `electron-edge-js`, `edge-cs`) + 170 DLL / 16 EXE.
- **Chưa kiểm**: package nào thực sự được gọi lúc chạy, DLL nào là dependency bắt buộc.
- **Vì sao**: cần chạy app gốc + theo dõi load DLL.

## 10. Phía Next cũng có điểm mù

- **Android/PWA thật**: 0 lần chạy trên máy Android; chỉ Chrome emulation ⇒ mọi tuyên bố "chạy trên điện thoại" là UNVERIFIED.
- **A11y**: mới đọc static (`role`/`aria-*`), chưa test screen reader/bàn phím.
- **Enter/ESC mất dữ liệu (E6/E7)**: suy từ mã HTML (`ui.js:24-31`, `method=dialog`), **chưa reproduce** bằng thao tác thật.
- **Job in >50**: đọc `limit=50` cố định, chưa tạo quá 50 job để thấy.
- **Hiệu năng**: số đo cũ (`p3-perf.json`) trước khi thêm nền giấy (payload +130 KB) ⇒ cần đo lại.

---

## Ranh giới của những gì đã VERIFIED

Để đối chiếu, các mục sau **đã** có bằng chứng thực thi, không nằm trong blind spot:

- Render Phúc Thọ 504 qn: HTML 319.416 ký tự, nền a3s 97.711 B, `placeholdersLeft: []`, PDF HTTP 200 (`docs/uat/phuctho6/report.json`).
- Form: 1 ô họ tên, select giới tính (4 giá trị), xưng hô (280), 3 ô sinh; lưu DB đọc lại đúng `nameRaw/properName/dob/gender/xungHo`.
- Ngạch sớ cố định render đúng (`佛 Phật 聖 Thánh 供 Cúng 養 Dưỡng 冬 Đông …`).
- 6 route Next + 6 route API hidden + 4 hàm client chết (grep 0 lời gọi).
- 97 dòng matrix, mỗi dòng có `file:line`.
