# TEMPLATE & VISUAL FORENSICS — VLS247 24.7 vs bản port Next

**Agent 4 · ngày 2026-11-26 · chế độ READ ONLY**
Nguồn: app gốc `C:\Users\THHTP\Downloads\vlso247\x\VLSo247`, bundle `C:\Users\THHTP\vls247-next\analysis\main.prod.js`, DB `vls`/`vls2`, port `C:\Users\THHTP\vls247-next`.
Mọi kết luận gắn nhãn **VERIFIED** (đọc/chạy được, có lệnh tái lập) / **INFERRED** (suy ra từ mã, chưa chạy end-to-end) / **UNVERIFIED** (chưa kiểm) / **CONFLICT** (mâu thuẫn với dữ kiện trước đó).

---

## 0. KẾT LUẬN DỨT ĐIỂM

Nguyên nhân bản Next hiển thị lòng sớ **nền trắng** không phải do dữ liệu template, cũng không phải do CSS khung xem trước, mà do **một asset nhúng trong bundle backend gốc + một dòng JS trong editor bundle gốc chưa được port**:

> Nền "vàng + hoa văn" là **5 ảnh JPEG base64** nằm trong module `bg_base64_map.js` của **main process bundle gốc** (`analysis/main.prod.js`, fix offset 1523968), được chọn theo khổ giấy, nhét vào HTML sinh ra dưới dạng `window.VLS_BG_BASE64`, rồi **`editor.min.js` mới gán** `background-image` cho `#vlscontent`; renderer gốc phải `window.eval()` đoạn script ẩn đó và `new VlsEditor().inject()` mới có nền.

⇒ Thuộc khả năng **(b): do CSS/asset của app gốc** (asset = data-URI trong bundle, không phải file ảnh), **không** phải (a) thiếu dữ liệu template, **không** phải (c) không tồn tại trong 24.7.

Bản Next thiếu **đồng thời 3 mắt xích** (mục 5), và thêm một rào chắn thứ 4: iframe preview của Next chạy `sandbox="allow-same-origin"` **không có** `allow-scripts`.

**Hệ quả quan trọng:** bản in PDF của **chính app gốc** cũng **không có** nền vàng — app gọi `includeBackground:!1` khi sinh PDF (`analysis/main.prod.js` fix offset 12472933, dòng 163). Nền vàng là **thuộc tính hiển thị trên màn hình**, không phải thuộc tính bản in.

---

## 1. Asset nền: 5 JPEG base64 trong main bundle — VERIFIED

Module: `"./app/server/vlstpl_engine/bg_base64_map.js"` — export default object 5 khoá, mỗi value `data:image/jpeg;base64,...`.
Vị trí: `analysis/main.prod.js` **dòng 163** (bundle minify, cả file chỉ vài dòng), module bắt đầu **char 1523968**; các khối base64 ở char **1524080 / 1654393 / 1778226 / 1960565 / 2100274** (độ dài 130.307 / 123.827 / 182.331 / 139.695 / 190.815 ký tự).

Giải mã bằng `scripts/forensics/agent4-extract-bg.mjs` → `scripts/forensics/agent4-assets/bg-*.jpg`:

| key | kích thước ảnh | bytes JPEG | khổ giấy tương ứng (mm @96dpi) | mean RGB | ghi chú |
|---|---|---|---|---|---|
| `a3s` | 1776×1134 | 97.711 | 470×300 (A3s) | (247,237,106) | 85,5% pixel "vàng", 1,8% trắng |
| `a3` | 1587×1134 | 92.853 | 420×300 (A3) | ~(247,237,106) | cùng hoa văn, khác tỉ lệ |
| `a2` | 2245×1587 | 136.729 | 594×420 (A2) | (249,240,110) | 86,9% vàng |
| `long` | 2079×1134 | 104.754 | 550×300 (long) | — | — |
| `super_long` | 3024×1134 | 143.094 | 790–800×300 | — | dài nhất |

