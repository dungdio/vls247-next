# PRINT-AUDIT — VLS247 (Việt Lạc Sớ 24.7) : PDF / PRINT / HARDWARE

Trạng thái: **v2 (hoàn tất A6)**. Chế độ: READ-ONLY (chỉ file báo cáo này; không sửa source).
Ngày: 2026-11-26. Máy: Windows, DSH native.
Phạm vi: chuỗi in UI→API→service→DLL, PDF engine, khổ/margin/pageRanges, queue/status, settings in, so sánh Next, macOS.

Nguồn đã đọc:
- `C:\Users\THHTP\vls247\src\server\...` (backend, ESM + Babel)
- `C:\Users\THHTP\vls247\src-renderer\app\...` (renderer khôi phục từ sourcemap)
- `C:\Users\THHTP\vls247-next\packages\{api,print-agent}\...` (bản port)

Quy ước nhãn: **VERIFIED** = đọc trực tiếp code; **INFERRED** = suy ra từ code/nhánh xử lý nhưng không chạy được; **UNVERIFIED** = chưa có bằng chứng; **CONFLICT** = hai nguồn mâu thuẫn.

---

## A6.1 Chuỗi in end-to-end (UI → API → service → DLL)

### Bước 0 — vào màn in
| Thành phần | File:line | Ghi chú |
|---|---|---|
| Toolbar "In ngay" / "In danh sách" | `src-renderer\app\containers\PrintPage\index.js:262-271` | `label: 'In ngay'`, `label: 'In danh sách'` |
| Tab chọn máy in | `PrintPage\index.js:105-108` (`tabActive===3 → this.getPrintersOnline()`) | |
| Danh sách máy in online | `PrintPage\index.js:116-128` → `settingsSoApi.getListOnlinePrinters({refresh})` | HTTP `GET /online-printers` |

### Bước 1 — chọn hộ + chọn sớ (chuẩn bị payload)
`PrintPage\index.js:146-157`:
```js
const familiesIds = PrintDataManager.getListFamilyIdPrint();
const longSoIds = unionWith(...).map(longSo => ({ shortUID, id }));
...
for (const familyId of familiesIds)
  for (const longSoId of lsIds) queryData.push({ longSoId, familyId });
const dataRender = queryData.map(({longSoId, familyId}) => ({ longSoId, familyId, contentLayoutRuntime: {} }));
```
→ **tích Descartes hộ × sớ**, không lọc trùng; `contentLayoutRuntime` rỗng ở luồng PrintPage (cấu hình lấy từ SettingsSo).
Bản `SettingPrint` thì dựng `queryData` tương tự nhưng từ `chonInPage.longSoIds/familiesIds` (`src-renderer\app\containers\SettingPrint\index.js:110-120`) và có preview render (`renderTemplateApi.renderTemplate`).

### Bước 2 — chọn máy in + số bản copy
`src-renderer\app\components\UI\Dialog\SelectPrinter.js`
- state: `printerName: ''`, `nCopy: 1` (:23-26)
- radio theo `printers` (:66-78), TextField "Số bản copy" (:79-91)
- nút "In": `onClick={() => handlePrint(this.state.printerName, this.state.nCopy)}` (:100-108), disable khi chưa chọn máy (:105)
- nút refresh: `refreshPrinterList` (:56-58) → `getPrintersOnline(true)`.

### Bước 3 — gọi API in
`PrintPage\index.js:159-165`:
```js
printingApi.printMultipleTemplates({ dataRender, printerName, nCopy: parseInt(nCopy,10) }, (error, data, response) => {
  if (response.body.success) this.props.dispatch(changeGetPrintingProgress(true));
```
→ HTTP `POST /print-cac-long-so` (swagger client `VietLacSoWebApp.PrintingApi`).

Route table (`src\server\router\router.js:123-134`):
```
GET  /printing-status          → printingStatus
POST /print-cac-long-so        → printMultipleTemplates
POST /print-cung-le-dau-nam    → printCungLeDauNam
POST /print-dang-sao-giai-han  → printDangSaoGiaiHan
GET  /online-printers          → getListOnlinePrinters
GET  /all-printers             → getAllPrinters
```

### Bước 4 — controller → service
`src\server\controllers\swagger\Printing.js`
- `printMultipleTemplates` (:29-44): body nguyên xi → `PrintingService.printMultipleTemplates`; lỗi → `res.json({success:false,message:error.message})` (HTTP 200, không set status code — **VERIFIED**).
- `printingStatus` (:9-27): `req.query.printerName`.

