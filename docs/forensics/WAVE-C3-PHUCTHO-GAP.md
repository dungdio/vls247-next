# WAVE C3 — Phúc Thọ: khoảng cách triển khai (RED TEAM)

Vai: C3 — red team. Nhiệm vụ: **bác bỏ**, không xác nhận. Chỉ đọc; không sửa nguồn/DB; không chạy app gốc.
Mục tiêu bị kiểm: màn soạn sớ Phúc Thọ trên Web Next phải giống gốc — họ tên MỘT ô, giới tính Nam/Nữ (ObjectId dict `GioiTinh`), chỉ nhập năm sinh, nền vàng + hoa văn, in/preview đúng reference.

Phân loại: **VERIFIED** (bằng chứng trực tiếp) / **INFERRED** / **UNVERIFIED** / **CONFLICT**.

---

## 0. Bảng kết luận nhanh

| # | Khẳng định của kế hoạch / báo cáo trước | Kết luận |
|---|---|---|
| 1 | Template gốc Phúc Thọ: 15 (songngu), 262 (nom), 504 (qn); A3s = 459 ô = 440 static + 8 faked + 11 placeholder; `cacBoSo` = `6a5df6cd18e51569e8057a85` | **VERIFIED** (không phải chỗ để bác) |
| 2 | Engine port đã phát `window.VLS_BG_BASE64` | **REFUTED** — bản port không có dòng đó, cũng không có asset |
| 3 | “Source trích từ sourcemap” = mã đã ship | **REFUTED** cho `vlstpl_engine/template.js` — nguồn trích thiếu dòng mà bundle có |
| 4 | Phải bật `printBackground` để “giống gốc” | **REFUTED** — bản gốc không bật; bật là **lệch** gốc |
| 5 | Thiếu giới tính ⇒ lòng sớ in ra sai chữ | **REFUTED** với Phúc Thọ — gender bị comment khỏi bộ dựng danh sách tín chủ và mọi rule phụ thuộc gender đều tắt |
| 6 | UI đang tách họ/đệm/tên | **VERIFIED** |
| 7 | UI đang bắt ngày/tháng/năm sinh (không phải chỉ năm) | **VERIFIED** |
| 8 | UI thiếu ô giới tính | **VERIFIED** (form người + form chính tiến/gia tiên + payload) |
| 9 | Preview là iframe `srcdoc`, HTML trả về **có** `<script id="vlsscript">`, sandbox **không** `allow-scripts` | **VERIFIED** |
| 10 | “Họ tên MỘT ô” là hành vi của bản gốc | **UNVERIFIED** — bằng chứng engine đòi 3 phần, chưa đối chiếu form gốc |
| 11 | Năm sinh trống ngày/tháng vẫn render đúng | **INFERRED** (DB gốc có `dob.day = "00"`, `month = "00"`), chưa đọc `age()` |

---

## 1. REFUTED — những chỗ không đứng vững

### R1. “Engine port đã phát `VLS_BG_BASE64`” → REFUTED
- Bản port: `packages/engine/vendor/server/vlstpl_engine/template.js:1862-1872` sinh `<div style="display:none;"><script id="vlsscript">` với `hlcells`, `cells`, `cols`, `supportedFonts`, `supportedFontSizes`, `refreshTemplate`, `fontCells`, `previewWorship` — **không có** `window.VLS_BG_BASE64`.
- Bundle thật: `analysis/main.prod.js` (offset ~2354593) có đúng dòng đó:
  `window.VLS_BG_BASE64 = ${JSON.stringify(T)};` với `const T=I.default[C]||I.default.a3s` và `return o>600?"a3s.jpg":n.file`.
- Hệ quả: preview Next **không có nền** vì HTML không mang ảnh nền; không có asset nào trong `packages/engine` hay `packages/web` (không có `*.jpg`, không có `data:image/...`).
- Thiếu gì (đủ 3 thứ, không chỉ 1): (a) asset base64 của giấy A3s (bundle chứa 5 `data:image/jpeg;base64`, URI dài nhất 190.815 ký tự), (b) map tên file → khổ giấy (`o>600 → a3s.jpg`), (c) dòng gán trong `getHtml`.

