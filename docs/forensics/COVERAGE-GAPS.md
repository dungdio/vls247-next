# COVERAGE-GAPS — Kiểm kê phần chưa được khảo sát (WAVE C2)

> Red-team, read-only. Mọi số đo lấy từ bản cài `C:\Users\THHTP\Downloads\vlso247\x\VLSo247`, Mongo `127.0.0.1:7102`, và `C:\Users\THHTP\vls247-next\analysis`.
> Nhãn: **VERIFIED** = có số đo/file:line; **INFERRED** = suy ra từ code nhưng chưa chạy; **UNVERIFIED** = chưa kiểm; **CONFLICT** = hai nguồn mâu thuẫn.
> Quy ước "ai phân tích": `main.prod.js`/asar = các wave A/B trước (xem SOURCE-COVERAGE.md); **C2** = báo cáo này.

Tổng bản cài: **1541 file / 768,2 MB**. Trong đó: `resources` 242,5 MB (605 file) · `fonts` 207,3 MB (27) · `longsogoc` 30,8 MB (764) · `backup` 23,2 MB · `bin` 130 MB (13) · `logs` 1,4 MB (10) · `locales` 0,3 MB (54) · `config` 2 file · `boso/` **rỗng**.

---

## 1. DLL / EXE — 170 DLL, 16 EXE

Tổng DLL theo thư mục (cộng đúng 170 — VERIFIED bằng `Get-ChildItem -Recurse -Filter *.dll | Group-Object DirectoryName`):

| Nhóm | Thư mục | DLL | Dung lượng | Đã phân tích? | Ai | Trạng thái |
|---|---|---|---|---|---|---|
| Runtime Chromium/Electron | gốc, `api-ms-win-*` (25 core + 15 crt) | 40 | ~0 (stub API set) | Không | — | UNVERIFIED (không mang logic app) |
| Runtime Chromium | gốc: `libEGL`, `libGLESv2` 3,7 MB, `d3dcompiler_47` 4 MB, `ffmpeg` 1,7 MB, `ucrtbase` 1 MB, `msvcp140` 0,6 MB, `vcruntime140` | 7 | ~11 MB | Không | — | UNVERIFIED (runtime có sẵn của Electron 10) |
| **Native app** | gốc `printer.dll` 0,1 MB — VersionInfo `VLS-Software / printer / 1.0.0.0` | 1 | 0,1 MB | **Có** | PRINT-AUDIT.md (23 hit) + C2 | **VERIFIED**: nạp qua `edge.func({assemblyFile: …printer.dll, typeName})` |
| **Native app** | gốc `vlslicense.dll` 0,1 MB — **không có VersionInfo** | 1 | 0,1 MB | **Có** | LICENSE-SERVICE-AUDIT.md (14 hit) | VERIFIED (hợp đồng DLL), UNVERIFIED (nội dung IL bên trong) |
| **Native app** | gốc `PdfiumViewer.dll` 0,1 MB — `Pieter van Ginkel / PdfViewer / 2.13.0.0` | 1 | 0,1 MB | Một phần | RENDER-AUDIT/PRINT-AUDIT (pdfium) | INFERRED: render/print PDF bằng PdfiumViewer trên `pdfium.dll` 14,4 MB |
| Runtime Node | gốc `node.dll` 17,7 MB — VersionInfo **"Node.js 10.2.0"** | 1 | 17,7 MB | Không | — | VERIFIED (nhận dạng), UNVERIFIED (bản vá bảo mật) |
| **Thư viện edge (đóng gói kèm)** | `app.asar.unpacked\node_modules\electron-edge-js\lib\native\win32\{x64,ia32}` — 14 dir × 4 = 56 | 56 | thuộc 73,5 MB unpacked | **Không** | — | UNVERIFIED |
| **Thư viện edge** | `...\edge-js\lib\native\win32\{x64,ia32}` — 12 dir × 4 = 48 | 48 | nt | **Không** | — | UNVERIFIED |
| Lẻ còn lại | bootstrap/src/obj của edge-js (3+1+1+1+2), electron-edge-js (1+1+1), `edge-cs\lib` 1 | 14 | nt | Không | — | UNVERIFIED |
| **Tổng** | | **170** | | | | |