Kiểm cấu trúc ảnh (`scripts/forensics/agent4-bgshape.py`, Pillow, lưới 6×6 + std biên):
- **std biên 121–182** vs **std giữa 14,5** ⇒ hoa văn/viền tập trung ở 4 mép, ruột là giấy vàng gần phẳng — đúng mô tả "nền vàng + hoa văn", không phải nền trơn.
- `khac` 11–12% + `trang` 1,6–1,8% ⇒ có nét vẽ màu đậm và mảng trắng (chữ/triện in sẵn trên giấy).

## 2. Cách chọn nền theo khổ — VERIFIED

`analysis/main.prod.js`, dòng 163, trong `constructHTML(...)` của `VlsTplTemplate`, ngay sau vòng lặp dựng cột (**char 2353314**):

```js
const v=[{key:"a3s",w:1760,h:1106,file:"a3s.jpg"},{key:"a3",w:1571,h:1095,file:"a3.jpg"},
         {key:"long",w:2063,h:1106,file:"long.jpg"},{key:"super_long",w:2959,h:1109,file:"super_long.jpg"},
         {key:"a2",w:2252,h:1559,file:"a2.jpg"}];
const C=(function(e,t){const r=(e,t,r,n)=>Math.hypot(e-r,t-n);let n=v[0],o=1/0;
  for(const i of v){const s=r(e,t,i.w,i.h),a=r(e,t,i.h,i.w),u=Math.min(s,a);u<o&&(o=u,n=i)}
  return o>600?"a3s.jpg":n.file})(t,r).replace(/\.(jpg|jpeg|png)$/i,""),
  T=I.default[C]||I.default.a3s,
```

- Chọn theo **khoảng cách Euclid gần nhất** giữa (width,height) pixel của template và 5 cặp kích thước; xa quá **600 px** → `a3s`.
- Chỉ có **5 khoá**; `A4` và `option` (custom) **không có ảnh riêng**, rơi về ảnh gần nhất ⇒ **INFERRED:** khổ A4 in ra sẽ mang hoa văn A3/A3s hơi sai tỉ lệ.
- Khổ mm gốc: `getPaperTypeConfig` (main.prod.js dòng 163): A3 420×297, A3s 470×300, long 550×300, super_long 790×300 (A2 594×420).

HTML phát ra (cùng dòng 163, **char 2354593**):

```html
<script id="vlsscript" type="text/javascript">
window.VLS_BG_BASE64 = "<data:image/jpeg;base64,...>";
    var hlcells = [...]; var cells = [...]; var cols = [...];
    var supportedFonts = {...}; var supportedFontSizes = {...};
    var refreshTemplate = "reRenderTemplate"; var fontCells = {...}; var previewWorship = ...;
</script>
```

Đây là **chỗ duy nhất** trong toàn bộ main bundle có chuỗi `VLS_BG_BASE64` (`agent4-bgcount.mjs`: total = 1).

## 3. Nơi gán nền cho tờ sớ — VERIFIED

`scripts/forensics/agent4-assets/dist_editor_editor.min.js` (trích từ `app.asar` entry `dist/editor/editor.min.js`, 43.669 B), **dòng 5, char 39209**:

```js
$("#vlscontent").css({"bow-shadow":"0px 1px 5px 0px rgba(0,0,0,0.2), ..."}),
window.VLS_BG_BASE64 && $("#vlscontent").css({
  "background-image": `url("${window.VLS_BG_BASE64}")`,
  "background-repeat":"no-repeat","background-position":"center","background-size":"cover"})
```

- Đối tượng là `#vlscontent` — chính div tờ sớ do `constructHTML` sinh (`width/height` px, padding lề).
- `background-size:cover` ⇒ ảnh phủ kín tờ, hơi crop so với px gốc (1776 vs 1760).
- Không có bất kỳ CSS nào khác phát ra `background-image` này: `dist/style.css` trong asar và `analysis/dist-style.css` **giống nhau từng byte** (33.191 B, sha256 đầu `bdec2a491589cac3`, grep `background` = **0**).
- Lỗi chính tả `bow-shadow` trong bundle gốc (đáng lẽ `box-shadow`) ⇒ đổ bóng tờ sớ không bao giờ hoạt động; chỉ là chi tiết phụ, giữ nguyên khi port.
- `#vlswsseal` (ô dấu triện) **không** được editor bundle chỉnh gì (grep `vlswsseal` trong editor.min.js = 0 hit) ⇒ ô triện vẫn là `background:lightgrey` như trong HTML engine sinh.

