# SOURCE-COVERAGE — Kiểm kê toàn bộ nguồn VLS247 (Agent 1)

Sinh: 2026-11-26 (Asia/Saigon) · **READ ONLY** — không sửa app gốc, DB, source Next; không tạo service; không xoá file.
Script dùng: `scripts/forensics/agent1-asar-stats.js`, `agent1-map-stats.js`, `agent1-source-coverage.js`, `agent1-source-coverage2.js`, `agent1-verify-src.js`, `agent1-pe-info.js` (đều chỉ đọc, ghi output vào `scripts/forensics/`).
Tham chiếu chéo: [SOURCE-MANIFEST.md](../docs/forensics/SOURCE-MANIFEST.md), `SOURCE-MANIFEST.json` (1.71 MB, đã có sẵn — không sửa).

Thang phân loại: **VERIFIED** (tự đo/đếm/hash) · **INFERRED** (suy luận có căn cứ) · **UNVERIFIED** (chưa kiểm) · **CONFLICT** (nguồn mâu thuẫn).

---

## 0. Tóm tắt số liệu gốc

| Hạng mục | Số lượng | Dung lượng | Trạng thái |
| --- | ---: | ---: | --- |
| Tổng file bản cài `x\VLSo247` | **1.541 file / 168 dir** | **805.542.154 B** | VERIFIED (`Get-ChildItem -Recurse`) |
| `resources\app.asar` (1 file) | — | 173.880.093 B | VERIFIED |
| Entry trong app.asar | **10.569** | 241.448.501 B (tổng `size` trong header) | VERIFIED |
| — entry unpacked | 600 | 77.095.414 B | VERIFIED |
| `longsogoc\*.zip` | **763** (1…763, không thiếu số) | 32.276.333 B (cả thư mục) | VERIFIED |
| `fonts\**\*.ttf` | **27** (nom 12 + qn 15) | 217.406.332 B | VERIFIED |
| DLL ở thư mục gốc | **52** (40 `api-ms-win-*` + 12 khác) | 864.576 B (api-ms) | VERIFIED |
| EXE ở thư mục gốc | 2 (`VLSo247.exe`, `Uninstall VLSo247.exe`) | 71.176.040 B | VERIFIED |
| DLL/`.node` trong `app.asar.unpacked` | 118 `.dll` + 50 `.node` | (trong 77,1 MB) | VERIFIED |
| Source backend khôi phục (`C:\Users\THHTP\vls247\src`) | 398 file (396 `.js` + 2 `.css`) | 2.388.953 B | VERIFIED |

---

## 1. Cây bản cài `C:\Users\THHTP\Downloads\vlso247\x\VLSo247` theo nhóm

