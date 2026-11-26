# RUNTIME-AUDIT — VLS247: chạy thật cần gì, chết ở đâu, vì sao

A8 · 2026-11-26 · READ ONLY · kèm `ARCHITECTURE-MAP.md` (cùng thư mục)
Nhãn: **VERIFIED** (đọc code/file) · **VERIFIED RUNTIME** (có tiến trình/cổng/file sinh ra) · **INFERRED** · **CONFLICT** · **UNVERIFIED**.

> **Tiền đề quan trọng:** bản gốc **chưa từng chạy trên máy này**. Không có phiên runtime nào của app để quan sát ⇒ **không có mục nào là VERIFIED RUNTIME**. Mọi kết luận hành vi dưới đây = đọc mã G2 (bundle ship) + trạng thái máy đo bằng lệnh. Cùng kết luận với `docs\audit\LICENSE-PRINT-AUDIT.md:9-11`.

---

## 1. Trạng thái máy đo được (VERIFIED, lệnh read-only)

| Hạng mục | Kết quả | Ý nghĩa cho boot G2 |
|---|---|---|
| `sc query vlsMongoDB` / `vlsMongoDB5` / `MongoDB` | cả 3 → `FAILED 1060: The specified service does not exist` | sẽ rơi vào nhánh **cài service** (`install ... --serviceName vlsMongoDB5`) |
| service `bhagentUpdate` (VLSSupporter) | **không tồn tại** (cùng lệnh `sc query`) | **chặn cứng ngay bước 6** của boot |
| `mongod.exe` | đang chạy pid **13860** = `…\VLSo247\bin\mongod.exe --dbpath C:\Users\THHTP\vls247\data --port 7102 --bind_ip 127.0.0.1`, start 2026-11-24 21:28:42 | do **điều tra** bật, không phải service của app ⇒ app vẫn thấy "service chưa cài" |
| `%APPDATA%` khớp `(?i)vls|vietlac|vlso247` | **không có** | electron-store trống: `KeyData`, `isLicense`, `status_saoluu` đều chưa từng ghi ⇒ license = chưa kích hoạt |
| `%LOCALAPPDATA%\Chromium\Application\chrome.exe` | **không có** | `initBrowserWSEndpoint()` throw → app.quit ở bước 9 |
| `C:\ProgramData\VLS`, `D:\ProgramData\VLS247\db`, `D:\VietLac` | **không có** (D: tồn tại, 31.8 GB used / 14.2 GB free) | `config/mongo.conf` trỏ dbpath không tồn tại ⇒ phải `mkdirp`, và service cũ (nếu cài) sẽ fail bind |
| `%TEMP%\VLS\*` | **không có** | chưa từng render PDF/HTML trên máy này |
| process `(?i)vlso|electron` | **không có** | app không chạy |
| `logs\vls4_20261117.log` (bản cài) | stack `at D:\VietLac\VLSo247\resources\app.asar\main.prod.js:163`; `mongoSrvInstalled____________ true`; `officialMongoServiceInstalled____________ false` | log **copy từ máy khác** (đường dẫn D:\VietLac không tồn tại ở đây) ⇒ không dùng làm bằng chứng runtime máy này |

Kết luận §1: **UNVERIFIED RUNTIME** cho toàn bộ app; các artifact trong bản cài là di vật từ máy khác.

---

## 2. CHUỖI CHẶN KHỞI ĐỘNG (G2) — thứ tự thực tế