### R2. “Source trích từ sourcemap là bản đã ship” → REFUTED (ít nhất với file này)
- `vls247/src/server/vlstpl_engine/template.js:1861` cũng **không** có `VLS_BG_BASE64` (chỉ `var hlcells`…), trong khi bundle đã ship có.
- Kích thước lệch: nguồn trích 116.054 B / 2.184 dòng so với bản vendor trong Next 110.082 B / 2.186 dòng.
- Hệ quả cho quy trình: mọi kết luận “đối chiếu source ↔ bundle” cho engine phải coi bundle là chuẩn; source trích **không** đại diện cho phần ảnh nền.

### R3. Bật `printBackground: true` để “in đúng reference” → REFUTED (đây là thay đổi hành vi, không phải parity)
- Bản gốc `vls247/src/server/utils/html2pdf.js:203-230`: `page.setContent(html)` rồi `page.pdf({ width, height, pageRanges })` — **không** `printBackground`, **không** `emulateMedia('print')`, **không** chờ font. Chromium mặc định `printBackground=false` ⇒ PDF gốc **không** in nền ảnh/CSS.
- Bản Next `packages/api/src/pdf.mjs:120-140`: `printBackground: true` **và** `emulateMedia({ media: 'print' })` (dòng 118) — hai điểm lệch gốc.
- Vậy “nền vàng + hoa văn” trong bản gốc là **của màn soạn/preview** (xem R4), không phải của tờ PDF. Nếu mục tiêu là “in ra giấy vàng thật” thì bản gốc dựa vào giấy in sẵn; bật nền sẽ tạo tờ vàng + hoa văn mà bản gốc không hề in ⇒ sai reference, không đúng.
- Điểm có thể bác thêm: nếu báo cáo trước nói “pdf.mjs đã đúng khổ A3s nên đã parity” thì thiếu — khổ đúng (`PAPER_MM.A3s = 470×300`, `pdf.mjs:26-33`), nhưng media emulation khác gốc.

### R4. “Thiếu giới tính ⇒ lòng sớ in ra chữ sai” → REFUTED (với Phúc Thọ)
- `packages/engine/vendor/server/utils/renderls.js:934-947`: bộ dựng `<danh sách tín chủ>` destructure **không có** `gender` — dòng 940 chính là `// gender, // { qn, nom } có thể null`.
- Liêm luật của mẫu 15 (`vls2.templateRules` {longSoId:15} → `config["Tín chủ"]`): `"Sao": false`, `"Cung mệnh": false`, `"Động bàng lâm": false`, `"Xưng hô": true`.
- `Xưng hô` lấy từ `tinchu.xungHo` (`data/methods/TinChu.js:78-95`), **không** suy từ gender.
- Giới tính chỉ đi vào: `translateGender` (`TinChu.js:97-114`), `sao` (`:386-407`), `vanHan` (`:409-430`), `cungMenh` (`:432-450`) — tất cả trả `null` khi thiếu, và cả ba đều **tắt** trong rule của mẫu này.
- Kết luận đúng phạm vi: thiếu gender **không** đổi một chữ nào trên tờ Phúc Thọ; nó chỉ làm trống ô sao/hạn/cung mệnh ở mẫu khác và làm `GET /v1/households/:id/persons?astro=1` trả `null` (`packages/engine/src/index.js`, `astro`).
- Vẫn **phải** thêm giới tính vì (a) dữ liệu gốc dùng thật — `vls.tinchus`: 18.733/21.160 có gender; `vls2.tinchus`: 18.746/21.208; (b) mẫu khác bật `Sao`/`Cung mệnh`. Nhưng đừng bán nó như “sửa lỗi in sớ Phúc Thọ”.