`src\server\services\swagger\PrintingService.js`
- `loadPrintingConfig()` (:16-24): `loadSettings()` → `cauHinhIn`, rỗng thì ném `'SettingsSo chưa thiết lập cấu hình in mặc định!'`.
- `printMultipleTemplates` (:33-54): reset counter máy in, `currentPrinterName = printerName`, group theo `printingPriority` (xem A6.4), rồi **for-await tuần tự** từng `{longSoId, familyId}` → `Printing.printWorshipPaper(...)`; cuối cùng `Engine.instance.freeMemory()`; trả `{url:'printing-status'}`.
- `printingStatus` (:70-98): `{total, success, failure, progress, finished}`; `finished = (total !== pending && pending === 0)` (:88).

### Bước 5 — service in
`src\server\utils\printing.js:72-148` `printWorshipPaper(worshipId, familyId, cellsCfgRT, worshipLayoutCfgRT, printerName, nCopies=1)`:
1. `loadSettings()` → `{cauHinhIn, dpi, defaultPrinter}` (:75-76)
2. `rtDPI = worshipLayoutCfgRT.dpi || dpi`; **DPI=0 → throw** `'Chưa nhận được thông tin DPI của client...'` (:77-80)
3. merge `cauHinhIn` + `worshipLayoutCfgRT.cauHinhIn` (:81-82)
4. `renderWorshipPaper(...)` (renderls) → `{worships, lsname, lslang}` (:98)
5. mỗi worship → `HTMLtoPDF.instance.convert(lshtml.html, '<5 số cuối familyId>-<tên tín chủ bỏ dấu>', '<5 số cuối worshipId>-<tên sớ>.<idx>', width, height, [1])` (:101-117); lỗi từng file → `null`, **không chặn** (:113-116)
6. chọn máy in: `printerName || defaultPrinter`; `isPrinterRealyOnline()` sai → throw (:119-124)
7. đẩy queue: `PrintersMonitor.instance.addPDF2Printer(printer, pdf, mm2pixels(width,rtDPI), mm2pixels(height,rtDPI), paper||PAPER_A3S, nCopies)` (:127-139)
8. lỗi bất kỳ → `addAFailurePrintingTask(...).totalTasks++` + throw (:140-147)