| # | Chặn | Điều kiện thoát | Câu người dùng thấy | Nhãn |
|---|---|---|---|---|
| B0 | `makeSingleInstance` | instance thứ 2 → `app.quit()` (focus cửa sổ cũ) | không có | VERIFIED (bundle 23935) |
| B1 | **máy ảo** `getSystemInfo().isVirtual` | `return` khỏi `ready` — **app treo ở splash, không cửa sổ chính, không express** | dialog info `"Không hỗ trợ máy ảo"` (title `Trạng thái:`) | VERIFIED (bundle 24169 + slice 24169-24500) |
| B2 | license 247 (`GPGSign` → `decodeDeviceID` → `checkLicense`) | **không chặn** — chỉ dialog + `isLicense=false`; app boot tiếp | `"Bản quyền chưa được kích hoạt hoặc đã hết hạn, Liên hệ Việt Lạc Sớ để được hỗ trợ"` / `"Lỗi khi kiểm tra bản quyền…"` / `"Mã thiết bị không trung khớp…"` / `"Thông tin máy này đã bị thay đổi…"` | VERIFIED (mã) · hành vi UI: INFERRED |
| B3 | **VLSSupporter service `bhagentUpdate`** | `O("Chưa cài đặt VLSSupporter, tải tại đây https://github.com/coorhair/VLSo/releases")` → `throw` → `catch` → `app.quit()` | dialog error `Lỗi!:` + chuỗi trên | VERIFIED (bundle 28528-28827, 31000 `catch`) |
| B4 | Mongo service | thiếu cả `vlsMongoDB5`/`MongoDB` → `install(...,"VLSo247DB",...,R)`; `install` falsy → `O("Vui lòng khởi động phần mềm với quyền Adminstrator. !MongoDB")`; `install` undefined → `O("Có lỗi trong quá trình cài đặt VLS mongo service")`; `ensureRunning` fail 60 s → `O("Không thể khởi động dịch vụ MongoDB "+R+". Vui lòng khởi động phần mềm với quyền Administrator hoặc khởi động dịch vụ này từ Services Control Manager, sau đó mở lại phần mềm.")` → throw → quit | dialog error rồi **thoát** | VERIFIED |
| B5 | `restoreDB` mẫu | `mongorestore` fail → `throw 'Có lỗi khi restore VLS mongo data'` (restore_db.js:46-48) → quit | dialog error `Lỗi!:` | VERIFIED (mã) · chưa quan sát |
| B6 | Chromium | thiếu `%LOCALAPPDATA%\Chromium\Application\chrome.exe` → throw `Bạn chưa cài đặt Chromium r588429, hãy tải về từ https://commondatastorage.googleapis.com/chromium-browser-snapshots/index.html?prefix=Win<arch>/588429/` → quit | dialog error | VERIFIED (bundle 29400-29600; `.env` `PUPPETEER_CHROMIUM_REVISION=588429`) |
| B7 | bind cổng express | `listen` lỗi (EADDRINUSE) → không có handler `error` ⇒ `uncaughtException` chỉ **log**, app sống nhưng **không có UI** (loadURL nằm trong callback `listen`) | không dialog | INFERRED (main.dev.js:65-73 + 387-392; G2 tương đương) |

**Trên máy này, nếu bấm `VLSo247.exe`:** B0 qua → B1 có thể qua (máy thật, chưa đo) → **B2 dialog bản quyền** → **B3 dừng (thiếu `bhagentUpdate`)** ⇒ chưa bao giờ tới B4-B6. Đây là **thứ tự chẩn đoán đúng**, đừng đi tìm lỗi Mongo trước.

---

## 3. MONGODB — cài/khởi động/quyền