- **Phát hiện C2 (VERIFIED):** 104 DLL nằm trong các thư mục phiên bản của edge chỉ là **bản sao MSVC redist** (`concrt140`, `msvcp140`, `vccorlib140`, `vcruntime140`) — không phải code của VLS. Chúng tồn tại vì edge-js ship sẵn native cho 6 phiên bản Electron (6.5.0, 7.4.0, 7.9.0, 8.2.1, 8.9.3, 10.2.0) + 5 phiên bản Node (6.14.2, 7.10.1, 8.11.2, 9.11.1, 10.3.0). Mỗi thư mục phiên bản còn 2 file `.node` (`edge_coreclr.node`, `edge_nativeclr.node`) → tổng 50 `.node` trong bản cài.
- EXE 16 (liệt kê đầy đủ, VERIFIED): `VLSo247.exe` 69.378 KB · `Uninstall VLSo247.exe` 130 KB · `bin\` 13 file (`mongod` 26.873 KB, `mongoperf` 22.936 KB, `mongos` 13.918 KB, `mongo` 11.324 KB, `mongorestore` 9.202 KB, `mongodump` 8.046 KB, `mongostat` 6.249 KB, `mongoimport` 6.247 KB, `mongoexport` 6.089 KB, `mongofiles` 5.954 KB, `mongotop` 5.942 KB, `mongooplog` 5.734 KB, `bsondump` 4.586 KB) · `resources\elevate.exe` 105 KB (UAC helper của electron-updater). `bin\` là **MongoDB đóng gói**, không phải code app → UNVERIFIED nhưng vô hại về logic.
- Kết luận nhóm 1: chỉ **3 DLL là code của VLS** (`printer.dll`, `vlslicense.dll`, `PdfiumViewer.dll`); 2 đã có báo cáo, `PdfiumViewer` chỉ INFERRED. 104 DLL edge + 40 api-ms + 7 runtime = **151/170 (88,8%) chưa ai phân tích và không cần phân tích**.

---

## 2. Fonts — 27 TTF (207,3 MB), đo bằng bảng `name` trong TTF

Đọc `name` table (nameID 1/2/4/6/16/17, UTF-16BE platform 3) bằng `_vlsc2\fonts.mjs` (VERIFIED, số đo file thật):

| Thư mục | File | Family name (nameID 1/16) | PostScript (6) | MB | Engine có tham chiếu? |
|---|---|---|---|---|---|
| `fonts\nom` | CN-Hanh Khai | CN-Hanh Khai | CN-HanhKhai | 11,7 | Có |
| | CN-Hanh | CN-Hanh | CN-Hanh | 16,6 | Có |
| | CN-Khai 3.0 | CN-Khai 3.0 | CN-Khai3.0 | 20,4 | **KHÔNG** (`'Khai 3'` = 0 hit) |
| | Chu Han Le | Chu Han Le | — | 9,5 | Có |
| | Chu Han Nguy | Chu Han Nguy | — | 4,4 | Có |
| | Chu Nom Khai | Chu Nom Khai | — | 11,6 | **Có = font mặc định** |
| | HAN NOM A | HAN NOM A | HANNOM-A | 20,3 | Có |
| | HAN NOM B | HAN NOM B | HANNOM-B | 32,2 | Có |
| | Han-Nom Gothic | Han-Nom Gothic | — | 10,8 | Có |
| | Han-Nom Kai | Han-Nom Kai | — | 18,0 | Có (có cả `font-family: Han-Nom Kai` trong CSS) |
| | Han-Nom Minh | Han-Nom Minh | — | 22,9 | Có |
| | Nom Na Tong | Nom Na Tong | — | 25,1 | Có |
| `fonts\qn` | Arial | Arial | ArialMT | 1,0 | Có |
| | **TaHoMa.ttf** | **Tahoma** | Tahoma | 0,9 | Có (alias: tên file ≠ family) |
| | Times New Roman | Times New Roman | TimesNewRomanPSMT | 1,1 | Có |
| | UVN Ban Tay | UVN Ban Tay | — | 0,06 | Có |
| | UVN Banh Mi | UVN Banh Mi | — | 0,07 | Có |
| | UVN Bay Buom | UVN Bay Buom | — | 0,07 | Có |
| | UVN Ben Xuan | UVN Ben Xuan | — | 0,07 | Có |
| | UVN Bo Quen | UVN Bo Quen | — | 0,08 | Có |
| | UVN Bui Doi | UVN Bui Doi | — | 0,07 | Có |
| | UVN But Long 2 | UVN But Long 2 | — | 0,07 | **KHÔNG** (`'But Long'` = 0 hit) |
| | UVN Con Thuy | UVN Con Thuy | — | 0,06 | Có |
| | UVN Da Lat | UVN Da Lat | — | 0,08 | Có |
| | UVN Hai Long | UVN Hai Long | — | 0,08 | Có |
| | UVN Han Viet | UVN Han Viet | — | 0,06 | Có |
| | UVN Nguyen Du | UVN Nguyen Du | — | 0,06 | Có |

Cơ chế map font (VERIFIED trong `analysis\main.prod.js`):
- `process.env.VLS_FONTS_DIR = i.join(install,"fonts")`; engine: `this._fontsDirectory = process.env.VLS_FONTS_DIR || resolve(__dirname,"../fonts")`, có fallback `resolve(__dirname,"../../fonts")`.
- `font(name, lang)` → `b(e,t,this._fontsDirectory)` rồi cache `_supportedFonts[e] = {qn:r, nom:r}` ⇒ **cùng một object font cho cả qn và nom**, thư mục con `nom`/`qn` chỉ là nơi chứa file chứ không phải khoá tra cứu.
- Mặc định: `t.VLSTPL_DEFAULT_FONT_NAME = "Chu Nom Khai"`, `t.VLSTPL_DEFAULT_FONT_SIZE = 9`, `t.VLSTPL_DEFAULT_DPI = 96`; `settingssos.fontChuMacDinh = {"fontFamily":"Chu Nom Khai","fontSize":16}` — **khớp family name của `fonts\nom\Chu Nom Khai.ttf`** (đúng chuỗi, có dấu cách) ⇒ VERIFIED mapping.
- Hằng số `FONTNAMES_SUPPORTED` / `ALL_FONTS_SUPPORTED` / `FONTSIZES_SUPPORTED` có tồn tại nhưng bảng giá trị chưa đọc → UNVERIFIED (việc còn lại duy nhất của nhóm này).
- **Phát hiện:** font không lưu theo từng mẫu — `liemluatsos` (762 doc) **không có field font nào** (keys: `_id, longso, shortUID, config, name, lang, createdAt, latestModified, __v`; query distinct `fontName` trả toàn null) ⇒ font là cấu hình toàn cục, không phải thuộc tính template. Điều này bác bỏ giả định "mỗi sớ một font".
- **2 font chết:** `CN-Khai 3.0` (20,4 MB) + `UVN But Long 2` (0,07 MB) = **20,5 MB không được tham chiếu ở bất kỳ đâu trong bundle** → UNVERIFIED mục đích, nghi là tàn dư.
- `fonts/qn` chỉ được nhắc **1 lần** trong toàn bộ `docs\forensics` (so với `fonts/nom` 19 lần) ⇒ nhóm UVN/Tahoma gần như chưa từng được khảo sát. Mức độ ảnh hưởng: hiển thị/in sớ tiếng quốc ngữ (`lang:"qn"`) — INFERRED.

---

## 3. resources / locales / config / boso / logs

| Mục | Đường dẫn | Số file / dung lượng | Đã phân tích? | Ai | Trạng thái |
|---|---|---|---|---|---|
| App bundle | `resources\app.asar` | 165,82 MB / **11.886 entry** | Một phần (main 21,1 MB + renderer + 16 chunk + CSS) | wave A/B + C2 | VERIFIED (C2 đã liệt kê toàn bộ entry bằng `npx @electron/asar list`): **11.791 entry là `node_modules`**, `dist` 48, `license` 20, `license_v5` 16, `swagger` 4, `.env` 1, `splashscreen.svg`, `main.prod.js` ⇒ **không có "130 MB asset bí ẩn"**; phần lớn là dependency (faker 1682 entry, core-js 1540, lodash 1477, machinepack-urls 526, swagger-node-runner 484, rttc 475, bagpipes 464, machine 463, ffi 448, edge-js 379, electron-edge-js 355) |
| Electron core | `resources\electron.asar` | 0,25 MB | Không | — | UNVERIFIED (Electron 10 stock) |
| Unpacked | `resources\app.asar.unpacked` | 73,5 MB, **chỉ có `node_modules`** | Không | — | UNVERIFIED → xem nhóm 4 |
| CSS | `resources\tailwind.min.css` | 2,8 MB | Không | — | UNVERIFIED (Tailwind build, không có `font-family` riêng) |
| Update channel | `resources\app-update.yml` | ~120 B | **Có (C2)** | C2 | **VERIFIED**: `provider: github`, `owner: htran844`, `repo: vls247`, `updaterCacheDirName: vls-updater` → app tự cập nhật từ GitHub repo công khai |
| UAC helper | `resources\elevate.exe` | 107.520 B | Không | — | UNVERIFIED (electron-updater stock) |
| Locales | `locales\` | 54 file, 0,3 MB | Không | — | UNVERIFIED — **không ảnh hưởng hành vi** (Chromium i18n, `LOCALE` lấy từ OS) |
| DB config | `config\mongo.conf` + `.sample` | 2 file | **Có (C2)** | C2 | **VERIFIED**: `dbpath=D:\ProgramData\VLS247\db`, `logpath=D:\VietLac\VLSo247\logs\db.log`, `port=7102`, `bind_ip=127.0.0.1` |
| Bộ sớ | `boso\` | **0 file / 0 B** | Có (C2) | C2 | **VERIFIED rỗng**; code: `process.env.VLS_BOSO_DIR = join(install,"boso")` + `existsSync(...) || mkdirSync(...)` ⇒ app **tự tạo** thư mục lúc chạy, người dùng thả file bộ sớ vào. Rỗng = chưa dùng, không phải lỗi đóng gói |
| Log runtime | `logs\vls4_20261111.log` 744.957 B · `…1113` 178.033 · `…1117` 6.636 | 3 file | **Mới đọc mẫu (C2)** | C2 | VERIFIED (mẫu dòng), UNVERIFIED (toàn văn) |
| Log Mongo | `logs\db.log` 117.628 B + 5 rotation (`…11-13T01-34-34` 281.710 B lớn nhất) | 6 file | Mẫu | C2 | VERIFIED: `MongoDB starting : pid=3568 port=7102 dbpath=D:\ProgramData\VLS247\db … host=DESKTOP-FCT8O7L`, `Trying to start Windows service 'MongoDB'` |
| MongoDB binaries | `bin\` 13 exe | 130 MB | Không | — | UNVERIFIED (không mang logic app) |
| Rác | `importws.ts` (10 B) | 1 | — | — | VERIFIED: file rác lọt vào bản build |

Nội dung log đáng chú ý (VERIFIED, trích nguyên văn):
- `2026-11-11T16:21:37+0700 <error> main.prod.js:1 () mongoSrvInstalled____________ false` và `officialMongoServiceInstalled____________ false` ⇒ máy chạy **không** có service MongoDB, app tự spawn `bin\mongod.exe`.
- `mongoSrv.install(mongoConfigFilepath______________success true` ⇒ app có nhánh **cài service MongoDB** (cần quyền admin) — nhánh này chưa có báo cáo nào.
- `2026-11-11T16:35:20+0700 <error> main.prod.js:1 (process.on.e) { Error: read ECONNRESET` ⇒ có lỗi mạng/kết nối bị nuốt vào log, chưa ai truy nguyên.
- `logs/` chỉ được nhắc **1 lần** trong toàn bộ docs forensics ⇒ log là vùng mù gần như hoàn toàn (1,4 MB, ~1,2 triệu ký tự).

---

## 4. `app.asar.unpacked\node_modules\{edge-js, electron-edge-js, edge-cs}`

| Gói | Vai trò (VERIFIED từ `analysis\main.prod.js`) | Dung lượng | Đã phân tích? |
|---|---|---|---|
| `electron-edge-js` / `edge-js` | Cầu nối Node ↔ .NET CLR để gọi **`printer.dll`**. Nguyên văn: `h;h=process.versions.electron?r("electron-edge-js"):r("edge-js")` rồi `_createEdgeFunc: function(e){return h.func({assemblyFile:y.join(process.env.PRINTER_DLL_DIR||y.join(__dirname,"..","lib"),"printer.dll"),typeName:e})}` | 73,5 MB (toàn bộ unpacked) | Có (mục đích) — **C2** |
| `edge-cs` | **0 lần** xuất hiện trong bundle → ship nhưng **không dùng** trên nhánh Electron | ~ | Không cần |
| Ngữ cảnh | Ngay cạnh đó có thông điệp lỗi tiếng Việt `hãy dùng "const printers = Printers.instance;"` ⇒ API in là singleton `Printers.instance` | — | VERIFIED |

- Kết luận: 73,5 MB unpacked **không phải code nghiệp vụ**, chỉ là runtime .NET interop + 104 DLL MSVC redist + `.node` cho 11 phiên bản runtime. Rủi ro bảo mật duy nhất: nạp DLL từ `process.env.PRINTER_DLL_DIR` — biến môi trường điều khiển được ⇒ **DLL hijack tiềm năng** (INFERRED, chưa khai thác thử; không chạy app theo yêu cầu).
- `printer.dll` bản thân nó vẫn là **hộp đen IL** — chưa ai dịch ngược (UNVERIFIED). Đây là gap thật của nhóm 4.

---

## 5. 16 chunk renderer

Đã trích sẵn tại `vls247-next\scripts\forensics\agent4-assets\asar-dist\` (8,72 MB). **16/16 sha256 khác nhau** (đo bằng `_vlsc2\edge.mjs`) ⇒ không có chunk trùng; giả thuyết "6≈7, 13≈15 là bản sao" **SAI** (CONFLICT đã đóng, ghi đè mọi suy đoán trước).

| chunk | MB | Dấu hiệu trang (đếm) | Đã đọc chức năng? | Trạng thái |
|---|---|---|---|---|
| 0 | 0,17 | `vlscontent`×9, `dangerouslySetInnerHTML`×1 | Chỉ map | UNVERIFIED (vendor/runtime) |
| 1 | 0,01 | không marker | **Chưa** | UNVERIFIED |
| 2 | 0,01 | không marker | Chưa | UNVERIFIED |
| 3 | 0,26 | không marker | Chưa | UNVERIFIED |
| 4 | 0,01 | không marker | Chưa | UNVERIFIED |
| 5 | 0,03 | không marker | Chưa | UNVERIFIED |
| 6 | 2,26 | `ThongTinSo`×102, `Home`×6, iframe×5 | Có map + nguồn khôi phục | VERIFIED (map), UNVERIFIED (đọc logic) |
| 7 | 2,26 | y hệt 6 nhưng hash khác | Có map | VERIFIED (map), UNVERIFIED |
| 8 | 0,58 | `SettingPage`×47 | Có map | VERIFIED (map) |
| 9 | 1,62 | **`PrintPage`×39**, `Arial`×25, `Han-Nom`×2 | **Chưa đọc chức năng** | UNVERIFIED — **gap lớn nhất**: logic in nằm ở đây |
| 10 | 0,67 | `TaiNguyenPage`×79, `UVN`×11, `HAN NOM`×2, `Nom Na`×1 | Chưa đọc chức năng | UNVERIFIED — nơi chọn font/tài nguyên |
| 11 | 0,38 | `Home`×22, `ThongTinSo`×6 | Có map | VERIFIED (map) |
| 12 | 0,04 | `Chu Nom`×8, `UVN`×2 | Chưa | UNVERIFIED |
| 13 | 0,07 | `SplashScreen`×12 | Chưa | UNVERIFIED (splash) |
| 14 | 0,12 | `ChonInPage`×4 | Chưa | UNVERIFIED — màn chọn in |
| 15 | 0,07 | `SplashScreen`×12 | Chưa | UNVERIFIED (splash) |

- `RENDERER-SOURCES.md` (133 dòng) đã map đủ 16 entry → 255 file nguồn khôi phục; chunk 0/2/3/4/8 khôi phục **0 file**; `main.prod.js.map` (23,7 MB) và `dist\renderer.prod.js.map` **giải nén thất bại**.
- Chunk id chỉ được trích trong `RENDERER-SOURCES.md`, `SOURCE-COVERAGE.md:108`, `TEMPLATE-ASSET-MAP.md:94` ⇒ **không có báo cáo nào đọc logic của chunk 9 (PrintPage), 10 (TaiNguyen), 14 (ChonIn)**. Đây là 3 màn hình chưa ai đọc dù đã có file.

---

## 6. Dữ liệu — DB `vls` (16 collection) đối chiếu DATA-MODEL.md

`DATA-MODEL.md` (378 dòng) **đã liệt kê đủ 16/16 collection** của `vls` (§1.1) ⇒ **không có collection nào vô danh**. Gap là **độ sâu field**:

| Collection | Doc (đo live) | Trong DATA-MODEL? | Chi tiết field | Trạng thái |
|---|---|---|---|---|
| BaseDict | 41.955 | Có | Danh mục tra cứu | VERIFIED |
| tinchus | 21.160 | Có | §2.x | VERIFIED |
| diachicungs | 4.029 | Có | §2.x | VERIFIED |
| giatiens | 1.891 | Có | §2.x | VERIFIED |
| recentusages | 1.368 | Có | **Không có field list** | UNVERIFIED (chỉ đếm) |
| thongtincungs | 1.135 | Có | §2.x | VERIFIED |
| liemluatsos | 762 | Có | **Không đủ**: C2 xác định keys thật `_id,longso,shortUID,config,name,lang,createdAt,latestModified,__v`; `config` là cây nhãn tiếng Việt (`"Lòng sớ"`, `"Địa chỉ"`, `"Tín chủ"`, `"Gia tiên"`…) map sang boolean | VERIFIED (C2) |
| longsos | 744 | Có | VERIFIED | VERIFIED |
| khachhangs | 266 | Có | VERIFIED | VERIFIED |
| chinhtiens | 58 | Có | **Không có field list** | UNVERIFIED |
| bosos | 26 | Có | `{name, description, cacLongSo:[Number], active}` | VERIFIED |
| checkrestores | 11 | Có | **Không có field list** | UNVERIFIED |
| autoincrements | 2 | Có | `{_id:string, seq:number}` (`longsoid:657`, `longsotutao:2`) | VERIFIED |
| nhomkhachhangs | 2 | Có | `{name, description, customers:[OID], active}` | VERIFIED |
| settingssos | 1 | Có | C2 đã đọc toàn bộ 47 key (mục 2) | VERIFIED |
| duplicateds | 0 | Có | rỗng | VERIFIED |

- DB `vls2` (migrate, 22 collection) có **9 tên mới** chưa thuộc mô hình gốc: `persons` 21.160, `households` 390, `templateRules` 762, `templates` 744, `templateSets` 26, `users` 4, `tenants` 1, `printJobs` 0, `soOverrides` 0 — thuộc phạm vi **next**, không phải gap của bản gốc.
- Sai lệch số liệu đáng ghi: `khachhangs` 266 (vls) vs 411 (vls2); `chinhtiens` 58 vs 69; `giatiens` 1.891 vs 1.901; `tinchus` 21.160 vs 21.208 ⇒ migrate **thêm** dữ liệu (INFERRED: seed/demo), chưa ai đối chiếu từng doc.
- Gap thật: **4 collection nhỏ chưa có field list** (`recentusages`, `chinhtiens`, `checkrestores`, `duplicateds`) + **field-level của `longsos`** (744 doc, mỗi doc 1 template HTML lớn) chưa thống kê phân bố shape.

---

## BỔ SUNG C2 — bên trong `app.asar` (đo bằng `npx @electron/asar list`)

- **11.886 entry**, chia: `node_modules` 11.791 · `dist` 48 · `license` 20 · `license_v5` 16 · `swagger` 4 · `main.prod.js` · `splashscreen.svg` · `.env`. Đuôi nhiều nhất: `.js` 8.378, `.json` 431, `.c` 159, `.h` 127, `.md` 122, **`.dll` 118**, `.html` 89, `.cpp` 86, `.css` 80, **`.tlog` 75**. Ảnh/font trong asar chỉ: `.png` 16, `.svg` 4, `.ttf` 3, `.woff` 3, `.woff2` 3, `.jpg` 1 ⇒ **VERIFIED: asar không chứa khối asset nền lớn; 165,8 MB chủ yếu là dependency JS**.
- **VERIFIED — asar chứa build rác**: có cả `obj\Debug` và `bin\Debug` của edge (`\node_modules\edge-js\src\double\Edge.js.CSharp\obj\Debug\netcoreapp1.1\Edge.js.CSharp.dll`, `…\bin\Debug\netcoreapp1.1\EdgeJs.dll`) + 75 file `.tlog` (log MSBuild) + 118 `.dll` (gồm `\node_modules\edge-cs\lib\edge-cs.dll`). Tổng DLL *ship* thực tế = **170 trên đĩa + 118 trong asar = 288**, không phải 170.
- **VERIFIED — `.env` bị đóng gói vào bản phát hành**: entry `\.env` nằm ngay trong `app.asar`. Bản trích `C:\Users\THHTP\vls247\.env` = 1.716 ký tự / 43 dòng, gồm: `MONGODB_URI` (28 ký tự), `MONGODB_PORT=7102`, `VLS_SERVICES_PORT=10012`, `BASE_URL`, `BASE_URL_V5`, `VLS_DBNAME=vls`, `VLS_DBNAME_SAMPLE=vlsdb.gz`, `PUPPETEER_CHROMIUM_REVISION=588429`, `SHARED_SECRET_KEY` (**3 ký tự** — giá trị cực yếu), `ISSUER` (15), `TOKEN_VALID_DURATION=30`, **`DEV_API_KEY` (32 ký tự, bị lộ)**. INFERRED: bản trong asar trùng bản trích (cùng nguồn, cùng kích thước).
- Hệ quả red-team: `DEV_API_KEY` + `SHARED_SECRET_KEY` nằm trong gói cài phát cho khách ⇒ bất kỳ ai có bản cài đều trích được (1 lệnh `npx @electron/asar extract-file`). Chưa xác minh khoá còn hiệu lực (không gọi API ngoài) → **UNVERIFIED mức độ ảnh hưởng**.

---

## CONFLICT phải xử lý trước khi tin SOURCE-COVERAGE

| Nguồn | Khẳng định | Đánh giá |
|---|---|---|
| `SOURCE-COVERAGE.md:150` + `:170` (U10) | `longsogoc/` **"mở mẫu 1/763"**, còn 762 zip chưa kiểm schema | Mâu thuẫn trực tiếp |
| `TEMPLATE-ASSET-MAP.md:123` | `agent4-zipstyles.mjs`: **763/763 parse OK, 2.820.225 cell** | Nếu đúng thì U10 đã đóng |
| **CONFLICT** | Hai báo cáo cùng thư mục nói ngược nhau về *cùng 763 file* | **UNVERIFIED** — cần chạy lại `agent4-zipstyles.mjs` để chốt; C2 không chạy lại (ngoài ngân sách, và file đó thuộc wave B) |

---

## KẾT LUẬN: còn bao nhiêu % nguồn chưa khảo sát

Tính theo **dung lượng thực đo** (768,2 MB):

| Khối | MB | % tổng | Trạng thái |
|---|---|---|---|
| Code app đã có kết luận (main.prod.js 21,1 + renderer 1,9 + 16 chunk 8,7 + CSS 0,03 + sourcemap 23,7) | ~55 | 7,2% | Đã đọc một phần → VERIFIED có điều kiện |
| Dependency trong `app.asar` (11.791 entry node_modules còn lại) | ~110 | 14,3% | **Đã kiểm kê đầy đủ entry, chưa đọc logic** → INFERRED (bên thứ ba) |
| Template sớ `longsogoc/` 763 zip | 30,8 | 4,0% | **CONFLICT** (1/763 vs 763/763) |
| `backup\vlsdb.gz` | 23,2 | 3,0% | Đã có báo cáo (17 hit) |
| Font, mức **file-level** (tên family + mapping) | 207,3 | 27,0% | **VERIFIED bởi C2** (nội dung glyph chưa cần) |
| **Runtime không mang logic app** (VLSo247.exe 67,8 + bin MongoDB 130 + node.dll 17,7 + pdfium 14,4 + icudtl 9,7 + Chromium DLL/pak 25 + locales 0,3) | ~265 | 34,5% | UNVERIFIED — **chấp nhận được, không cần khảo sát** |
| **Gap thật còn lại**: `app.asar.unpacked` 73,5 (interop .NET + MSVC redist) + `logs` 1,4 + `config`/`tailwind` 2,8 + `importws.ts` | ~78 | 10,1% | UNVERIFIED |
| **Tổng** | 768,2 | 100% | |

**Trả lời thẳng:**
- **Vùng mù thật ≈ 78 MB = 10,1% dung lượng**, và gần như toàn bộ là thứ không mang logic app: `app.asar.unpacked` (104 DLL MSVC redist + `.node` cho 11 runtime), log, CSS, rác build. **Không còn "khối asset bí ẩn" nào**: C2 đã liệt kê 11.886/11.886 entry của `app.asar`.
- **Rủi ro không nằm ở byte chưa đọc mà ở byte đã ship**: `.env` có `DEV_API_KEY`/`SHARED_SECRET_KEY`, 118 DLL + 75 `.tlog` + `obj\Debug` lẫn trong asar, `faker` (1682 entry) và `swagger-node-runner` (484) — dependency của server/swagger bị đóng gói vào app desktop.
- **Code đã đọc nhưng không sâu**: `main.prod.js` 21,1 MB "đã đọc một phần" (SOURCE-COVERAGE.md:140), và **3 chunk màn hình chưa đọc logic**: `9` (PrintPage), `10` (TaiNguyenPage), `14` (ChonInPage).
- **Ước lượng độ phủ theo "bề mặt hành vi" (không theo byte): ~75%** — chốt được: kiến trúc, DB, in, license, font, update channel, edge interop, bản đồ entry asar. Còn mù: (a) logic render trang in trong chunk 9, (b) IL trong `printer.dll`/`vlslicense.dll`, (c) toàn văn log runtime (1,4 MB), (d) logic trong 11.791 entry dependency (chỉ kiểm kê).
- Top 5 việc nên làm tiếp, theo thứ tự ăn/chi phí: 1) đọc chunk 9 quanh `PrintPage` (1,62 MB); 2) chốt CONFLICT longsogoc bằng `agent4-zipstyles.mjs`; 3) đọc hết `logs\vls4_*.log` tìm lỗi bị nuốt + nhánh `mongoSrv.install`; 4) `FONTNAMES_SUPPORTED` để đóng bảng font; 5) kiểm tra hiệu lực `DEV_API_KEY`/`SHARED_SECRET_KEY`.
