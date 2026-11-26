# WAVE B1 — TEMPLATE / PAPER / RENDER-PATH COVERAGE BEYOND A3s

Ngày: 2026-11-26 · Người: B1 · Chế độ: READ-ONLY (không sửa gì trong 4 nguồn; chỉ ghi báo cáo này + helper `scripts/forensics/waveb-b1-*.mjs`)
Nguồn số liệu: MongoDB `mongodb://127.0.0.1:7102` (DB `vls` và `vls2`), bundle `analysis/main.prod.js` (G2), `packages/engine/vendor/server/**` (bản port), `C:\Users\THHTP\vls247\src\server\**` (G1).
Tag: **[V]** = đã chạy/đã đếm được, kèm lệnh · **[S]** = VERIFIED tĩnh bằng đọc code (chưa chạy runtime) · **[I]** = INFERRED · **[U]** = UNVERIFIED · **[C]** = CONFLICT.

---

## 1. Toàn bộ 744 template × 5 khổ: đếm cell (số thật)

Script: `scripts/forensics/waveb-b1-cells.mjs` (stream cursor, hash qn/nom word + style từng cell), `waveb-b1-modern.mjs`, `waveb-b1-papermeta.mjs`, `waveb-b1-raw.json`.

**[V]** `vls2.longsos` = **744 doc**; `vls.longsos` = **744 doc** với cùng phân bố `kind`: `tradition 712`, `modern 32` (aggregate `$group:{_id:"$kind"}` trên cả 2 DB).

**[V]** `template` có đúng 5 subdoc: `A2, A3, A3s, long, super_long` — 744/744 doc đủ 5 (không doc nào thiếu). Key mỗi subdoc (712 tradition): `cells, cellsPerColumn, paddingTop, paddingBottom, paddingLeft, paddingRight, seal` — **không có `width`/`height`**.

**[V] Số cell theo khổ — 712 tradition:**

| Khổ | Tập `cells` | Đếm cell |
|---|---|---|
| A2 / A3 / A3s / long / super_long | mảng object cell | **giống nhau tuyệt đối trong từng template**: `counts[A2]=counts[A3]=counts[A3s]=counts[long]=counts[super_long]` cho **712/712** |

- Số tuple đếm khác nhau giữa các khổ = **0**. 712 template tạo ra 163 tuple dạng `n,n,n,n,n` (tuple thứ 164 là 32 doc modern rỗng — xem §1.2).
- Phân bố `n` (A3s, đại diện mọi khổ): min **251**, max **943**, median **520**, tổng **376.316** cell, mean 529.
- Bucket: `<300` = 5 · `300–499` = 291 · `500–699` = 356 · `700+` = 60 → **khớp đúng bảng L1L2-FULL §6** (60/356/291/5), nên bảng A3s của Wave A đúng cho *số cell* trên mọi khổ.
- `placeholders`: 7–24, median 11–20 (khớp bucket 80/572/92 của L1L2).

**[V] So khớp nội dung cell giữa 5 khổ (712 tradition):**

| Cặp khổ | qn/nom word giống | style cell giống | padding giống | seal giống |
|---|---|---|---|---|
| A2~A3 | 712/712 | 712/712 | 712/712 | 712/712 |
| A2~A3s, A3~A3s, A3~long, A2~long, A3s~long | 712/712 | 712/712 | 712/712 | 712/712 |
| **bất kỳ ~ super_long** | **712/712** | **0/712** | **0/712** | **0/712** |

⇒ **Bốn khổ A2/A3/A3s/long là CÙNG MỘT dữ liệu template** (word, style, padding, seal, cellsPerColumn đều byte-identical). **Chỉ `super_long` là biến thể thật thứ hai**, và nó khác ở *style từng cell* + padding + seal + cellsPerColumn, **không khác số cell**.

**[V] Metadata riêng của super_long (712/712 doc):**
- `cellsPerColumn`: A2/A3/A3s/long = **30**, super_long = **50** (tuple duy nhất `30,30,30,30,50` cho 712/712).
- `paddingTop/Bottom/Left/Right`: 4 khổ kia `[0, 7.5590551104, 7.5590551104, 7.5590551104]`; super_long `[17.6382656113, 7.0553062445, 0, 7.0553062445]` (mẫu id 1, 10, 100 — giống nhau toàn bộ).
- `seal` khác ở 712/712 (toạ độ/kích thước dấu triện co giãn theo khổ).