**Cơ chế (VERIFIED, `src/mongo_services.js` + bundle 40354-41200):**
- Lớp service: `runCommand = node-run-cmd.run(cmd,{cwd:binDir})` → `!exitCode` (0 = OK). `isInstalled(e="vlsMongoDB5")` = `sc query "<e>"`; `install(configFile, displayName, desc="Mongodb service dedicated to VLS app", name="vlsMongoDB5")` = `"<binDir>\mongod.exe" --config "<conf>" --serviceDisplayName … --serviceName … --install`; `start` = `net start "<name>"`; `state` = `sc query` parse dòng 3 → `['1','STOPPED']` / `['4','RUNNING']`; `isRunning` = token cuối `==='running'`; `ensureRunning` = `start` rồi poll `60 × 1000 ms`; `restoreDB(archive, db, port)` = `mongorestore.exe --gzip --archive=<rel> --db <db> --port <port>` (rel tính từ binDir).
- **Quyền admin: BẮT BUỘC.** `runCommandWithPerms` (sudo-prompt `{name:"VLSo247"}`) tồn tại nhưng **0 call site** trong bundle (chỉ 2 offset 2195/39502 đều là định nghĩa) ⇒ `sc`/`net start`/`--install` chạy dưới token hiện tại. Không elevated: `--install` trả exit≠0 → dialog "Vui lòng khởi động phần mềm với quyền Adminstrator. !MongoDB" → `app.quit()`. **VERIFIED (mã)**
- **Port:** conf ghi `port=7102` (G2) / `7101` (G1 `main.dev.js:303`); `.env` `MONGODB_URI=mongodb://127.0.0.1:7102/vls` + `MONGODB_PORT=7102` ⇒ **G1 sai, G2 khớp**. `src/server/socket-io/index.js:117` fallback `7101` — **CONFLICT** còn sót, chỉ ảnh hưởng đường `dumpDb` không truyền port.
- **dbpath:** G2 `<ổ chứa app>:\ProgramData\VLS247\db` (conf bản cài: `D:\ProgramData\VLS247\db`); G1 `<ổ>:\ProgramData\VLS\db`. App **tự `mkdirp`**, không cần DB sẵn.
- **bind_ip:** G2 `0.0.0.0` (mở ra LAN), G1 `127.0.0.1`. Khác biệt bảo mật thật, không phải chi tiết vô hại.
- **DB từ xa:** `config/master` — nếu tồn tại, dòng 1 dạng `ip:port` khớp regex IPv4 → `mongodb://<ip>:<port||7102>/vls` được truyền vào `autoHandlingMongo`, tức **bỏ qua service local cho phần kết nối**. ⇒ có chế độ nhiều máy trạm dùng chung 1 DB. **VERIFIED (bundle 28700-29000)**
- **Thiếu Mongo thì app làm gì:** trên win32 → luôn cố cài service; nếu không cài được → dialog + quit (**không** có chế độ "chạy không DB"). Trên non-win32: `initializeMongoService` `return` ngay ⇒ bỏ qua service, `autoHandlingMongo` vẫn chạy (sẽ fail/exit khi không có mongod). `mongoose` được cấu hình `on('error') → process.exit()` và `on('reconnectFailed') → process.exit()` (`src/server/utils/mongo.js`) ⇒ mất DB giữa chừng = **app tự chết không dialog**.

## 4. CỔNG & TIẾN TRÌNH (khi chạy đúng)

| Cổng | Vai trò | Nguồn |
|---|---|---|
| 7102 | mongod (service `vlsMongoDB5`/`VLSo247DB` hoặc `MongoDB` có sẵn) | conf + `.env` |
| 10012 | express + `ws` (socket.io substitute) cùng server | `.env` `VLS_SERVICES_PORT`; bundle 30999 |
| 6789 | license server đời DLL (G1); G2 dùng 247 nên **không mở** | `src/license/config.js`; G2 0 hit `checkLicenseServerPort` |
| 4567 / HTTPS 443 | server nhà cung cấp `150.95.109.81:4567`, `vlm.vietlacapi.com/api/v1` | `src/license/config.js`; bundle 6460 |
| — | Chromium WS endpoint do puppeteer mở (localhost, cổng động) | `src/server/utils/html2pdf.js` |

Chỉ **một** tiến trình app (`VLSo247.exe`, Electron) + `mongod.exe` (service) + Chromium; không có tiến trình phụ trợ nào khác ngoài `bhagentUpdate` (service thường trú của nhà cung cấp).

## 5. LICENSE RUNTIME — hai lỗ hổng hành vi (không cần sửa gì để thấy)

1. **`isLicense` được set `true` TRƯỚC khi kiểm tra**: `const k=v.get("KeyData"); console.log("keydata",k), v.set("isLicense",!0);` rồi mới `checkLicense` và sửa lại `false` khi sai. Renderer gọi `get-license-status` ngay `componentDidMount` (bundle 25421) ⇒ **cửa sổ ~1 vòng mạng** nơi UI coi là đã kích hoạt. **VERIFIED (mã)**.
2. **`set-license-status` không xác thực**: `ipcMain.on("set-license-status",(e,t)=>{v.set("isLicense",t);e.sender.send("license-status",t)})` — renderer muốn `true` là `true`. Giới hạn bản quyền nằm ở **UI**, engine/API vẫn chạy. Trùng kết luận `LICENSE-PRINT-AUDIT.md:49-50`. **VERIFIED (mã)**
3. **Tác dụng phụ của license sai:** `M||(v.set("status_saoluu",!0),…)` ⇒ máy chưa kích hoạt thì `close` **không** bị chặn bởi modal sao lưu. **VERIFIED (mã)** — nghĩa là "hỏi backup trước khi thoát" chỉ hoạt động với máy đã kích hoạt.
4. Không có subscription tự gia hạn trong boot; `checkLicense` gọi mỗi lần khởi động, `GPGSign` cache trong store. **VERIFIED (mã)**.

