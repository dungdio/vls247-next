# A5 — RENDER ENGINE & EXECUTION (VLS247 / VLS247-Next)

**Phạm vi:** READ-ONLY. Chỉ đọc source + bundle + (dự kiến) MongoDB. Không sửa file nào ngoài báo cáo này.
**Nguồn:**
- Port: `C:\Users\THHTP\vls247-next\packages\engine\vendor\server` (code gốc đã port) + `packages\engine\src` (seam)
- Bundle gốc: `C:\Users\THHTP\vls247-next\analysis\main.prod.js`
- DB: `127.0.0.1:7102`, DB `vls` (gốc) / `vls2` (Next)

**Phân loại:** `[V]`=VERIFIED (đọc trực tiếp code, có file:line) · `[I]`=INFERRED (suy luận từ code, chưa chạy) · `[U]`=UNVERIFIED (chưa kiểm được) · `[C]`=CONFLICT (hai nguồn mâu thuẫn).

**Tình trạng:** bản đầu, ghi sau ~15 tool call; các mục đánh dấu `[U]` cần bổ sung (xem §8).

---

## 1. Call graph đường render

### 1.1 Entry points (service layer)

| # | Hàm | File:line | Ghi chú |
|---|-----|-----------|---------|
| 0a | `renderWorship(longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime={}, fresh=false, lsOrderNo=0, isPreview=false)` | `services/swagger/RenderTemplateService.js:23` | Có lớp cache HTML ở trên engine |
| 0b | `renderTemplate(body)` | `services/swagger/RenderTemplateService.js:52-58` | Gọi `renderWorship` với **6 args** → `isPreview` = `undefined` |
| 0c | `renderMauSo(body)` | `services/swagger/RenderTemplateService.js:199-215` | Preview mẫu sớ; `fresh=true`, `isPreview=true` (`:213`) |
| 0d | `measureTemplateNum` | `services/swagger/RenderTemplateService.js:217-222` | `Engine.instance.freeMemory()` + `estimateNoWorshipsRendered` |
| 0e | `printWorshipPaper(...)` | `utils/printing.js:72` | In thật; gọi `renderWorshipPaper` = **`renderLongso`** (`utils/printing.js:6` import default từ `./renderls`) |

### 1.2 Chuỗi render (một lá sớ)

1. `renderLongso` — `utils/renderls.js:3311` (default export `:3444`)
2. `Promise.all([Loaders.longso(longsoId), loadConfigDefault()])` — `renderls.js:3328-3331`
   `loadConfigDefault` (`renderls.js:144-155`) đọc `Loaders.settings()`, trả `{ printingConfig: cauHinhIn, contentLayout: settings }`
3. `Loaders.liemLuatConfig(shortUID)` — `renderls.js:3333`; thiếu → `throw` `renderls.js:3335`
4. `buildDataOfPlaceholders(name, lang, hoGiaDinhId, placeholders, {contentLayout, printingConfig}, llsConfig, groupPrintingConfig)` — `renderls.js:3342-3346` → `readyDatastructure[tag] = {qn:[], nom:[]}` (dispatch switch `renderls.js:~2840-3245`)
5. `formatCellsCRT(cellsConfigRuntime, lang)` — `renderls.js:3348`; định nghĩa `renderls.js:3286-3296`
6. `dpi` → `common.mm2pixels()` cho width/height/top/bottom/left/right — `renderls.js:3350-3361`
7. Chọn tag danh sách tín chủ theo `kind` — `renderls.js:3372-3373`; sớ khoán = `CELL_PLACEHOLDER_HO_TEN_CON` (`:3375-3377`); rỗng → `throw` `:3381-3385`
8. `membersOfFamily.map(...)` — `renderls.js:3410`; mỗi phần tử gọi `engine.genLsHTML({template, longsoId, name, lang, kind, placeholders}, placeholdersData, cellsCfgRT, printingConfigRT, isPreview)` — `renderls.js:3421-3423`; `Promise.all` — `:3427`
9. `Engine.genLsHTML` — `vlstpl_engine/engine.js:331` → `doGenlsHTML` — `engine.js:234`
10. `new VlsTemplate(flexDirection, fontSz, paper, kind, lang)` — `engine.js:252`
11. `vlstpl.fromJson(template, fontSizeScale).fillup(dataOfPlaceholders).validateAndTuningStaticCells(cellsConfigRuntime)` — `engine.js:255-257`
12. Override kích thước/padding runtime — `engine.js:260-267`; `cellsPerColumn` theo lang — `engine.js:268-274`
13. `editMyCells(cellsConfigRuntime, fontSizeScale).exportToHTMLv2(this, {lsname, lsid, isPreview, placeholders, dataOfPlaceholders, columnDisplay, capitalize})` — `engine.js:278-288`
14. `exportToHTMLv2` — `template.js:1158`
    - modern → `constructHTMLforModernWorship` — `template.js:1159-1162` (thân `:1132-1144`)
    - tradition → dựng cột `template.js:1204-1307` → `validateParamsPresetTemplate` `:1309` (chỉ khi `VALIDATE_PRESET_TEMPLATE==='true'`, `:1333`) → `autoScalingWorshipPaper` `:1312` → `reverse` `:1315` → `constructHTML(reverseCols, actualWidth, actualHeight, this.cells.length, GEN_WHOLE_HTML, worshipMetadata)` `:1318`