### 1.2. 32 doc "modern" — thực chất chứa gì (đối chiếu cell-by-cell vs blob)

**[V]** 32 doc `kind="modern"` (`_id` 732–763) **không có cell nào**. Mỗi subdoc khổ có `cells` là **một chuỗi HTML** (type `string`), không phải mảng:

- `vls2.longsos.template.A3s.cells` = `"<div id=\"vlscontainer\"class=\"vlscontainer-style\"style=\"display:block;width:1587px;height:1123px;...padding:_PADDING_;font-family:_FONT-FAMILY_;position:relative\">..."`
- 5 subdoc **byte-identical với nhau cho 32/32 doc** (sha1 của cả chuỗi bằng nhau trên cả 5 khổ). Ví dụ id 732: `A2=A3=A3s=long=super_long = 3827 B, 1587×1123 px, font-size 20px`; 733 = 4636 B / fs22; 734 = 6146 B / fs21; 735 = 6497 B / fs18; 736 = 4745 B / fs22; 737 = 5007 B / fs20.
- Vì không có cell nên **không có `cellType`, `anchor`, `fontName`, `qn`, `nom`** — đúng như DATA-AUDIT ghi "32 doc modern không đặt fontName trong cell" (không phải thiếu font, mà **không có cell**).
- Kích thước **hard-code 1587×1123 px trong chính chuỗi**, giống nhau ở cả 5 khổ ⇒ **chọn khổ không đổi gì** ở 32 mẫu modern.

**Sửa lại cách hiểu trước đó [C→V]:** câu "712 vs 32 modern HTML blob, 712 identical cells across all 5 papers" không phải hai loại "giống/khác" mà là **hai shape dữ liệu**: 712 mảng cell (identical 712/712) + 32 chuỗi blob (identical 32/32). Tổng "identical across all 5" = **744/744** nhưng với modern là **đẳng thức rỗng** (không có cell để so).

**Phát hiện mới [V]:** token `padding:_PADDING_;font-family:_FONT-FAMILY_` nằm **nguyên văn** trong DB, và **không có code nào thay thế**:
- `analysis/main.prod.js`: `_PADDING_` chỉ xuất hiện trong `TEMPLATE_DEFAULT_PADDING_*`; `_FONT-FAMILY_` = **0**; `padding:_PADDING_` idx = **-1**.
- `analysis/renderer.prod.js`: `_FONT-FAMILY_` = 0.
- `C:\Users\THHTP\vls247\src\server` (G1): 0 ngoài `TEMPLATE_DEFAULT_*`.
- `packages/engine` (Next): 0.
- `C:\Users\THHTP\vls247\dist\editor\editor.min.js` (43.669 B): `_PADDING_`=0, `_FONT-FAMILY_`=0, `VLS_BG`=**2**.
⇒ Với 32 mẫu modern, CSS phát ra là `padding:_PADDING_` và `font-family:_FONT-FAMILY_` — **khai báo CSS không hợp lệ, browser bỏ qua** ⇒ mất padding, font rơi về default. **[I]** (chưa render để xem DOM computed) nhưng cơ chế là chắc chắn: không có substitution nào tồn tại để chạy.

---

## 2. Preview và Print dùng CÙNG một HTML? Khổ giấy đổi cái gì?

### 2.1. Chuỗi gọi (một đường duy nhất)

**[S]** `C:\Users\THHTP\vls247\src\server\utils\printing.js:98` — in:
```js
const { worships, lsname, lslang } = await renderWorshipPaper(worshipId, familyId, cellsCfgRT, worshipLayoutCfgRT, false);
```
`packages/engine/vendor/server/utils/renderls.js:3311` — cùng hàm:
```js
const renderLongso = async (longsoId, hoGiaDinhId, cellsConfigRuntime, groupPrintingConfig, isPreview) => {
```
`renderls.js:3421-3423` — cùng một lời gọi engine cho cả preview và print:
```js
const lshtml = await engine.genLsHTML(
  { template, longsoId, name, lang, kind, placeholders }, placeholdersData, cellsCfgRT, printingConfigRT, isPreview);
```
`engine.js:234` `doGenlsHTML(..., isPreview = true)` → `engine.js:252` `new VlsTemplate(flexDirection, fontSz, paper, kind, lang)`.