## 6. VÒNG ĐỜI & SAO LƯU

- `window-all-closed` → `app.quit()` (trừ darwin); `will-quit` → `globalShortcut.unregisterAll()`. Không tray ⇒ đóng cửa sổ = thoát. **VERIFIED**
- `close` bị chặn khi `status_saoluu` falsy → renderer nhận `open-model-backup` → hộp thoại sao lưu; xác nhận → IPC `app-exit-confirmed` → `v.set("status_saoluu",!0)` → `app.quit()`. **VERIFIED (bundle 33525)**
- Sao lưu DB: ws `dumpDb` (chỉ khi `process.versions.electron`) → `mongodump --gzip --archive=<LICENSE_FOLDER>/backup/vlsdb.gz`; chiều ngược `download-file-backup` tải từ `https://vlm.vietlacapi.com/api/v1/Attachment/file/<id>` về `Downloads\vlsdb.gz` rồi `send('download-complete', path)`. **VERIFIED (bundle 31000-31300)** — đây là kênh **tải dữ liệu lên/xuống qua server nhà cung cấp**, cần ghi vào hồ sơ pháp lý/dữ liệu.
- `relaunch-app` IPC → `app.relaunch() + app.quit()` không hỏi lại. **VERIFIED**
- `applyDbPath` → ghi conf mới → stop service → dialog "Ứng dụng sẽ đóng để cập nhật lại đường dẫn…" → quit. **VERIFIED**

## 7. FILE GHI KHI CHẠY (side effect thật, ngoài DB)

`config/mongo.conf` (tạo/ghi đè), `config/master` (chỉ đọc), `<app>/logs/vls4_<ngày>.log` (winston, max 5), `<app>/logs/db.log` (mongod), `%TEMP%\VLS\htmlout\*.html` + `pdfout`, `<app>/backup/vlsdb.gz` (dump), `Downloads\vlsdb.gz` (download), `%APPDATA%\<app>\config.json` (electron-store: `isLicense`, `status_saoluu`, `KeyData`, `deviceId`, `LicenseInfo`), `<app>/license.dbg` (đời DLL, append `userId#expired`). Đầy đủ bảng: `ARCHITECTURE-MAP.md §6`.

## 8. NHỮNG THỨ CHỈ ĐÚNG KHI CHẠY THẬT (máy này chưa từng) — blocker

| Blocker | Thiếu gì trên máy này | Hệ quả |
|---|---|---|
| VLSSupporter service | `bhagentUpdate` không tồn tại | app quit ở bước 6, **không có cách bỏ qua trong UI** |
| Mongo service | 3 tên service đều không có | phải cài service (admin) — nhưng app chết trước đó vì VLSSupporter |
| Admin | không có tiến trình elevated nào; `runCommandWithPerms` unused | `--install`/`net start` fail ⇒ dialog admin |
| Chromium 588429 | `%LOCALAPPDATA%\Chromium\...\chrome.exe` không có | render PDF/HTML nổ; throw → quit |
| electron-store | `%APPDATA%\vls*` không có | `KeyData` trống ⇒ luôn trạng thái chưa kích hoạt (dialog mỗi lần mở) |
| License 247 | không có `KeyData`/`deviceId` hợp lệ, không gọi server thật (luật 1) | không thể xác nhận luồng "hợp lệ"; chỉ suy từ mã |
| Mongo dữ liệu mẫu | `backup/vlsdb.gz` có trong bản cài? (chưa kiểm) | nếu thiếu, `mongorestore` fail → throw + quit |

## 9. NEXT (`packages/api/src/server.mjs`, `app.mjs`) — runtime giữ/khác/thiếu