### R5. “Preview render bằng HTML trả về có script” → nửa đúng, nửa sai
- Đúng: `packages/api/src/app.mjs:843-854` trả `html: engine.html(raw)` — chuỗi này **chứa** `<script id="vlsscript">` (từ `template.js:1863`).
- Sai (nếu hiểu là “script chạy được”): `packages/web/js/views/editor.js:107-109` — `<iframe class="preview-frame" sandbox="allow-same-origin">`, `srcdoc = state.previewHtml`. Không `allow-scripts` ⇒ script **không chạy**, kể cả có `VLS_BG_BASE64`.
- Bản gốc khác hẳn: preview là trang editor jQuery + `editor.min.js`; chính `editor.min.js` (offset ~39209) làm
  `window.VLS_BG_BASE64 && $("#vlscontent").css({"background-image": url(...), "background-position":"center","background-size":"cover"})`.
  Tức nền là hiệu ứng **client-side của editor**, không phải nội dung HTML server trả.

---

## 2. VERIFIED — hiện trạng chính xác (file:line)

### 2.1 Tách họ / đệm / tên
| Chỗ | Bằng chứng |
|---|---|
| Form tín chủ, 3 ô riêng | `packages/web/js/views/households.js:390-402` — `pf-last` (Tên), `pf-mid` (Đệm), `pf-sur` (Họ) |
| Payload gửi 3 phần | `households.js:439-445` — `properName: {lastname, midname, surname}`, bắt buộc `lastname` (`:451-457`) |
| Form chính tiến/gia tiên cũng 3 ô | `households.js:859-863`, payload `:904` |
| API schema 3 phần | `packages/api/src/app.mjs:247-255` (`properName.{surname,midname,lastname}`) |
| Ghi DB 3 phần + `nameRaw` | `packages/api/src/legacy.mjs:290-301` — `nameRaw: str(body.nameRaw) || fullName(properName)`; patch `:331` |
| Engine **bắt buộc** 3 phần | `packages/engine/vendor/server/data/methods/TinChu.js:64-75` — `translateProperName` tách `{surname, midname, lastname}` rồi `Translator.instance.translateProperName([...])` |
| `fullname()` chỉ đọc `properName.fullname` | `TinChu.js:36-41` — nhưng DB không có khoá `fullname` (mẫu: `{"surname":"Trần","midname":"Minh","lastname":"Trí"}`) ⇒ hàm này trả `'KHÔNG TÊN'` nếu bị gọi trên doc thường (chỉ dùng trong message lỗi) |

### 2.2 Năm sinh
| Chỗ | Bằng chứng |
|---|---|
| UI bắt **ngày + tháng + năm** | `households.js:403-410` (`pf-day`, `pf-month`, `pf-year`) |
| API nhận `dob{d,m,y}` dạng chuỗi | `app.mjs:234-242`, `:257` |
| Ghi DB, thiếu thì `00`/`00`/`0000` | `legacy.mjs:284-288` |
| Dữ liệu gốc đúng kiểu đó | `vls2.tinchus` mẫu: `dob = {"day":"00","month":"00","year":"1972"}` |
| Ngày/tháng chỉ dùng cho tuổi mụ / can chi; cung mệnh chỉ cần `dob.year` | `renderls.js:200-208` (ageAL/ageDL), `TinChu.js:445` (`if (obj && tinchu.dob.year)`) |

### 2.3 Giới tính
| Chỗ | Bằng chứng |
|---|---|
| API **đã** nhận | `app.mjs:262` `gioiTinhId: refId`, `:233` |
| Ghi DB | `legacy.mjs:283` `gender: oid(body.gioiTinhId)`, patch `:342` |
| Đọc ra DTO | `packages/api/src/dto.mjs:41` — `gender: { qn, nom }`; `legacy.mjs:54` `gioiTinhId: doc.gender ? String(doc.gender) : null` |
| Dict có sẵn qua API | `app.mjs:617` — `DICT_KINDS` gồm `'GioiTinh'` |
| UI **không** có ô giới tính | `households.js:382-431` (không field nào), payload `:439-450` (không `gioiTinhId`); form chính tiến `:903-910` cũng không |
| Model chính tiến cũng có gender | `packages/engine/vendor/server/models/ChinhTien.js:103-106` (`ref: 'GioiTinh'`) — nhưng UI rite không gửi ⇒ luôn null |

