# Kiểm toán read-only: bản quyền + đường in của VLS247 gốc

Ngày: 2026-11-25 · Phạm vi: chỉ đọc mã/cấu hình/tài nguyên của bản cài `C:\Users\THHTP\Downloads\vlso247\x\VLSo247` (bản 24.7, v0.0.26). **Không** sửa ứng dụng, DB, license, ngày hệ thống; **không** gọi vào server nhà cung cấp.

Nhãn bằng chứng: **VERIFIED** = đọc trực tiếp từ mã/nhị phân và suy ra được bằng luồng dữ liệu; **INFERENCE** = suy luận có căn cứ nhưng chưa chạy để quan sát; **UNVERIFIED** = chưa có bằng chứng.

## 0. Giới hạn quan sát runtime

- Ứng dụng gốc **chưa từng chạy trên máy này**: không có `%APPDATA%\<app>` (electron-store), không có `%TEMP%\VLS`, không có `license.zip` trong thư mục cài, không có `license.dbg`. ⇒ không có runtime observation nào về store thực tế, trạng thái license, hay hành vi in. **VERIFIED (filesystem)**
- Vì vậy mọi kết luận dưới đây là đọc mã + suy luận luồng; không có quan sát hành vi trực tiếp. Phần nào cần quan sát đều ghi UNVERIFIED.
- Bundle prod đã trích: `analysis/main.prod.js` (21 129 006 B), `analysis/renderer.prod.js` (1 898 105 B).

---

## A. Cơ chế bản quyền

### A0. Sự thật quan trọng trước tiên: bản 24.7 chứa **ba** thế hệ bản quyền

| Thế hệ | Module trong bundle | Gắn với | Giao thức | Dùng ở đâu |
|---|---|---|---|---|
| DLL (cũ) | `app/license/index.js` + `constant.js` + `config.js` | máy (volume serial + tên máy + adapter + CPU qua `vlslicense.dll`) | `license.zip` chứa `vlslicense.dll`, `GetRegisterInfo` trả chuỗi phẩy | **VERIFIED**: được `require` trong `app/menu.js`; `main.dev.js:188-196` là đường boot bản dev. Trong bundle prod, đường boot dùng thế hệ 247 (bên dưới). |
| 247 (đang dùng) | `app/license/index_247.js` | máy (deviceId = HMAC-SHA512 của mô tả phần cứng, ký bởi server) | HTTPS `https://vlm.vietlacapi.com/api/v1` (+ fallback `https://vlm.vietlac.app`) | **VERIFIED**: gọi trong `app.on("ready")` của `main.prod.js` (offset ~24 350). |
| v5 (UI mua/đăng ký) | `license_v5/*` (`main_v5.js`, `index_v5.js`, `DeviceID.js`) | tài khoản + đơn hàng + thiết bị (SHA1 hardware) | HTTPS `.../api/v1` (`/Register`, `/Software`, `/Order`, `/License/<id>`) | **VERIFIED**: không có tham chiếu từ `main.prod.js` (0 hit `license_v5`, 0 hit `checkLicenseV5`) ⇒ UI riêng, không nối vào cổng boot của bản này. |

Điểm mấu chốt cho thương mại hoá: cơ chế đang chạy ở bản 24.7 là **license gắn thiết bị, xác thực online, có `dateExpired`**, cộng thêm **UI đặt mua/gia hạn** ở thế hệ v5 (không được nối vào boot). Không có subscription tự động trong luồng boot.

### A1–A7: trả lời từng câu

**1. Có authentication / activation / license key / subscription không?**
- Có activation gắn thiết bị + khóa (`KeyData` trong electron-store) + bản ghi license phía server (`VlsLicense/<deviceId>`). **VERIFIED**
- Không có "đăng nhập người dùng" để dùng app; không có subscription tự gia hạn trong luồng boot. Thế hệ v5 có đăng ký/đặt mua (tài khoản, `vlToken_v5`) nhưng là UI riêng. **VERIFIED (mã)** / hệ quả kinh doanh: **INFERENCE**

