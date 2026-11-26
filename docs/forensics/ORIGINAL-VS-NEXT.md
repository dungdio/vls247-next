# ORIGINAL-VS-NEXT — ma trận sai khác (Việt Lạc Sớ 24.7 gốc ↔ VLS247 Next)

Tài liệu này chỉ ghi những gì **có bằng chứng trực tiếp** (file:line, byte offset, lệnh + output).
Không dùng tên màn hình giống nhau để đánh EXACT. Không có mục nào ở đây là "đã sửa" — đây là bản đồ sai khác.

| Ký hiệu | Nghĩa |
|---|---|
| EXACT | hành vi + dữ liệu + kết quả giống gốc (đã đối chiếu) |
| MODIFIED | có làm nhưng khác gốc (khác ở đâu ghi rõ) |
| PARTIAL | làm được một phần |
| MISSING | gốc có, Next không có |
| ADDED | Next thêm, gốc không có |
| BROKEN | Next có nhưng sai/hỏng |
| UNVERIFIED | chưa đủ bằng chứng để kết luận |

Ngày lập: 2026-11-26. Nguồn gốc: bản cài `C:\Users\THHTP\Downloads\vlso247\x\VLSo247`, source trích từ sourcemap
`C:\Users\THHTP\vls247\src`, `C:\Users\THHTP\vls247\src-renderer`, `C:\Users\THHTP\vls247\dist\editor\editor.min.js`,
bundle đã ship `analysis\main.prod.js`. Next: `C:\Users\THHTP\vls247-next`.

---

## 1. Bảy sai lệch CRITICAL

### C1 — Nền giấy vàng + hoa văn: gốc có, Next không có

| | Bằng chứng |
|---|---|
| Gốc (asset) | Module `./app/server/vlstpl_engine/bg_base64_map.js` trong `analysis/main.prod.js` @char **1.708.403**: 5 data-URI JPEG `{a3s,a3,a2,long,super_long}`. Kích thước/md5: xem `docs/forensics/assets/paper/index.json` (a3s 1776×1134 97.711 B `28220707…`, a3 1587×1134, a2 2245×1587, long 2079×1134, super_long 3024×1134). Ảnh đã giải mã: `docs/forensics/assets/paper/*.jpg`. |
| Gốc (phát ra HTML) | `analysis/main.prod.js` @char **2.540.629** — duy nhất một chỗ: `<script id="vlsscript">` chứa `window.VLS_BG_BASE64 = <data-uri của khổ giấy>;`. Nền chọn theo khoá khổ (`fromJson`: `e[this.paper]`). |
| Gốc (gán CSS) | `C:\Users\THHTP\vls247\dist\editor\editor.min.js` @char **39.247** trong `VlsEditor.inject()`: `window.VLS_BG_BASE64 && $("#vlscontent").css({"background-image":"url(\"…\")","background-repeat":"no-repeat","background-position":"center","background-size":"cover"})`. Trong `main.prod.js` **không** có `background-image` (0 hit) ⇒ CSS nền chỉ do editor phía client gán. |
| Next | `grep -r "VLS_BG_BASE64\|bg_base64\|background-image" packages` → **0 hit**. Preview iframe: `packages/web/js/views/editor.js:107` `sandbox="allow-same-origin"`, `:109` `srcdoc`. |
| Phân loại | **MISSING** (preview/editor). Nguyên nhân gốc: (a) port engine bỏ bước phát `window.VLS_BG_BASE64`; (b) không có 5 asset; (c) không có lớp gán CSS; (d) iframe không cho chạy script nên kể cả có script cũng không chạy. |
| **Đã sửa (2026-11-26)** | (a) `packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js` sinh từ 5 JPEG gốc (md5 khớp `assets/paper/index.json`); (b) `.../template.js` thêm `PAPER_BG_SHAPES` + `pickPaperBackground()` + dòng emit `window.VLS_BG_BASE64` trong `#vlsscript`; (c) `packages/web/js/views/editor.js` `sandbox="allow-same-origin allow-scripts"` + `applyPaperBackground()`; (d) test `tests/golden/bg.test.mjs` (JPEG `ffd8ff`, 97.711 B cho A3s) + assert DOM `backgroundImage` trong `tests/web/journeys.test.mjs`. Bằng chứng runtime: `docs/uat/phuctho4/report.json` `bgBase64=130307`, CSS `url("data:image/jpeg;base64,/9j/4AAQSkZJ")`; pixel audit ảnh chụp: **35,5% điểm ảnh vàng**, chỉ 2,8% tối (`scripts/dev/pixel-audit.mjs`). |
| In/PDF | Gốc: `src/server/utils/html2pdf.js` `page.pdf({displayHeaderFooter:false, landscape:false, width, height, pageRanges})` — **không** `printBackground` ⇒ PDF gốc **không in nền**. Next: `packages/api/src/pdf.mjs:102` `printBackground:true` ⇒ **MODIFIED** (in ra khác gốc). |

