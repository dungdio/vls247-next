# ARCHITECTURE-MAP — VLS247 (Việt Lạc Sớ 24.7)

A8 · Runtime & behavioral forensics · READ ONLY · 2026-11-26
Nguồn: `C:\Users\THHTP\vls247\src` (source dev), `C:\Users\THHTP\vls247\main.prod.js` + `C:\Users\THHTP\vls247-next\analysis\{main,renderer}.prod.js` (bundle ship), `C:\Users\THHTP\Downloads\vlso247\x\VLSo247` (bản cài), `C:\Users\THHTP\vls247-next\packages` (Next).

Nhãn: **VERIFIED** = đọc trực tiếp code/file máy này · **VERIFIED RUNTIME** = có bằng chứng tiến trình/cổng/file sinh ra lúc chạy · **INFERRED** = suy ra từ code+bundle, chưa quan sát · **CONFLICT** = hai nguồn lệch nhau · **UNVERIFIED** = chưa đủ bằng chứng.

---

## 0. BA THẾ HỆ MÃ — đừng trộn

| Thế hệ | Vị trí | Đặc điểm | Bằng chứng |
|---|---|---|---|
| **G1** source dev | `C:\Users\THHTP\vls247\src\main.dev.js` (426 dòng) | Không có `ipcMain.on` nào; mongo service `vlsMongoDB`; conf `port=7101`; express mặc định `10011`; không guard đóng app; không `electron-store` | `src/main.dev.js:12,147-157,245-247,303,379`; grep toàn `src` chỉ ra 1 hit `ipcMain` (dòng import 12) |
| **G2** bundle ship | `vls247\main.prod.js` = `vls247-next\analysis\main.prod.js` (21 129 006 B, sha256 `e563e190b897f18735aef40cc6c3f4de376fecc43ea40119c2bd33386aecca5b`); renderer `bc3a020c…` 1 898 105 B | Có 8 kênh IPC, service `vlsMongoDB5` (fallback `MongoDB`), `VLSo247DB`, conf `port=7102 bind_ip=0.0.0.0`, express default `10012`, `status_saoluu`, giấy phép qua electron-store | byte offset trong bundle: `20860` (`R="vlsMongoDB5"`), `26954-27228` (`mongoSrvInstalled`/`officialMongoServiceInstalled`/`VLSo247DB`), `30999` (`10012`), `31202` (`applyDbPath`) |
| **G3** Next rewrite | `C:\Users\THHTP\vls247-next\packages\{api,engine,web,print-agent}` | Fastify 4, không Electron, Mongo native driver, JWT, PWA + print-agent | `packages/api/src/server.mjs:52-123`, `packages/api/src/db.mjs:12-33` |

Bản cài `app.asar` chứa entry `main.prod.js` size 21 129 006 và `renderer.prod.js` size 1 898 105 — **trùng khít** hai file analysis (header asar: `main.prod.js size=21129006 offset=6815`, `renderer.prod.js size=1898105 offset=79367140`). Byte-identity asar ↔ file: **UNVERIFIED** (hash qua asar lỗi do stream đóng; chỉ khớp size + sha của bản local).

→ **Kết luận nền:** `src/main.dev.js` **không phải** mã đã ship. Mọi mô tả hành vi runtime phải lấy từ G2; G1 chỉ dùng đối chiếu drift. Báo cáo A1/A2/A5 dựa trên G1/G2 nào cần ghi rõ.

---

## 1. BOOT (G1, đọc trực tiếp — đúng thứ tự)

`src/main.dev.js`:

1. **Nạp env + thư mục cài** — `dotenv.config({path: __dirname/.env})` (38-40); dev: `vlsAppDirectory = <repo>` + `PRINTER_DLL_DIR=bin/edgejs` (43-45); prod: `path.resolve(app.getAppPath(),'..','..')` (49) + `API_END_POINT=http://150.95.109.81:4567` (51); `LICENSE_FOLDER`, `LICENSE_FILE_PATH=vlslicense.dll` (53-54); `VLS_ELECTRON_LOG_DIR=<app>/logs`, `VLS_FONTS_DIR=<app>/fonts` (60-61).
2. **Bắt lỗi toàn cục** — `uncaughtException` / `unhandledRejection` chỉ log, **không thoát** (65-73). Lỗi async sau đó có thể để app ở trạng thái nửa sống.
3. **autoUpdater** — gắn listener trước cả `ready` (77-113); `update-available`/`download-progress` gửi vào `mainWindow.webContents` **khi `mainWindow` còn null** (82,95) → `TypeError` nếu updater bắn sớm; đã bọc bởi uncaughtException nên chỉ log.
4. **Single instance** — `app.makeSingleInstance(...)` (147-153) + `if (isSecondInstance) app.quit()` (155-157). API này bị xoá từ Electron 12 → **Electron ≤ 11** (INFERRED, xem §9).
5. **`app.on('ready')`** (159):
   - dev: `installExtensions()` (161-164).
   - `Splashscreen.initDynamicSplashScreen({windowOpts:{show:false,width:1366,height:768}, templateUrl: splashscreen.html, minVisible:5000})` (172-183) → `mainWindow = main` (185). Không set `webPreferences` ở bất kỳ đâu ⇒ mặc định Electron cũ: `nodeIntegration:true, contextIsolation:false` (**INFERRED**, củng cố bởi renderer gọi `window.require('electron').ipcRenderer`).
6. **Cổng giấy phép** — `await checkLicense()` (188). `!active` → `initLicenseServer(mainWindow)` (191) + `loadURL(file://…/license/index.html)` (192) + `send('alert',…)` sau 1 s (193-195). **Không** khởi động express/mongo/renderer chính. Nhánh này là **cửa chặn đầu tiên**.
7. Nhánh `active` (196-416), trong `try`:
   - `updateStatus()` bơm chữ vào splash (`splashScreen.webContents.send("update", …)`, 205-212).
   - `initExpress()` (216-233): compression → morgan → bodyParser 50mb → express-validator → `Router(appExpress)`.
   - `initMongo()` (292-330) — chi tiết §2.
   - `initDictionary()` — `Translator.instance.loadDict()` (332-336).
   - `initHTML2PDFConvertor()` (343-359) — set `PUPPETEER_EXECUTABLE_PATH=%USERPROFILE%\AppData\Local\Chromium\Application\chrome.exe` rồi `HTML2PDFConvertion.instance.initBrowserWSEndpoint()`; lỗi → `throw` kèm link tải Chromium revision.
   - `http.createServer(express)` + `new Socket(httpServer).subscribe()` (382-385).
   - `httpServer.listen(port, …)` → **chỉ trong callback mới** `mainWindow.loadURL(file://…/app.html)` (387-392). `port = process.env.VLS_SERVICES_PORT || 10011` (379).
   - `catch` (393-396): log + `app.quit()` — **mọi throw ở 4 bước trên giết app**, không dialog nếu lỗi không đi qua `showErrorDialog`.
8. **Sau nhánh** — `did-finish-load`: set title từ `./package.json` (productName/version/buildVersion) + `show()` (400-410); `closed` → `mainWindow=null` (412-414); `autoUpdater.checkForUpdatesAndNotify()` (415); menu build (417-418).

### 1bis. BOOT (G2 — bản thật đã ship), khác G1 ở đâu
- Service: `R="vlsMongoDB5"` (offset 20860), nếu `isInstalled` trả `undefined` thì `R="MongoDB"` (26954); kiểm thêm service chính thức `MongoDB` (27073); chỉ cài khi **cả hai** đều thiếu, display name `VLSo247DB` (27228).
- Express default `10012`, không phải 10011 (30999).
- Có `electron-store`: `v.set("status_saoluu", !1)` ngay sau splash (24369); `v.set("isLicense",…)`.
- `globalShortcut.register("F12")` + `"CommandOrControl+Shift+I"` mở devtools (24369) — **debug shortcut tồn tại trong bản ship**.
- 8 kênh IPC (xem §4) + guard đóng app (§5).
- `license.dbg`: `appendFileSync(<LICENSE_FOLDER>/license.dbg, `${userId}#${expired}``)` (8543) — ghi file mỗi lần đọc license.

### 1ter. BOOT G2 — quan sát trực tiếp trong bundle (offset 24169→31000) — **thay thế §1 khi nói về bản đã ship**

Thứ tự thật trong `app.on('ready')` (I(generator) tại 24300+):