**2. Thời hạn lưu và xác minh ở đâu?**
- Server: trường `dateExpired` + `status` trong `LicenseInfo` (`GET /api/v1/VlsLicense/<deviceId>`). **VERIFIED**
- Máy: `deviceId`, `GPGSign`, `KeyData`, `LicenseInfo`, `KeyDecode`, `isLicense` trong electron-store. **VERIFIED**
- Thế hệ DLL cũ có thêm mốc cứng 1 năm: `ACTIVED_TIME` + `ONE_YEAR_TIME_STAMP=31 536 000` s; hết hạn nếu `now > expiredTime` **hoặc** `now - ACTIVED_TIME > 1 năm`. **VERIFIED**

**3. App có gọi server bản quyền không? Khi nào?**
- Có, ở mỗi lần boot, trước khi khởi động Express/MongoDB. Thứ tự (offset ~24 350 của `main.prod.js`): `getSystemInfo()` → nếu `isVirtual` thì dừng ("Không hỗ trợ máy ảo") → `GPGSign()` (cache trong store) → `decodeDeviceID()` → `checkLicense(deviceId)` → so hạn/trạng thái/khớp thiết bị.
- `GPGSign` chỉ gọi mạng khi chưa có cache (`POST /api/v1/GPG`, header `X-Api-Key` hardcode trong bundle). `checkLicense` gọi mỗi lần boot, không cache kết quả. **VERIFIED**

**4. Offline được trong điều kiện nào?**
- **INFERENCE mạnh**: app vẫn khởi động khi `checkLicense` lỗi mạng — mã chỉ hiện dialog "Lỗi khi kiểm tra bản quyền…", đặt `isLicense=false`, rồi **tiếp tục boot** (không `app.quit()`). Nghĩa là offline = dùng được nhưng ở trạng thái chưa xác thực (xem A5).
- Có một đường "offline vĩnh viễn" trong thế hệ DLL: nếu store `active` truthy thì `checkLicense()` trả `{active:true}` ngay, không kiểm tra gì; và `POST /register-trial` (cổng 6789) đặt `active=true` mà không bao giờ đặt `alreadyUsed` (dòng đó bị comment). **VERIFIED (mã)**
- Không quan sát được hành vi thật khi mất mạng. **UNVERIFIED (runtime)**

**5. Khi giấy phép hết hạn, chức năng nào bị hạn chế?**
- Main: hiện `dialog.showMessageBox` "Bản quyền chưa được kích hoạt hoặc đã hết hạn…", đặt `isLicense=false`; không thoát app. **VERIFIED**
- Renderer: khi mount gửi `get-license-status`; nếu false → `openLicenseModal()` (modal nhập kích hoạt). Modal gửi `set-license-status true` lên main **mà không xác thực gì** rồi đóng. **VERIFIED (mã renderer @24 782, @158 463)**
- ⇒ Giới hạn thực chất nằm ở **lớp UI (modal)**, không phải ở server/engine: engine vẫn render, API nội bộ vẫn chạy. **INFERENCE mạnh từ mã**
- Có thêm hệ quả phụ: khi `isLicense=false`, main đặt `status_saoluu=true` ⇒ bỏ qua hộp thoại nhắc sao lưu khi đóng app. **VERIFIED**

**6. Dữ liệu người dùng còn đọc/xuất được khi hết hạn?**
- **INFERENCE mạnh**: có. Express + MongoDB được khởi động **sau** bước license và không có điều kiện nào phụ thuộc `isLicense`; route dữ liệu (`/khach-hang`, `/tin-chu`, `/long-so`, `/render-template`…) không kiểm license. Dữ liệu nằm local trong MongoDB cài kèm app.
- Kênh xuất dữ liệu có sẵn (không cần license): API nội bộ + sao lưu local; sao lưu **cloud** thì cần `vlToken_v5`/`apiSecret` (dịch vụ trả phí). **VERIFIED (mã)** / hành vi thật: **UNVERIFIED**

