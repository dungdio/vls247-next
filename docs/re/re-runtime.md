# Việt Lạc Sớ 24.7 — Runtime & Performance Reconstruction

Read-only teardown of the recovered Electron application. Evidence tags: **[E]** measured (bytes/line/log timestamp), **[I]** inferred from code path, **[U]** unknown.

Sources: `src\main.dev.js` (426 lines, original source), `main.prod.js` (21,129,006 B minified prod bundle, 20,382,855 chars), `src\mongo_services.js`, `src\restore_db.js`, `src\server\utils\mongo.js`, `src\license\*`, `src\server\utils\html2pdf.js`, `src\server\utils\printer.js`, `src\server\services\swagger\*`, `src\server\translator\*`, `src\server\vlstpl_engine\*`, installer tree `C:\Users\THHTP\Downloads\vlso247\x\VLSo247`, runtime logs `logs\db.log`, `logs\vls4_2026*.log`.

Environment note: no mongod was started and no app was launched; process-level timings come only from the vendor's own `db.log` timestamps. The machine examined has **no** `%LOCALAPPDATA%\Chromium\Application\chrome.exe` and no Ghostscript/SumatraPDF **[E, filesystem probe]**, so the PDF path as shipped cannot initialize here.

---

## 1. BOOT SEQUENCE

Everything below runs inside the single `app.on('ready')` handler (dev: `src\main.dev.js:159`; prod: `app.on("ready", function(){w()})`). The renderer (`app.html`) is only loaded at the very end, so **no window exists until every other subsystem has finished**; the only UI during boot is the splash screen.

### 1.1 Ordered steps

| # | Step | Code | Blocks UI? | Failure behaviour / user sees |
|---|------|------|-----------|-------------------------------|
| 0 | Electron process start, `main.prod.js` parsed from `app.asar` | asar 173,880,093 B **[E]**; `main.prod.js` 21,129,006 B **[E]** | yes (implicit) | none |
| 1 | Single-instance lock; 2nd instance quits | `main.dev.js:147-157` | yes | nothing (silent exit) |
| 2 | `dotenv.config(__dirname/.env)` | `main.dev.js:38-40` | no | defaults used; ports/db name fall back |
| 3 | Path env: `vlsAppDirectory`, `PRINTER_DLL_DIR`, `LICENSE_FOLDER`, `VLS_FONTS_DIR`, `VLS_ELECTRON_LOG_DIR`, `API_END_POINT` | `main.dev.js:43-61` | no | printer/license/fonts silently broken later |
| 4 | `electron-updater` event wiring (no network yet) | `main.dev.js:77-113` | no | — |
| 5 | Splash window: `initDynamicSplashScreen({windowOpts:{1366x768,show:false}, splashScreenOpts:{1200x768,transparent:true}, minVisible:5000})` | `main.dev.js:172-183` | **splash is shown ≥5 s by contract** | if later steps throw, splash disappears (app quits) |
| 6 | License gate (dev: `checkLicense()`, `await`ed before anything else) | `main.dev.js:188-195`; prod pos 23,800–24,800 **[E]** | **yes** — remote HTTP inside; timeout `3e4` ms | dev: license window `license/index.html` + `initLicenseServer(6789)`; prod: MessageBox + boot continues |
| 7 | Splash status heartbeat `updateStatus()` — 3 `send('update')` at 500 ms | `main.dev.js:205-212`; prod `w(e,r=500,n=0)` | no | cosmetic only; if window already destroyed this throws `Object has been destroyed` (see §3.6) |
| 8 | VLSSupporter service preflight (prod only) | prod pos ≈30,000 (`w("dịch vụ hỗ trợ VLS"), yield p()`) | **yes** | throws `Chưa cài đặt VLSSupporter, tải tại đây https://github.com/coorhair/VLSo/releases` |
| 9 | `initExpress()`: compression, morgan('tiny'), body-parser json/urlencoded **50 MB**, express-validator, `Router()` (106 routes) | `main.dev.js:216-233` | yes (sync) | throws → quit |
| 10 | `initMongo()`: read/write `config\mongo.conf`, `mkdirp.sync` data dir, **install + `net start` Windows service**, `autoHandlingMongo()` (not awaited), `await restoreDB()` | `main.dev.js:292-330` | **yes** — measured mongod cold start 8.2 s (below) | dialogs for sc/net failures (`Có lỗi trong quá trình cài đặt VLS mongo service`, `Vui lòng khởi động phần mềm với quyền Adminstrator.`); throw → quit |
| 11 | `initializeMongoService()`: `sc query` → `mongod --install` → `net start` | `main.dev.js:241-290` (src `mongo_services.js:74,95,114`) | yes | needs Administrator; non-admin gets dialog then throw (`Có lỗi khi start VLS mongo service`, line 277) |
| 12 | `restoreDB()` — first run only: `mongorestore --gzip --archive=backup\vlsdb.gz --db vls` | `src\restore_db.js:40-52`; `mongo_services.js:221` | **yes** — `await`ed; 24,280,567 B gzip **[E]** | throws `Có lỗi khi restore VLS mongo data` |
| 13 | `loadDict()`: 42 sub-dictionaries loaded fully into RAM | `main.dev.js:332-336`; `translator\general.js:411`, flags at `:137` | **yes** | throws if already loading (`general.js:412`); no DB → buffered query, then failure |
| 14 | `initHTML2PDFConvertor()`: sets `PUPPETEER_EXECUTABLE_PATH=%USERPROFILE%\AppData\Local\Chromium\Application\chrome.exe`, `await initBrowserWSEndpoint()` (puppeteer launch) | `main.dev.js:343-359`; `html2pdf.js:147-156` | **yes** | catch → `throw new Error('Bạn chưa cài đặt Chromium r588429, ...')`; outer catch logs `Không thể start VLS server` and calls **`app.quit()`** (`:393-396`) |
| 15 | `http.createServer(appExpress)`; `new Socket(httpServer).subscribe()`; `listen(port)` | `main.dev.js:379-392` | yes | `EADDRINUSE` unhandled → outer catch → quit |
| 16 | `mainWindow.loadURL(file://<dir>/app.html)` inside the listen callback | `main.dev.js:389` | ends block | renderer errors do not abort boot |
| 17 | `did-finish-load` → title set, `show()`, `focus()` | `main.dev.js:400-410` | — | — |
| 18 | `autoUpdater.checkForUpdatesAndNotify()` after boot | `main.dev.js:415` | no (async) | silent; `ECONNRESET` noise in logs **[E]** |