15. `constructHTML` — `template.js:1659`; `genCellHTML` — `template.js:1942-1990`; trả `{html, metaBundle}` — `template.js:1909-1921`
16. Quay lại `genLsHTML`: `cellsHook` (đọc-only, có guard try) — `engine.js:340-346`; nếu `!isEmpty(cellsConfigRuntime) && this.allowTemplateWrite !== false` → `updateSpecificTemplate(longsoId, vlstpl.toJson(1/fontSizeScale), vlstpl.paper)` — `engine.js:348-366` → `models/LongSo.js:342-356` (`$set: {["template."+paper]: template}`)
17. Cache HTML: `RenderTemplateService.js:33-43` (save), `:46` (re-read), trả `longsoResult`

**Kết quả trả về khác nhau giữa 2 đường:** `renderLongso` → `{ worships: [{lshtml:{html,metaBundle}, tinchu}], lsname, lslang }` (`renderls.js:3431-3435`); `renderWorship` → **một** datum `{lshtml, lsid, lsname, lslang}` (`RenderTemplateService.js:37-48`). `[V]`

---

## 2. Tham số ảnh hưởng output

| Tham số | Đọc ở đâu | Tác động lên output |
|---|---|---|
| `lang` (`nom`\|`qn`\|`songngu`) | doc LongSo → `renderls.js:3319`, truyền `engine.js:3422` → `VlsTemplate` ctor `template.js:47,137` (`_lang`), getter `wsLang` `template.js:2172-2181` | Chọn nhánh dựng cell: `songngu` `template.js:1724-1743` (2 tiny cell qn+nom, `interactiveCellFonts[].qn/.nom`), `qn` `:1744-1755`, `nom` `:1756-1764`; `estimateSize(engine, this._lang)` `template.js:1195,1215,1267,1288`; CPC theo lang `engine.js:268-274` (`cpcsn`/`cpcqn`); `formatCellsCRT` reshape `style` theo lang `renderls.js:3289-3293`. `[V]` |
| `paper` | `printingConfig.paper` → `engine.js:236`; `new VlsTemplate(..., paper, ...)` `engine.js:252` | Chọn **subdoc** `template[paper]` — thiếu → `VLSTemplatePaperDoesNotExist` `template.js:194-198`; khi retry: `fontSz = getPaperTypeConfig(paper).fontSize[lang]` `engine.js:244`; ghi lại `template.${paper}` khi write-back `engine.js:358`. `[V]` |
| `cellsConfigRuntime` | `formatCellsCRT` `renderls.js:3348` → `validateAndTuningStaticCells` `template.js:566` (gọi `engine.js:257`) + `editMyCells` `template.js:776-814` | Sửa/xoá/chèn cell tĩnh (tradition), merge style + `anchor` (`template.js:783-800`), đánh dấu `_highlightCells`; là điều kiện DUY NHẤT kích hoạt write-back DB `engine.js:348`. Modern: no-op `template.js:810-812`. `[V]` |
| `contentLayoutRuntime` | `RenderTemplateService.js:23,25,29,32` → `renderLongso(..., groupPrintingConfig=...)` `renderls.js:3311`, dùng ở `:3345` | 2 tác động: (a) **cache-key suffix** `hashCode(contentLayoutRuntime)` `:17,25-26` và **force render** `forced = fresh \|\| !!size(contentLayoutRuntime)` `:29`; (b) ảnh hưởng layout nội dung qua `contentLayout` trong `build*` (`cpcByLang` `renderls.js:488`, `buildDiaChi` `:506`, `buildDanhSachGiaTien` `:687`, `buildDanhSachTinChu` `:894`, `buildNgachSo` `:1434`). Không chứa `dpi` cho đường in. `[V]` |
| `isPreview` | `engine.js:234` → meta `:283` → `template.js:1671,1871,1919` | Chỉ đổi **adjustment cell**: preview hiện `ADJUSTMENT_SYMBOL` `template.js:1980-1981`, print ẩn khi margin=0 `:1982-1985`; cờ `previewWorship` nhúng vào HTML `:1871` + `metaBundle.previewWorship` `:1919`. **Không** đổi bố cục/khổ. `[V]` |
| `fontSizeScale` | `engine.js:234,255,278,300,303,313,337,349,358` | Khi `HeightExcessiveError`: `fontSizeScale = 2 - (expected/actual)` `engine.js:300` → render lại `:303`; nhân vào fontSize lúc `fromJson`/`editMyCells` (`style.js:385` `fontSize * fontSizeScale`); khi lưu thì bù `toJson(1/fontSizeScale)` `engine.js:358` (`style.js:242`). `[V]` |
| `cellsPerColumn` (`cpc`,`cpcsn`,`cpcqn`) | `engine.js:236,268-274`; setter `template.js:2054-2056` | Ước lượng chiều cao cột: `columnHeight = Math.ceil(maxHeight * (column.length / this.cellsPerColumn))` `template.js:1837`; check CPC cũ `template.js:925-931` (đang bị comment ở `exportToHTMLv2` `:1205-1209`). `[V]` |
| `padding` (`globalPadding`,`top/bottom/left/right`) | `engine.js:236,262-267`; `fromJson` `template.js:208-211`; `toJson` giữ **origin** `:277-280` | Padding HTML `template.js:1856`; `padTop` dùng cho vùng triện `template.js:1795`; `actualHeight/actualWidth = height/width - pad*` `template.js:1166-1167`. `[V]` |
| `seal` | `fromJson` gán `_seal` `template.js:216`; getter `Object.freeze` `:2141` | `isSealInCol = columnIdx === this.seal.offset` `template.js:1709`; flex width cột `0 0 seal.width` `:1780`, `seal.x/seal.offset` `:1778`; dựng `sealRegionHtml` (5 cell đầu cột) `:1789-1806`; margin `seal.x` `:1809-1812`. **Không có guard** khi `seal` undefined → `TypeError` tại `:1709` — nhưng DB hiện tại 744/744 mẫu đều có `seal.offset` (§8) nên rủi ro chỉ còn ở mẫu import mới. `[V]` |
| `autoAlign` | **Không tồn tại** trong `vendor/server`, `packages/engine/src`, `packages/*` (grep), và **0 hit** trong `analysis/main.prod.js` (so với `scaleCell` 6 hit) | `[U]` — không phải tham số của engine; nếu UI có nhắc thì là khái niệm chết hoặc do client tự căn |
| `dpi` | Render: `contentLayout.dpi` `renderls.js:3350`; In: `worshipLayoutCfgRT.dpi \|\| settings.dpi` `printing.js:77`, `DPI=0` → `throw` `:78-80` | Quyết định mm→px: width/height/lề `renderls.js:3354-3359`; kích thước trang PDF `printing.js:131-132`. Cùng một hệ sớ render ở 2 DPI khác nhau → pixel khác → autoscale khác → HTML khác. `[V]` |