**7. Gắn license với máy/tài khoản, gia hạn, đổi máy?**
- Gắn máy: deviceId 247 = HMAC-SHA512(private key do server ký) trên mô tả phần cứng (`systeminformation`: CPU, baseboard, BIOS, ổ C:, cờ máy ảo) → hex; hợp lệ chỉ khi deviceId nằm trong `Object.values(LicenseInfo)` phía server. Máy ảo bị chặn hẳn. **VERIFIED**
- Thế hệ DLL: machineId từ `vlslicense.dll` (`GetVolumeInformationA` + `GetComputerNameA` + `GetAdaptersInfo`), so **8 hex cuối** với `registeredMachineId`; lệch → "Mã bản quyền không thể sử dụng được trên máy tính này". **VERIFIED**
- Gia hạn: đổi `dateExpired` phía server (v5 có UI đặt mua/gia hạn: `GET /Software?...status=activate`, `POST /Order`). **VERIFIED (mã)**; quy trình thương mại thực tế: **UNVERIFIED**
- Đổi máy: phải cấp lại `KeyData`/license cho deviceId mới (không có cơ chế tự chuyển). **INFERENCE**
- Chống đổi phần cứng: `decodeKey(KeyData, deviceId)` fail → "Thông tin máy này đã bị thay đổi". **VERIFIED**

**8. Bằng chứng (đường dẫn/offset)**
- `analysis/main.prod.js` (bundle, tương ứng nguồn `src/main.dev.js`):
  - `@6 300` `app/license/config.js` — endpoint + API key.
  - `@6 914` `app/license/constant.js` — `CLOUD_SERVICE`, `ONE_YEAR_TIME_STAMP=31536e3`, `ALREADY_USED`, `ACTIVE`.
  - `@6 929`–`@13 754` `app/license/index.js` — `checkLicense`, `readLicense` (ffi `vlslicense.dll`), server 6789 (`/un-zip`, `/download-license`, `/check-license`, `/register`, `/register-trial`).
  - `@13 596`–`@16 400` `app/license/index_247.js` — `getSystemInfo`, `GPGSign`, `decodeDeviceID`, `checkLicense`.
  - `@24 350` cổng boot: máy ảo → GPG → deviceId → `checkLicense` → dialog; `M || (status_saoluu=true, isLicense=false)`.
  - `@24 818`–`@25 100` sau cổng: khởi tạo Express, cài/khởi động service MongoDB (`VLSo247DB`), **không** phụ thuộc `isLicense`.
  - `@32 691` `app/server/socket-io/backupApi.js` + IPC `get-license-status` / `set-license-status` / `relaunch-app`; tải bản sao lưu từ `.../Attachment/file/<id>` với `X-Api-Key: tokenPrivate`.
- `analysis/renderer.prod.js`: `@24 782` gate modal (`get-license-status` → `openLicenseModal`), `@24 782` `handleLicenseSubmit` → `set-license-status true` (không xác thực), `@158 463` `LicenseModal` đọc store + `fetchOrderHistory`.
- `vlslicense.dll` (110 080 B): exports `GetMachineId`, `GetRegisterInfo`; imports `GetVolumeInformationA`, `GetComputerNameA`, `GetAdaptersInfo`; format `%s-%llX|cpu%u,c%u,m0%u,m1%u`; PDB `C:\150.95.109.81\Services\VLSLicense\nodejs\addon\vlslicense_dll\build\Release\vlslicense.pdb`.

### A-findings (không phải khuyến nghị, chỉ là sự thật kỹ thuật)

1. Cổng bản quyền 24.7 là **client-side gate**: engine/API/dữ liệu không bị khoá; thứ bị khoá là một modal.
2. Tồn tại **bypass có sẵn trong mã** (store `active`, `/register-trial` không đánh dấu đã dùng, `set-license-status` từ renderer). Đây là quan sát về mã gốc, không phải hướng dẫn sử dụng.
3. Bản quyền gắn phần cứng: thay CPU/ổ/patch BIOS/đổi máy → phải cấp lại. Máy ảo bị chặn.
4. Có 3 mô hình cùng tồn tại ⇒ nếu muốn "bản quyền cho Next", phải **chọn một** mô hình, không kế thừa cả ba.

---

## B. Đường in của bản gốc

### B1. Chuỗi in một lòng sớ (VERIFIED)