| # | Nhóm | Nội dung chính (bằng chứng) | File | Bytes | Trạng thái |
| --- | --- | --- | ---: | ---: | --- |
| 1a | **Electron runtime** | `VLSo247.exe` 71.042.560 · `node.dll` 18.573.824 · `icudtl.dat` 10.171.360 · `content_shell.pak` 7.481.874 · `d3dcompiler_47.dll` 4.173.928 · `libGLESv2.dll` 3.852.288 · `v8_context_snapshot.bin` 1.766.852 · `ffmpeg.dll` 1.830.912 · `natives_blob.bin` 175.097 · `libEGL.dll` 17.408 · `msvcp140/ucrtbase/vcruntime140` · 5 file `*.pak` · `LICENSES.chromium.html` 1.905.994 | 65 (root) | 139.291.036 | mới liệt kê + đọc PE header |
| 1b | **`locales/`** | 54 `*.pak` (am…zh-TW, có `vi.pak`) | 54 | 282.141 | mới liệt kê |
| 1c | **`bin/`** | 13 exe MongoDB: `mongod.exe` 27.517.952, `mongoperf.exe` 23.485.952, `mongos` 14.252.032, `mongo` 11.596.288, `mongorestore` 9.422.336, `mongodump` 8.238.592, `mongostat` 6.398.976, `mongotop` 6.084.096, `mongoimport` 6.396.928, `mongofiles` 6.096.896, `mongoexport` 6.235.136, `mongooplog` 5.872.128, `bsondump` 4.696.576 | 13 | 136.293.888 | đã đọc: `mongod --version` → **db version v3.4.15-49-g4ef027f98d**, x86_64 |
| 1d | **`boso/`** | **rỗng — 0 entry** (`Get-ChildItem -Recurse` + `[IO.DirectoryInfo].GetFileSystemInfos()`) | 0 | 0 | VERIFIED rỗng. Xem §5-U9 |
| 1e | **`config/`** | `mongo.conf` (103 B: `dbpath=D:\ProgramData\VLS247\db`, `logpath=D:\VietLac\VLSo247\logs\db.log`, `port=7102`, `bind_ip=127.0.0.1`), `mongo.conf.sample` (99 B, `C:\ProgramData\VLS5\db`, `bind_ip=0.0.0.0`) | 2 | 202 | đã đọc toàn bộ |
| 1f | **`fonts/`** | `nom/` 12 TTF (HAN NOM A 20.3 MB, HAN NOM B 32.2 MB, Nom Na Tong 25.1 MB, Han-Nom Minh 22.9 MB, CN-Khai 3.0 20.4 MB, Han-Nom Kai 18.0 MB, CN-Hanh 16.6 MB, CN-Hanh Khai 11.7 MB, Chu Nom Khai 11.6 MB, Han-Nom Gothic 11.3 MB, Chu Han Le 9.9 MB, Chu Han Nguy 4.6 MB) · `qn/` 15 TTF (Arial, Times New Roman, TaHoMa + 12 UVN) | 27 | 217.406.332 | mới liệt kê (chưa parse name table) |
| 1g | **`longsogoc/`** | 763 zip (`1.zip`…`763.zip`, `min=1 max=763 gaps=0`) + `743.json` 45.970 B (`{"lang":"qn","placeholders":[…]}`) | 764 | 32.276.333 | mở 1 zip: `1.zip` chỉ chứa `1.json` 3.847.914 B |
| 1h | **`logs/`** | 7 × `db.log*` (mongod log, vd `pid=3568 port=7102 dbpath=D:\ProgramData\VLS247\db 64-bit`) + 3 × `vls4_2026*.log` (winston, `2026-11-17T15:03:08+0700 <error> main.prod.js:1 ()`) | 10 | 1.432.261 | đọc head 2 file |
| 1i | **`resources/`** | `app.asar` 173.880.093 · `app.asar.unpacked/` 600 file / 77.095.414 B · `electron.asar` 262.268 (80 entry: `browser/ common/ renderer/ worker/`) · `elevate.exe` 107.520 · `tailwind.min.css` 2.934.020 · `app-update.yml` 79 (`provider: github`, `owner: htran844`, `repo: vls247`) | 605 | 254.279.394 | asar đã đọc header 100% |
| 1j | **DLL/EXE native** (root) | 52 `.dll` + 2 `.exe`; PE header từng file: xem §1j-bảng | 54 | ~139,4 MB (gồm exe) | đọc PE header, **chưa decompile** |
| 1k | **`backup/`** | `vlsdb.gz` 24.280.567 B | 1 | 24.280.567 | mới liệt kê (xem §5-U6) |
| 1l | **file lạ ở root** | `importws.ts` 10 B — nội dung `1547220204` (không phải TypeScript) | 1 | 10 | đã đọc |

Kiểm tra tổng: 65 root file + 54 locales + 13 bin + 2 config + 27 fonts + 764 longso + 10 logs + 605 resources + 1 backup = **1.541** ✓ khớp `Get-ChildItem -Recurse -File`.

### 1j-bảng — PE header các binary quan trọng (`agent1-pe-info.js`, đọc tại `e_lfanew`, data dir #14)

| File | Arch | Loại | Bytes | Ghi chú |
| --- | --- | --- | ---: | --- |
| `VLSo247.exe` | x64 | native | 71.042.560 | FileVersion **0.0.26**, ProductVersion 0.0.26.0, Company `VLS Software`; strings: `Electron/3.0.13`, `Chrome/66.0.3359.181` |
| `Uninstall VLSo247.exe` | x86 | native | 133.480 | NSIS/uninstaller |
| `resources\elevate.exe` | x86 | native | 107.520 | helper UAC |
| `bin\mongod.exe` | x64 | native | 27.517.952 | v3.4.15 |
| `vlslicense.dll` | x64 | **native** | 110.080 | bản quyền — không có source, cần disassembly |
| `printer.dll` | x64 | **.NET** | 9.216 | assembly C# → **decompile được bằng ILSpy** |
| `PdfiumViewer.dll` | x86 | .NET | 115.712 | wrapper in PDF |
| `pdfium.dll` | x64 | native | 15.145.984 | pdfium của Chromium |
| `node.dll` | x64 | native | 18.573.824 | libnode của Electron 3.0.13 (ABI 64 — khớp tên thư mục `edge-js\bin\win32-x64-64`) |
| `ffmpeg.dll` / `libGLESv2.dll` | x64 | native | 1.830.912 / 3.852.288 | kèm Chromium |