---

## 3. Cold/warm drift — `scaleCell` và state bị sửa

### 3.1 Cơ chế

- `scaleCell(cellStyle, ratio, horVal, verVal)` — `template.js:1453-1480`
  - Sửa **margin**: `cellStyle.margin.top = newMarginTop > 0 ? ... : 0` — `:1462-1465` (clamp 0)
  - Sửa **fontSize**: `cellStyle.fontSize = newFontsize` — `:1479`; `newFontsize <= 0` → `throw new VLSFontSizeNegative(...)` `:1474-1477`
- Callers: `scaleColumn` `template.js:1570,1571,1572` (songngu: cell + qn + nom), `:1589` (nom), `:1608` (qn); `scaleColumn` gọi từ `autoScalingWorshipPaper` `template.js:1409` (chỉ khi `diffHeight<0 || diffWidth<0` `:1400`).

### 3.2 State đó nằm ở đâu (chính xác)

1. `VlsTplTemplate` instance **mới mỗi lần render** — `engine.js:252` (`new VlsTemplate(...)`), `_cells` khởi tạo lại `template.js:115`. → không rò cấp instance. `[V]`
2. Nhưng cell được dựng từ JSON **không sở hữu margin**: `fromJson` → `createCell(cellProperties, fontSizeScale)` `template.js:225` → `style.js:365-394`:
   - `let marginValue = margin;` `style.js:378` → `style.margin = marginValue;` `style.js:388` — **gán nguyên reference**, không clone.
   - `cell.qn.style = createStyle(qnTinyCellStyle, ...)` `cell.js:489`, `.nom` `cell.js:494` — cùng cơ chế.
   → `cell.style.margin` **alias** vào object `template.A3.cells[i].style.margin` mà `Loaders.longso` trả về. `[V]`