```
UI (renderer)  --POST /print-cac-long-so-->  PrintingService.printMultipleTemplates
   body { dataRender:[{longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime}], printerName, nCopy }
        │
        ├─ loadPrintingConfig() → printingPriority ('customer' | 'worship') → groupBy → flatten  (in tuần tự)
        │
        └─ per item: Printing.printWorshipPaper(worshipId, familyId, cellsCfg, layoutCfg, printerName, nCopies)
              ├─ settingssos.cauHinhIn + runtimeDPI  → width/height mm, paper, dpi
              ├─ renderWorshipPaper(...) → WORSHIPS: mỗi tín chủ 1 HTML (engine)
              ├─ HTMLtoPDF.convert(html, name, tenSo, w, h, pageRanges=[1])   ← chỉ trang 1
              │     └─ chrome-headless-render-pdf: %LOCALAPPDATA%\Chromium\Application\chrome.exe
              │        noMargins, 1366×768, paperWidth/Height = mm→inch, pdfout = %TEMP%\VLS\pdfout
              ├─ isPrinterRealyOnline(printerName)  ← PrintersMonitor (WMI Win32_Printer)
              └─ Printers.addPDF2Printer(printerName, pdfPath, mm2pixels(w, dpi), mm2pixels(h, dpi), paper, copies)
                     └─ edge.func('Vls.Printer.Printing', printer.dll)  { pathName, printerName, paperSize, copies }
                            └─ System.Drawing.Printing + PdfiumViewer → PrintDocument.Print()  (spooler Windows)
```

- PDF sinh ở **máy trạm**, bằng Chrome headless do app chỉ định cứng một đường; mỗi tín chủ một PDF, mỗi PDF **chỉ trang 1** (`pageRanges=[1]`). `printDanhSach` thì luôn **A4** và in **tất cả trang**. **VERIFIED**
- Lệnh in tới máy in: `printer.dll` (edge-js) dùng `System.Drawing.Printing` để đặt `PrinterName`, `PaperSize` (mm→pixel theo `dpi`), `Copies`, `Landscape`, rồi render PDF bằng `PdfiumViewer` vào `PrintDocument`. Không dùng `Start-Process -Verb PrintTo`, không dùng SumatraPDF (comment cũ đã bỏ). **VERIFIED (mã)**
- In nhiều nhà / nhiều sớ một lệnh: một request `dataRender[]`, gom nhóm theo `printingPriority` (settings hiện tại = `customer`), rồi **for-await tuần tự** từng mục → mỗi mục render + convert + đẩy vào hàng đợi của máy in đích; tiến độ qua `GET /printing-status` (`total`, `failure`, `pending`, `progress`, `finished`). Mỗi máy in có PubSub riêng (`Printers` singleton) → đẩy job vào `pendingTasks`. **VERIFIED**
- Khổ giấy / font / máy in / settings do đâu: `settingssos.cauHinhIn` (paper, width, height, lề, `cpc/cpcsn/cpcqn`, `printingPriority`, `capitalize`), `dpi` (mặc định 96), `fontChuMacDinh`, cộng `contentLayoutRuntime` per-request; danh sách máy in + online lấy từ WMI qua `printer.dll`. **VERIFIED**
- Phụ thuộc môi trường: Chromium bản cũ tại `%LOCALAPPDATA%\Chromium\Application\chrome.exe` (máy này không có), và `pdfium.dll` 15 MB cạnh app. **VERIFIED**

### B2. Local Print Agent của Next giữ được gì?

| Hành vi | Bản gốc | Print Agent (Node local) | Ghi chú |
|---|---|---|---|
| Render HTML → PDF đúng mm | Chrome headless 1366×768, noMargins, trang 1 | **Giữ được** (Playwright/Chrome, `PAPER_MM` đã kiểm 0.68 pt) | Next đã có `packages/api/src/pdf.mjs` |
| Đặt khổ giấy theo mm, số bản, khổ đặc biệt (A3s 470×300…) | `printer.dll` + `PaperSize` của driver | **Giữ được nếu** dùng spooler qua PowerShell `Start-Process -Verb PrintTo` (Next đang dùng) — nhưng **không** đặt được `PaperSize`/`Copies` chi tiết như `System.Drawing` | Thiếu: chọn khổ tuỳ biến, copies>1 trong 1 job, landscape |
| Trạng thái máy in online/offline (WMI) | `Win32_Printer` | Giữ được bằng `Get-Printer` / WMI trong agent | Chưa làm |
| In tuần tự nhiều hộ/nhiều sớ + tiến độ | `printingStatus` | Giữ được (hàng đợi job đã có `queued→claimed→printed`) | Khác cơ chế, cùng kết quả |
| Khoá theo máy in đích (chọn printer name) | Có | Có (agent nhận job theo tenant + printer) | — |
| In trang 1 only | Cứng `pageRanges=[1]` | Cấu hình được | Cần chốt hành vi |
| Cảnh báo "máy in chưa online" trước khi in | Có | Cần thêm | — |