### C2 — Họ tên: gốc một ô, Next ba ô

| | Bằng chứng |
|---|---|
| Gốc | `src-renderer/app/containers/ThongTinSo/NewTabTinChu/config.js:37` `HOTEN: { id: 4, name: '* Họ tên', type: null }` — một ô text. Payload `src-renderer/.../NewTabTinChu/index.js:229-258`: `properName` là **chuỗi**, `genderId`, `dob` chuỗi `YYYY-MM-DD`, `xungHoId`, `ngachSoRiengId`. Server `packages/engine/vendor/server/models/TinChu.js:510-530`: nếu `personName` là chuỗi thì `common.parseProperNoun(personName)` → `{surname, midname, lastname}`; `nameRaw = properName2Fullname(properName)`. |
| Next | `packages/web/js/views/households.js:392` `Họ`, `:397` `Đệm`, `:401` `Tên` (ba input), bắt buộc chỉ `lastname` (`:451`), PATCH object tại `:440-445`. |
| Phân loại | **MODIFIED**. Nguyên nhân gốc nằm ở UI (engine đã hỗ trợ chuỗi) — không phải engine. |
| **Đã sửa (2026-11-26)** | `households.js` dùng **một ô** `#pf-name` (`name="fullName"`), payload `{fullName, gioiTinhId, xungHoId, dob, vaiTro, tuoiChuoc, isHead, printable}`; API `packages/api/src/app.mjs` `normalizePersonName()` → `engine.parseFullName(fullName)` (`common.parseProperNoun`) → `properName{surname,midname,lastname}` + `nameRaw`. Bằng chứng: `docs/uat/phuctho4/report.json` lưu `nameRaw="Nguyễn Văn PT…"`, `properName={"surname":"Nguyễn","midname":"Văn","lastname":"PT…"}`. Còn khác gốc: gốc là lưới Handsontable sửa tại chỗ + autosave, Next là form có nút Lưu (`MODIFIED` về tương tác). |

### C3 — Ngày/tháng/năm sinh

| | Bằng chứng |
|---|---|
| Gốc | Lưới có **3 cột riêng**: `NAMSINH` id 6 `numeric` "Năm sinh (Tuổi âm)", `NGAYSINH` id 7, `THANGSINH` id 8 (`config.js:43,55,61`). Gộp thành `dob` chỉ khi có năm: `index.js:235-238` `if (birthYear) dob = \`${year}-${pad(month||0)}-${pad(day||0)}\``. Không có thông báo validate; điều kiện duy nhất để lưu dòng là `properName` khác rỗng (`index.js:231`). |
| Next | `households.js:405-409` ba input day/month/year; `dob` gửi dạng object `{day,month,year}` (`:445`); không bắt buộc. |
| Phân loại | **PARTIAL/MODIFIED**: cùng 3 trục nhập như gốc, nhưng (a) payload là object thay vì chuỗi `YYYY-MM-DD`; (b) gốc chỉ cần họ tên là lưu được, Next bắt `lastname`. |
| Ghi chú | Khẳng định "Next đòi ngày/tháng/năm trong khi gốc chỉ năm" → **REFUTED** ở phần bắt buộc (Next không bắt dob); phần "gốc chỉ yêu cầu năm" chỉ đúng ở nghĩa *năm là trục bắt buộc để tạo dob*, còn lưới gốc vẫn có cột ngày và tháng. |
| **Đã sửa (2026-11-26)** | `households.js` giữ 3 ô như gốc nhưng nhãn/ý nghĩa theo gốc: `#pf-year` "Năm sinh (Tuổi âm)", `#pf-day`, `#pf-month`; không bắt buộc (khớp `index.js:231` điều kiện duy nhất là họ tên). Payload vẫn object `{day,month,year}` — engine chấp nhận; **khác gốc** ở dạng payload chuỗi `YYYY-MM-DD` (`mod-00` day/month) ⇒ vẫn `MODIFIED` (dữ liệu, không phải hiển thị). |