3. `fontSize` là primitive (copy qua `* fontSizeScale` `style.js:385`) → **không** ghi ngược lên document. Chỉ **margin** bị ghi ngược. `[V]`

**Kết luận #3.2:** state bị sửa = **object margin lồng trong document LongSo đang nằm trong RAM** (không phải instance, không phải module, không phải prototype), cộng thêm bản ghi DB nếu write-back bật. `[V]`

### 3.3 Trong cùng một request (đa tín chủ)

`renderLongso` truyền **cùng một** biến `template` cho mọi mapped member (`renderls.js:3410-3423`) và chạy **song song** bằng `Promise.all` `:3427`. Mỗi nhánh autoscale với `ratio`/`cwDec`/`chDec` riêng → cùng ghi vào các margin object chia sẻ. `[V]` (code) / `[I]` (kết quả không tất định).

### 3.4 Qua request (cold → warm)

Đường legacy (Electron/backend gốc) bật write-back: `engine.js:348` → `updateSpecificTemplate` `models/LongSo.js:342-356` ghi `template.${paper} = vlstpl.toJson(1/fontSizeScale)`.
`toJson` `template.js:249-289` → `cell.toObject(fontSizeScale)` `cell.js:163-170,379-385` → `style.toObject` `style.js:239-251`:
- `fontSize: Math.round(this.fontSize * fontSizeScale)` `style.js:242` → **được bù**, gần như trở về giá trị gốc (sai số do `Math.round`)
- `margin: this.margin` `style.js:245` → **KHÔNG bù** → margin đã bị `scaleCell` làm nhỏ được ghi thẳng vào DB.

⇒ Mỗi lần render có autoscale + `cellsConfigRuntime` không rỗng: **fontSize ~khôi phục, margin teo vĩnh viễn** (kẹp ở 0 bởi `template.js:1462-1465`). Đây là cold/warm drift thật. `[V]` (cơ chế) / `[U]` (mức độ trên DB thật — xem §8).

Đường Next: `packages/engine/src/index.js:35` `Engine.instance.allowTemplateWrite = false;` (comment `:33-34`: override theo hộ nằm ở `soOverrides`) → write-back **bị tắt toàn cục** ⇒ drift DB không xảy ra ở Next, nhưng drift **trong request** (§3.3) vẫn còn. `[V]`

### 3.5 Trả lời trực tiếp: render A rồi B có làm B sai?

| Kịch bản | Trả lời | Bằng chứng |
|---|---|---|
| A, B cùng hộ, cùng mẫu, cùng request (nhiều tín chủ) | **CÓ** — B (và A) có thể lệch margin so với render đơn lẻ vì ghi đè chéo lên margin object dùng chung; thứ tự hoàn tất không xác định | `renderls.js:3410-3427` + `style.js:388` + `template.js:1462-1465` `[V]/[I]` |
| A render xong (legacy, write-back bật), rồi B render | **CÓ** — B bắt đầu với margin nhỏ hơn A; lặp lại → margin tiến về 0, chữ dồn/cột co sai | `engine.js:358` + `style.js:245` `[V]` |
| A render xong (Next, write-back tắt), rồi B render | **KHÔNG** — `Loaders.longso` dùng `.select({...}).lean().exec()` (`data/loaders.js:30-37`) ⇒ plain object mới mỗi query, không cache document; write-back tắt (`src/index.js:35`) | `[V]` |
| B render rồi A đọc **cache HTML** | **CÓ, sai nặng** — key `${familyId}.${longSoId}.${lsOrderNo}.${suffix}` không có member index / paper / `cellsConfigRuntime`; vòng `forEach` ghi cùng key cho từng tín chủ nên **chỉ tín chủ cuối còn trong cache**, và giá trị trả về là **một object**, không phải `{worships:[]}` | `RenderTemplateService.js:26,33-48` `[V]` |
| A preview (`fresh=true`) rồi B đọc cache | B nhận HTML của **A** nếu cùng key (family/longso/order/suffix) — `cellsConfigRuntime` không nằm trong key | `:26,29,36` `[V]` |