### B3. Web browser làm được gì / không làm được

- **Làm được**: `window.print()` với `@page { size: 470mm 300mm }` + CSS; tải PDF về; chọn máy in trong hộp thoại hệ điều hành (người dùng bấm).
- **Không làm được (không có user gesture / không có quyền)**: in im lặng không hộp thoại; đặt `PaperSize` driver tuỳ biến; số bản >1 trong một job; đọc trạng thái máy in; chọn máy in theo tên; in hàng loạt nhiều hộ một lệnh mà không có prompt cho từng lần; đảm bảo trang 1 / khổ chính xác trên mọi driver.
- ⇒ Muốn giữ hành vi in của bản gốc, **bắt buộc có Print Agent local** (đúng như kiến trúc Next đang có). Browser-only là bản suy giảm. **INFERENCE mạnh, có căn cứ chuẩn web**

---

## C. Ba hướng thương mại hoá (không tự quyết)

| | 1. Desktop/local + subscription | 2. SaaS/cloud | 3. Hybrid |
|---|---|---|---|
| Bản quyền | Gắn thiết bị + `dateExpired` như bản gốc, nhưng **server-side** và có ký (không lặp lại lỗi "gate ở modal") | Tài khoản + subscription, xác thực mỗi request | Tài khoản + license thiết bị cho agent |
| Dữ liệu | Local MongoDB | Cloud (multi-tenant) | Cloud là nguồn chính, cache/agent local |
| In | Print agent local (đã có) | Cần agent local ở mỗi máy in → thực chất là hybrid | Print agent local |
| Offline | Tốt (license cache có hạn) | Kém | Trung bình (queue) |
| Chi phí vận hành | Thấp | Cao (DB, PDF, backup, hỗ trợ) | Trung bình |
| Rủi ro bản quyền | Cao (máy ảo/đổi máy, bypass client) | Trung bình (share account) | Trung bình |
| Khớp bằng chứng bản gốc | Gần nhất về luồng dùng | Xa nhất (bản gốc không có multi-tenant) | Gần: bản gốc **đã có** cloud backup trả phí (`VlsBackup`, `R2Backup`) |
| Khớp Next hiện tại | Trung bình | Cao (đã có tenant, JWT, API) | Cao (tenant + print agent + PWA) |

Ghi chú bằng chứng cho cột "khớp": bản gốc **đã** dùng cloud cho backup/attachment (`vlm.vietlacapi.com/api/v1/Attachment`, `VlsBackup`) và có luồng đặt mua/gia hạn v5 — tức nhà cung cấp hiện tại đã ở mô hình 3 (hybrid) ở mức dịch vụ, dù bản quyền vẫn gắn máy. **VERIFIED (mã)**

Ba câu cần người quyết (tôi không chọn thay):
1. Bản quyền Next: gắn thiết bị, gắn tài khoản, hay cả hai?
2. Dữ liệu khách của "thầy": local-first hay cloud-first (ảnh hưởng in, offline, backup)?
3. Offline cho phép bao lâu trước khi buộc xác thực lại?

---

## Artifacts & cách chạy lại

- `analysis/main.prod.js`, `analysis/renderer.prod.js`, `analysis/license-247.js`, `analysis/license-247-lines.js`, `analysis/license_v5/*` (chỉ đọc, gitignore qua `/analysis/`).
- `scripts/audit/strings.mjs <binary> [minLen]`, `scripts/audit/snippets.mjs <file> <keyword> [radius]`, `scripts/audit/extract-module.mjs <file> <anchor> [out]`.
- Chưa có thay đổi nào vào ứng dụng/DB/license. Không gọi server nhà cung cấp.