### Bước 6 — printer.dll (edge-js)
`src\server\utils\printer.js`
- nạp DLL: `edge.func({assemblyFile: process.env.PRINTER_DLL_DIR || <server>/lib/printer.dll, typeName})` (:247-252); `edge = electron-edge-js` nếu `process.versions.electron`, ngược lại `edge-js` (:22-27). **Lưu ý**: trong cây source `src\server\lib\` **rỗng**, nhưng bản cài đặt có `printer.dll` + `pdfium.dll` + `PdfiumViewer.dll` **ngay cạnh `.exe`** (xem A6.3) ⇒ khi đóng gói phải set `PRINTER_DLL_DIR` trỏ thư mục app, hoặc `lib/` được copy lúc build.
- 2 entry DLL: `Vls.Printer.Printing`, `Vls.Printer.GetPrinterStatus` (:255-256)
- `printPDFFileSync(filePath, printerName, paperSize='A3', copies=1)` → `_printFunc({pathName, printerName, paperSize, copies}, true)` (:278-287); trả `{success, message}`
- `_getPrinters()` → `_supportedPrintersFunc(null,true)` trả map `{tên: online}` (:292-307)
- queue bằng **PubSub-js**, mỗi máy in 1 topic = tên máy in (:351-374): subscribe → `provisionPrintingTask` → kiểm `fs.existsSync(pdf)` → `printPDFFileSync(pdf, printerName, paper, copies)` → `status.success === false` thì `addAFailurePrintingTask`

**VERIFIED**: `width/height` (pixel) được tính và lưu vào `pendingTasks` nhưng **không bao giờ truyền xuống DLL** — `printPDFFileSync` chỉ nhận `pathName, printerName, paperSize, copies` (`printer.js:281-286`). Khổ giấy thực tế do DLL quyết định theo `paperSize` alias (`'A3'|'A3s'|'long'|'super_long'|'A2'|'A4'`).

---

## A6.2 PDF: engine nào, khổ giấy, margin, pageRanges, output

`src\server\utils\html2pdf.js` chứa **hai** implementation; **default export là bản puppeteer** (`AnotherHtml2Pdf`, :131-233, `export default AnotherHtml2Pdf` :233) nên `HTMLtoPDF.instance` = puppeteer singleton.

### Nhánh thực thi (puppeteer) — VERIFIED
- launch 1 lần: `puppeteer.launch({headless:true})` — KHÔNG set `executablePath` (:151-154) → dùng Chromium puppeteer tải kèm, không dùng Chrome hệ thống.
- `page.setViewport(1366×768, isLandscape:true)` (:210-214) — viewport landscape nhưng PDF `landscape:false` (:221).
- `page.setContent(html)` (:216) — nội dung HTML lấy từ engine, **không chèn CSS in, không chờ `document.fonts.ready`** (:216-225). → font phụ thuộc font đã cài trên máy (xem A6.6).
- `page.pdf({path, displayHeaderFooter:false, landscape:false, width:`${width}mm`, height:`${height}mm`, pageRanges: genPages2Print(pageRanges)})` (:218-225)
- **margin: không truyền** → dùng mặc định printToPDF của Chromium. (UNVERIFIED giá trị thực; cần in thử đo lề.)
- `pageRanges`: `genPages2Print` (:179-189) — mảng 1 phần tử → `"1"`, 2 phần tử → `"a-b"`, ngược lại `''` = tất cả. Luồng in sớ luôn truyền `[1]` (`printing.js:110`) → **chỉ trang 1**; luồng in danh sách truyền `null` → tất cả (`printing.js:167`).
- output dir: `path.join(os.tmpdir(),'VLS','pdfout')` (:137) — `%TEMP%\VLS\pdfout`.
- tên file: `` `${personName}.${tenSo}.${DD-MM-YYYY-HH-mm}.${width}x${height}.pdf` `` (:170-177), bỏ whitespace trong personName/tenSo.
- HTML tạm: `%TEMP%\VLS\htmlout\<uuid>.html` (chỉ ở nhánh chrome-headless-render-pdf).
- `page.close()` sau mỗi PDF, browser giữ nguyên (:206-226). Không unlink PDF sau khi in (file tích trong %TEMP%).

### Nhánh cũ `Html2Pdf` (chrome-headless-render-pdf) — VERIFIED nhưng KHÔNG dùng (dead code)
`html2pdf.js:44-123`: `RenderPDF.generateSinglePdf(htmlFileUri, pdfFilepath, {chromeBinary, noMargins:true, landscape:false, includeBackground:false, pageRanges, windowSize:[1366,768], paperWidth: mm2inches(width), paperHeight: mm2inches(height), printErrors:true, printLogs:false})` (:105-115).
- `noMargins:true` (:107) — khác nhánh puppeteer.
- `includeBackground:false` (:109).
- `detectChromePath()` chỉ dò `%LOCALAPPDATA%\Chromium\Application\chrome.exe` (:18-23); macOS/*nix để thư viện tự dò (comment :40).
- `mkdirp` tạo `pdfout`, `htmlout` (:61-67).

### Khổ giấy (mm) — nguồn duy nhất
`getPaperTypeConfig(name)` trong `src\server\models\SettingsSo.js:44-119`:

| paper | width | height | font qn/nom/songngu |
|---|---|---|---|
| A3 | 420 | 297 | 9/23/10 |
| A3s | 470 | 300 | 9/24/10 |
| long | 550 | 300 | 15/24/10 |
| super_long | 790 | 300 | 24/24/10 |
| A2 | 600 | 420 | 35/35/15 |
| A4 | 297 | 210 | 6/13/5 |
| default | 470 | 300 | 9/24/10 |

Hằng số: `src\server\vlstpl_engine\constant.js:226-232` (`PAPER_A3='A3'`, `PAPER_A3S='A3s'`, `PAPER_LONG='long'`, `PAPER_SUPPER_LONG='super_long'`, `PAPER_A2='A2'`, `PAPER_A4='A4'`, `PAPER_CUSTOMIZE='option'`).

Đơn vị: layout engine tính bằng **px** (`renderls.js:3360-3375`: `width: common.mm2pixels(printingConfig.width, dpi)` … top/bottom/left/right), còn PDF nhận **mm** (`html2pdf.js:218-224`) và `addPDF2Printer` nhận **px** (`printing.js:131-132`).

Công thức (`src\server\utils\common.js`):
```js
const mm2inches = (amount) => 0.0393700787 * Number.parseFloat(amount);   // :803
const mm2pixels = (amount, dpi) => mm2inches(amount) * dpi;              // :818
const pixel2mm = (pixcel, dpi) => inches2mm(pixcel / dpi);               // :826
```
⇒ khổ A3s 470mm @96dpi = 1776px; 300mm = 1134px. `pixel2mm(999,96)` ≈ 264.29mm, `pixel2mm(666,96)` ≈ 176.21mm (khớp số default trong `SettingsSo.addNew()`).

---

## A6.3 "Gửi sang máy in": cơ chế thật (ĐÃ XÁC MINH BẰNG BINARY)

Bản cài gốc `C:\Users\THHTP\Downloads\vlso247\x\VLSo247\` chứa đủ bộ — **VERIFIED**:
```
printer.dll        9.216 B     ← C# assembly, .NET Framework 4.5.2, type Vls.Printer.*
pdfium.dll        15.145.984 B ← native PDFium (render PDF → bitmap)
PdfiumViewer.dll     115.712 B ← wrapper PdfDocument/PdfPrintMode
```

Strings metadata trong `printer.dll` (trích bằng `[Text.Encoding]::ASCII` + regex, không chạy code):
```
Vls.Printer.Printing+<Invoke>d__1        (async Invoke của edge)
Vls.Printer.GetPrinterStatus+<Invoke>d__0
PdfiumViewer            PdfDocument        CreatePrintDocument     PdfPrintMode
System.Drawing.Printing PrinterSettings    get_PrinterSettings     get_DefaultPageSettings
set_PrinterName  set_PaperSize  get_PaperSizes  set_Copies  set_Landscape  get_PaperName
PaperSizeCollection     GetPrinters        GetPrinterStatus        SupportedPrinters  _PRINTERS
TargetFramework: .NETFramework,Version=v4.5.2     Company: VLS-Software
PDB: C:\Users\muoi\source\repos\printer\printer\obj\x64\Releasex64\printer.pdb
```

⇒ **Chuỗi render/in thật**: `PDF file` → **PdfiumViewer `PdfDocument.Load` + `CreatePrintDocument(printMode)`** → `PrintDocument.PrinterSettings.PaperSize = <chọn theo get_PaperName trong PaperSizes>` , `.Copies`, `.Landscape` → GDI `PrintDocument.Print()` → driver Windows.
- **Không có Chromium, không có WMI** trong đường in: `GetPrinterStatus`/`GetPrinters` lấy từ `PrinterSettings.InstalledPrinters` (System.Drawing.Printing), không phải `Win32_Printer`. (INFERRED từ việc DLL không tham chiếu `System.Management`.)
- `PrintDocument` in **đồng bộ, blocking**; `printPDFFileSync` gọi `edge.func(..., true)` (sync) nên mỗi tờ chặn event loop của Electron main (đo được: không). `INFERRED`.
- Khổ giấy: DLL nhận `paperSize` **string alias** rồi so khớp `PaperName` trong `PaperSizes` của driver (`get_PaperName`, `PaperSizeCollection`). Nếu driver không có tên đó (vd `A3s` 470×300, `long` 550×300 là khổ **custom**) ⇒ **có thể fail hoặc rơi về khổ mặc định** — cần driver khai báo form custom. `UNVERIFIED` hành vi khi thiếu.
- **width/height px không xuống DLL** (`printer.js:281-286`) — khổ do tên `PaperName`, không do kích thước. Khớp với việc PDF đã được render đúng mm từ Chromium.

### Những gì chỉ còn trong comment (dead code) — VERIFIED
`src\server\utils\printer.js`: `require('pdfium')` comment (:16); GhostScript4JS + `node-printer` chỉ còn trong khối comment (:14-20, :64-156). Bản gốc **đã bỏ** hướng in raw/native, chuyển hết sang DLL.

### Hàng đợi, trạng thái, lỗi
- **Hàng đợi**: PubSub-js topic = tên máy in, subscribe cho mọi máy in (`printer.js:351-374`); mỗi `addPDF2Printer` → publish → in **ngay trong callback**, không worker nền. "Queue" chỉ là mảng `pendingTasks` + đếm.
- **Trạng thái**: `getPrintingProgress` = `1 - pending/total` (`printer.js:550-567`) — tiến độ **đẩy việc**, không đọc spooler Windows. Máy in kẹt giấy vẫn báo finished (`INFERRED`).
- **Lỗi giữa chừng**: PDF convert lỗi → bỏ qua, vẫn in phần còn lại (`printing.js:113-116,127`). `printWorshipPaper` throw (printer offline / DLL fail) → vòng `for-await` ở `PrintingService.js:47-50` **không try/catch** ⇒ **dừng cả lô**, controller trả `{success:false}`, các hộ sau không được in.
- `addPDF2Printer` trả giá trị `PubSub.publish` (boolean), không phải "in xong" (`printer.js:468`).

---

## A6.4 In nhiều hộ / nhiều sớ

`PrintingService.js:33-54` (VERIFIED):
```js
const { printingPriority } = await loadPrintingConfig();   // 'customer' | 'worship'
if (printingPriority === 'worship')      data = groupBy(dataRender, 'longSoId');
else if (printingPriority === 'customer') data = groupBy(dataRender, 'familyId');
else throw new Error(`Không hỗ trợ cấu hình in "${printingPriority}"`);
const dataRenderOrder = flatten(values(data));
```
- `groupBy` của lodash giữ **thứ tự key xuất hiện đầu tiên**, nên thứ tự in = thứ tự nhóm theo sớ (worship) hoặc theo hộ (customer), trong nhóm giữ thứ tự payload.
- `worship` → in hết các hộ cho **từng sớ**; `customer` → in hết các sớ cho **từng hộ**.
- Progress: `resetCounters` trước lô (:35) → `totalTasks` = số PDF đã đẩy; route `GET /printing-status` (`controller` → service :70) và **WebSocket** `printing-status` (`src\server\socket-io\index.js:71-89`, đẩy `printing-progress` mỗi **300ms** tới khi `finished`).
- UI: `PrintPage\TabPreview.js:133,136` và `SettingPrint\index.js:300,303` emit `'printing-status'` với `printerName`.
- Một điểm bất đối xứng: `PrintingService` giữ `currentPrinterName` module-level (:14,36) để fallback khi client không truyền printerName (:77).

---

## A6.5 Settings in

### Schema thật
`src\server\models\SettingsSo.js:441-482` — `cauHinhIn: {type:{}, default:{...}}`:
```
paper: PAPER_A3                        // default schema = A3, nhưng addNew() dùng A3s (xem dưới)
width/height/top/bottom/left/right     // pixel2mm(<px>, 96) — đơn vị mm
cpc, cpcsn, cpcqn                       // số "từ"/cột tối đa = 100 (TEMPLATE_DEFAULT_MAX_WORDS_PER_COLUMN)
globalPadding: false                   // true = dùng padding global thay local
flexDirection: 'column'
columnDisplay: 'flex'
printingPriority: 'customer'            // 'customer' | 'worship'
capitalize: 'capitalizeAll'            // 'capitalizeAll' | 'capitalizeFirst'
```
Ngoài `cauHinhIn`: `dpi: Number (min 0, required)` (:485-489), `defaultPrinter: String` (:494-496), `fontChuMacDinh` (:499-501), `tenThayCung`/`loaiThayCung`, `ngayCungMacDinh`, `gioCungMacDinh`, `noiCungMacDinh`.

`addNew()` (:590-620) ghi đè default: `paper: PAPER_A3S`, width/height/padding = `pixel2mm(TEMPLATE_DEFAULT_*, 96)` với `TEMPLATE_DEFAULT_WIDTH=999`, `HEIGHT=666`, `PADDING_TOP=20`, `BOTTOM=7`, `LEFT=20`, `RIGHT=20` (`vlstpl_engine\constant.js:157-179`), `VLSTPL_DEFAULT_DPI=96` (:157).
→ mm: 999px/96*25.4 ≈ **264.3mm**, 666px ≈ **176.2mm**, padding top 5.29mm, bottom 1.85mm, left/right 5.29mm. (INFERRED phép đổi; công thức `common.pixel2mm` — chưa đọc, cùng quy ước 96dpi theo hằng số.)

`update()` merge `cauHinhIn` cũ + mới (:625-645) và cache qua `simplecached` key `'settings'` (post hook :513-516); `loadSettings()` đọc cache, miss thì nạp lại (:700-716). → **sửa DB tay sẽ không có hiệu lực cho tới khi restart** (INFERRED).

### UI cấu hình in (không phải container `SettingPrint`)
Container `SettingPrint` (`src-renderer\app\containers\SettingPrint\index.js`) là **màn xem trước + in**, không phải form cấu hình. Form thật: `src-renderer\app\components\SettingPage\TabTongQuan\CauHinhInSo.js`:
- chọn khổ giấy: radio `A3 29.7 x 42 cm` (:164), `A3s 30 x 47 cm` (:211), `long`, `super_long`, `A2` — mỗi lựa chọn reset width/height/padding theo `getPaperTypeConfig` phía client (`changeCauHinhIn('paper', PAPER_NAME_*, true)` :160,207,251,295)
- "Tự động dãn chữ" (:124 = `columnDisplay`), "Cho phép chỉnh lề" (:142 = `globalPadding`), `DPI: {dpi}` chỉ hiển thị (:131 — không sửa được từ UI), padding top/bottom/left/right (:181,226,270,315)
- `dpi` lấy từ settings, không có input → DPI do lúc setup/máy in quyết định.

Chưa thấy UI đổi `printingPriority`/`defaultPrinter` trong `CauHinhInSo.js` (grep chỉ ra `cauHinhIn`/`dpi`) → **UNVERIFIED** vị trí UI (có thể ở tab khác hoặc chỉ set qua API `POST /settings-so`).

### Giá trị hiện tại trong DB "vls"
**UNVERIFIED / BLOCKED**: máy này không có `mongod`/`mongosh` trong PATH, không có service Mongo (`Get-Service *mongo*` rỗng). Không đọc được `settingssos` thật. Cần: chạy app gốc (nó bundle mongod ở `LICENSE_FOLDER`) hoặc dump `vls` rồi `BSON` decode.

---

## A6.6 Preview (HTML) vs PDF vs bản in thật

| Khía cạnh | Preview (renderer) | PDF (puppeteer) | Bản in thật (DLL) |
|---|---|---|---|
| Nguồn HTML | `engine.genLsHTML(..., isPreview=true)` | cùng engine, `isPreview=false` (`printing.js:98`) | PDF do Chromium render |
| Khổ | px theo `printingConfig` | `width`×`height` **mm** | `paperSize` alias (`A3s` mặc định nếu thiếu) |
| Scale | zoom UI (`this.zoom=0.7` SettingPrint) | 1:1 mm, không `scale` option | phụ thuộc driver + khổ giấy chọn trong DLL |
| Margin | padding trong HTML (px) | HTML padding + margin mặc định Chromium (không set) | lề máy in/driver |
| Font | font hệ thống của máy renderer | font hệ thống của **máy chạy backend** (cùng máy) — HTML engine **không có `@font-face`** | như PDF |
| Background | CSS | `printBackground` không set (mặc định false ở puppeteer) | như PDF |
| Số trang | n/a | `pageRanges:[1]` cho sớ → **cắt trang 2+** | 1 tờ |

### Đã giải toả CONFLICT: HTML gửi Chromium KHÔNG có `<head>`/CSS ngoài — VERIFIED
`vlstpl_engine\constant.js:12`: `export const GEN_WHOLE_HTML = false;`
`template.js:1888-1901` chỉ dựng `wholeHtml` (`<!DOCTYPE html><head><meta charset><link rel=stylesheet href=VLSTPL_EDITOR_CSS><script …>`), nhưng `constructHTML` dùng default `wholeHtml = tplConst.GEN_WHOLE_HTML` = **false** → nhánh wholeHtml **không chạy**.
⇒ HTML sang Chromium là **fragment** (body + style inline của template), **không** `@page`, **không** `link`, **không** `script`. Layout/khổ do `width/height` của `page.pdf` + padding mm quyết định.
Hệ quả: CSS/JS từ Dropbox (`constant.js:14-30`: `https://dl.dropboxusercontent.com/s/...jquery-3.3.1.js`, `...editor.min.js`, `...vlseditor.min.css`) hiện **không ảnh hưởng đường in**; chỉ là bom hẹn giờ nếu ai bật `GEN_WHOLE_HTML=true` — khi đó bản in phụ thuộc mạng Internet và Chromium puppeteer sẽ chờ tải (không có timeout tường minh).
`FONTNAMES_SUPPORTED = mapValues(ALL_FONTS_SUPPORTED, f => f[1] || false)` (`constant.js:83`); `VLSTPL_DEFAULT_FONT_SIZE = 9` (:146), `FONTSIZES_SUPPORTED` (:85).