**Hệ quả phụ (shape mismatch):** `renderWorship` trả `{lshtml, lsid, lsname, lslang}` (`:37-39,48`) trong khi mọi consumer hiện có (`printing.js:98,101`) chờ `{worships:[...]}`. Đường in dùng `renderLongso` trực tiếp nên không vỡ; đường API preview/in qua `renderWorship` thì mất toàn bộ danh sách sớ. `[V]` ở service, `[I]` ở endpoint.

---

## 4. Placeholder không nở (`fillup`, `template.js:442-555`)

`fillup(properties)` chỉ chạy nhánh tradition (`:443`); modern → `Logger.debug` rồi `return this` (`:551-553`) — không điền gì. `[V]`

Ba trạng thái dữ liệu, ba hệ quả khác nhau:

| `properties[cell.cellType]` | Nhánh | Hệ quả |
|---|---|---|
| **không có key / `null` / `undefined` / `''`** | else `template.js:523-528`: `runtimeCells.push(cell)` + `_highlightCells.push(...)` | Placeholder **vẫn tồn tại** nhưng rỗng: cell giữ `qn.word/nom.word` từ template (thường `undefined`) → `genCellHTML` `textDisplay = (text \|\| '')` `template.js:1969` → `<span>` rỗng. Không lỗi, không cảnh báo; bị đánh dấu highlight để user thấy. `[V]` |
| **có key nhưng `{qn:[], nom:[]}` (mảng rỗng)** | `_preprocessDataFillup` trả `[]` (`:327-382`) → `each(tripleArr)` `:470` không chạy | Placeholder **biến mất hoàn toàn** khỏi output (không cell nào được push), `placeholderOrigin` không được set (`:515` yêu cầu `tripleArr.length > 0`). Số phần tử `this.cells` co lại ⇒ mọi `cellId` phía sau **lệch**, nên `cellsConfigRuntime` (key = chỉ số) áp vào **sai cell**. `[V]` |
| **có `qn` thiếu `nom` (lang songngu)** | `:363-371` → tuple `[qnWord, undefined, 0]` | Cell có qn, tiny cell nom rỗng (`template.js:1727` dựng với `tncNom.word` undefined). `[V]` |
| **dữ liệu dài → nhiều group** | `group !== currGroup` `template.js:498-511` | Chèn adjustment cell trên/dưới + white cells (`_buildWhiteCellsForPlaceholder` `:391-413`) để ngắt cột; phụ thuộc `latestAboveFakedCell` `:444,456,509` — nếu template thiếu faked cell `pos:'start'` thì `createAdjustmentCell(undefined)` `:509`. `[V]` |

Thêm: `addCellPlaceholder(originPlaceholderCell)` `cell.js:527-539` ném `WrongCellPlaceholderError` nếu cellType static → template lỗi làm hỏng cả lá sớ. `[V]`

**Modern:** thay chuỗi thuần `html = html.replace(rePlh, realData)` `template.js:1141` — `realData === undefined` sẽ in ra chữ **"undefined"** trong lá sớ; không escape; placeholder không có trong template thì im lặng. `[V]`

---

## 5. Toàn bộ try-catch / `.catch()` trên đường render và hậu quả

Số lượng (grep theo file, vendor/server): `template.js` 0 try-catch / 0 `.catch`; `engine.js` 7 / 2; `renderls.js` **88 / 37**; `printing.js` 4 / 0; `RenderTemplateService.js` 1 / 0; `simplecached.js` 0 / 0. `[V]`

### 5.1 `engine.js`
| Vị trí | Bắt gì | Hậu quả khi lỗi bị nuốt |
|---|---|---|
| `:253-317` (bao trọn build + export) | `HeightExcessiveError` → retry với `fontSizeScale = 2-(expected/actual)` `:293-303`; `WidthExcessiveError` → rethrow `:304-310`; `VLSFontSizeNegative` → retry với `fontSz` mặc định `:311-313`; khác → rethrow `:315` | Retry Height có thể **không hội tụ** (mỗi lần scale lại, tối đa `_maxRetry=1` `engine.js:125` cho nhánh fontSz, nhưng nhánh Height reset `retryCounter=0` `:303`). Nếu vẫn lỗi → `throw` "Không thể điền hết dữ liệu..." `:250`. `[V]`/`[I]` |
| `:341-345` `cellsHook` | mọi lỗi hook | Bị nuốt, chỉ log. Với `inspectCells` (`src/index.js:102-130`) → trả danh sách ô **thiếu/không đầy đủ** mà không báo lỗi. `[V]` |
| `:363-366` `.catch` của `updateSpecificTemplate` | lỗi DB | Nuốt: vẫn trả HTML; client tưởng style đã lưu, lần render sau quay lại style cũ. `[V]` |
| `:75-79` `getDefaultFontByLang` | `fontInfo[0]` undefined | Ném lỗi mới (chấp nhận được). `[V]` |
| `:90-95` `loadFontRequired` | lỗi `opentype.loadSync` | **Chỉ log rồi trả `undefined`** → lỗi nổ xa hơn ở `estimateTextSize` với message không liên quan font. `[V]` |