### 2.4 Preview
| Chỗ | Bằng chứng |
|---|---|
| Route preview | `app.mjs:801-859`; body chỉ `templateId`, `householdId`, `lang` (`:804-813`) |
| Trả HTML thật | `:843-854` `engine.html(raw)` + `htmlLength`, `kind` |
| Engine lấy html | `packages/engine/src/index.js` — `html(lshtml)`; `renderSnapshot` dùng `snapshotLoaders` (không chạm DB) |
| Web dựng iframe | `editor.js:107-117` — `sandbox="allow-same-origin"`, `f.srcdoc = state.previewHtml` |
| Cache preview 1 lần | `editor.js:55-56, 136-146` (`previewAt`) |
| Giấy in | `pdf.mjs:26-33` `A3s: {width:470,height:300}` |

### 2.5 Dữ liệu mẫu (đo trực tiếp, `mongodb://127.0.0.1:7102`, DB `vls2`)
- `templates` 15 (songngu), 262 (nom), 504 (qn) — cùng `name: "Phúc Thọ"`, `payloadCollection: "longsos"`; payload tương ứng `longsos._id` 15 / 262 / 504, mỗi doc `cacBoSo: ["6a5df6cd18e51569e8057a85"]`.
- `bosos 6a5df6cd18e51569e8057a85` → tồn tại, `name: "Bộ Sớ Tết"`.
- `template.A3s.cells.length = 459` cho **cả ba**.
- Phân bố `cellType` của `longsos._id=15`.A3s: `static: 440`, `faked: 8`, và **11** ô có `cellType` đúng bằng chuỗi placeholder (`<địa chỉ>`, `<nơi cúng>`, `<ngạch sớ cố định>`, `<danh sách tín chủ>`, `<can năm cúng>`, `<dấu triện>`, `<chi năm cúng>`, `<tháng cúng>`, `<ngày cúng>`, `<tên sớ>`, `<tên chủ hộ>`) ⇒ 440 + 8 + 11 = 459. **Khẳng định của đề bài đúng**; đừng “sửa” số này.
- 8 ô `faked` là 8 ô duy nhất có khoá `metadata` (chỉ số 86, 88, 96, 98, 119, 121, 124, 126).

---

## 3. Trả lời trực tiếp 6 việc

### 3.1 Web/API đang làm gì (chính xác)
- Tách họ/đệm/tên: `households.js:390-402`, `:859-863`; schema `app.mjs:247-255`; DB `legacy.mjs:290-294`.
- Năm sinh: **bắt cả ngày/tháng/năm** `households.js:403-410`; DB tự điền `00` khi trống `legacy.mjs:284-288`.
- Giới tính: **thiếu ở UI** (person + rite), **có ở API/DB** (`app.mjs:262`, `legacy.mjs:283`, `dto.mjs:41`).
- Preview: `POST /v1/render/preview` → chuỗi HTML (có `<script id="vlsscript">`, **không** có nền) → `iframe srcdoc` với `sandbox="allow-same-origin"` ⇒ **không chạy script**.

### 3.2 Engine đã phát `VLS_BG_BASE64` chưa? — CHƯA
Thiếu 3 thứ (asset, map khổ giấy→ảnh, dòng gán trong `getHtml`). Chi tiết + bằng chứng: R1. Ngoài ra `wholeHtml` (`template.js:1889-1904`) vẫn trỏ tới `VLSTPL_EDITOR_CSS/SCRIPT`, jQuery… — các URL này **không** được serve trong Next ⇒ kể cả có `allow-scripts` cũng không dựng được editor như gốc.