**[S]** `isPreview` **chỉ** được nhúng vào script của HTML, không đổi cell:
- G1 `src\server\vlstpl_engine\template.js:1869`: `var previewWorship = ${isPreview};`
- G2 `main.prod.js` (cùng block `vlsscript`): `var previewWorship = ${p};`
⇒ **CÙNG một html cho preview và print**, khác đúng 1 biến JS trong `<script id="vlsscript">`. **[S]**, runtime chưa chạy đối chứng (**[U]** phần DOM thực tế).

### 2.2. Khổ giấy đổi cái gì (3 thứ, không phải 1)

1. **Chọn subdoc template** — `template.js:194`: `const templatePaper = template[this.paper];` (throw `VLSTemplatePaperDoesNotExist` nếu thiếu, `template.js:195-198`). `paper` lấy từ `printingConfig` tại `engine.js:236` (`const { width, height, ..., paper, ... } = printingConfig;`).
2. **Kích thước trang mm→px** — template **không chứa** width/height; `SettingsSoService.js:184-187` ép lại khi lưu settings:
```js
if (cauHinhIn.paper && cauHinhIn.paper !== 'option') {
    const { width, height } = getPaperTypeConfig(cauHinhIn.paper);
    cauHinhIn.width = width;  cauHinhIn.height = height;
```
bảng khổ `SettingsSo.js:40-113`: **A2 600×420, A3 420×297, A3s 470×300, long 550×300, super_long 790×300, A4 297×210** (mm). Rồi `renderls.js:3354-3359` đổi mm→px theo `contentLayout.dpi`, và `engine.js:260-261` `if (width) vlstpl.width = width; if (height) vlstpl.height = height;`.
3. **fontSize mặc định khi retry** — `engine.js:244` `fontSz = getPaperTypeConfig(paper).fontSize[lang]`.

**[V] Dữ liệu xác nhận**: với 4 khổ A2/A3/A3s/long, subdoc giống nhau **100%** ⇒ khổ chỉ đổi (2) và (3). Với super_long, khổ đổi thêm style/padding/seal/cpc ⇒ (2)+(3)+dữ liệu cell.

### 2.3. Code chọn ảnh nền theo khổ (quote chính xác — A4 chỉ nói "nearest dimension")

**[V]** `analysis/main.prod.js` offset **2.354.593** (module sinh HTML `id="vlscontent"`, ngay trước khi gán `window.VLS_BG_BASE64`):

```js
const v=[{key:"a3s",w:1760,h:1106,file:"a3s.jpg"},{key:"a3",w:1571,h:1095,file:"a3.jpg"},
         {key:"long",w:2063,h:1106,file:"long.jpg"},{key:"super_long",w:2959,h:1109,file:"super_long.jpg"},
         {key:"a2",w:2252,h:1559,file:"a2.jpg"}];
const C=function(e,t){const r=(e,t,r,n)=>Math.hypot(e-r,t-n);let n=v[0],o=1/0;
  for(const i of v){const s=r(e,t,i.w,i.h),a=r(e,t,i.h,i.w),u=Math.min(s,a);u<o&&(o=u,n=i)}
  return o>600?"a3s.jpg":n.file}(t,r).replace(/\.(jpg|jpeg|png)$/i,""),
T=I.default[C]||I.default.a3s,
x=`<div id="vlscontent" style="width: ${t}px; height: ${r}px; padding: ${this.padTop}px ...">
     ... <script id="vlsscript">window.VLS_BG_BASE64 = ${JSON.stringify(T)}; var previewWorship = ${p}; ...