### 5.2 `renderls.js` — nuốt lỗi dữ liệu (nguy hiểm nhất)
- 11 `.catch(() => null)` cho tín chủ: `translateXungHo, translateGender, translatePhapDanh, translateSao, translateVanHan, translateCungMenh, translateYoB, translateMoB, translateDoB, translateNgachSo` — `renderls.js:187-201`
- Địa chỉ cúng: `translateAddress`, `translateYNghe` → `{error: message}` — `renderls.js:260-261`
- Thông tin cúng: `translateNoiCung, translateTuanCung, translateGioCung, translateNgayCungAL, translateCacNgachSo` — `:297-301`
- Chính tiến: 13 hàm (`translateNDC, translateGender, translateYoB, translateYoD, translateMoD, translateDoD, translateHoD, translateTuanCung, translateCacTienMa, translateCacKinhTriTung, translateAnTang, translateHuongTho`) — `:334-348`
- Gia tiến: `translateXungho, translateDoD, translateCacTienMa, translateCacKinhTriTung, translateAnTang` — `:387-392`
- `catch` bao từng `fetch*` → trả `null`/`[]`: `:229, :277, :311, :367, :402`
- `catch` trong các `build*` (trả `{error}` hoặc `null`): `:1815, :1830, :1839, :1848, :1858, :1875, :1885, :1904, :1913, :1922, :1938, :1954, :1970, :1979, :1995, :2011, :2035`

**Hậu quả:** sớ vẫn render, chữ thành **rỗng** hoặc câu **cụt** (mất giới tính → sai xưng hô; thiếu năm sinh → mất tuổi; sao/hạn null khi tuổi <10 hoặc >90, văn hạn <10 hoặc >88 — `:191-192`). Không phân biệt được "placeholder không có dữ liệu" với "dịch lỗi". Không có cờ degraded nào trả về client. `[V]` (cơ chế) / `[I]` (tần suất).

### 5.3 `printing.js`
- `:113-116` lỗi convert PDF → `return null`; `:127` `pdfFiles.filter(item => !!item)` → **trang sớ bị mất mà job in vẫn chạy**, chỉ log. `[V]`
- `:140-...` catch toàn hàm → `addAFailurePrintingTask` (không nuốt, tốt). `[V]`

### 5.4 `RenderTemplateService.js`
- `:205-210` catch quanh `getOldestCustomerId` → ném thông điệp thân thiện, che lỗi DB thật. `[V]`
- `:40-42` `saveToCache` fail → chỉ `Logger.warn`, vẫn trả kết quả không cache. `[V]`

**Tổng kết mục 5:** trên đường render, mọi lỗi dữ liệu/dịch thuật đều bị hạ cấp thành "ô trống" hoặc "chuỗi rỗng"; chỉ lỗi hình học (height/width/fontsize) mới thực sự nổi lên. `[V]`

---

## 6. Shared/global state có thể rò giữa request (API đa tenant song song)