### 3.3 `pdf.mjs` vs `html2pdf.js`
| Khía cạnh | Gốc (`html2pdf.js:203-230`) | Next (`pdf.mjs:100-150`) | Đánh giá |
|---|---|---|---|
| Khổ | `width/height` mm truyền vào | `PAPER_MM.A3s` = 470×300mm | khớp |
| `printBackground` | **không** (mặc định false) | **true** | **lệch** |
| Media | không emulate | `emulateMedia('print')` | **lệch** |
| Font | dựa font đã cài trên máy (`initHTML2PDFConvertor` set `PUPPETEER_EXECUTABLE_PATH`) | tự sinh `@font-face` từ `fontsDir` + `document.fonts.ready` | khác cơ chế, **tốt hơn** cho server không cài font; nhưng `font-display:block` + chỉ chờ `fonts.ready` (không `document.fonts.load` từng family) là điểm **rủi ro chưa đo** |
| Đầu vào | `page.setContent(html)` | ghi file tạm `file://` + `--allow-file-access-from-files` | khác, chấp nhận được |
| Page ranges | `pageRanges` | không dùng (in cả trang) | **thiếu** nếu cần parity tính năng in nhiều bản/trang |

### 3.4 `TinChu.js`: giới tính dùng thế nào, thiếu thì in ra gì
- `translateGender` (`:97-114`) trả `null` khi `!gender`; `sao/vanHan/cungMenh` (`:386-450`) trả `null` ⇒ ô trống, **không** ném lỗi (do `renderls.js:189-193` đều `.catch(() => null)`).
- `fullname()` (`:36-41`) chỉ dùng cho message lỗi.
- Bộ dựng danh sách tín chủ **bỏ gender** (`renderls.js:940`) ⇒ **không có chữ “nam/nữ/ông/bà” nào phụ thuộc gender** trong lòng sớ.
- Với Phúc Thọ: rule `Sao/Cung mệnh/Động bàng lâm = false` ⇒ in ra **giống hệt** dù có hay không giới tính.

### 3.5 Thay đổi TỐI THIỂU (không code, chỉ việc)
1. `packages/web/js/views/households.js` — `personForm()` (`:382-431`):
   - thay 3 ô bằng **1 ô “Họ và tên”**; tách thành 3 phần **tại client** trước khi gửi: `surname` = từ đầu, `lastname` = từ cuối, `midname` = giữa. Tái dùng `common.parseProperNoun` đã có trong `packages/engine/vendor/server/utils/common.js` (cùng hàm `TinChu.js:127` đang dùng) — không viết bộ tách mới.
   - thêm `select` giới tính từ `API.dict.list('GioiTinh')` (endpoint đã có, `app.mjs:617`), lưu vào `gioiTinhId`.
   - đổi khối `dob` thành **1 ô Năm**; gửi `dob: { day: '00', month: '00', year }` (đúng default của `legacy.mjs:284-288`).
   - giữ `lastname` required (validation hiện có `:451`).
2. `packages/web/js/views/households.js` — `riteForm()` (`:859-863`, `:903-910`): cùng kiểu 1 ô tên + thêm `gioiTinhId` cho chính tiến (model đã có `ChinhTien.js:103-106`).
3. `packages/api/src/dto.mjs:41` — thêm `gioiTinhId` (hiện chỉ trả `{qn,nom}`) để form **preselect** được; nếu không, mở form sửa sẽ mất giới tính đã lưu (mất dữ liệu im lặng).
4. `packages/engine/vendor/server/vlstpl_engine/template.js` — `getHtml` (~`:1862`): chèn lại `window.VLS_BG_BASE64` **hoặc** (rẻ hơn, an toàn hơn) gắn thẳng `style="background-image:url(...);background-size:cover"` lên `#vlscontent`, kèm asset base64 lấy từ `analysis/main.prod.js` (5 URI jpeg; longest 190.815 ký tự; chọn theo logic `o>600 → a3s.jpg`). Ưu tiên cách 2: không cần `allow-scripts`, không đụng sandbox.
5. `packages/api/src/pdf.mjs` — **không** đổi `printBackground` cho tới khi có PDF reference để so; nếu mục tiêu là “nền vàng in ra” thì đó là **quyết định sản phẩm mới**, phải ghi rõ là lệch gốc.
6. (tuỳ chọn, chỉ nếu cần parity tính năng) `pdf.mjs` bổ sung `pageRanges`.