## 4. Renderer gốc: eval thủ công `#vlsscript` — VERIFIED

`<script>` chèn bằng `dangerouslySetInnerHTML` / `innerHTML` **không tự chạy**. Renderer gốc vì thế eval tay, ở **3 chunk** (`scripts/forensics/agent4-assets/asar-dist/`):

`9.renderer.prod.js` char ≈2304, `10.renderer.prod.js` ≈2305, `14.renderer.prod.js` ≈2376 — cùng một đoạn:

```js
componentDidUpdate(){
  const e=document.getElementById("vlsscript"), t="tainguyen-preview-template"===this.props.tab;
  if(e){ const r=e.innerHTML; window.eval(r), window.eval(`var editor = new VlsEditor(); editor.inject(${t});`) }
}
```

và render tương ứng: `a("div",{id:"content-wraper",dangerouslySetInnerHTML:{__html:this.props.template}})`.

⇒ Chuỗi bắt buộc: **HTML có VLS_BG_BASE64 → eval #vlsscript → new VlsEditor() → inject() → editor.min.js gán background-image**. Thiếu bất kỳ mắt nào = nền trắng.

## 5. Bản Next thiếu gì (4 điểm, đủ để trắng) — VERIFIED

1. **Không có `bg_base64_map.js`**: `packages/engine/vendor/server/vlstpl_engine/` chỉ có `cell.js, constant.js, engine.js, exceptions.js, style.js, template.js`. Grep `VLS_BG_BASE64|bg_base64|bgBase64` trong `packages/engine`, `packages/api`, `packages/web` = **0 hit** (`agent4-next-check.mjs`).
2. **HTML sinh không có dòng nền**: `packages/engine/vendor/server/vlstpl_engine/template.js:1863` có `<script id="vlsscript">` nhưng bắt đầu ngay bằng `var hlcells = ...` — **thiếu** `window.VLS_BG_BASE64 = ...` và thiếu cả block `const v=[...]`/`T=I.default[C]` (`agent4-lines.mjs` + đọc trực tiếp 1856–1900).
3. **Không có lớp JS gán nền**: Next không có `VlsEditor`; grep `vlscontent|VlsEditor` toàn `packages/**` chỉ ra 3 hit trong engine `template.js` (1853 `vlscontent`, 1886 `vlscontainer`, 1799 `vlswsseal`) — không có nơi nào set background.
4. **Iframe chặn script**: `packages/web/js/views/editor.js:107` `<iframe class="preview-frame" id="ed-iframe" title="Bản sớ" sandbox="allow-same-origin">`, `:109` `f.srcdoc = state.previewHtml`. Sandbox **không** `allow-scripts` ⇒ dù có dòng `VLS_BG_BASE64` + eval thì script trong srcdoc vẫn không chạy.

Bổ sung: `.preview-frame` có `background:#fff` (`packages/web/app.css:325–326`) — nền trắng phía sau iframe; `--paper:#f7f5f0` (`app.css:8`, dùng ở `:68` `body`) chỉ là nền app shell, **không** phải giấy sớ. Danh sách ảnh trong `packages/web` ngoài node_modules: chỉ `icons/icon-192.png` (5.328 B), `icons/icon-512.png` (14.367 B) — không có texture/hoa văn.

## 6. Phủ định có kiểm soát (không phải dữ liệu, không phải file ảnh)