| State | Vị trí | Rò thế nào |
|---|---|---|
| `Engine.instance` (singleton) `_supportedFonts` | `engine.js:100-101,127,139-145,166-179`; `renderls.js:178` `const engine = Engine.instance` | Cache font dùng chung mọi tenant — chỉ là read-mostly, rò dữ liệu không, nhưng `freeMemory()` `:181-188` xoá cache giữa lúc render khác đang chạy → nạp lại font (chậm), không sai output. `[V]/[I]` |
| `engine.allowTemplateWrite` | gán `src/index.js:35`, đọc `engine.js:348` | Cờ **toàn cục**, một tiến trình một giá trị. Nếu cùng process có cả đường legacy cần ghi và đường Next không ghi → không thể tách theo tenant. `[V]` |
| `engine.cellsHook` | `src/index.js:107-128`; `engine.js:340-346` | **Một slot duy nhất** trên singleton; 2 request `inspectCells` đồng thời → hook sau ghi đè hook trước, `collected` của request A nhận cell của request B (cùng longso khác hộ). `[V]` (code) |
| `simpleCached` (node-cache) | `caching/simplecached.js:8` `new NodeCached({stdTTL:0, useClones:false})` | Singleton module, **`useClones:false`** ⇒ object trả về là chính object trong cache (mutate được). Key HTML thiếu `paper`, thiếu member index, thiếu `cellsConfigRuntime` (`RenderTemplateService.js:26`) ⇒ trả sớ **sai hộ/sai mẫu/sai bản sửa**. `[V]` |
| `'sampleCustomerId'` | `RenderTemplateService.js:203-212`, `saveToCache(..., 0)` = TTL vĩnh viễn | Preview mẫu sớ của **mọi** tenant dùng chung một hộ gia đình (hộ cũ nhất trong DB) — dữ liệu hộ của tenant này xuất hiện trong preview của tenant khác. `[V]` |
| `soOverrides` (Next, override theo hộ) | `src/index.js:33-34` (comment), DB `vls2.soOverrides` | **0 document** (§8) ⇒ cơ chế chưa có dữ liệu; khi có dữ liệu, việc áp override nằm ở tầng API ngoài engine (engine nhận `cells` arg). Chưa audit tầng đó. `[V]` |
| `setAccess` / `setLoaders` | `src/index.js:36-45,69-76`; `vendor/server/data/access.js`, `data/loaders.js` | Toàn cục; `renderSnapshot` swap loaders rồi `restore()` trong `finally` (`:69-76`) — **không lock**: 2 `renderSnapshot` song song ⇒ request này đọc records của snapshot kia (hộ A render bằng dữ liệu B). `[V]` (code) |
| `Translator.instance` + `dictSource` | `src/index.js:43-44` | Singleton; `setDictSource` toàn cục, nếu 2 caller init với dict khác nhau thì caller sau thắng. `[V]` |
| Biến module `engine` trong `renderls.js` | `renderls.js:178` | Chỉ tham chiếu singleton — không giữ state riêng. `[V]` |
| Document `template` (margin objects) | `renderls.js:3317,3422` + `style.js:388` | Rò **trong** request (§3.3). Không rò qua request nếu mỗi request đọc document mới. `[V]/[U]` |
| `process.env.VALIDATE_PRESET_TEMPLATE` | `template.js:1333` | Global, đọc mỗi lần render; bật → render chậm + có thể `throw` template "không đạt chuẩn". `[V]` |
| `VlsTplTemplate` instance | `engine.js:252` | **Không** chia sẻ — an toàn. `[V]` |

---

## 7. Nhánh render chưa được audit (cần người/agent khác)

1. `lang` = `songngu` / `qn` / `nom` — đặc biệt `nom` khi thiếu file font: `loadFontRequired` trả `undefined` (`engine.js:83-97`) rồi `estimateSize` dùng font undefined.
2. `paper` ≠ kích thước: `paper` chỉ chọn subdoc template (`template.js:194`) + font default (`engine.js:244`), còn width/height **luôn** lấy mm từ `printingConfig` × dpi (`renderls.js:3354-3359`) ⇒ paper A4 với width A3 không bị chặn. `[V]`
3. `isPreview` true/false (adjustment cell, in vs preview) — chưa render thử đối chiếu.
4. `contentLayoutRuntime` rỗng vs có (force render + layout build*).
5. Số hộ × số thành viên: số sớ = số tín chủ printable (`estimateNoWorshipsRendered` `renderls.js:3255-3281`, `allInOne` `:3267-3270`), nhưng cache (mục 3.5) chỉ giữ 1.
6. Giới tính / tuổi: `translateGender`, `translateSao` (tuổi <10 hoặc >90), `translateVanHan` (<10 hoặc >88) — null im lặng (`:191-192`).
7. Placeholder rỗng (mục 4) — 3 hệ quả khác nhau, chưa có test.
8. `template modern` = HTML blob: `constructHTMLforModernWorship` `template.js:1132-1144` bỏ qua **toàn bộ** layout/scale/seal/style; `editMyCells` và `validateAndTuningStaticCells` là no-op (`template.js:775,810-812`) ⇒ mọi tham số §2 (trừ `isPreview` không áp dụng) **vô hiệu** với sớ modern. `[V]`
9. `exportToHTML` (bản cũ, `template.js:893-1118`) còn tồn tại nhưng không thấy caller trong `engine.js` — dead path cần xác nhận. `[U]`
10. `estimateNoWorshipsRendered` + `Engine.instance.freeMemory()` (`RenderTemplateService.js:217-222`) — đo số sớ có side effect xoá font cache.
11. Đường in A4 `printDanhSach` (`printing.js:154-181`).
12. Đối chiếu `analysis/main.prod.js` (bundle gốc) với vendor: kiểm `autoAlign`, `seal` mặc định, và công thức `scaleCell` có bị sửa khi port không.

---