### 3.6 Chỗ kế hoạch SAI hoặc THIẾU
1. **In nền vàng**: bật `printBackground` không làm “giống gốc” mà làm khác gốc (R3). Nếu in lên giấy vàng sẵn thì nền sẽ **đè** lên giấy, sai màu.
2. **`emulateMedia('print')`** trong `pdf.mjs:118` là hành vi gốc không có — có thể kích hoạt `@media print` của CSS template ⇒ lệch layout.
3. **Đổi schema person sang 1 trường tên**: phá 21k doc (`vls2.tinchus` 21.208) và phá `translateProperName` (cần 3 phần để dịch từng phần). Tối thiểu: giữ 3 phần trong DB, chỉ gộp ở UI. `nameRaw` đã là bản gộp sẵn (`legacy.mjs:300`) nên không cần cột mới.
4. **Thêm `allow-scripts` vào iframe**: `allow-scripts` + `allow-same-origin` trên `srcdoc` cùng origin = **thoát sandbox** (script đọc được parent). Nếu buộc phải chạy script thì bỏ `allow-same-origin` hoặc dùng cách 4 ở trên.
5. **Coi giới tính là “sửa lỗi in”**: với Phúc Thọ in ra không đổi (R4) — nếu báo cáo trước xếp nó vào nhóm “blocker in sớ” thì sai mức độ ưu tiên.
6. **Thiếu DTO id giới tính**: kế hoạch chỉ nói “thêm select” nhưng không nói đọc lại — sẽ mất giới tính mỗi lần sửa (điểm 3 mục 3.5).
7. **Preview không có editor JS**: `template.js:1889-1904` trỏ `VLSTPL_EDITOR_*`, jQuery… nhưng Next không serve; nếu mục tiêu “giống gốc” gồm chỉnh chữ trên sớ, cần thêm route tĩnh cho các asset đó — kế hoạch chưa nhắc.
8. **`font-display:block` + chỉ `document.fonts.ready`** (`pdf.mjs:76, 118`): nếu font chưa load xong, Chromium có thể in fallback; cần `await page.evaluate(() => Promise.all([...document.fonts].map(f=>f.load())))` hoặc chờ `document.fonts.status === 'loaded'` — hiện chưa có bằng chứng đã đo.

---

## 4. UNVERIFIED / còn treo
- **“Họ tên MỘT ô” ở bản gốc**: chưa đối chiếu form của app gốc (chưa đọc `WAVE-B3-FORM-FIELDS.md`, chưa xem renderer bundle). Bằng chứng engine chỉ nói **lưu trữ** phải 3 phần. Cần: ảnh/DOM form gốc + field name trong `renderer.prod.js`.
- **`age()` với `dob.day/month = "00"`**: chưa đọc hàm; suy luận từ dữ liệu gốc (đã có 00/00) là render chịu được, nhưng **chưa** chứng minh `tuoiMu` đúng.
- **PDF reference**: chưa có tờ PDF gốc để so ⇒ mọi khẳng định “đúng reference” (kể cả khổ, lề, font, nền) đều chưa có mốc so sánh.
- **Map ảnh nền ↔ khổ giấy**: mới thấy `return o>600?"a3s.jpg":n.file` trong bundle; chưa liệt kê đủ 5 URI và tên file tương ứng (A4/A3/A3s/long/super_long).
- **`getPaperTypeConfig`**: `pdf.mjs` comment nói copy từ `models/SettingsSo.js:40-105`; chưa đối chiếu từng dòng (A4 ghi `297×210` — có vẻ là **landscape**, cần xác nhận hướng giấy).
- **Render với `lang` khác**: engine `translate*` chỉ hỗ trợ `nom` (`TinChu.js:45-47`…) — chưa rõ mẫu 262/504 (nom/qn) đi qua nhánh nào.

## 5. Ghi chú về giới hạn của lần kiểm này
- Không chạy app gốc, không gọi server bản quyền ⇒ mọi kết luận về **hành vi runtime** của bản gốc là đọc mã, không phải đo.
- Không sửa nguồn/DB; các con số DB ở mục 2.5 là truy vấn **read-only** trên `vls2` và `vls`.
- Toàn bộ kết luận “REFUTED” ở trên đều kèm file:line hoặc truy vấn; nếu thiếu, đã ghi UNVERIFIED.