```

- Khoảng cách Euclid (`Math.hypot`) giữa (width,height) px và từng cặp (w,h) **và (h,w)** (cho phép xoay khổ), lấy min; nếu **min > 600 px → `a3s.jpg`**; bỏ đuôi file → key → tra map base64, fallback `a3s`.
- **Không có key A4** ⇒ **[I]** A4 (297×210 mm @96 dpi ≈ 1123×794 px) tính ra: a3 = √(448²+301²) ≈ **540 px** (gần nhất, < 600) ⇒ **A4 lấy nền `a3.jpg`**, không phải a3s. Chưa chạy app để xác nhận ảnh hiển thị (**[U]** runtime; phép toán là **[V]**).
- **[C] Drift G1≠G2:** G1 `src\server\vlstpl_engine\template.js:1851-1872` sinh `id="vlscontent"` **không có** `window.VLS_BG_BASE64`, **không có** `<img>/background-image`. `packages/engine` (Next) có **0** match cho `hypot(`, `a3s.jpg`, `VLS_BG_BASE64`. `editor.min.js` có 2 match `VLS_BG` (nơi tiêu thụ biến này). ⇒ **Tính năng nền giấy chỉ tồn tại ở G2**, Wave A so với reference G1 nên `VLS_BG_BASE64 = 0/739` là **đúng cho G1 nhưng không phản ánh app đã ship**.

---

## 3. Inventory trục render — cái gì đã kiểm, cái gì chưa

| Trục | Trạng thái | Bằng chứng |
|---|---|---|
| `lang` qn / nom / songngu | **CHECKED** | L1L2 §6: 281/242/221; **[V]** aggregate `vls2.longsos` = `qn 281, nom 242, songngu 221`; 737 PASS + 7 ERROR-PARITY |
| `kind` tradition / modern | **CHECKED (render)** | 712/712 PASS; 25/32 modern PASS, 7 ERROR-PARITY (id 737,738,741,754,755,758 thiếu placeholder `<danh sách tín chủ (quốc ngữ)>`; 763 `TypeError` rule null). L1L2 §3 |
| `paper` × 5 (A2/A3/A3s/long/super_long) | **PARTIALLY** — chỉ A3s được render | L1L2 §7: "một khổ in (A3s)". **[V]** A2=A3=A3s=long về dữ liệu ⇒ render A3s phủ 4 khổ *cho phần cell*; **super_long = biến thể khác, 0 mẫu nào được render** (style/padding/seal/cpc 50) |
| `cellsPerColumn` (template 30/50 vs runtime `cpc=20`) | **PARTIALLY / NOT CHECKED** | Template: **[V]** 30 (4 khổ) / 50 (super_long). `settingssos.cauHinhIn.cpc=cpcsn=cpcqn=20`; `cellsConfigRuntime` trong Wave A = rỗng ⇒ engine tự chia cột theo 30/50, chưa test override 20 |
| `placeholders` | **PARTIALLY** | L1L2 §6 đếm 80/572/92 và đều PASS; nhưng chỉ 1 hộ, 1 bộ dữ liệu ⇒ chưa chứng minh mọi placeholder có dữ liệu/nhánh rỗng |
| Số người trong hộ | **NOT CHECKED** | **[V]** `vls2.households` = 390, `personCount` min 0 / max **18** / avg **3.31** (bucket 0–2:146, 2–5:123, 5–8:99, 8–18:22). Wave A chỉ dùng hộ `5e77f928cbd52004309293d1` (`personCount: 8`) ⇒ 17/18-người, 1-người, 0-người chưa render |
| `gender` / `tuổi` có hay null | **NOT CHECKED (render)** | **[V]** `vls2.persons` = 21.160: `gender` là **ObjectId ref** 18.733 + **`{}` rỗng** 2.427 (0 doc có `gender.male`/`gender.female`); `birth.year` thiếu/`"0"`/`"00"` = **2.321**; `birth.day` = `""`/`"00"` = **20.907**; `printable:true` = 20.992. Biến thể dữ liệu tồn tại nhưng chưa mẫu nào render với gender null / tuổi null |
| `cold` vs `warm` | **CHECKED (có drift)** | L1L2 §4: warm 744-trong-1-process → PASS 672/FAIL 65; cold → chỉ 9 FAIL ⇒ 56 artefact; hash `2`+`252` = `2c41fb162feb` vs `252` riêng = `c10d7c3afa1b`, tái hiện trên code gốc. Nguyên nhân: `template.js:1453-1479` `scaleCell` sửa `cellStyle.fontSize/margin` |
| `isPreview` true/false | **NOT CHECKED (runtime)** | **[S]** cùng hàm, `isPreview` chỉ vào `var previewWorship` (§2.1). Wave A chỉ `isPreview=false` |
| `isPrintAllInOne`, cờ `settingssos` | **NOT CHECKED** | L1L2 §7 |
| A4 / `option` (custom) | **NOT CHECKED** — không có subdoc | **[V]** 5 subdoc/744 doc, không có `A4`/`option`; A4 dùng chung dữ liệu khổ gần nhất + nền `a3` (§2.3) |

---

## 4. Template có số cell khác A3s? Engine có đọc đúng subdoc?

**[V] Trả lời trực tiếp: 0/744 template có số cell khác A3s.** `counts[p] === counts.A3s` cho mọi p ∈ {A2,A3,long,super_long} trên 712 tradition; 32 modern không có cell (blob identical).

**[V] Nhưng 712/712 template có *metadata/style* khác A3s ở super_long** (cpc 30→50, padding, seal, style từng cell). Nếu Wave A coi "A3s = đại diện 5 khổ" thì đúng cho **số cell**, sai cho **hình thức super_long**.

**[S] Engine xử lý đúng, KHÔNG có CRITICAL "chỉ đọc 1 subdoc":**
- `engine.js:236` đọc `paper` từ `printingConfig` → `engine.js:252` truyền vào `new VlsTemplate(...)` → `template.js:194` `template[this.paper]` → lấy đúng subdoc của khổ đang in.
- `template.js:217-232`: tradition → duyệt `cells` mảng, tạo cell; `template.js:233-236`: modern → `this._cells = cells` (string) — xử lý cả 2 shape.
⇒ Đọc 1 subdoc **là đúng thiết kế** vì mỗi lần render chỉ in 1 khổ; dữ liệu 5 khổ nằm cùng doc.

**Rủi ro thật (không phải "chỉ đọc 1 subdoc"):**
1. **[V]** 712 biến thể super_long (cpc 50, padding/seal/style riêng) **chưa từng được render/so** — parity 737/744 chỉ chứng minh nhánh A3s.
2. **[V]** 32 mẫu modern: HTML hard-code 1587×1123 px, giống hệt cả 5 khổ ⇒ in A2/super_long vẫn ra bố cục A3s, chỉ đổi kích thước trang; cộng token `_PADDING_`/`_FONT-FAMILY_` không được thay ⇒ padding/font mất.
3. **[C]** Nền giấy theo khổ chỉ có ở G2 (`main.prod.js` @2.354.593), **không có trong G1 và không có trong Next** ⇒ Next render ra HTML không nền; nếu so byte với G1 thì vẫn PASS, nhưng so với app đã ship thì thiếu.
4. **[V]** Cold↔warm drift 56/744 (L1L2 §4) chưa xử lý ở tầng gọi engine.

---

## 5. Artifact & cách tái lập

- `scripts/forensics/waveb-b1-schema.mjs` — shape 1 doc (`template.<paper>.cells` mảng/chuỗi).
- `scripts/forensics/waveb-b1-cells.mjs` → `docs/forensics/waveb-b1-raw.json` — 744 dòng: `counts`, `cpc`, `hw`/`hs` (sha1 word/style per paper), `ph`, `kind`, `lang`.
- `scripts/forensics/waveb-b1-modern.mjs` — blob 32 doc: độ dài, width×height, font-size, hash 5 khổ; ma trận bằng nhau pairwise của 712 doc.
- `scripts/forensics/waveb-b1-papermeta.mjs` — padding/seal/cpc per paper.
- `scripts/forensics/waveb-b1-axes.mjs`, `waveb-b1-gender.mjs`, `waveb-b1-stats.mjs`, `waveb-b1-db2.mjs` — trục hộ/người/gender/tuổi + so `vls` vs `vls2`.
- `scripts/forensics/waveb-b1-bgctx.mjs` — trích offset `VLS_BG_BASE64` trong `main.prod.js`.

Chạy lại: `node scripts/forensics/waveb-b1-cells.mjs` (stream, ~70 MB heap), `node scripts/forensics/waveb-b1-modern.mjs`.

**Chưa làm (UNVERIFIED, không claim):** render thật ở A2/A3/long/super_long; render `isPreview=true`; render hộ 0/1/18 người; gender null / tuổi null; đo computed CSS của blob modern; xác nhận ảnh nền A4 hiển thị đúng trong app.