**Không kiểm được trên máy này**: (a) output PDF thực tế & lề, (b) bản in giấy thật, (c) font Hán Nôm có đúng glyph hay fallback, (d) tốc độ/kích thước PDF.

---

## A6.7 So với bản Next

| Hạng mục | Bản gốc (vls247) | Next (`packages/*`) | Đánh giá |
|---|---|---|---|
| HTML→PDF | puppeteer (Chromium bundled), `html2pdf.js:203-230` | Playwright chromium, `channel:'chrome'` → fallback `'chromium'` (`packages\api\src\pdf.mjs:31-41`) | Next chắc hơn (fallback), gốc hard-code 1 engine |
| Font Hán Nôm | không nhúng, dựa font cài sẵn | **sinh `@font-face`** từ `VLS_FONTS_DIR` + `document.fonts.ready` (`pdf.mjs:51-72, 86-96`) | Next **giữ được** + sửa lỗi font; gốc dễ fallback sai chữ |
| Khổ giấy | `getPaperTypeConfig` trong model (SettingsSo.js:44-119) | `PAPER_MM` copy cứng (`pdf.mjs:19-26`) | Trùng số; Next mất ràng buộc font-size theo khổ |
| Margin | không set (Chromium default) | `margin: {0,0,0,0}` tường minh (`pdf.mjs:101`) | Next tường minh, dễ đoán |
| Background | không set (false) | `printBackground: true` (`pdf.mjs:102`) | **Khác hành vi** — nền màu sẽ in ở Next, không in ở gốc |
| pageRanges | `[1]` cho sớ, `null` cho danh sách | không hỗ trợ (render cả tài liệu) | Next thiếu "chỉ trang 1" |
| Nơi render | trong Electron main/server local | API server riêng (`server.mjs:19,88-91`, `VLS_FONTS_DIR` thiếu → 503 `PDF_UNAVAILABLE`) | Next tách tiến trình; gốc cùng máy |
| Gửi máy in | `printer.dll` qua edge-js, đọc `GetPrinterStatus` (map tên→online), truyền `paperSize` alias | `Start-Process -Verb PrintTo` qua `powershell.exe` (`packages\print-agent\src\agent.mjs:45-51`), timeout 120s; comment :44 "Không dùng printer.dll (chưa dịch ngược)" | **Next mất khả năng chọn khổ giấy ở tầng lệnh in** — driver Windows tự quyết theo khổ mặc định; gốc ép `A3s/A3/long/...` qua DLL |
| Trạng thái in | PubSub, `progress = 1 - pending/total`, WS 300ms | polling claim; `POST /jobs/:id/result {ok,pages|error}` (`agent.mjs:90-101`) | Next báo được cả `error`; gốc chỉ đếm PDF đã đẩy, không biết spooler |
| Hàng đợi | in đồng bộ trong callback PubSub, PubSub theo topic tên máy in | Mongo queue + `claim` nguyên tử (`queued→claimed`, 204 = rỗng), `--interval 2000ms`, `--once` | Next bền hơn (agent chết không mất job, có `claimedAt`); gốc mất job nếu app tắt |
| Agent đa máy in | 1 process, nhiều topic | `--tenant` (1 agent = 1 thầy), `--printer` override `job.printer` (`agent.mjs:79,86`) | tương đương, tường minh hơn |
| Dry-run | không có | `--dry-run` ghi `.json` + magic `%PDF` (`agent.mjs:72-84`) | Next có đường nghiệm thu không cần máy in |
| Cấu hình in | `cauHinhIn` trong Mongo + cache `'settings'` | chưa thấy model (ngoài scope A6) | — |