Port: dev default `10011` (`main.dev.js:379`), `.env` `VLS_SERVICES_PORT=10012`, and prod fallback is `10012` (`process.env.VLS_SERVICES_PORT||10012`) **[E]**. `app.html:15` hard-codes the same expression in the renderer, so a port change requires both sides.

### 1.2 Prod vs dev boot divergence (important)

* **License**: dev `checkLicense()` can open a local license window and start an express server on **6789** (`main.dev.js:191`). The prod bundle contains **no** `license/index.html` string **[E, 20.4 M chars scanned]**; instead it sets electron-store flags and continues:
  `v.set("isLicense",!0)` (unconditional), then on any validation failure `v.set("isLicense",!1)` and, if not registered, `v.set("status_saoluu",!0)` — **boot never stops**. Dialogs shown: `Không hỗ trợ máy ảo`, `Mã thiết bị không trung khớp với các mã thiết bị ở phía máy chủ`, `Bản quyền chưa được kích hoạt hoặc đã hết hạn...`, `Lỗi khi kiểm tra bản quyền...`, `Thông tin máy này đã bị thay đổi...`.
* **Prod additionally gates on a second Windows service** (`VLSSupporter`) that dev source never starts.
* Prod mongo service name constant is **`vlsMongoDB5`** (`R="vlsMongoDB5"`), falling back to `"MongoDB"` when `sc query` returns `undefined` **[E]**. `src\mongo_services.js` dev default is `vlsMongoDB` — two different service names exist across builds.
* Prod logs `mongoSrvInstalled____________ true` and `officialMongoServiceInstalled____________ false` at 15:03:08 and 15:19:58, yet `mongod`'s own log says it started as Windows service **`'MongoDB'`** on the same dbpath **[E]** — the probe result and SCM reality disagree; treat service detection as unreliable.
* Prod also has `ipcMain` handlers absent from dev source: `applyDbPath`, `download-file-backup`, `open-link`, `app-exit-confirmed`, `get-license-status`, `set-license-status`, `relaunch-app` **[E]**.

### 1.3 Where the user perceives "hang"

Because steps 6–14 are all `await`ed inside `ready`, the time from double-click to a usable window is the *sum* of: license HTTP (up to **30 s**), service install/start (admin prompt possible), `mongorestore` (24 MB gz first run), full dictionary load, and Chromium launch. The splash has a **5,000 ms** minimum visible time regardless. There is no per-step timeout anywhere in this chain: the only timeout is the license HTTP client (`requestTimeout:3e4` in prod `license/config.js`) and mongoose's connect timeouts (`connectTimeoutMS:150000`, `src\server\utils\mongo.js:46`).

---

## 2. DEPENDENCY / RUNTIME TABLE

Native modules and external executables, with measured sizes and load sites.