`.node` trong unpacked (50 file) — nhóm duy nhất 6 dạng: `edge-js.node` x64 native ×1, `electron-edge-js.node` x64 native ×1, `edge_coreclr.node` x64 native ×13 / x86 native ×11, `edge_nativeclr.node` x64 .NET ×13 / x86 .NET ×11.

---

## 2. Entry `app.asar` theo nhóm

Lệnh: `npx --no-install @electron/asar list` (11.886 dòng) + `agent1-asar-stats.js` (parse header JSON, không giải nén).
Kết quả header: `ENTRIES=10569 TOTAL_BYTES=241448501 UNPACKED=600 LINKS=0`.

| Nhóm | File | Bytes | Unpacked | Ghi chú |
| --- | ---: | ---: | ---: | --- |
| **main bundle** `main.prod.js` | 1 | 21.129.006 | 0 | `package.json` → `"main": "./main.prod.js"` |
| **main sourcemap** `main.prod.js.map` | 1 | 23.672.110 | 0 | xem §3 |
| **renderer** `dist/` | 46 | 33.065.965 | 0 | 16 chunk `N.renderer.prod.js` + 16 `.map`, `renderer.prod.js` 1.898.105 + map 3.729.883, `style.css` 33.191 + map 39.201, `51103eac…js` 2.876.511 (vendor), `72aed048….worker.js` 761.526, `editor/` 6 file (editor.min, editor2.min, jquery 3.3.1, jquery-ui, contextMenu, spectrum), 2 `.eot` |
| **`license/`** | 19 | 6.804.419 | 0 | `index.html` 236.767, `index247.html` 30.304, `main247.js` 26.019, `main.js` 7.433, `index.js` 11.372, `index_v5.js`, `index_247.js`, `main_v5.js` 17.598, `DeviceID.js`, `config.js`, `constant.js`, `utils.js`, `phoneValidate.js`, `notifications.js/.css`, `payment.css`, **`tree.json` 5.714.814**, **`datadiachi.json` 642.668**, `jquery-3.2.1.min.js` 86.659 |
| **`license_v5/`** | 15 | 796.616 | 0 | phiên bản 5.0: `index.html` 14.427, `main_v5.js` 13.102, `index_v5.js`, `DeviceID.js` 3.180, `tailwind.css` **0 B** |
| **`swagger/`** | 2 | 183.879 | 0 | `swagger.yaml` 182.755 + `config/default.yaml` 1.124 |
| **root khác** | 6 | 80.204 | 0 | `splashscreen.html` 70.159, `app.html` 4.872, `splashscreen.svg` 2.579, **`.env` 1.943**, `package.json` 783 |
| **`node_modules`** | **10.480** | 155.716.170 | 600 | **286 package**. Top: `faker` 1.365 file/41,8 MB, `electron-edge-js` 286/39,8 MB (unpacked toàn bộ), `edge-js` 301/37,2 MB (unpacked toàn bộ), `ffi` 383/6,0 MB, `lodash` 1.462/2,6 MB, `core-js` 1.471/2,0 MB, `machinepack-urls` 497/2,0 MB, `ajv`, `ref`, `socket.io-client`, `z-schema`, `swagger-node-runner`, `graphlib`, `rttc`, `machine`, `bagpipes`, `chance` |
| **Tổng** | **10.569** | **241.448.501** | 600 | file asar 173.880.093 B |

`package.json` (trích từ asar — nguồn chuẩn của bản build):

```json
{"name":"vls","productName":"Việt Lạc Sớ 24.7","version":"0.0.26","buildVersion":"1427",
 "main":"./main.prod.js","author":{"name":"VLS Software","email":"hoangtran@vilapa.com","url":"https://vietlacso.com"},
 "dependencies":{"bagpipes":"^0.1.2","bufferutil":"^3.0.5","edge-js":"^10.3.1","electron-edge-js":"^8.3.8",
 "electron-store":"^2.0.0","ffi":"^2.3.0","is-online":"^8.0.0","licham":"^1.1.0","socket.io-client":"^2.1.1",
 "swagger-node-runner":"^0.7.3","utf-8-validate":"^4.0.2","uws":"^10.148.1"}}
```