### C4 — Giới tính (Nam/Nữ)

| | Bằng chứng |
|---|---|
| Gốc | `config.js:49` `GIOITINH: { id: 5, name: 'Giới tính', type: 'auto-complete' }`; danh mục lấy từ `BaseDict.__t = 'GioiTinh'`, 4 bản ghi dùng `qn`/`nom`: `nam/男`, `nữ/女`, `tăng/僧`, `ni/尼`. Gửi `genderId` = **ObjectId** của bản ghi (`index.js:233,246`). DB xác nhận: `vls.tinchus.gender` là ObjectId (18.733 doc), `vls2` 18.746 doc — không mất dữ liệu. |
| Next | Không có input giới tính trong `households.js` (0 hit `gender`/`gioiTinh`); API schema vẫn có `gioiTinhId` (`packages/api/src/app.mjs:262`) nhưng UI không gửi. |
| Phân loại | **MISSING** (UI). Hệ quả: mọi tín chủ tạo trên Next đều không có giới tính ⇒ lòng sớ in sai phần xưng hô/nam-nữ. |
| **Đã sửa (2026-11-26)** | `households.js` thêm `select#pf-gender name="gioiTinhId"` nạp từ `GET /v1/dict/GioiTinh` (4 bản ghi `qn`/`nom`), payload gửi `gioiTinhId`; API lưu vào `tinchus.gender`. Bằng chứng: `docs/uat/phuctho4/report.json` `gioiTinhId=có`. Lưu ý phạm vi: với mẫu Phúc Thọ (rule `Sao/Cung mệnh/Động bàng lâm = false`) đổi giới tính **không đổi byte nào** của HTML (đo thực: 189.042 = 189.042, identical) — giới tính chỉ ảnh hưởng `buildGioitinhChinhTien`, `buildGioiTinhCon`, `buildTaoQuanNguyenThan`, `buildThienNamTinNu` trong `renderls.js`; vẫn phải có vì dữ liệu gốc dùng thật và các mẫu khác bật. |

### C5 — Tính năng nghiệp vụ gốc bị thiếu

| Tính năng gốc | Bằng chứng gốc | Next |
|---|---|---|
| Nhóm khách hàng | `khachhangs.groupIds` (model + UI lọc nhóm) | `groupIds: []` hard-code — `packages/api/src/app.mjs:151` → **MISSING** |
| Tìm kiếm (Elasticsearch) | 2 route + `es_indexed` ~10 field | không có → **MISSING** |
| Từ điển 13 bộ (Ngạch sớ, Nơi cúng, Xưng hô, Tên má, Sao, Cung mệnh, Vận hạn…) | `BaseDict` kinds: `NgachSo:145, NoiCung:104, DonViHanhChinh:97, TenMa:70, XungHo:279, TuanCung:18, NguoiDungCung:18, Sao:9, CungMenh:8, VanHan:8, KinhTriTung:7, YNghe:3` | UI chưa có màn quản trị → **PARTIAL/MISSING** |
| In nhiều hộ × nhiều sớ | `POST /print-cac-long-so`, tích Descartes | đã có ở API (`packages/api/src/app.mjs` print job) nhưng UI chưa đủ → **PARTIAL** |
| Sao lưu/khôi phục cục bộ | `recentusages`, `checkrestores`, `backup` | không có → **MISSING** |
| Undo/Redo lưới | `app/core/UndoRedo` | không có → **MISSING** |
| Cài đặt (settings) | `/settings` + `SettingPrint` | một phần → **PARTIAL** |
| Trạng thái sao/hạn/bát quái | đã làm ở commit `85e4a6a` | **EXACT (data)**, UI khác gốc |

### C6 — Print settings / kết quả in

| | Bằng chứng |
|---|---|
| Gốc | puppeteer `page.setContent(html)`; `page.pdf({width mm, height mm, landscape:false, pageRanges})`; **không** `printBackground`; sớ luôn `pageRanges:[1]` (chỉ trang 1 — cắt phần dư); danh sách in A4 tất cả trang; khổ 420×297 → alias 790×300 (`SettingsSo.js:44-119`); output `%TEMP%\VLS\pdfout`; `printer.dll` .NET 4.5.2 + PdfiumViewer (`set_PaperSize` theo `get_PaperName`, `set_Copies`, `set_Landscape`), **không WMI**. |
| Next | Playwright + Chrome channel; `packages/api/src/pdf.mjs:99-103` `width/height mm, margin 0, printBackground:true, preferCSSPageSize:false`; **không có `pageRanges`** ⇒ in tất cả trang (gốc cắt trang 2+). |
| Phân loại | **MODIFIED** (nền in, số trang, engine render PDF). |