1. `initDynamicSplashScreen` → `new electron-store()` → `v.set("status_saoluu",!1)` → `globalShortcut.register("F12")`, `("CommandOrControl+Shift+I")` → toggleDevTools (24350-24420).
2. `const {isVirtual: N, systemInfo: C} = await getSystemInfo()`; **`if (N) return void dialog.showMessageBox({type:'info',title:'Trạng thái:',message:'Không hỗ trợ máy ảo'})`** ⇒ **return khỏi ready**, app treo ở splash. **Cửa chặn cứng duy nhất trong luồng license (24169)**.
3. `GPGSign(C)` → `decodeDeviceID(C, gpgSign.sign)` → `v.get("KeyData")` → **`v.set("isLicense",!0)` (lạc quan, trước khi kiểm tra)** → `decodeKey(KeyData, deviceId)` → `checkLicense(<deviceId trong KeyData>)` (HTTPS `vlm.vietlacapi.com/api/v1`) → so `dateExpired >= hôm nay` + `status=='activate'` + deviceId ∈ `Object.values(r.data)` → `M=true`; mọi nhánh sai: `dialog.showMessageBox({type:'info', title:'Trạng thái:', message:'Bản quyền chưa được kích hoạt hoặc đã hết hạn…' | 'Mã thiết bị không trung khớp…' | 'Lỗi khi kiểm tra bản quyền…' | 'Thông tin máy này đã bị thay đổi…'})`.
4. `M || (v.set("status_saoluu",!0), v.set("isLicense",!1))` ⇒ **app VẪN boot khi chưa có bản quyền** (chỉ dialog). Không có cửa sổ `license/index.html` trong luồng G2.
5. `w("xin vui lòng đợi khi ứng dụng đang khởi tạo!")` (gửi `update` vào splash, tự lặp 4 lần).
6. `w("dịch vụ hỗ trợ VLS")` → `await p()` = **VLSSupporter / service `bhagentUpdate`**: `new Service(binDir)`, `isInstalled()`; thiếu → `O("Chưa cài đặt VLSSupporter, tải tại đây https://github.com/coorhair/VLSo/releases")` + `throw`; `isRunning()` → `start()` (net start). **Cửa chặn cứng thứ hai** (28528-28827).
7. `w("express")` → `const S = e()` (dựng express: compression, morgan('tiny'), body-parser 50mb, express-validator, `Router(S)`).
8. `w("dữ liệu")` → `await o()` = Mongo: service `R='vlsMongoDB5'` (rơi về `'MongoDB'` khi `isInstalled` trả `undefined`), cài `VLSo247DB` nếu cả hai thiếu, `ensureRunning(R)` (60 × 1 s poll) — fail ⇒ `O(...)` + throw; `config/mongo.conf` (tạo nếu thiếu: `dbpath=<ổ>:\ProgramData\VLS247\db`, `logpath=<app>/logs/db.log`, `port=7102`, **`bind_ip=0.0.0.0`**), mkdirp dbpath, **`config/master`**: nếu có thì đọc dòng 1 `ip:port` → `mongodb://<ip>:<port||7102>/vls` (**DB từ xa**, bỏ qua service local cho phần connect), `autoHandlingMongo(y)` không await, `service && await restoreDB(service, <app>/backup)`.
9. `w("từ điển")` → `await f()` loadDict → `w("bộ chuyển đổi html pdf")` → `await A()`: `PUPPETEER_EXECUTABLE_PATH=%USERPROFILE%\AppData\Local\Chromium\Application\chrome.exe`, `initBrowserWSEndpoint()`, fail ⇒ throw `Bạn chưa cài đặt Chromium r<PUPPETEER_CHROMIUM_REVISION>, hãy tải về từ https://commondatastorage.googleapis.com/chromium-browser-snapshots/index.html?prefix=Win<arch>?/<rev>/`.
10. `w("sắp hoàn thành quá trình khởi tạo")` → `port = VLS_SERVICES_PORT || 10012` → `http.createServer(S)` → `new Socket(server).subscribe()` → `server.listen(port, () => { Logger.info('Server started at '+port); q.loadURL('file://'+__dirname+'/app.html') })`.
11. `catch (e) { Logger.error("Không thể start VLS server", e); app.quit() }` — mọi throw ở 6-9 giết app, không dialog phụ.
12. `did-finish-load` → title `${productName} v${version}b${buildVersion} - ${description}` từ `./app/package.json` + `show()/focus()`; IPC `applyDbPath` đăng ký **sau** listen; `menu.buildMenu()`.