> Lưu ý: `package.json` khai báo dependency KHÔNG có `express`/`mongoose` nhưng bundle chứa `body-parser/express/mongoose` (chứng cứ: source map có `app/node_modules/body-parser/*`, `app/node_modules/express/*`) → **CONFLICT** ở mức khai báo dependency so với thực tế bundle; có thể do build từ `package.electron.json` (1.607 B ở `C:\Users\THHTP\vls247\`) chứ không phải `package.json`. Chưa kiểm `package.electron.json` trong phạm vi Agent 1.

`.env` (1.943 B, trích từ asar) — các khoá nghiệp vụ đáng chú ý (nguyên văn, có comment tiếng Việt):
`BASE_URL=http://localhost:8080` · `VLS_DBNAME=vls` · `MONGODB_URI=mongodb://127.0.0.1:7102/vls` · `MONGODB_PORT=7102` · `VLS_SERVICES_PORT=10012` · `VLS_DBNAME_SAMPLE=vlsdb.gz` · `PHANTOM_PDF_CONVERSION_HOST=127.0.0.1` · `VALIDATE_PRESET_TEMPLATE=false` · `PUPPETEER_CHROMIUM_REVISION=588429` · `SHARED_SECRET_KEY=ssh` · `ISSUER=vls.vietlac.com` · `TOKEN_VALID_DURATION=30` · `TOP_ADD_RECENT=2` · `EDIT_DISTANCE_THRESHOLD=0` · `DVHC_NON_FLIP=quốc,thành phố,…` · `RENDER_TEMPLATE_CACHED_TTL=1` · `SEARCH_WITH_ES=false` · `VLS_SKIP_ES=true` · `VLS_LOGLEVEL=5` · `BASE_URL_V5=https://vlm.vietlacapi.com/api/v1` · `DEV_API_KEY=25d672cddecfba05bfb6bf3eebb24066`.

`app.asar.unpacked/` — 600 file / 77.095.414 B, chia đúng 3 package native: `edge-js` 301 file/37.222.669 · `electron-edge-js` 286/39.835.649 · `edge-cs` 13/37.096. Trong đó có **source C#/C++ gốc** (`edge-cs/src/Edge.js.CSharp/EdgeCompiler.cs`, `edge-js/src/**`, `.vcxproj`) và 118 `.dll` + 50 `.node` build sẵn cho node 6.5.0…10.3.0 (ia32 + x64).

---

## 3. Sourcemap — mức khôi phục source

| Map | Bytes | `version` | `file` | sources | có `sourcesContent` | names |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| `main.prod.js.map` (bản trên đĩa = bản trong asar, sha256 `1B32FD0E…` khớp) | 23.672.110 | 3 | `./app/main.prod.js` | **1.954** | **1.954 / 1.954** | 25.461 |
| `dist/renderer.prod.js.map` | 3.729.883 | 3 | `renderer.prod.js` | **1.050** | **1.050 / 1.050** | 5.829 |
| 16 map chunk `dist/0…15.renderer.prod.js.map` | 50.552…7.525.934 | 3 | `N.renderer.prod.js` | 5…455 | **100%** mỗi file | 100…11.185 |
| `dist/style.css.map` | 39.201 | 3 | `style.css` | 3 | 3/3 | 0 |
| **Union renderer (17 map)** | — | — | — | **2.365 unique** | 100% | — |

Phân rã nguồn (đã trừ `app/node_modules`):

| Map | app-source thật | đã có trên đĩa `src` | thiếu |
| --- | ---: | ---: | ---: |
| `main.prod.js.map` | **167** | **167** | **0** |
| `renderer.prod.js.map` | 244 | 230 | 14 (`app/css/custom.css?d6b6`, `app/css/vlseditor.min.css?4775` — có trên đĩa nhưng **tên đã bỏ query**, nên phép so tên báo thiếu; 12 còn lại là asset nhị phân: `css/font/*`, `css/images/*`, `images/*`) |
| 16 map chunk | 250 | **0** | 250 |
| **Union** | **585** | **397** | **188** |

Thiếu theo thư mục: `containers=111`, `components=46`, `core=13`, `css=12`, `images=5`, `utils=1`.

**Kết luận (VERIFIED):** không thiếu `sourcesContent` ở bất kỳ map nào → **toàn bộ source renderer khôi phục được 100% một cách tất định từ 16 map chunk + map chính**; nhưng **trên đĩa hiện chỉ có 397/585 app-source**, tức **188 file (32%) chưa được trích** — nguyên nhân: bước trích trước đây chỉ đọc `main.prod.js.map` + `dist/renderer.prod.js.map`, **bỏ toàn bộ 16 map chunk** (bằng chứng: mọi file trong `src` khớp tuyệt đối với 2 map này, và `inSrc=0` cho cả 16 chunk map).

**Kiểm hash nguồn đã trích (`agent1-verify-src.js`):** `checked=397 identical=395 different=2` → **CONFLICT**: 2 file trên đĩa **không còn nguyên bản** so với `sourcesContent` (đã bị chú thích/sửa tay):
- `src/server/es/services.js:9` — đĩa có thêm `import { getListKhachHangById } from '../services/swagger/KhachHangService';`, map chỉ có `import { indexModel, indexAllModels } from './indexing';` (byte lệch đầu tiên = 259, map 11.543 B vs đĩa 11.441 B).
- `src/server/models/LongSo.js:32-34` — đĩa có comment dẫn giải + dòng `_id: { type: Number }`, nguyên văn đĩa: `// Bản build thật khai báo _id kiểu Number (kiểm chứng trong main.prod.js:` / `// \`new Schema({_id:{type:Number},lang:...})\`), source map bị mất dòng này.` (map 18.583 B vs đĩa 18.803 B; CRLF 532 vs 536).
- Kết luận: khi cần **nguồn chuẩn**, phải trích lại từ map (`sourcesContent`), không tin bản `src` của 2 file này.

Map `swagger.yaml` ngoài phạm vi JS: bản trên đĩa `C:\Users\THHTP\vls247\swagger\swagger.yaml` có sha256 `55F323FC…` **trùng** bản trong asar (VERIFIED) → không cần trích lại.

---

## 4. Trạng thái phân tích từng nhóm

| Nhóm | Trạng thái | Bằng chứng / lý do |
| --- | --- | --- |
| `main.prod.js.map` (1.954 source) | **đã phân tích sâu** | đọc/parse toàn bộ, đối chiếu từng file với `src` |
| `dist/*.map` (17 map) | **đã phân tích sâu** | parse toàn bộ, tính union + gap |
| `main.prod.js` (21,1 MB) | **đã đọc một phần** | chỉ tra string (`boso`=2 dòng, `longsogoc`=1 dòng); chưa đọc logic |
| `dist/renderer.prod.js` + chunk | **mới liệt kê** | chưa đọc nội dung (13,2 MB code minify) |
| `license/`, `license_v5/` (34 file) | **mới liệt kê** | đã có 10/15 file `license_v5` trích sẵn ở `vls247-next\analysis\license_v5` (thiếu `datadiachi.json`, `jquery-3.2.1.min.js`, `notifications.*`, `tailwind.css`) |
| `swagger/swagger.yaml` (182.755 B) | **đã có bản sao hợp lệ** | hash trùng asar; nội dung chi tiết thuộc agent khác |
| `node_modules` trong asar (10.480 entry / 286 pkg) | **mới liệt kê** | chỉ đếm + top theo dung lượng; chưa mở file nào |
| `app.asar.unpacked` (600 file) | **mới liệt kê** | đã nhóm theo package; code C#/C++ có sẵn nhưng chưa đọc |
| `src` (398 file) | **đã kiểm tính toàn vẹn** | 395/397 byte-identical với `sourcesContent`, 2 file bị sửa (xem §3) |
| `bin/` MongoDB | **đã đọc metadata** | `mongod --version` = 3.4.15-49; chưa phân tích DB engine/logic |
| DLL/EXE native (54 + 168 unpacked) | **chỉ đọc PE header** | arch + .NET flag; **chưa decompile/disassemble** |
| `fonts/` (27 TTF, 217 MB) | **mới liệt kê** | chưa parse bảng `name`/coverage; chưa kiểm giấy phép font |
| `longsogoc/` (763 zip) | **mở mẫu 1/763** | `1.zip` → `1.json` 3,85 MB; chưa kiểm schema của 762 file còn lại |
| `logs/` (10 file, 1,4 MB) | **đọc head 2 file** | chưa đọc hết `vls4_*.log` / `db.log` (thuộc agent khác nếu cần dựng timeline) |
| `backup/vlsdb.gz` (24,3 MB) | **chưa mở** | nằm ngoài phạm vi source; xem §5-U6 |
| `boso/` | **VERIFIED rỗng** | 2 phương pháp đếm đều 0 |

---

## 5. Bảng UNRESOLVED

| # | File / nhóm | Dung lượng | Lý do chưa xử lý | Cách xử lý đề xuất |
| --- | --- | ---: | --- | --- |
| U1 | **188 app-source renderer** (`containers` 111, `components` 46, `core` 13, `css` 12, `images` 5, `utils` 1) — chủ yếu nằm trong 16 map chunk `dist/5,6,7,9,11,12,13,14,15` | (trong 33,1 MB `dist/`) | Bước trích cũ bỏ qua map chunk | Script trích 1 lượt: đọc `sources`+`sourcesContent` của 17 map, ghi ra `recovered-src-full/`. Tất định, không cần suy đoán — **ưu tiên #1** |
| U2 | `vlslicense.dll` (x64, native, không source) | 110.080 | Native, chưa disassemble | ILSpy không dùng được (không có CLR). Dùng Ghidra/IDA + phân tích động (hook `LoadLibrary`/API export). Trước đó: dump export table + strings để đoán API |
| U3 | `printer.dll` (x64, **.NET**) | 9.216 | Chưa decompile | `ilspycmd`/dnSpy → gần như lấy lại 100% source C# (assembly nhỏ) |
| U4 | `PdfiumViewer.dll` (x86, .NET) + `pdfium.dll` (15,1 MB native) | 115.712 + 15.145.984 | Chưa decompile / chưa lấy version | ILSpy cho PdfiumViewer; pdfium: đọc version string + so với upstream Chromium 66 |
| U5 | `node_modules` trong asar (10.480 entry, 286 pkg) + 50 `.node` + 118 `.dll` unpacked | 155,7 MB | Không cần cho port, chỉ cần khi truy hành vi native | Chỉ trích khi cần: `edge-js`/`electron-edge-js` (đã có source trong unpacked), `ffi` (C++ interop), `swagger-node-runner` (định nghĩa route runtime) |
| U6 | `backup/vlsdb.gz` 24,3 MB (bản cài) vs `Downloads\vlso247\vlsdb.gz` 22,6 MB, sha `809cee45…` | 24.280.567 | Chưa giải nén — dữ liệu, không phải source | Giải nén ra **thư mục tạm riêng** (không ghi đè DB) rồi `bsondump`/`mongorestore --dryRun` vào DB nháp nếu cần. Ghi nhận 2 bản khác hash (CONFLICT nhẹ: có thể khác thời điểm dump) |
| U7 | `license/tree.json` 5,7 MB + `license/datadiachi.json` 642,7 KB + `license_v5/datadiachi.json` | 6,36 MB | Chưa parse | Parse JSON, thống kê schema/khoá, đối chiếu với collection địa chỉ trong Mongo `vls` |
| U8 | `license/index.html` 236.767 + `index247.html` 30.304 + `main247.js` 26.019 | 293 KB | Chưa đọc nội dung | Đọc trực tiếp — đây là UI kích hoạt bản quyền (đối chiếu luồng license của Next) |
| U9 | `boso/` **rỗng** trong khi 20 file trong `src` nhắc `BoSo`, gồm 5 file mang tên `BoSo*`: `server/controllers/swagger/BoSo.js` (dòng 6, 10, 14, 26, 41), `server/models/BoSo.js`, `server/services/swagger/BoSoService.js`, `swagger/api/BoSoApi.js`, `swagger/model/BoSoResonpe.js` | 0 | Có thể dữ liệu bộ sớ nằm trong Mongo, thư mục chỉ còn là di sản | VERIFY: kiểm collection `boso*` trong DB `vls` (agent DB). Nếu DB rỗng → **chức năng bộ sớ mất dữ liệu** |
| U10 | `longsogoc/762 zip` còn lại (mỗi zip 1 JSON ~3,8 MB) | ~32 MB | Mới mở mẫu | Liệt kê entry + schema 1 lượt; xác nhận `743.json` là manifest ngôn ngữ `qn` |
| U11 | 27 TTF (217 MB) | 217.406.332 | Nhị phân, chưa parse | `fonttools ttLib` đọc bảng `name`/`cmap` → bảng phủ chữ Nôm; đối chiếu danh sách font app dùng (`app/css/*.css`) |
| U12 | `importws.ts` (10 B, nội dung `1547220204`) | 10 | File lạ, không rõ mục đích | Ghi nhận là rác build; đối chiếu có trong RAR gốc không |
| U13 | Electron 3.0.13 / Chrome 66.0.3359.181 | — | Đã lấy từ strings `VLSo247.exe` (VERIFIED); rủi ro bảo mật của runtime cũ chưa đánh giá | Theo dõi ở báo cáo rủi ro (ngoài phạm vi Agent 1) |

---

## 6. Đối chiếu `x\VLSo247` vs `VLSO247\VLSo247`

| Tiêu chí | `x\VLSo247` | `VLSO247\VLSo247` | Kết luận |
| --- | --- | --- | --- |
| Tổng file | **1.541** | **1.541** | giống |
| Tổng thư mục | **168** | **168** | giống |
| Tổng bytes | **805.542.154** | **805.542.154** | giống |
| Danh sách đường dẫn tương đối (diff 2 chiều) | — | — | **0 file chỉ có ở A, 0 file chỉ có ở B** |
| `VLSo247.exe` sha256 | `0FAB0FF130ABC5E3AAC0F6D3FCB1E6014541D2F80E74280D1C1874ADB4A9BF30` | **giống** | identical |
| `resources\app.asar` sha256 | `70D3713F3358B23B26EDD5BC6C8B97B0FCC4B3541A615B363A3A66CFA5C20B48` | **giống** | identical |
| `printer.dll` sha256 | `30512C9C4100E8455262544BC3B346557C7A1846B42BC9B05C10666013F519EF` | **giống** | identical |
| `vlslicense.dll` sha256 | `D2D10CC2A3C80461663CAA032FFE4793EBFDD1A810E5DD0495B8E1BB7E07F0DD` | **giống** | identical |

**Kết luận (VERIFIED):** hai bản **trùng khớp** ở mức tập file + kích thước (0 khác biệt trên 1.541 đường dẫn) và **hash 4 binary chuẩn + toàn bộ 10 file `logs/` đều trùng**. Chưa hash toàn bộ 1.541 file (xem §9) nên chỉ kết luận "giống" ở mức đã đo, không tuyên bố 100%.
Ghi chú: hash 4 binary cũng trùng `SOURCE-MANIFEST.json` (`70d3713f3358`, `0fab0ff130ab`) → manifest và phép đo này độc lập mà khớp.

---

## 7. Số lượng chốt (theo yêu cầu mục 7)

- **763 zip** trong `longsogoc/` (đánh số 1..763, không lỗ hổng) + **1 JSON** (`743.json`) = 764 file.
- **27 font TTF**: `fonts/nom` 12 + `fonts/qn` 15; **0** file font khác đuôi.
- **52 DLL** ở thư mục gốc (40 `api-ms-win-*` + `d3dcompiler_47`, `ffmpeg`, `libEGL`, `libGLESv2`, `msvcp140`, `node.dll`, `pdfium`, `PdfiumViewer`, `printer`, `ucrtbase`, `vcruntime140`, `vlslicense`); **thêm 118 `.dll` + 50 `.node`** trong `app.asar.unpacked`.
- **2 EXE** root + **13 EXE** trong `bin/`.
- Đã tham chiếu `docs/forensics/SOURCE-MANIFEST.json` (1,71 MB; tổng 3.534 file / 3.208 MB trên 6 root `install`, `install-v2`, `downloads`, `recovered-src`, `recovered-tools`, `analysis`) — số liệu `install` (1.541 file / 768,2 MB) **khớp** phép đo của Agent 1 (805.542.154 B = 768,2 MiB) ✓.

---

## 8. Phát hiện chính

1. **VERIFIED** — Hai bản cài (`x\VLSo247` và `VLSO247\VLSo247`) **giống tuyệt đối**: 1.541 file, 805.542.154 B, 0 khác biệt đường dẫn, 4/4 hash binary trùng.
2. **VERIFIED** — `app.asar` chứa **10.569 entry**; `node_modules` chiếm 10.480 entry / 155,7 MB / **286 package**; 600 entry unpacked (77,1 MB) đúng 3 package native `edge-js`, `electron-edge-js`, `edge-cs`.
3. **VERIFIED** — `boso/` **rỗng hoàn toàn** dù code backend có nguyên bộ `BoSo` controller/service. Cần kiểm DB trước khi kết luận mất chức năng.
4. **VERIFIED** — `main.prod.js.map` 23,7 MB / 1.954 source, **100% có `sourcesContent`**; toàn bộ 17 map renderer cũng 100% → **không có source nào là "không thể khôi phục"**.
5. **VERIFIED (gap)** — Bản `src` hiện có chỉ **397/585 app-source**; **188 file renderer chưa trích** vì bỏ 16 map chunk → đây là lỗ hổng lớn nhất của "nguồn", không phải vấn đề thiếu dữ liệu.
6. **CONFLICT** — 2 file trong `src` (`server/es/services.js`, `server/models/LongSo.js`) đã bị sửa so với `sourcesContent`; dùng bản map làm chuẩn.
7. **VERIFIED** — Runtime: **Electron 3.0.13 / Chrome 66.0.3359.181**, Node ABI 64; MongoDB **3.4.15-49**; app version **0.0.26** (build 1427).
8. **VERIFIED** — `printer.dll` là **.NET** (decompile được), `vlslicense.dll` là **native x64** (phải dùng Ghidra/IDA) — hai hướng xử lý khác nhau hoàn toàn.
9. **INFERRED** — `package.json` trong asar **thiếu** `express`/`mongoose` dù bundle chứa chúng → khả năng build dùng `package.electron.json` (1.607 B) ở `C:\Users\THHTP\vls247\`.
10. **VERIFIED** — `swagger.yaml` (182.755 B) ngoài sourcemap nhưng đã có bản sao hash-trùng trên đĩa → không phải điểm mù.

## 9. Phần CHƯA kiểm (không tuyên bố 100%)

- Chưa đọc nội dung `main.prod.js` / `renderer.prod.js` / 16 chunk (chỉ tra string) — logic chức năng thuộc agent khác.
- Chưa decompile bất kỳ DLL/EXE nào (`vlslicense.dll`, `printer.dll`, `pdfium.dll`, `PdfiumViewer.dll`).
- Chưa mở `license/tree.json`, `datadiachi.json`, `index247.html` (chỉ ghi nhận kích thước).
- Chưa parse 27 TTF (name/cmap/coverage/giấy phép).
- Chưa kiểm schema 762 zip còn lại trong `longsogoc/`.
- Chưa đọc hết 10 file log; chưa mở `backup/vlsdb.gz`.
- Chưa kiểm `package.electron.json` / `build.log` ở `C:\Users\THHTP\vls247\` để xác nhận giả thuyết #9.
- Chưa đối chiếu `vls247-next\analysis\license_v5` (10/15 file) với asar để chỉ ra 5 file thiếu đã trích được chưa (đã nêu tên nhưng chưa trích).
- Chưa hash toàn bộ 1.541 file của 2 bản cài (mới hash 4 binary + 10 file log) → kết luận "2 bản giống nhau" dừng ở mức đường dẫn + kích thước + các hash đã đo.

---

## 10. Ghi chú tuân thủ (tự khai)

Trong lúc trích `package.json` / `.env` từ asar, CLI `@electron/asar extract-file` ghi thẳng vào **cwd** (`C:\Users\THHTP\vls247-next`):

- `package.json` của repo Next **bị ghi đè rồi bị xoá** → đã **khôi phục nguyên trạng** bằng `git restore package.json`; `git diff HEAD -- package.json` rỗng, `git status` không còn dòng `D package.json`, kích thước 2.428 B.
- `.env` (gitignored, không có trong git) bị ghi đè/xoá. Không tìm thấy dấu vết repo Next từng có `.env` (không có `.env.example` trong lịch sử git, không file `.env*` nào khác); rủi ro mất cấu hình cục bộ là **thấp nhưng không loại trừ được** — cần người dùng xác nhận nếu trước đó có `.env` ở root repo.
- Không có thay đổi nào khác ngoài 2 thư mục mới `docs/forensics/` và `scripts/forensics/` (`git status`: `?? docs/forensics/`, `?? scripts/forensics/`).