## 8. Xác minh trên DB thật (script `scripts/forensics/a5-dbprobe*.js`)

Driver: `C:\Users\THHTP\vls247-next\node_modules\mongodb` (không có `mongosh` trên máy). Kết nối `mongodb://127.0.0.1:7102/?directConnection=true`.

| Số liệu | `vls` | `vls2` |
|---|---|---|
| `longsos` | 744 | 744 |
| thiếu `template.A3` / thiếu `template.A3.seal` / seal thiếu `offset` | 0 / 0 / 0 | 0 / 0 / 0 |
| `template.A3.width`, `.height` tồn tại | **0/744** | **0/744** |
| `template.A3.cellsPerColumn` / `.paddingTop` | 744 / 744 | 744 / 744 |
| Tổng cell (unwind `template.A3.cells`) | 376.348 | 376.348 |
| `cells.style.fontSize` min/max/avg | **9 / 9 / 9** | **9 / 9 / 9** |
| `cells.style.margin.top == 0` | **360.270 (95,7%)** | 360.270 (95,7%) |
| cell thiếu hẳn `style.margin` | 32 | 32 |
| `templates` / `templateSets` / `soOverrides` | 0 / 0 / – | 744 / 26 / **0** |

Đọc kết quả:
- `[V]` Rủi ro `TypeError` tại `template.js:1709` **không xảy ra** với dữ liệu hiện tại: mọi mẫu đều có `seal.offset`.
- `[V]` `template.A3.width/height` **không tồn tại trong toàn bộ 744 mẫu** ⇒ `fromJson` luôn rơi về default (`TEMPLATE_DEFAULT_WIDTH/HEIGHT` `template.js:212-213`) rồi bị override bằng px từ settings (`engine.js:260-261`). Nghĩa là "paper size" trên thực tế chỉ chọn template + font default (§2), kích thước do `printingConfig`×dpi quyết định.
- `[V]` `fontSize` **đồng nhất 9** ở cả 376.348 cell — khớp với việc `toJson(1/fontSizeScale)` bù font (`style.js:242`) nên font luôn quay về 9.
- `[I]` **95,7% cell có `margin.top == 0`** + 32 cell mất margin là dấu vết của `scaleCell` clamp-0 (`template.js:1462`) bị tích luỹ. Chưa có baseline "trước drift" nên chỉ là dấu vết, không phải bằng chứng tuyệt đối; nhưng nếu margin gốc là 2,45 (avg hiện tại) thì phân bố lệch hẳn về 0 là bất thường.
- `[C]` Nếu write-back từng chạy (`engine.js:358`), `toJson` sẽ ghi `width` (= `_originWidth` undefined → `this.width` px) vào `template.A3` (`template.js:281`). Trên DB **không có `width` nào** ⇒ hoặc write-back chưa từng chạy với `cellsConfigRuntime` non-empty, hoặc bundle ship đã tắt đường này. Cần đối chiếu bundle (`cellsHook`/`allowTemplateWrite` = **0 hit** trong `analysis/main.prod.js`; `scaleCell` = 6 hit) ⇒ nhiều khả năng bản ship là code **trước** khi thêm 2 khái niệm này. `[I]`
- `[V]` `vls2` là **bản copy 1:1** của `vls` cho `longsos` (mọi aggregate trùng khít) — Next chưa có dữ liệu render độc lập; `vls2.templates` (744) chỉ là catalog trỏ `payloadCollection:"longsos"`, `soOverrides` **rỗng** ⇒ cơ chế override theo hộ (`src/index.js:33-34`) chưa có dữ liệu để kiểm.

## 9. Chưa kiểm / cần bổ sung

- Chạy thực 2 render liên tiếp cùng mẫu để xác nhận margin teo (chưa chạy — READ ONLY, không gọi engine).
- Đối chiếu `analysis/main.prod.js` với vendor để tìm khác biệt thực sự trong `scaleCell`/`fillup` (mới so số hit, chưa so thân hàm).
- `exportToHTML` (bản cũ `template.js:893-1118`) có caller ngoài vendor không.
- Nhánh `lang='nom'` khi thiếu font (`loadFontRequired` trả undefined) — chưa có mẫu nào trong DB dùng `nom` thuần? (chưa query phân bố `lang`).
- Ảnh hưởng thực của `columnDisplay`, `capitalize`, `flexDirection` (từ `printingConfig`/settings) lên HTML — mới đọc khai báo.
- Hành vi `WidthExcessiveError` → rethrow (`engine.js:304-310`): người dùng thấy lỗi thô thay vì gợi ý khổ giấy; chưa kiểm tần suất.