**Khác G1 (đúng/sai đều quan trọng):** không có `license/index.html`; có **service thứ hai bắt buộc** `bhagentUpdate`; `bind_ip=0.0.0.0` (mở LAN) thay vì `127.0.0.1`; đọc `config/master` cho DB từ xa; `status_saoluu` bị đặt `true` cả khi **chưa có bản quyền** (⇒ lần đóng app đó sẽ **không** hỏi sao lưu); nâng quyền: `runCommandWithPerms` (sudo-prompt, `{name:"VLSo247"}`) **chỉ được định nghĩa, không có call site** ⇒ mọi `sc/net/--install` chạy unelevated, app phải được mở bằng Administrator.

---

## 2. MONGODB — service, cổng, dbpath, quyền

**G1** `src/mongo_services.js`:
- `isInstalled` = `sc query "<name>"` (74-83); `install` = `"<bin>\mongod.exe" --config "<mongo.conf>" --serviceDisplayName "<dn>" --serviceDescription "<ds>" --serviceName "<name>" --install` (95-105); `start` = `net start "<name>"` (114-124); `isRunning` parse `sc query` dòng 3→`[code,STATE]` (168-213); `uninstall` `--remove` (152-161); `restoreDB`/`dumpDB` dùng `mongorestore|mongodump --gzip --archive=… --db … --port …` (221-251).
- Chạy bằng `node-run-cmd` **không nâng quyền**; `runCommandWithPerms` (sudo-prompt) bị comment ở cả 3 chỗ gọi (99,118, `main.dev.js` không dùng) ⇒ cài/start service **cần app đã chạy elevated**.

**G1** `src/main.dev.js:292-330` `initMongo()`:
- `config\mongo.conf`, nếu chưa có thì ghi 4 dòng: `dbpath=<ổ cài>\ProgramData\VLS\db`, `logpath=<app>\logs\db.log`, **`port=7101`**, `bind_ip=127.0.0.1` (300-305).
- `mkdirp.sync(mongoDataDir)` (310-315); bin = `bin/mongodb/<platform>/<arch>` (dev) hoặc `bin` (prod) (316-321).
- `initializeMongoService()`: platform ≠ win32 → **return luôn** (243); cài nếu thiếu, `showErrorDialog('Vui lòng khởi động phần mềm với quyền Adminstrator.')` khi `install` trả false (255-267); start nếu chưa chạy, cùng dialog khi fail (275-287).
- `mongo.autoHandlingMongo()` không await (325) → `restoreDB(mongoService, <app>/backup)` ngay sau (327-329). `restoreDB` đọc `CheckRestore.findOne()` **trước khi** kết nối xong (`restore_db.js:40-48`), nếu lỗi restore → `throw` (48).

**G2** khác: conf do `applyDbPath` ghi `port=7102`, `bind_ip=0.0.0.0` (31202); service `vlsMongoDB5`/`VLSo247DB`; dbpath chọn từ UI (dialog "Cập nhật…"), app stop service rồi ghi lại conf.

**Port thật trong `.env`** (`C:\Users\THHTP\vls247\.env`): `MONGODB_URI=mongodb://127.0.0.1:7102/vls`, `MONGODB_PORT=7102`, `VLS_SERVICES_PORT=10012`.

**CONFLICT (đã xác nhận bằng file thật):**
1. `main.dev.js:303` ghi `port=7101` nhưng `.env` + `config/mongo.conf` bản cài dùng **7102** → G2 sửa thành 7102, G1 chưa.
2. `mongo_services.js` default `'VLSMongoDB'` vs G1 gọi `'vlsMongoDB'` vs G2 `'vlsMongoDB5'` → tên service phụ thuộc thế hệ; audit theo tên cũ sẽ ra "không tồn tại" một cách sai.
3. `dbpath` G1 = `<ổ cài>\ProgramData\VLS\db`; bản cài thật = `D:\ProgramData\VLS247\db` (VLS**247**), `logpath=D:\VietLac\VLSo247\logs\db.log`.