### C7 — Engine đúng dữ liệu nhưng UI hiển thị khác

| | Bằng chứng |
|---|---|
| Dữ liệu/render | L1/L2: PASS 737 / FAIL 0 / ERROR-PARITY 7 trên 744 mẫu, cold-per-process, so HTML string với engine gốc headless (`docs/audit/L1L2-FULL.md`). |
| Giới hạn của phép so | Chỉ so **HTML string** (1 hộ, 1 ngôn ngữ, khổ A3s), không so **pixel**, không so bản in, không so trạng thái warm. |
| UI | Preview Next không có nền (C1), không có cột giới tính (C4), tách tên (C2) ⇒ người dùng nhìn thấy khác gốc dù engine sinh cùng HTML. |
| Phân loại | **PARTIAL**: engine ≈ gốc ở mức HTML-string; UI ≠ gốc; visual + print parity **chưa được chứng minh**. |

---

## 2. Sai lệch khác đã xác minh (không thuộc 7 mục trên)

| # | Hạng mục | Gốc | Next | Loại |
|---|---|---|---|---|
| D1 | Dữ liệu migrate | `vls`: households 266, khachhangs 266, tinchus 21.160 (19.963 mồ côi) | `vls2`: households 390, khachhangs 411, tinchus 21.208 (19.975 mồ côi), thiếu `recentusages/checkrestores/autoincrements/duplicateds` | **BROKEN** (không phải bản sao 1-1; DB gốc tự nó đã hỏng tham chiếu) |
| D2 | Hợp đồng lưu tín chủ | `properName` string, `dob` string `YYYY-MM-DD`, `genderId` ObjectId | `properName` object, `dob` object, không gender | **MODIFIED** |
| D3 | Autosave | Sửa ô → tự lưu (`componentWillReceiveProps` → `saveTinChu`) | nút Lưu + dirty state | **MODIFIED** |
| D4 | Thêm dòng | Menu chuột phải Handsontable `Chèn dòng dưới` | nút thêm | **MODIFIED** |
| D5 | Giao diện lưới | Handsontable, 20 cột, cột Hán/Nôm readOnly | form/field thường | **MODIFIED** |
| D6 | Warm render | Gốc drift thật (margin teo vĩnh viễn, `style.js:378,388` + `template.js:1462-1465`; DB: `margin.top==0` 95,7%) | Next tắt write-back (`packages/engine/src/index.js:35`) nên không drift | **ADDED** (khác gốc, có chủ ý — cần user quyết) |
| D7 | License | 3 thế hệ; G2 247 chạy thật; không license vẫn boot + modal | không có license | **ADDED** (Next bỏ) |
| D8 | Số trang khi in sớ | `pageRanges:[1]` | không giới hạn trang | **MODIFIED** |
| D9 | Chromium/PDF engine | puppeteer (không executablePath) | Playwright + system Chrome | **MODIFIED** |

## 3. Những gì Next thêm (gốc không có)

- Multi-tenant (`t_<oid>`), JWT + scrypt, soft delete, optimistic concurrency (`rev` → 409).
- Print agent Node + claim job (`queued→claimed→printed|failed`), `snapshotJson` đóng băng nội dung, `contentSha256`.
- PWA + service worker (chỉ cache app shell).
- Cell override theo từng sớ (`soOverrides`) — gốc chỉ sửa template dùng chung.

## 4. Chưa kết luận được (xem `UNVERIFIED-REGISTER.md`)

Nền vàng có được in ở bản gốc hay không (suy từ code, chưa có PDF gốc để so pixel); visual parity pixel-level; L3/L4; byte-identity của bundle; hành vi warm của app gốc khi dùng thật.

## 5. Việc phải làm trước khi được coi là "khớp gốc"

1. Phát `window.VLS_BG_BASE64` trong HTML engine + 5 asset + lớp gán CSS (C1) — có test pixel.
2. Form Phúc Thọ: một ô họ tên, ô giới tính (dict `GioiTinh`), gửi `properName` string + `genderId` + `dob` string (C2–C4).
3. Quyết định print parity: theo gốc (không nền, cắt trang 1) hay theo bản in mong muốn — cần user chốt (C1 in/PDF, C6, D8).
4. Không tuyên bố parity dựa trên L1/L2 (C7).