| Dependency | Size (bytes, [E]) | Expected location | Loaded by | Failure mode |
|---|---|---|---|---|
| `printer.dll` (C# `Vls.Printer.Printing`, `Vls.Printer.GetPrinterStatus`) | 9,216 | `PRINTER_DLL_DIR` = app root in prod (`main.dev.js:43-52`), `<app>\bin\edgejs` in dev | `src\server\utils\printer.js:247-252` via `electron-edge-js` (Electron) or `edge-js` (`:22-27`) | edge `require` throws at first print; **sync** marshal (`:278-287`) blocks the Node event loop per printer |
| `vlslicense.dll` (ffi: `GetRegisterInfo`, `GetMachineId`) | 110,080 | `<LICENSE_FOLDER>\vlslicense.dll` (`main.dev.js:53-54`) | `src\license\index.js` (`ffi.Library`) | license check throws `Không tìm thấy file license`-class errors; in prod gate it only flips store flags |
| `node.dll` (edge-js native host, ABI-pinned) | 18,573,824 | install root | edge-js | mismatch Electron/Node ABI → `edge` load error; cannot be rebuilt without matching headers |
| `pdfium.dll` + `PdfiumViewer.dll` | 15,145,984 + 115,712 | install root | native PDF path / C# printer helper | unused if Chromium path works; dead dependency otherwise |
| `ghostscript4js` (JS wrapper) | — | node_modules + `gswin64c.exe` on PATH | commented out (`printer.js:14-29,64-245`) | **not installed here [E]**; only matters if old print path re-enabled |
| Puppeteer + **Chromium r588429** | Chromium **not shipped** (`asar` has zero `local-chromium` entries **[E]**) | `%USERPROFILE%\AppData\Local\Chromium\Application\chrome.exe`, path injected at `main.dev.js:345-348`; revision from `PUPPETEER_CHROMIUM_REVISION=588429` | `html2pdf.js:147-156` (`puppeteer.launch({headless:true})`) | **hard boot failure** if absent: throw → `app.quit()`; machine checked has no Chromium **[E]** |
| `mongod.exe` | 27,517,952 | `<app>\bin` (prod) / `<app>\bin\mongodb\<platform>\<arch>` (dev) `main.dev.js:316-321` | Windows service installed by app (`mongod --config --install`) | no DB; dialogs, then quit |
| `mongorestore.exe` | 9,422,336 | same bin dir | `mongo_services.js:221` | first-run DB empty; `Có lỗi khi restore VLS mongo data` |
| `mongodump.exe` / `mongoexport` / others | 8.2 / 6.2 MB each; **13 files, 136,293,888 B total** | `<app>\bin` | socket `dumpDb`; unused CLIs ship anyway | none (dead weight) |
| `SumatraPDF.exe` | not shipped | `<app>\bin\SumatraPDF.exe` (path constant only, `main.dev.js:338-341` commented) | none | n/a — dead code |
| `tailwind.min.css` | 2,934,020 | `<app>\resources\` | referenced but **commented out** in `app.html:8` | none; 2.9 MB shipped unused |
| `elevate.exe` | 107,520 | `<app>\resources\` | electron-squirrel/updater elevation | updater fails |
| ad script `http://myad.vietlac.app/.../ajs.php` | remote | network | `app.html:83-99` `document.write` in `<body>` | offline/blocked DNS → parser-blocking request, window paints late; third-party tracking on every launch |

Hard-coded absolute paths / drive assumptions **[E]**:

* `path.parse(mongoConfigFilepath).root + '\ProgramData\VLS\db'` — dev data dir is derived from the **install drive** (`main.dev.js:295-296`); installer conf pins `D:\ProgramData\VLS247\db` and `D:\VietLac\VLSo247\logs\db.log` (`config\mongo.conf`, 103 B).
* `%USERPROFILE%\AppData\Local\Chromium\Application\chrome.exe` — per-user, not per-machine (`main.dev.js:345-348`).
* Prod license API `http://license.vietlacso.com:4567`; dev source `http://150.95.109.81:4567` (`src\license\config.js`); prod embeds `X_Api_Key_PRODUCTION:"003_2024_systemauth_provac…6041"` as a literal **[E]**.
* Backup download `https://vlm.vietlacapi.com/api/v1/Attachment/file/<id>` **[E, ipc handler]**.
* `PRINTER_DLL_DIR` in prod = `resolve(app.getAppPath(),'..','..')`, i.e. the parent of `resources` — comment in source shows the vendor's own `F:\Program Files\VLSo\` assumption (`main.dev.js:47-49`); observed install is `D:\VietLac\VLSo247` **[E, logs]**.
* `LICENSE_FOLDER` doubles as the bin/backup root for socket `dumpDb` (`<LICENSE_FOLDER>\bin`, `<LICENSE_FOLDER>\backup\vlsdb.gz`) — folder semantics are overloaded.

---

## 3. PERFORMANCE FINDINGS

### 3.1 Measured footprint

| Item | Value | Tag |
|---|---|---|
| `main.prod.js` | 21,129,006 B (20,382,855 chars); contains express, mongoose, **aws-sdk** (module at char 11,813,863), swagger, node_modules | [E] |
| `main.prod.js.map` | 23.7 MB | [E] |
| `server.bundle.js` (rebuild artifact) | 11,127,172 B | [E] |
| `resources\app.asar` | 173,880,093 B; header has 2,046 `node_modules` path fragments, 87 `dist`, 32 `.renderer.prod.js`, 3 `main.prod.js`, 2 `splashscreen.html`, 3 `longsogoc` in the first 4 MB | [E] |
| `dist\` renderer | 46 files, 33,065,965 B; largest chunks `renderer.prod.js` 1,898,105; `6` 2,433,641; `7` 2,432,488; `9` 1,711,142; `51103eac…js` 2,876,511; editor bundle ≈430 KB (jquery 86,927 + jquery-ui 253,669 + editor.min 43,669 + editor2 41,290 + spectrum 27,940 + contextMenu 27,437) | [E] |
| `src\` server code | 398 files, 2,388,733 B; `renderls.js` 146,577 B / 3,460 lines; `template.js` 116,054; `general.js` 58,412 | [E] |
| Install bin dir | 13 files, 136,293,888 B (mongod 27.5 MB + 12 unused tools) | [E] |
| Fonts | 27 files, 217,406,332 B; `nom\` alone 203.5 MB, largest TTF `HAN NOM B.ttf` 33,815,824 B | [E] |
| Template zips (`longsogoc`) | 764 files, 32,276,333 B (bulk import payload, not the render path) | [E] |
| WiredTiger DB copy (`vls247\data`) | 76 files, 405,812,454 B — of which 200 MB is `WiredTigerPreplog`×2 + 104 MB `WiredTigerLog.0000000003`, 95 MB `WiredTigerLog.0000000001`, main collection-24 `.wt` 82,731,008 B | [E] |
| Installer | `Setup VLSO247 0.0.24.exe` 249,179,183 B (~237.6 MiB) | [E] |
| Prod logs | error-only (`VLS_LOGLEVEL=5`); no timing lines **[E]** | [E] |

### 3.2 mongod cold start — measured

`logs\db.log` (117,628 B) **[E]**:

* `15:18:00.191` — `Trying to start Windows service 'MongoDB'`
* `15:18:00.265` — `MongoDB starting : pid=3568 port=7102 dbpath=D:\ProgramData\VLS247\db 64-bit`, version `v3.4.15-49-g4ef027f98d`, allocator `tcmalloc`
* `15:18:00.516` — `Detected unclean shutdown - mongod.lock is not empty`
* `15:18:00.639` — `wiredtiger_open config: create,cache_size=3563M,...,log=(enabled=true,archive=true,path=journal,compressor=snappy),checkpoint=(wait=60,log_size=2GB)`
* `15:18:02.525 → 15:18:02.848` — WiredTiger transaction recovery
* `15:18:06.494` — `Access control is not enabled` warning
* `15:18:08.419` — `waiting for connections on port 7102` + `Service running`

**≈8.2 s from `net start` to accepting connections after an unclean shutdown.** This is one sample; a clean shutdown skips the 5 s-ish recovery phase [I]. First app connection: `15:19:58.495` from `127.0.0.1:49723`, client metadata `nodejs 3.1.1`, then 3 pooled connections **[E]**.

`cache_size=3563M` **[E]** is the derived default (½ RAM − 1 GB), i.e. mongod is configured to hold **~3.5 GB of page cache** on this class of machine. That is the single largest memory reservation in the stack.

### 3.3 Cold-start cost model (no end-to-end timer exists)

| Component | Cost | Tag |
|---|---|---|
| Electron/asar parse of 21 MB main bundle (aws-sdk + swagger + mongoose inside) | unmeasured; proportional to 21 MB parse+compile, plus 173.9 MB asar directory indexing | [I] |
| mongod service start | **8.2 s** measured (cold, unclean) | [E] |
| `restoreDB` (`mongorestore` 24.28 MB gz) | only on first run / empty `checkrestore`; single blocking `await` | [I] |
| `loadDict()` — up to 42 collections, each materialised into `Dictionary` maps | unknown entry counts; `NomDict` alone is loaded with `.select()` over the whole collection (`models\NomDict.js:149-165`) | [U] |
| Chromium launch (external `chrome.exe`, puppeteer) | unmeasured; typically 0.3–2 s, and puppeteer's 30 s default launch timeout bounds a hung launch | [I] |
| Splash floor | 5,000 ms `minVisible` | [E] |

The app cannot report a total: `VLS_LOGLEVEL=5` suppresses info/debug, so the vendor's own prod logs contain only errors.

### 3.4 Render / template latency

* Cache is effectively **off**: `RENDER_TEMPLATE_CACHED_TTL=1` (`.env`) and `renderWorship` reads `process.env.RENDER_TEMPLATE_CACHED_TTL || 300` (`RenderTemplateService.js:23`) → 1-second TTL, and any `contentLayoutRuntime` / `fresh` forces a miss (`:23-50`).
* Every preview (`/render-preview-mau-so`) calls `renderWorship(..., fresh=true, isPreview=true)` (`:199-215`) → **full template re-render, no cache**.
* Each render loads the template document (`renderls.js:3338 readLongsoById(longsoId)`) and runs the in-house layout engine; on success it may **write the template back** (`updateSpecificTemplate`, `engine.js` genLsHTML path) — a read-modify-write on every re-layout.
* Fonts: `loadFontRequired` uses **`opentype.loadSync`** (`engine.js:83-97`) on TTFs up to 33.8 MB, on the request path, cached in `_supportedFonts` and only released by explicit `Engine.instance.freeMemory()` (called after print batches, `PrintingService.js:52`; and in `measureTemplateNum`). First render after a `freeMemory()` re-parses the TTF **[I]**.
* `renderCungLeDauNam` / `renderDangSaoGiaiHan` fan out per family and per `giaQuyen`/`cacGiaTien` id (`:135-143`) → N+1 queries.
* Renderer→server is HTTP on localhost from the renderer bundle (`render-template` ×2, `apiEndPoint` ×3, `WebSocket` ×6 in `dist\renderer.prod.js`) **[E]**; whether preview fires per keystroke or on submit is **[U]** (no debounce evidence found in the minified bundle).
* **Search is an unindexed collection scan**: with `SEARCH_WITH_ES=false` the service builds `{$regex: new RegExp('.*'+input+'.*','i')}` for every condition (`ElasticSearchService.js:26-33`) and runs it against hoten/diachi/dvhc/… collections. Regex with a leading `.*` cannot use an index, so result time grows with collection size **[I]**. The ES branch (`SEARCH_WITH_ES=true`) is dead in this build because the mongoose plugin refuses to attach (`VLS_SKIP_ES=true`, `plugins\es\vlses.js:75-77`).

### 3.5 PDF / print latency

* Print = **N Chromium page renders + N C# calls**: `printWorshipPaper` maps worships to `convert()` and awaits `Promise.all` (`printing.js:72+`), each `convert()` doing `puppeteer.connect(...)` → `newPage` → `setContent` → `page.pdf` → `close` (`html2pdf.js:203-230`). Connection is re-established **per conversion**, not per page-close.
* PDF cost logging exists but only at debug: `Quá trình chuyển đổi HTML-PDF mất ${ms}ms` (`html2pdf.js:227-228`) — never emitted in prod (`VLS_LOGLEVEL=5`), so **no measured per-page PDF time available** **[U]**.
* Printing itself is queued and asynchronous (`addPDF2Printer` returns immediately), but the per-printer subscription path calls `printPDFFileSync` (`printer.js:351-374`), which blocks the Node event loop for the duration of the C# print call — during that window the express server, socket heartbeats and every other render stall **[I]**.
* PDFs accumulate in `%TEMP%\VLS\pdfout` with no cleanup (dir absent on this machine, so it is created on first print) **[E, code]**.

### 3.6 UI freeze / jank risks

1. **Renderer is Node-enabled**: `app.html:133-136` `require('electron-store')` and `require('electron')`, plus a remote ad `<script>` inserted with `document.write` inside `<body>` (`:83-99`). Offline, that parser-blocking fetch stalls first paint behind a DNS/connect timeout **[I]**.
2. **Startup script weight**: 5 synchronous jQuery/editor scripts (~430 KB) + `renderer.prod.js` 1.9 MB + 16 lazy chunks (33 MB total on disk) **[E]**. `renderer.prod.js` is `defer`red, so the editor bundle blocks parse before it.
3. **Sync FS/parse on the server thread**: `fs.writeFileSync` (mongo.conf, `main.dev.js:300`), `mkdirp.sync` (`:313`), `opentype.loadSync` on multi-MB TTFs, `updateSpecificTemplate` DB write during render.
4. **Splash timer bug visible in prod logs**: `Object has been destroyed … Timeout._onTimeout` at `main.prod.js:1:25730` — the 3×500 ms `updateStatus` re-fires after the window is gone; harmless but it is the only recurring crash-log signature besides `ECONNRESET`.
5. **`process.exit()` on mongoose error/reconnect-failed** (`utils\mongo.js:50-59`): the app dies mid-session with no dialog. Users describe this as "app crashes/vanishes".
6. **50 MB JSON body limit** on express (`main.dev.js:233`): a single huge `/render-template` POST is parsed on the loop; GC spikes follow **[I]**.

### 3.7 Startup failure modes that look like "lag"

| Symptom | Cause | Evidence |
|---|---|---|
| Splash for a long time, then nothing | Chromium missing → thrown error → `app.quit()` (`main.dev.js:352-358,393-396`) | code + machine without Chromium **[E]** |
| Splash forever / never appears to progress | license HTTP to `license.vietlacso.com:4567` with 30 s timeout before any other step | `main.dev.js:188`, `license/config.js` |
| First launch hangs minutes | `mongorestore` of 24 MB gz + index creation; `autoIndex:true` (`mongo.js:37`) builds all model indexes on first use over ~83 MB of collections | **[E]/[I]** |
| "Please run as Administrator" dialog | service install/start without elevation (`main.dev.js:257-260,277-279`) | code |
| App closes immediately, no error | any throw in boot → catch → `app.quit()` (`:393-396`) | code |
| Window won't close | close intercepted unless `status_saoluu`; sends `open-model-backup` | prod ipc **[E]** |
| Random `ECONNRESET` in logs, app still running | autoUpdater/license remote calls | logs 15:21:24, 16:16:49 **[E]** |

---

## 4. ARCHITECTURAL COUPLING

### 4.1 What is trapped inside Electron

* **Renderer privileges**: `nodeIntegration` effectively on (direct `require('electron')`, `require('electron-store')` in `app.html:133-139`). Any server-side rewrite must drop `app.html` entirely or sandbox it.
* **electron-store is a control plane, not a cache**: keys `KeyData`, `KeyDecode`, `deviceId`, `isLicense`, `status_saoluu`, `active`, `alreadyUsed`. `app.html:135-136` **resets `alreadyUsed=true` and `active=false` on every page load**, so license state is mutated by the UI, not only by the license module. `checkLicense` short-circuits on `getStoreData(ACTIVE)` (`src\license\index.js:141`) — the electron-store bypass.
* **IPC surface** (prod): `applyDbPath` (rewrites `config\mongo.conf`, stops service, quits), `download-file-backup` (axios → `downloads\vlsdb.gz`), `open-link`, `app-exit-confirmed`, `get/set-license-status`, `relaunch-app`, plus renderer listeners `download-progress`, `update-available`, `open-model-backup`, `alert`, `update`. None of this has an HTTP equivalent, so DB switching and backup download are exclusive to the desktop shell.
* **App paths**: install dir is discovered via `app.getAppPath()` and then walked with `..\..`; fonts, printer DLL, license DLL, backup dir, bin dir and log dir are all derived from it (`main.dev.js:43-61`). Server code inherits `process.env.VLS_FONTS_DIR` / `PRINTER_DLL_DIR`, so headless deployment needs those injected.
* **Dialogs as error channel**: `showErrorDialog` (`:197-204`) shows a MessageBox and **throws**; the thrown error aborts boot. Headless mode must convert these to structured logs + process exit.
* **autoUpdater + updater dialogs** (`:77-113`, `:415`), **globalShortcut F12/Ctrl+Shift+I** devtools toggle in prod license block **[E]**.
* **Close interception**: window close is vetoed unless `status_saoluu`, prompting a backup flow; a server deployment has no window and no such veto.

### 4.2 The license-on-6789 trick

`initLicenseServer` (`src\license\index.js:36-139`) starts an **express server on port 6789** inside the Electron main process, serving `/un-zip`, `/download-license`, `/check-license`, `/register`, `/register-trial`. It is a thin proxy to the remote API (`license/config.js: apiEndPoint`, timeout 30 000 ms). Observations:

* Endpoints are **unauthenticated on localhost**; `/un-zip` copies a caller-supplied path into `license.zip`, `/download-license` writes a downloaded file and relaunches. Anything local can drive license installation.
* `/register-trial` sets `ACTIVE=true` and relaunches but **never sets `ALREADY_USED`** — the assignment is commented out (`index.js:124`) — so trial registration is repeatable.
* Prod bundle also logs ` Start check license server on port 6789` on success and, on `EADDRINUSE`, `Không thể kết nối đến máy chủ kiểm tra bản quyền` + a 2 s-delayed `alert` **[E]**.
* **Does the check block normal operation?** In the observed prod path, **no**: an invalid/expired license only sets `isLicense=false` / `status_saoluu=true`, shows an info dialog and continues to boot. In the dev source, an inactive license **does** divert to the license window and starts 6789 (`main.dev.js:188-195`). Which branch the shipped build takes depends on the `checkLicense` return value, not on a hard gate — so a deployment can run fully unlicensed.
* The license "gate" therefore behaves as telemetry/UX, and the real product restriction is the **backup-before-exit** prompt plus store flags.

### 4.3 Business logic physically located in the desktop shell

| Concern | Location | Headless cost |
|---|---|---|
| DB lifecycle (install/start/stop/restore/switch path) | `main.dev.js:241-330`, `mongo_services.js` | must be replaced by a connection string + migration job |
| Dictionary bootstrapping | called from main only (`:332-336`); loader is pure server code (`translator\*`) | reusable, needs an init hook |
| Chromium/PDF bootstrapping | main sets env + launches (`:343-359`) | reusable if browser lifecycle moved to server |
| Printing DLL location + edge host | env from main; `printer.js` reads env | reusable if `PRINTER_DLL_DIR` set and a Windows host exists |
| Template engine | pure server (`vlstpl_engine\*`) | reusable as-is |
| License + trial + device binding | Electron + ffi + electron-store | not portable; would need re-implementation or removal |
| Update channel | electron-updater + `app-update.yml` (79 B) | not applicable |

---

## 5. REWRITE IMPLICATIONS

### 5.1 Drop

1. Splash screen (`@trodi/electron-splashscreen`), `splashscreen.html` 70,159 B, the 3×500 ms status loop, and the destroyed-window timer bug.
2. License gate, `initLicenseServer`/6789, `vlslicense.dll` + ffi, electron-store keys, `/register-trial`, device binding. (Keep the API key out of the new repo — it is a literal in the bundle **[E]**.)
3. `autoUpdater`, `app-update.yml`, `elevate.exe`, updater dialogs, `relaunch-app`.
4. Windows service management (`sc`, `net start`, `mongod --install`), `config\master` host override, `applyDbPath` flow.
5. Dead code: SumatraPDF/ghostscript4js/pdfium/node-printer branches, 12 of 13 mongo CLI binaries (~108 MB), 2.9 MB `tailwind.min.css` (commented out), `fonts` duplication if the engine can reference a shared font dir.
6. Remote ad script (`myad.vietlac.app`) and jquery-ui editor bundle if the new UI does not need the template editor.

### 5.2 Preserve (semantics that must survive)

1. **printer.dll protocol**: assembly `printer.dll`, types `Vls.Printer.Printing` / `Vls.Printer.GetPrinterStatus`, payload `{pathName, printerName, paperSize, copies}`, sync and async variants, paper constants (`PAPER_A3S`), DPI→pixel conversion `mm2pixels(width, rtDPI)`. The C# side is a black box; the cleanest preservation is an out-of-process Windows print worker that loads the same DLL.
2. **Template engine semantics**: `VlsTemplate.fromJson/toJson`, retry policy (`_maxRetry=1`) on `HeightExcessiveError`/`WidthExcessiveError`/`VLSFontSizeNegative`, and the write-back `updateSpecificTemplate` behaviour that mutates stored templates.
3. **Hán-Nôm font assets** (203.5 MB, 12 `nom` faces incl. 33.8 MB `HAN NOM B.ttf`) and the **42-collection dictionary model** (`Dictionary` keyed by `qn`/`chi`/`canchi`/`thang`).
4. **Backup/restore gz contract**: `backup\vlsdb.gz` restored via `mongorestore --gzip --archive --db vls --port`, dump via `mongodump` (`socket-io` `dumpDb`). Users' existing backups must still restore.
5. **Socket events and payload shapes**: `reindex/status`, `printing-status`, `import-data`, `dumpDb` with their 300/500 ms progress ticks.
6. **HTTP route contract**: 106 routes in `router.js` (render-template, render-preview-mau-so, measure-template-num, print-*, search-*), because the renderer and possibly external integrations call them.

### 5.3 Replace

| Current | Why it must change | Candidate |
|---|---|---|
| Embedded `mongod 3.4.15` as a Windows service per install | EOL, admin rights, 8 s cold start, 3.5 GB cache, per-machine data silo | one managed MongoDB 5/6/7 server; migrate with `mongodump`→`mongorestore`; mongoose 5.13 needs a driver/ODM bump (test `useNewUrlParser` removal) |
| `puppeteer` + user-installed Chromium r588429 | broken by default (not bundled), version-pinned to a 2019 snapshot | bundle `puppeteer-core` + pinned Chromium, or a containerized headless Chrome sidecar |
| `edge-js`/`electron-edge-js` calling C# in-process | Node ABI lock to Electron, synchronous blocking | .NET print service (same DLL, same protocol) or a small Windows worker over local HTTP/named pipe |
| `ffi` + `vlslicense.dll` | native, Windows-only, licensing that does not gate anyway | remove; if needed, license as a server-side entitlement |
| `electron-store` flags | UI-reset license state, per-user file | server-side settings table |
| `chrome-headless-render-pdf` legacy `Html2Pdf` | dead path, per-user chrome path | delete |
| Elasticsearch plugin | skipped at runtime (`VLS_SKIP_ES=true`, `plugins\es\vlses.js:75-77`); `/search` silently degrades to Mongo `$regex` scans (`ElasticSearchService.js:26-33`) | either provision ES 6.3 (`es\client.js` hardcodes `apiVersion 6.3`, port 9200) or keep the Mongo path but add a text index / normalized fields and drop the ES branch |

### 5.4 Top 5 risks

| # | Risk | Why it bites | Mitigation |
|---|---|---|---|
| 1 | Print fidelity / blocking | Only `printer.dll` knows the paper/DPI semantics; sync edge calls stall the loop; no golden outputs exist | capture golden PDFs + printer status responses from the current build **before** touching it; run print calls in a separate worker process; feature-flag paper sizes |
| 2 | Template engine regressions | 3,460-line `renderls.js` + 116 KB `template.js`, no tests, write-back mutates data | freeze a corpus of 20–50 real worships + their HTML, diff byte-for-byte after refactor; keep engine code verbatim in phase 1 |
| 3 | Data migration (mongo 3.4 → modern) | 3.4 dump/BSON compatibility, index definitions, `autoIndex:true` behaviour differences | migrate with 3.4 `mongodump` then restore with matching-era `mongorestore`, verify counts/indexes; disable autoIndex in prod and build explicitly |
| 4 | Dictionary memory/latency | All 42 dicts in RAM per process; unknown sizes; 203 MB of fonts with sync `loadSync` | measure collection sizes first (`db.stats()`), precompute serialized dicts at build time, lazy-load per language, replace opentype parsing with precomputed metrics |
| 5 | Boot-order implicit contracts | `restoreDB` relies on mongoose buffering (`autoHandlingMongo` not awaited); license/VLSSupporter service checks; first-run empty-DB path | make startup explicit: connect → verify schema version → seed if empty → readiness probe; add per-step timeouts and a health endpoint |

---

## 6. UNKNOWNS

1. **Dictionary sizes / entry counts** — no mongod was started; `data\` is WiredTiger, not readable offline. `loadDict` cost is therefore unquantified.
2. **Real cold-start duration** — prod logs are error-only (`VLS_LOGLEVEL=5`); the 8.2 s figure covers only mongod. Electron/asar parse, dict load, Chromium launch are unmeasured.
3. **Render latency** — `Quá trình chuyển đổi HTML-PDF mất Xms` is debug-level and never appears in the vendor logs; no per-template timing exists.
4. **Memory RSS** — no process sample; only `cache_size=3563M` is known. Electron + Chromium + 203 MB font dir + dict maps are unquantified.
5. **Whether prod ever calls `initLicenseServer`** — the module and its log strings are in the bundle **[E]**, but no call site was located in the extracted boot function; the dev source calls it only on the inactive branch (`main.dev.js:191`).
6. **Which browse/preview events hit `/render-template`** — minified renderer shows 2 references; whether the UI debounces or renders per keystroke is unresolved. The same applies to `/search`: the `$regex` scan cost per keystroke versus per submit is not established.
7. **Index build time** on first use with `autoIndex:true` over the real collections.
8. **Service-name truth**: prod constant `vlsMongoDB5` vs `mongod` log `service 'MongoDB'` vs dev constant `vlsMongoDB`; `isInstalled` returning `true` while the installed name appears to differ suggests the probe is unreliable, and the real SCM name on customer machines is unverified.
9. **`app.asar.unpacked` contents** (native modules that must be outside the archive) — directory exists but was not enumerated.
10. **Whether `tailwind.min.css` is consumed by templates or the license UI** — commented out in `app.html`, but 2.9 MB is shipped; no other reference was found.
11. **Chromium revision compatibility** — r588429 is hard-coded via env; whether any newer Chrome works with this puppeteer version is untested, and it is absent from the examined machine.
12. **`longsogoc` 764 zips** — used only by an import flow (3 references in asar header); the importer and its decompression path were not traced.