**Giữ được:** một tiến trình Node phục vụ HTTP + static web; Mongo qua `MongoClient` (không service, không admin, không restoreDB chỉ định); `/health` trả `{ok, engine, db}` (`app.mjs:65`) — gốc **không có** health; `close()` đóng đủ app/renderer/access/db (dọn dẹp sạch hơn gốc).
**Khác có chủ đích:** port 3100/127.0.0.1 thay 10012 (LAN-bound); engine init trong `try` → engine lỗi vẫn sống, render trả 503 (`server.mjs:58-69`) — gốc thì `throw → app.quit()`; static có guard traversal `/w/*` (`server.mjs:35-46`); không Chromium ngoài (fontsDir + `pdf.mjs`), thiếu font ⇒ 503.
**Thiếu so với runtime gốc:** (a) toàn bộ **lớp license/device** (`GPGSign`, `checkLicense`, `KeyData`, dialog) — Next dùng JWT + owner seed `VLS_ADMIN_EMAIL/PASSWORD`; (b) **guard close + modal sao lưu** (không còn shell Electron nên không cần, nhưng cũng mất luồng "buộc sao lưu trước khi thoát"); (c) `dumpDb`/`download-file-backup` qua ws — Next không có đường backup tương đương trong `server.mjs`; (d) **service `bhagentUpdate`** và cơ chế auto-update (`autoUpdater.checkForUpdatesAndNotify`, `app-update.yml`); (e) không có chuỗi cài service/`ProgramData` nên cũng **không tự đảm bảo `mongod` tồn tại** — vận hành phải lo.
**Cần kiểm thêm:** `packages/api/src/pdf.mjs` (đường render thật), `packages/print-agent` (thay `printer.dll`), `legacy.mjs` (33.8 KB — có thể là tương thích API gốc, chưa đọc).

## 10. UNVERIFIED + kế hoạch đo (an toàn, không vi phạm luật 1)

| # | Câu hỏi | Cách đo khi được phép | Rủi ro |
|---|---|---|---|
| U1 | Electron version & `webPreferences` hiệu lực | đọc PE resource `VLSo247.exe`; hoặc chạy app tới splash rồi devtools F12 (bundle có globalShortcut) | thấp (không đụng license) |
| U2 | Byte-identity `app.asar` ↔ `analysis/*.prod.js` | `npx asar extract-file` 2 entry rồi sha256 | không |
| U3 | Boot dừng đúng ở B3 trên máy này | chạy app **không đăng nhập mạng bản quyền**, chụp dialog; không bấm đồng ý | trung bình: app ghi `%APPDATA%`, `license.dbg`? (đời 247 không ghi `license.dbg`) |
| U4 | Có `backup/vlsdb.gz` trong bản cài? | `dir` — 1 lệnh | không |
| U5 | `restoreDB` race (query trước connect, buffer 150 s) | đọc log `vls4_*.log` máy khác tìm "kết nối với database" trước/sau restore | không |
| U6 | Nhánh `isVirtual` kích hoạt thế nào | đọc `getSystemInfo` trong bundle (chưa trích đủ) | không |

**Không khuyến nghị:** chạy đủ luồng (cần admin + service + server bản quyền thật) — vi phạm luật 1 và không cần để trả lời câu hỏi kiến trúc.

## 11. TL;DR

- Bản ship **không** dùng `src/main.dev.js`. Dùng G2 (`main.prod.js`), license đời **247**, không phải đời DLL.
- Boot G2: splash → **máy ảo? dừng** → license 247 (dialog, **không chặn**) → **VLSSupporter `bhagentUpdate` (chặn, quit)** → express → **Mongo service (chặn, quit)** → từ điển → **Chromium (chặn, quit)** → listen 10012 → `app.html`.
- Admin là điều kiện thực tế: không có self-elevation (`runCommandWithPerms` mồ côi).
- Máy này: thiếu **cả** `bhagentUpdate`, Mongo service, Chromium, electron-store ⇒ app không thể tới UI chính; mọi "lỗi chức năng" đo được từ đây là **chưa chạy**, không phải hỏng.
- Next: bỏ license/Electron/service ⇒ gọn hơn nhưng cũng mất **guard sao lưu**, **backup/download DB**, **auto-update**, và **không tự lo `mongod`**.