---

## A6.8 Phải làm lại trên macOS (chỉ nêu, không thiết kế)

1. **In**: `printer.dll` (.NET + PdfiumViewer + System.Drawing.Printing) **không chạy** trên macOS — .NET Framework 4.5.2 + GDI+ Windows-only. Thay bằng `lp`/CUPS in **thẳng PDF** (`lp -d <printer> -o media=<Ten> -o copies=N`), hoặc helper Swift PDFKit. Bỏ luôn bước render bitmap.
2. **Khổ custom**: Windows dựa vào `PaperName` do driver khai báo; CUPS dùng `media=Custom.WxH` hoặc PPD page size → phải map 6 alias (`A3/A3s/long/super_long/A2/A4`) sang media size, nếu không sẽ rơi về A4.
3. **Chromium in**: bỏ `%LOCALAPPDATA%\Chromium\Application\chrome.exe`; puppeteer/Playwright tải Chromium arm64/x64 riêng, thêm `--allow-file-access-from-files` (Next đã làm).
4. **PDFium**: không cần nữa nếu in thẳng PDF qua CUPS (khuyến nghị). Chỉ cần nếu muốn đếm trang/preview → dùng `pdfium` npm native hoặc `mutool`.
5. **Font Hán Nôm**: phải nhúng `@font-face` (như Next) hoặc cài font hệ thống — macOS không có sẵn font Nôm.
6. **DPI**: `settings.dpi` chỉ dùng để đổi mm→px cho layout HTML; PDF dùng mm nên DPI chỉ ảnh hưởng engine layout, không ảnh hưởng lệnh in.
7. **Đường dẫn**: code đã dùng `os.tmpdir()` (portable). `%TEMP%\VLS\...` chỉ là chuỗi comment.
8. **Trạng thái in**: thay `1 - pending/total` bằng đọc `lpstat -o <printer>` để biết job thật.