---

## 3. TIẾN TRÌNH & CỔNG (một tiến trình Node duy nhất + Chromium)

| Cổng | Ai mở | Bằng chứng |
|---|---|---|
| **7101** | mongod theo conf G1 | `main.dev.js:303` |
| **7102** | mongod theo `.env` / conf G2 / `MONGODB_PORT` | `.env`; `config/mongo.conf` bản cài; `socket-io/index.js:117` fallback `7101` (**CONFLICT** với .env) |
| **10011** | express G1 default | `main.dev.js:379` |
| **10012** | express G2 default & `.env` | bundle 30999; `.env` |
| **6789** | license server (express thứ hai, chỉ khi license fail) | `src/license/config.js` `checkLicenseServerPort: 6789`; `license/index.js:130` |
| **4567** | server bản quyền thật `150.95.109.81:4567` (chỉ gọi khi user bấm đăng ký/kiểm tra) | `license/config.js:2`; `license/index.js:82,99` |
| ws cùng cổng express | `ws.Server({server})` + heartbeat 30 s | `server/socket-io/index.js:27,31-39` |

- `ws` events: `reindex`/`status`, `printing-status`, `import-data`/`import-data-status`, `dumpDb` (socket-io/index.js:50,71,91,110); G2 có thêm `dumpDb247` (renderer gửi).
- `dumpDb` chỉ chạy `if (process.versions['electron'])` và dùng `LICENSE_FOLDER/bin` (112-126) — bản web (web-server.js) sẽ **im lặng không backup**.

Renderer không gọi HTTP trực tiếp cho mọi thứ: nó gọi API qua express nội bộ (`BASE_URL`), và dùng `electron-store` + `ipcRenderer` cho license/exit.

---

## 4. IPC & MÔ HÌNH BẢO MẬT

**G2 — `ipcMain.on`:**
`applyDbPath`, `get-license-status`, `set-license-status`, `app-exit-confirmed`, `relaunch-app`, `download-file-backup`, `open-link`, `__ELECTRON_LOG__` (electron-log tự gắn).
**main → renderer:** `license-status`, `open-model-backup`, `alert`, `update-available`, `download-progress`, `printing-progress`, `import-data-progress`, `reindex-progress`, `dumpDb-status`.

Trích (bundle offset 33525/33757):
```js
ipcMain.on("app-exit-confirmed", () => { v.set("status_saoluu", !0); app.quit() })
mainWindow.on("close", e => { if (!v.get("status_saoluu")) { e.preventDefault(); q.webContents.send("open-model-backup") } })
ipcMain.on("get-license-status", e => { const t = v.get("isLicense", !1); e.sender.send("license-status", t) })
```
Renderer (bundle offset 25421): `N.send("get-license-status"); N.once("license-status", …)`; `N.send("set-license-status", true)`; `N.send("app-exit-confirmed")`.

**Bảo mật:** không có `preload`, không `contextBridge`, không `contextIsolation`/`nodeIntegration` được set ở G1 **và** G2 (grep 0 hit `webPreferences` trong `main.prod.js`). Renderer gọi thẳng `require('electron')`, `require('fs')`, `require('electron-store')` (bundle: `require("electron").ipcRenderer : t("electron").ipcRenderer}`). ⇒ **renderer có full Node**, mọi XSS/HTML template độc hại = RCE. Đây là thuộc tính kiến trúc, không phải bug lẻ.

---

## 5. VÒNG ĐỜI