| Nghi vấn | Kiểm | Kết quả | Nhãn |
|---|---|---|---|
| File ảnh nền trong app | `agent4-asar.mjs` liệt kê 10.569 entry asar; ngoài `node_modules` 89 file | **chỉ 1 ảnh**: `splashscreen.svg` 2.579 B; không có `background.png`/pattern/paper/texture | VERIFIED |
| Ảnh nền trong DLL gốc | `agent4-dllscan.mjs` | `vlslicense.dll` 110.080 B, `printer.dll` 9.216 B: JPEG magic 0, PNG magic 0; `pdfium.dll` có 8 magic JPEG (asset nội bộ của PDFium, không liên quan) | VERIFIED |
| Dữ liệu template chứa nền | `agent4-mongo.mjs` + `agent4-mongo3.mjs` | `longsos` 744 doc; mỗi khổ template chỉ có `cells, paddingTop/Bottom/Left/Right, cellsPerColumn, seal`; `template.A3.cells.style.bgColor` = **0**, `.background` = **0** (cả `vls` và `vls2`) | VERIFIED |
| 763 zip `longsogoc` chứa nền | `agent4-zipstyles.mjs` | 763/763 parse OK, **2.820.225 cell**, style key chỉ `fontName|color|margin|hAlign|vAlign|fontSize`; key chứa bg/image/pattern/khung chỉ có `template.*.seal` (object) | VERIFIED |
| CSS app gốc có nền | asar `dist/style.css` vs `analysis/dist-style.css` | cùng 33.191 B, cùng sha256 prefix, grep `background` = 0 | VERIFIED |
| HTML "chỉ có background:lightgrey" | 739 file `docs/audit/ref/*.json` | `VLS_BG_BASE64` = **0/739**, `data:image` = 0/739, `vlsscript` = 712/739, `lightgrey` = 712/739 | VERIFIED |

⇒ Dữ kiện "HTML engine sinh chỉ có `background:lightgrey`" **đúng với harness**, nhưng **CONFLICT** với app production: bundle gốc có thêm dòng `VLS_BG_BASE64` mà harness không có, vì harness build từ `C:\Users\THHTP\vls247\src` — và `src\server\vlstpl_engine\` **cũng không có** `bg_base64_map.js` (grep `VLS_BG` trong `src/.../template.js` = MISSING; `src` 116.054 B ≠ vendor Next 116.349 B). tức sourcemap/source trích ra **không đầy đủ bằng bundle shipped**: module nền chỉ tồn tại trong `main.prod.js`.

## 7. PDF / bản in: nền trắng là hành vi gốc — VERIFIED

`analysis/main.prod.js` dòng 163, **char 12472933**:

```js
generateSinglePdf(o,h,{chromeBinary:..., noMargins:!0, landscape:!1, includeBackground:!1, pageRanges:g, windowSize:b, ...})
```

- `includeBackground` → `printBackground` (thư viện puppeteer-core nhúng, char 12472933: `void 0!==this.options.includeBackground&&(e.printBackground=!!this.options.includeBackground)`).
- Vì HTML không mang nền (nền do JS gán sau) và `includeBackground:!1` ⇒ **PDF gốc cũng trắng**. Next `packages/api/src/pdf.mjs:102` đặt `printBackground:true` — không tạo ra khác biệt vì HTML không có nền.
- `printer.dll` (9.216 B) + `PdfiumViewer.dll` (115.712 B) ⇒ đường in của app là **PDF → PDFium → máy in**, không phải tự vẽ giấy.
- `settingssos` (1 doc) **không có** tuỳ chọn bật/tắt nền: `cauHinhIn = {paper:"A3s",width:470,height:300,top:20,bottom:2,left:10,right:18,cpc:20,columnDisplay:"flex",flexDirection:"row",cpcsn:20,globalPadding:false,printingPriority:"customer",capitalize:"capitalizeFirst",cpcqn:20}`; các field còn lại chỉ là `isHien*/isIn*` cho nội dung.

⇒ Nếu mục tiêu là "in ra giấy vàng" thì **cả hai bản đều không làm được**; nếu mục tiêu là "xem trước giống app gốc" thì Next thiếu mục 5.

## 8. Loại sớ: tradition vs modern

`vls.longsos` (`agent4-mongo3.mjs`):

- `kind`: **tradition 712**, **modern 32**.
- `lang`: `nom` 242, `qn` 281, `songngu` 221.
- Nhánh modern trong engine **không dựng tờ giấy**: `packages/engine/vendor/server/vlstpl_engine/template.js:1158` `exportToHTMLv2()` → `if (this.worshipType !== 'tradition') { return this.constructHTMLforModernWorship(worshipMetadata); }` (main.prod.js tương ứng char 2341804) — trả về chuỗi cell thô, **không** `#vlscontent`, nên 32 sớ modern **chưa bao giờ** có nền vàng.