---

## A6.9 UNVERIFIED + blocker

| # | Điều chưa xác minh | Vì sao | Cách gỡ |
|---|---|---|---|
| 1 | Giá trị `cauHinhIn`, `dpi`, `defaultPrinter`, `printingPriority` trong DB `vls` | không có mongod/mongosh/service trên máy | chạy app gốc hoặc dump `vls` rồi decode |
| 2 | Lề PDF thực tế (Chromium default margin) | không set `margin` trong `page.pdf` và chưa render thử | render 1 sớ, đo bằng `pdfinfo`/`readMediaBox` |
| 3 | ~~Nội dung `printer.dll`~~ → **ĐÃ GIẢI**: .NET 4.5.2 + PdfiumViewer + System.Drawing.Printing; `PaperSize` theo `PaperName`, `Copies`, `Landscape`; không WMI | binary có trong bản cài, chỉ thiếu source C# | đóng (source: `C:\Users\muoi\source\repos\printer\` — không có trên máy này) |
| 4 | Hành vi khi driver **không có** form `A3s/long/super_long` (khổ custom 470×300, 550×300, 790×300) | chưa in thử | tạo form custom trong driver rồi in 1 sớ mỗi khổ |
| 4b | Nạp DLL trong runtime này | `src\server\lib\` rỗng → đường dẫn `lib/printer.dll` của `printer.js` **không tồn tại trong cây source**; bản cài đặt DLL cạnh `.exe`, không trong `lib/` | xác nhận `PRINTER_DLL_DIR` trong config bản cài |
| 5 | ~~Giá trị `VLSTPL_EDITOR_CSS`~~ → **ĐÃ GIẢI**: là URL Dropbox, và `GEN_WHOLE_HTML=false` nên không dùng | — | đóng |
| 6 | UI đổi `printingPriority` / `defaultPrinter` | grep chưa thấy trong `CauHinhInSo.js` | đọc toàn bộ `SettingPage` |
| 7 | Bản in giấy thật (canh lề, cỡ chữ, glyph Nôm) | không có máy in thật trong phiên này | in thử trên máy đích |
| 8 | ~~Next `print-agent` chi tiết~~ → **ĐÃ GIẢI**: `agent.mjs:1-134` đã đọc, xem A6.7 | — | đóng |
| 9 | Cron/scheduler in tự động (nếu có) | chưa grep `schedule`/`cron` trong server | grep 1 lần |

**Blocker cứng để tái lập bản in trên máy này**: (a) **không có Mongo đang chạy** nên không có `cauHinhIn`/`dpi`/`defaultPrinter`; (b) **không có máy in thật** để đối chiếu lề/khổ; (c) không có **source C#** của `printer.dll` (chỉ có binary, PDB path `C:\Users\muoi\source\repos\printer\`). Mọi kết luận về "bản in giấy" trong file này là **INFERRED từ code/binary**, không phải đo.

---

## OPEN (việc còn lại của audit)
- [x] đọc `packages\print-agent\src\agent.mjs` → bảng A6.7 đã điền
- [x] hằng số `VLSTPL_EDITOR_CSS`, `GEN_WHOLE_HTML`, `FONTNAMES_SUPPORTED` → A6.6 đã giải toả (GEN_WHOLE_HTML=false)
- [x] `common.js` mm2pixels/pixel2mm/mm2inches → A6.2
- [x] xác định `printer.dll` → PdfiumViewer + System.Drawing.Printing (strings binary)
- [ ] `renderds.js` → `GenCungLeDauNam.js` / `GenDangSaoGiaiHan.js` (HTML danh sách, A4 cứng) — chi tiết layout danh sách
- [ ] grep `schedule|cron` trong `src\server` (in tự động theo lịch?) — chưa chạy được do glob `src\server\*.js` không khớp entry (không có `src\server\index.js`)
- [ ] đọc `PrintDataManager` để chốt nguồn `familiesIds/longSoIds`
- [ ] đọc `CauHinhInSo.js` toàn bộ để tìm UI `printingPriority`/`defaultPrinter`