- **Single instance:** `makeSingleInstance` focus cửa sổ cũ (G1 147-153; G2 23935) — **không** dùng `requestSingleInstanceLock` (0 hit) ⇒ Electron cũ.
- **Tray:** KHÔNG có. 6 hit `Tray` trong `main.prod.js` đều thuộc pdfium (`PickTrayByPDFSize`), không phải `new Tray` (0 hit) ⇒ app không có tray, đóng cửa sổ = thoát (sau guard backup).
- **Đóng/quit (G2):** `close` → nếu `status_saoluu=false` thì `preventDefault()` + mở modal sao lưu; renderer bấm "Thoát" → IPC `app-exit-confirmed` → set true → `app.quit()`. G1 **không có** guard này (`window-all-closed` → `app.quit()`, 134-140).
- **`status_saoluu`:** key electron-store, reset `false` mỗi lần boot (24369), set `true` khi xác nhận thoát **và cả khi chưa có bản quyền** (`M||(v.set("status_saoluu",!0),…)`) ⇒ nghĩa là "đừng chặn close", không phải trạng thái sao lưu thật.
- **Relaunch khi license:** sau copy `license.zip` thành công → `mainWindow.removeAllListeners('close'); mainWindow.close(); app.relaunch(); app.exit()` (`license/index.js:46-50, 64-68, 120-124`). Cùng pattern ở `/register-trial` (117-126).
- **`acceptRelauch`** (typo trong code) chặn relaunch khi license hết hạn/sai máy (195,199,206).
- **Menu:** chỉ 2 mục `Xem → Làm mới / Toàn màn hình` ở bản ship (`menu.js:284-308`); dev mới có devtools menu (34-48).
- **Cache/session:** không cấu hình `session`/`partition`; dữ liệu Chromium nằm ở `%APPDATA%\<app name>\` (userData mặc định, electron-store v2 cũng ở đây). Trên máy này **không tồn tại** thư mục đó (§7).

---

## 6. FILE ĐỌC/GHI CÓ Ý NGHĨA

| File | Ai ghi/đọc | Nội dung | Bằng chứng |
|---|---|---|---|
| `<app>\config\mongo.conf` | G1 ghi nếu thiếu (4 dòng), G2 ghi lại qua `applyDbPath` | `dbpath`, `logpath`, `port`, `bind_ip` | `main.dev.js:298-308`; bundle 31202; bản cài: `dbpath=D:\ProgramData\VLS247\db`, `port=7102`, `bind_ip=127.0.0.1` |
| `<app>\vlslicense.dll` | ffi đọc `GetRegisterInfo`, `GetMachineId` | userId, key, expired, machineId | `license/index.js:170-212, 245-257` |
| `<app>\license.zip` | giải nén đè vào `<app>` rồi relaunch | chứa `vlslicense.dll` | `license/index.js:21, 148-166, 215-232` |
| `<app>\license.dbg` | **append** `userId#expired` mỗi lần đọc license | dấu vết license | bundle 8543 |
| `<app>\logs\vls4_<yyyymmdd>.log` (max 5 file) | tracer dailyfile | log app | `server/utils/Logger.js:14-25` |
| `<app>\logs\db.log` | mongod `logpath` | log DB | `main.dev.js:302` |
| `%TEMP%\VLS\htmlout\<uuid>.html` | puppeteer render | HTML tạm | `server/utils/html2pdf.js:64-66, 84-85` |
| `%TEMP%\VLS\pdfout` | PDF kết quả | `html2pdf.js:59-63, 137-139` |
| `<app>\backup\vlsdb.gz` | `restoreDB` (đọc) / `dumpDB` (ghi) | mẫu DB + backup | `main.dev.js:328`; `restore_db.js:43`; `socket-io/index.js:115` |
| electron-store `config.json` trong `%APPDATA%\<app>` | `active`, `ACTIVED_TIME`, `isLicense`, `status_saoluu`, `alreadyUsed` | trạng thái license/exit | `license/constant.js`; bundle 24369/33525 |

---

## 7. THỰC TẾ RUNTIME TRÊN MÁY NÀY (bằng chứng lệnh, xem RUNTIME-AUDIT.md §1)

- **Không** có service `vlsMongoDB`, `vlsMongoDB5`, `MongoDB` (`sc query` → 1060).
- **Không** có `%APPDATA%\vls*` ⇒ electron-store trống ⇒ `checkLicense` phải đi nhánh file.
- **Không** có `%LOCALAPPDATA%\Chromium\Application\chrome.exe` ⇒ `initHTML2PDFConvertor` sẽ throw.
- **Không** có `C:\ProgramData\VLS` hay `D:\ProgramData\VLS247`.
- `mongod.exe` **đang chạy** (pid 13860) từ `…\VLSo247\bin\mongod.exe` nhưng cmdline `--dbpath C:\Users\THHTP\vls247\data --port 7102 --bind_ip 127.0.0.1` ⇒ do **quá trình điều tra** khởi động, không phải service của app.
- Log trong bản cài trỏ `D:\VietLac\VLSo247\...` — ổ D tồn tại nhưng **không có** `D:\VietLac` ⇒ log được copy từ máy khác; app Electron **chưa từng chạy trên máy này** (VERIFIED: không tiến trình VLSo247, không userData, không service).