## 9. Bản đồ tài nguyên

### 9.1 Font (27 TTF, `...\VLSo247\fonts\`) — VERIFIED

`fonts\nom\` (12): Chu Han Le, Chu Han Nguy, Chu Nom Khai, CN-Hanh Khai, CN-Hanh, **CN-Khai 3.0**, HAN NOM A, HAN NOM B, Han-Nom Gothic, Han-Nom Kai, Han-Nom Minh, Nom Na Tong.
`fonts\qn\` (15): Arial, TaHoMa, Times New Roman, UVN Ban Tay, UVN Banh Mi, UVN Bay Buom, UVN Ben Xuan, UVN Bo Quen, UVN Bui Doi, **UVN But Long 2**, UVN Con Thuy, UVN Da Lat, UVN Hai Long, UVN Han Viet, UVN Nguyen Du.

Đăng ký trong `packages/engine/vendor/server/vlstpl_engine/constant.js` `ALL_FONTS_SUPPORTED`:
- 11 font nôm dùng được, mặc định **`Han-Nom Kai`** (`['nom', true]`); **`CN-Khai 3.0` bị comment** — "opentype.js gây exception với font chữ này" ⇒ 1 TTF chết.
- 14 font qn dùng được, mặc định **`UVN Bo Quen`** (`['qn', true]`); **`UVN But Long 2` bị comment** — "font không nhận với Chorimium" ⇒ 1 TTF chết.
- `FONTSIZES_SUPPORTED`: chỉ **23 = true**, mọi cỡ khác false; `VLSTPL_DEFAULT_FONT_SIZE = 9`.
- Next nhúng font lúc render PDF: `packages/api/src/pdf.mjs:48–68` `fontFaceCss(fontsDir)` quét `fontsDir/nom`, `fontsDir/qn`, `fontsDir` và sinh `@font-face` + `--allow-file-access-from-files` (:34). Lý do ghi rõ ở comment :5–7 — HTML engine chỉ ghi `font-family`, font không có trên máy chủ.
- Bản gốc: font **cài vào OS lúc setup** (nguồn: comment `pdf.mjs`; chưa kiểm registry — UNVERIFIED).

### 9.2 Dấu triện (`seal`) — VERIFIED

- Dữ liệu: `template.<khổ>.seal = {cpos, offset, width, height, x, y}` (px), ví dụ `{"cpos":19,"offset":0,"width":226.771653312,"height":226.771653312,"x":113.385826656,"y":113.385826656}` — 744/744 doc đều có, **không phải ảnh**.
- Render: `template.js:1789` `const sealRegionCells = htmlCells.splice(0,5)` → `template.js:1790–1808`: 2 cell đầu (Thiên, Vận) nằm trên, 3 cell còn lại nằm trong `<div id="vlswsseal" style="display:flex; background:lightgrey; ...">`. Comment 1783–1787: thứ tự cột triện 1.Thiên, 2.Vận, 3.<can năm cúng>, 4.<dấu triện>, 5.<chi năm cúng>.
- ⇒ "dấu triện" là **5 cell chữ Hán** (không có asset hình), ô xám chỉ là khung canh vị trí. Next giữ nguyên y hệt.

### 9.3 Bộ sớ (`bosos`) — VERIFIED

`bosos` = **26** ở cả `vls` và `vls2`; keys `_id, active, cacLongSo, name, createdAt, latestModified, __v`. `vls2.templateSets` = 26 (metadata tương ứng), `vls2.templates` = 744 (`payloadCollection: "longsos"`), `vls2.templateRules` = 762.

### 9.4 Kiểu thiết kế template — VERIFIED (một phần)

- 5 khổ cố định: `A2, A3, A3s, long, super_long` (+ `A4`, `option` khai báo trong constant nhưng **không có trong dữ liệu** 744 doc).
- 3 ngôn ngữ: `nom` 242 / `qn` 281 / `songngu` 221.
- 2 kiểu: `tradition` 712 (dựng tờ giấy + nền) / `modern` 32 (chuỗi cell thô, không tờ giấy).
- Không có field "theme/design" nào khác trong doc lẫn zip: tập key top-level của 763 zip = `lang, placeholders, active, verified, cacBoSo, name, shortUID, template, kind, createdAt, latestModified, __v, ngachCoDinh (700), latestSelected (40)`.

## 10. Nếu muốn Next có lại nền (mô tả, KHÔNG tự tạo hình thay thế)

Bản gốc tạo nền bằng: **ảnh data-URI (asset) + 1 dòng JS của editor**, không bằng CSS tĩnh. Next cần đúng 4 việc, theo thứ tự:

1. Port `bg_base64_map.js` (5 data-URI JPEG) từ `analysis/main.prod.js` char 1523968 vào `packages/engine/vendor/server/vlstpl_engine/`.
2. Thêm vào `template.js` ngay sau `constructHTML` phần chọn nền + dòng `window.VLS_BG_BASE64 = ${JSON.stringify(T)};` bên trong `<script id="vlsscript">` (đối chiếu char 2353314 và 2354593).
3. Gán nền lúc hiển thị: hoặc tái lập `editor.min.js` (gán `background-image` cho `#vlscontent`), hoặc thay bằng CSS thuần trong trang preview (`.preview-frame`/`#vlscontent { background-size: cover; background-position: center }` + `srcdoc` chèn `background-image`).
4. Nếu giữ iframe: thêm `allow-scripts` (hoặc bỏ hẳn iframe, chèn HTML trực tiếp) vì hiện tại script trong `srcdoc` bị chặn.