---

## 8. SO VỚI NEXT (`packages/api/src/{server,app,db}.mjs`)

| Khía cạnh | Gốc (G2) | Next | Đánh giá |
|---|---|---|---|
| HTTP framework | Express 4 + morgan + express-validator | Fastify 4 (`app.mjs:50`), `@fastify/cors` origin true (56), `@fastify/jwt` (57) | Đổi hợp lý; CORS `origin:true` rộng hơn gốc (gốc không CORS) |
| Bootstrap | license → express → mongo service → dict → chromium → listen → loadURL | `require engine.cjs` → `connect(uri)` → engine init (fail ⇒ render 503, **không chết**) → seed owner → listen | Next **mềm dẻo hơn**: engine lỗi vẫn sống (`server.mjs:58-69`) |
| DB | Service Windows `vlsMongoDB5` + restore mẫu | Không service, không auto-install; `MongoClient` thuần tới `mongodb://127.0.0.1:7102/vls2` (`db.mjs:12-33`) | Next bỏ toàn bộ phần "cài service" ⇒ hết blocker admin, nhưng **không tự lo mongod** |
| Port | 10012 (`VLS_SERVICES_PORT`) | 3100 (`VLS_PORT`), host 127.0.0.1 (`server.mjs:52,127`) | Khác; tài liệu/script cũ trỏ 10012 sẽ sai |
| Static | `file://…/app.html` + `dist/editor` | `GET /`, `/sw.js`, `/w/*` từ `packages/web`, chống traversal (`server.mjs:35-46,94-100`) | Next có guard; gốc tin `file://` |
| Health | Không có | `GET /health → {ok, engine, db}` (`app.mjs:65`) | Next thêm mới |
| License | ffi `vlslicense.dll` + license.zip + server 4567 + electron-store | **Không có** license layer (JWT + users/roles owner) | Thiếu: không có cơ chế "máy đã mua" tương đương; UNVERIFIED nếu cố ý |
| In ấn | `printer.dll`/edge-js + `printing.js` + pdfium | `packages/print-agent` (Node agent + token) | Khác kiến trúc, chưa đối chiếu hành vi |
| Chromium/PDF | puppeteer tới Chromium cài tay (`%LOCALAPPDATA%`) | `pdf.mjs` `renderPdf` + `VLS_FONTS_DIR`, thiếu fonts ⇒ 503 `PDF_UNAVAILABLE` | Next không phụ thuộc Chromium ngoài (cần xác nhận trong `pdf.mjs`) |
| Electron shell | Có | **Không** (chỉ web/PWA) | Thiếu toàn bộ IPC/tray/exit-guard/autoUpdater |

---

## 9. UNVERIFIED / cần đo thêm

1. **Byte-identity** asar ↔ `analysis/*.prod.js` (mới khớp size + sha bản local). Cách làm: extract asar rồi sha256, hoặc `npx asar extract-file`.
2. **Phiên bản Electron** (suy từ `makeSingleInstance` ⇒ ≤ 11). Lấy chính xác: `resources\electron.asar` không chứa version; đọc `VLSo247.exe` PE resource `Electron`/`Chrome` hoặc `process.versions` khi chạy.
3. **`webPreferences` hiệu lực**: không set ở code ⇒ mặc định theo Electron version; cần chạy thật để xác nhận `nodeIntegration`.
4. **Thứ tự restore vs connect**: `restore_db.js:40-48` query trước khi Mongo sẵn sàng — hành vi thực tế (buffer/hang 150 s/exit) chưa đo.
5. **`config\mongo.conf` ai ghi trên máy đích**: bản cài có `D:\ProgramData\VLS247` (G2 `applyDbPath`), không phải G1 ⇒ xác nhận G2 là bản đã dùng.
6. Nhánh G2 `download-file-backup`, `relaunch-app` chưa trích hết — chưa rõ có gọi server bản quyền hay chỉ local.