Không được "vẽ lại" hoa văn bằng CSS/SVG — ảnh gốc là tác phẩm in sẵn; tạo hình khác sẽ sai bản quyền hình ảnh và sai tỉ lệ 5 khổ.

## 11. Phần chưa kiểm (không claim 100%)

- **UNVERIFIED**: chưa render end-to-end app gốc trên Windows (Electron) để chụp màn hình đối chiếu — kết luận dựa trên đọc bundle + asset giải mã, chưa phải ảnh chụp.
- **UNVERIFIED**: chưa chạy `main.prod.js` gốc trong harness (harness hiện có build từ `src`, thiếu module nền) — nên chưa có "golden" HTML *có* nền để diff byte-level với Next.
- **UNVERIFIED**: 27 font có thực sự được cài trong `%WINDIR%\Fonts` của máy này hay không (chỉ suy từ comment `pdf.mjs`).
- **UNVERIFIED**: nhánh in trực tiếp qua `printer.dll`/`PdfiumViewer` có render thêm watermark/nền bằng native hay không (DLL không chứa JPEG/PNG; 9.216 B quá nhỏ để vẽ hoa văn) — **INFERRED** là không.
- **INFERRED**: khổ `A4`/`option` sẽ nhận ảnh gần nhất (A3/A3s) vì map chỉ có 5 khoá.
- Chưa kiểm 16 chunk renderer còn lại ngoài 3 chunk có `vlsscript` (chỉ grep pattern, chưa đọc toàn bộ UI preview/print).

## 12. Tái lập

```powershell
cd C:\Users\THHTP\vls247-next
node scripts\forensics\agent4-extract-bg.mjs              # giải mã 5 JPEG nền
node scripts\forensics\agent4-bgshape.py                  # (PYTHONIOENCODING=utf-8) cấu trúc ảnh
node scripts\forensics\agent4-zipstyles.mjs               # 763 zip × 2,82M cell
node scripts\forensics\agent4-mongo3.mjs                  # kind/lang
node scripts\forensics\agent4-next-check.mjs              # 0 hit VLS_BG trong Next + đếm bgColor
node scripts\forensics\agent4-lines.mjs                   # số dòng các mốc
node scripts\forensics\agent4-slice.mjs                   # đoạn chọn nền trong main.prod.js
node scripts\forensics\agent4-asar3.mjs dist/editor/editor.min.js dist/style.css
node scripts\forensics\agent4-bgcount.mjs                 # đếm điểm gán VLS_BG (1)
node scripts\forensics\agent4-dllscan.mjs                 # quét JPEG/PNG trong DLL gốc
```

Tất cả script chỉ đọc; không script nào ghi vào app gốc, DB hay source Next (chỉ ghi `scripts/forensics/agent4-assets/` và tài liệu này).
