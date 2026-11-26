# A7 — LICENSE / SUBSCRIPTION / SERVICES AUDIT (VLS247 24.7)

Phạm vi: cơ chế bản quyền + dịch vụ đám mây trong bản cài 24.7. READ ONLY, không gọi server thật.
Nguồn: `C:\Users\THHTP\vls247-next\analysis\main.prod.js` (bundle main, 21.1 MB, 2.597 webpack module), `renderer.prod.js`, `C:\Users\THHTP\vls247\src\license\*`, `C:\Users\THHTP\vls247-next\analysis\license_v5\*`.
Trích xuất tạm: `C:\Users\THHTP\vls247-next\scripts\forensics\a7_extract.js` + `_a7\` (chỉ đọc bundle, không sửa app).

Phân loại: **VERIFIED** = đọc trực tiếp code/bundle; **VERIFIED RUNTIME** = có log/chạy thật (báo cáo này KHÔNG có mục nào loại này); **INFERRED** = suy ra từ luồng code; **UNVERIFIED** = chưa kiểm chứng; **CONFLICT** = hai nguồn mâu thuẫn.

Bằng chứng hệ thống tệp (VERIFIED, read-only): thư mục cài `C:\Users\THHTP\Downloads\vlso247\x\VLSo247` **có `vlslicense.dll` (110.080 B) nhưng KHÔNG có `license.zip`**; không tìm thấy `config.json` của electron-store trong `%APPDATA%` (chưa từng kích hoạt/chạy trên máy này) ⇒ không có bằng chứng runtime về trạng thái license.

---

## 0. Kết luận ngắn

1. Bản 24.7 **không dùng DLL** để xác thực lúc boot. Boot gọi **thế hệ 247**: GPG-signed device ID + `GET /api/v1/VlsLicense/<keyID>` (VERIFIED).
2. Thế hệ DLL (`vlslicense.dll` + `license.zip`, `/check-license`, `/register-trial`, port 6789, server `http://...:4567`) **vẫn nằm trong asar nhưng không có call site** — code chết (VERIFIED, trừ khả năng gọi động).
3. Thế hệ v5 (`DeviceID.js`, `/Register`, `/Order`, `deviceId_v5`) **không có trong main bundle 24.7**; nhưng **UI kích hoạt trong renderer vẫn là luồng v5** (`/api/v1/Register`, `/api/v1/VlsOrder`, `/api/v1/VlsSoftware`, `/api/v1/VlsLicense/<keyID>`) → 24.7 là **lai G2 (main) + G3 (renderer)** (VERIFIED).
4. Không có license: app **vẫn khởi động** (Mongo, express, từ điển, Chromium/PDF đều chạy), chỉ đặt `isLicense=false`; renderer mở **modal bản quyền chặn UI**; đóng modal khi chưa có license → gửi `app-exit-confirmed` → thoát app (VERIFIED code path).
5. Bản quyền gắn máy bằng **HMAC-SHA512(systemInfo, gpgSign.sign)** → `deviceId`; key kích hoạt giải mã AES-256-CBC với **khoá/IV sinh từ chính deviceId** → đổi máy là key không giải mã được (VERIFIED).
6. Endpoint bản quyền thế hệ DLL là **HTTP không TLS** tới IP `150.95.109.81:4567` (src) / `http://license.vietlacso.com:4567` (prod); thế hệ 247 là HTTPS `https://vlm.vietlacapi.com` + fallback `https://vlm.vietlac.app` (VERIFIED).
7. `X-Api-Key` **hardcode** trong bundle và **bị expose sang renderer** qua `config` (VERIFIED).

---

## 1. Bảng 3 thế hệ license

| # | Thế hệ | Cơ chế | Endpoint / auth | Trạng thái trong 24.7 | Bằng chứng |
|---|---|---|---|---|---|
| G1 | DLL cũ (`ffi` → `vlslicense.dll`) | `GetRegisterInfo()` trả `userId,licenseKey,expiredTime,machineId[,cloudService]`; `GetMachineId()`; zip `license.zip` giải nén cạnh app | `http://license.vietlacso.com:4567` (`/check-license?userId=`, `POST /user`), header JSON thường, **không** API key | **DEAD** — module được `require` (side-effect) nhưng `initLicenseServer()`/`checkLicense()` không có call site; thư mục cài **không có `license.zip`** nên `checkLicense()` sẽ trả `Không tìm thấy file license` | `src/license/index.js:141-212`; bundle module `./app/license/index.js` @6787; `./app/menu.js` @33715 `r("./app/license/index.js")` |
| G2 | 247 (GPG + HMAC) | `/api/v1/GPG` ký mô tả máy → `gpgSign.sign`; `deviceId = HMAC-SHA512(systemInfo, sign)`; key = AES blob giải bằng deviceId; `GET /api/v1/VlsLicense/<keyID>` | `https://vlm.vietlacapi.com` (fallback `https://vlm.vietlac.app`), `X-Api-Key: <hardcode>` và `X-API-Key: KeyDecode.apiSecret` | **ACTIVE — boot gọi** | `analysis/license-247-lines.js:105-199`; `main.prod.js` module `./app/license/index_247.js`; boot: module `./app/main.dev.js` |
| G3 | v5 (`DeviceID.js`) | SHA1 chuỗi WMI (CPU/BaseBoard/BIOS/Disk) → `deviceId_v5`; web đăng ký/đặt hàng | `config.endPointV5 + "/License/" + licenseId`, `/Register`, `/Order`, `/Software`, `/ServiceBackup`, `/ServiceSupport`; `X-Api-Key` + `Espo-Authorization` | **Không có trong main bundle 24.7**; **còn sống dưới dạng UI renderer** (modal License) | `analysis/license_v5/DeviceID.js`, `index_v5.js`, `main_v5.js`; renderer `@155786-172000` |

Ghi chú G1: `config.js` bản prod **có thêm** `X_Api_Key_PRODUCTION`, `endPointV5`, `endPoint247` (cùng một key hardcode) — xem §7.

---

## 2. Chuỗi kiểm tra lúc boot (G2) — VERIFIED

Module: `./app/main.dev.js` trong `analysis/main.prod.js` L1 (bundle 1 dòng; offset ~2.6 KB–18 KB). Trích nguyên văn, đã thêm xuống dòng:

```js
const {isVirtual:N, systemInfo:C} = yield (0,f.getSystemInfo)();
if (N) return void n.dialog.showMessageBox({type:"info",title:"Trạng thái:",message:"Không hỗ trợ máy ảo"});
const T = yield (0,f.GPGSign)(C);
const x = yield (0,f.decodeDeviceID)(C, T.gpgSign.sign);
const k = v.get("KeyData");
v.set("isLicense", !0);
let M = !1;
if (void 0 != k && null != k) {
  const e = (0,A.decodeKey)(k, x);
  if (e.status) {
    const t = e.data.split(":"), r = yield (0,f.checkLicense)(t[0]);
    if (r.status) {
      const e = new Date, t = new Date(r.data.dateExpired);
      e.setHours(0,0,0,0), t.setHours(0,0,0,0);
      let o = e <= t;
      "activate" == r.data.status && o
        ? (Object.values(r.data).includes(x) ? M = !0
            : (dialog "Mã thiết bị không trung khớp với các mã thiết bị ở phía máy chủ", v.set("isLicense",!1)))
        : (dialog "Bản quyền chưa được kích hoạt hoặc đã hết hạn, Liên hệ Việt Lạc Sớ để được hỗ trợ", M=!1, v.set("isLicense",!1));
    } else v.set("isLicense",!1), dialog "Lỗi khi kiểm tra bản quyền, Liên hệ Việt Lạc Sớ để được hỗ trợ", M=!1;
  } else dialog "Thông tin máy này đã bị thay đổi, Liên hệ Việt Lạc Sớ để được hỗ trợ", M=!1;
}
M || (v.set("status_saoluu",!0), v.set("isLicense",!1));
```

Thứ tự & điều kiện dừng:

| Bước | Điều kiện dừng | Thông báo tiếng Việt (chính xác) |
|---|---|---|
| 1. `getSystemInfo()` | không (catch → log `Lấy systeminfo thất bại`) | — |
| 2. Máy ảo? `isVirtual` | **return** (app không nạp UI) | `Không hỗ trợ máy ảo` (title `Trạng thái:`) |
| 3. `GPGSign(systemInfo)` | lỗi mạng → `{status:0}` (không dừng) | — |
| 4. `decodeDeviceID` | lỗi → `deviceId=null` | — |
| 5. Không có `KeyData` | bỏ qua toàn bộ kiểm tra, `M=false` | **không có hộp thoại** (im lặng → modal ở renderer) |
| 6. `decodeKey(KeyData, deviceId)` fail | `M=false` | `Thông tin máy này đã bị thay đổi, Liên hệ Việt Lạc Sớ để được hỗ trợ` |
| 7. `GET /VlsLicense/<keyID>` fail | `M=false` | `Lỗi khi kiểm tra bản quyền, Liên hệ Việt Lạc Sớ để được hỗ trợ` |
| 8. `dateExpired` < hôm nay hoặc `status != "activate"` | `M=false` | `Bản quyền chưa được kích hoạt hoặc đã hết hạn, Liên hệ Việt Lạc Sớ để được hỗ trợ` |
| 9. `deviceId` không nằm trong `Object.values(LicenseInfo)` | `M=false` | `Mã thiết bị không trung khớp với các mã thiết bị ở phía máy chủ` |

Sau đó **không `return`**: app tiếp tục `yield p()` (VLSSupporter), `express`, Mongo, từ điển, `html2pdf`/Chromium, rồi `q.loadURL('file://.../app.html')`.

Cơ chế chặn thực tế (VERIFIED code, chưa runtime):
- `ipcMain.on("get-license-status")` trả `store.isLicense`; `set-license-status` ghi lại.
- Renderer root (`renderer.prod.js` @25373): `componentDidMount` → `send("get-license-status")` → nếu `false` thì `openLicenseModal()`; render `LicenseModal` khi `isLicenseModalOpen`.
- Đóng modal khi `state.isLicense===false` → `ipcRenderer.send("app-exit-confirmed")` → main `store.set("status_saoluu",!0); app.quit()` (@~ trong `main.dev.js`).
- Không có kiểm tra license nào khác trong renderer (9/9 lần `isLicense` đều thuộc modal + root) → **chặn bằng overlay UI, không chặn ở tầng dữ liệu** (INFERRED: DB vẫn đọc/ghi được nếu bỏ overlay; không có test runtime).

Đóng app khi chưa license: `q.on("close")` → nếu `status_saoluu` false → `preventDefault()` + `webContents.send("open-model-backup")` (nhắc sao lưu), nên không thoát ngay.

Hết hạn: chỉ `dateExpired` của server. Logic "1 năm kể từ ACTIVED_TIME" (`ONE_YEAR_TIME_STAMP=31536e3`) nằm trong module G1/G3 đã chết (`constant.js`, `index.js:187-193`) → **không chạy ở 24.7** (VERIFIED: main.dev.js không đọc `ACTIVED_TIME`).

---

## 3. Yếu tố máy (device binding) — VERIFIED

`getSystemInfo()` (`license-247-lines.js:43-103`) dựng chuỗi text gồm:
- CPU: `cores`, `brand`, `manufacturer` (`ProcessorId`, `MaxClockSpeed` ghi `'null'`),
- BaseBoard: `model`, `manufacturer`,
- BIOS: `vendor`,
- Disk `C:`: `device`, `name`, `vendor`, `serialNum`,
- `Virtualization: true/false` từ `systeminformation.system().virtual`.
Chuỗi này → `Buffer.from(u).toString("base64")` = `systemInfo`; nếu máy ảo → chặn app.

Ký & băm:
```js
GPGSign: POST /api/v1/GPG  {appInfo, ip, description}   // X-Api-Key: <hardcode>
         → cache electron-store key "GPGSign" (dùng lại, không gọi lại server)
decodeDeviceID(e=systemInfo, t=gpgSign.sign):
         hmac = createHmac('sha512', key=t); hmac.update(e); hex
         → b.set("deviceId", hex)
```
(`license-247-lines.js:105-160`)

Key kích hoạt (`app/license/utils.js`, prod):
```js
const r = Buffer.from(deviceId,'utf8').toString('base64');   // base64 của hex
const key = r.slice(16,48);   // 32 byte → AES-256
const iv  = r.slice(-16);     // 16 byte
createDecipheriv('aes-256-cbc', Buffer.from(key,'utf8'), Buffer.from(iv,'utf8'))
// plaintext dạng "keyID:statisticsID:apiSecret:userId"
```
→ Key **không mang theo máy**, khoá suy ra từ deviceId ⇒ đổi CPU/bo mạch/ổ C/BIOS là `decodeKey` fail ⇒ "Thông tin máy này đã bị thay đổi". Server so `Object.values(LicenseInfo).includes(deviceId)` (main.dev.js) ⇒ gia hạn/đổi máy phải do Việt Lạc cấp key/đăng ký lại deviceId trên server.

Khác biệt G3 (nếu đối chiếu): `DeviceID.js` băm **SHA1** chuỗi WMI và lưu `deviceId_v5`; đổi máy → `{status:2,"DeviceId invalid"}`. Hai hàm băm khác nhau, không tương thích.

---

## 4. Offline / cache quyết định (electron-store)

Key dùng trong luồng license (VERIFIED theo `store.get/set` trong bundle):

| Key | Ghi ở | Đọc ở | Ý nghĩa |
|---|---|---|---|
| `GPGSign` | sau POST `/api/v1/GPG` (license-247:125) | `GPGSign()` đầu vào (license-247:106) | **cache chữ ký máy** → lần sau offline vẫn có `sign` |
| `deviceId` | `decodeDeviceID` (license-247:150) | `decodeKey(KeyData, deviceId)` (main.dev) | HMAC hex |
| `KeyData` | modal khi nhập key (renderer @166,8xx) | boot | ciphertext key |
| `KeyDecode` | modal sau decode (`{keyID,statisticsID,apiSecret,userId}`) | boot + backup | apiSecret dùng làm `X-API-Key` |
| `LicenseInfo` | sau GET `/VlsLicense` (license-247:176) | boot so deviceId; backup lấy `.name` | bản ghi license server |
| `UserInfo` | sau POST `/api/v1/Register` | modal | `tokenPrivate` (Espo token) cho order/backup |
| `VlsOrder` | sau POST `/api/v1/VlsOrder` | modal | đơn mới nhất |
| `isLicense` | main.dev (đầu & cuối), IPC `set-license-status` | renderer `get-license-status` | cờ UI |
| `status_saoluu` | main.dev | `q.on("close")` | chặn thoát để nhắc backup |
| `active`, `ACTIVED_TIME`, `CLOUD_SERVICE`, `alreadyUsed` | **chỉ trong module G1/G3 đã chết** | — | không có hiệu lực 24.7 |
| `deviceId_v5`, `vlToken_v5`, `licenseId`, `user_v5`, `uuid` | luồng v5 cũ/`dumpDb2` | `dumpDb2` | chỉ dùng cho backup legacy |

Nhánh offline:
- Có `GPGSign` cache → bỏ qua POST `/api/v1/GPG` (`status:1`), chạy tiếp.
- `GET /VlsLicense` **luôn cần mạng** ở mỗi lần boot; không cache "license hợp lệ" (chỉ cache `LicenseInfo` để hiển thị). Không mạng ⇒ `M=false` ⇒ đặt `isLicense=false` ⇒ modal chặn UI. **INFERRED**, chưa test runtime.
- Chưa có `KeyData` (máy mới): không gọi mạng ở bước license, đi thẳng vào app với `isLicense=false`.

---

## 5. Dịch vụ đám mây

### 5.1 Backup (socket `/dumpDb*`) — VERIFIED
Module `./app/server/socket-io/backupApi.js` (bundle @1157554; extract `_a7/backupApi.fmt.js`), gọi từ socket handler (`main.prod.js` ~@1168600-1172400):

| Event | Luồng | Endpoint | Auth |
|---|---|---|---|
| `dumpDb` | dump Mongo ra file `.gz` local | — | — |
| `dumpDb2` (legacy v5) | dump → base64 → `uploadFileBackup` | `POST https://vlm.vietlacapi.com/api/v1/Attachment` (`relatedType:"Backup"`, data-URI gzip base64) → `POST /api/v1/Backup` `{clientId:uuid, deviceId:deviceId_v5, platform:"JS", licenseId, fileBackupId}` → `PUT /api/v1/Backup/<id>` | `Espo-Authorization: <vlToken_v5>` |
| `dumpDb247` (hiện hành) | dump → base64 → `initBackup247` | `POST /api/v1/R2Backup` `{keyName: LicenseInfo.name}` → trả `presignedUrl`+`id`; `PUT <presignedUrl>` (octet-stream, R2/S3); `PUT /api/v1/R2Backup/<id>` `{status:"uploaded"}` | `X-API-Key: KeyDecode.apiSecret` |
| Tải backup | `ipcMain.on("download-file-backup")` | `GET https://vlm.vietlacapi.com/api/v1/Attachment/file/<backupFileId>` (stream → `Downloads/vlsdb.gz`) | `X-Api-Key: t.tokenPrivate`, `X-No-Total: true` |

Điều kiện bật `dumpDb247`: `version >= "0.0.18"` (so sánh số học từng đoạn) — `main.prod.js` @1171.4k; ngược lại rơi về nhánh `uploadFileBackup247`. Không thấy kiểm tra `CLOUD_SERVICE` ở nhánh 247 (key này chỉ được set trong module G1 chết) ⇒ **dịch vụ cloud không được gate bởi cờ license trong code 24.7**, chỉ phụ thuộc có `KeyDecode.apiSecret` + `LicenseInfo.name`.

Dữ liệu gửi đi: toàn bộ dump MongoDB `vls` (dữ liệu sớ, hộ, in ấn…) dạng gzip base64 → **dữ liệu khách hàng rời máy** khi bấm sao lưu cloud.

### 5.2 Support / payment
- Modal license: tab đăng ký, mua mới, gia hạn, nâng cấp, nhập key, "DEVELOP MODE", danh sách đơn (`renderer.prod.js` @155786+).
- Đơn hàng: `POST /api/v1/VlsOrder` với `type` ∈ `trial|new|renew|upgrade`; trial hardcode `vlsSoftwareId:"e673f223-f14f-463f-aaea-3472ee2ffd37"` (`handleTestLicense`).
- Giá/dịch vụ: `GET /api/v1/VlsSoftware?where...appType=vietlacso247&licenseType=commerce&status=available` (dùng `X_Api_Key_PRODUCTION`).
- **Không có cổng thanh toán** trong code: không `vnpay|momo|payos|stripe` (grep renderer = 0). Sau khi tạo đơn chỉ hiện "Vui lòng thanh toán để kích hoạt" ⇒ thanh toán ngoài app (chuyển khoản/liên hệ), key cấp sau (INFERRED từ thông báo + không có API payment).
- Support: không thấy endpoint ticket/chat hỗ trợ. `support:"yes"` trong đơn hàng chỉ là **thuộc tính mua gói hỗ trợ** (`POST /api/v1/VlsOrder`, `handleNewLicenseSubmit`), không phải kênh liên hệ. Dịch vụ "VLSSupporter" là **service Windows nội bộ** (`agentupdate_service.js`, tải từ `https://github.com/coorhair/VLSo/releases`) — không phải API support.

---

## 6. Nguồn cấu hình & bí mật

| Mục | Giá trị | Vị trí |
|---|---|---|
| License server G1 (src) | `http://150.95.109.81:4567` — **HTTP, IP trần** | `src/license/config.js:2` |
| License server G1 (prod) | `http://license.vietlacso.com:4567` | bundle `./app/license/config.js` @~6.6 KB; `main.dev.js` cũng `process.env.API_END_POINT="http://license.vietlacso.com:4567"` |
| Port server license nội bộ | `6789` (express trong app) | `config.checkLicenseServerPort` |
| API base G2 | `["https://vlm.vietlacapi.com","https://vlm.vietlac.app"]` | `license-247-lines.js:234` |
| API base v5 | `https://vlm.vietlacapi.com/api/v1` | prod `config.endPointV5` |
| X-Api-Key (hardcode) | `003_2024_systemauth_provac899a6e0b76bfe2b3aef3c5e1270b3e3fb1e638b195797341a0f0c8487a6041` | bundle `./app/license/config.js`; `license-247-lines.js:234` (`N`); renderer `d.config.X_Api_Key_PRODUCTION` |
| Lộ key sang renderer | `config` được import trong renderer container License (`d.config`) | `renderer.prod.js` @32946, @164,7xx |
| Token người dùng | `UserInfo.tokenPrivate` (Espo), `KeyDecode.apiSecret` | electron-store |
| Store file | `%APPDATA%\<app>\config.json` (`new Storage()` không đặt tên) | `src/license/index.js:18` |
| Cập nhật | `https://myad.vietlac.app/wp-json/wp/v2/app/36` → tải `release_File` về `%TEMP%\update_installer.exe` rồi `spawn` | `main.dev.js` `w()` |

Rủi ro: HTTP + IP trần cho G1 (MITM/đổi host); key tĩnh nằm trong bundle (ai có app là có key); 247 dùng cùng key cho mọi máy; `decodeKey` tự viết (AES-CBC, không MAC) — sửa ciphertext có thể gây lỗi padding chứ không phải bypass (INFERRED).

---

## 7. Hành vi khi sai/hết hạn — tóm tắt

| Tình huống | App mở? | Chức năng | Dữ liệu |
|---|---|---|---|
| Không có key | Có | Overlay LicenseModal; tab đăng ký/mua/trial | DB vẫn nạp; không có gate tầng dữ liệu trong code |
| Key sai/khác máy | Có | Modal + dialog "Thông tin máy này đã bị thay đổi…" | như trên |
| Hết hạn (`dateExpired`) | Có | Modal + "Bản quyền chưa được kích hoạt hoặc đã hết hạn…" | như trên |
| Không mạng | Có | `isLicense=false` → modal | như trên |
| Máy ảo | **Không nạp UI** (`return`) | — | — |
| Đóng app chưa license | — | `preventDefault` + `open-model-backup` | — |

Không có bằng chứng runtime (không chạy app), nên các dòng "DB vẫn nạp" là **VERIFIED code** ở tầng boot + **INFERRED** ở tầng dữ liệu.

---

## 8. Tác động thương mại nếu Next không có license

Không quyết, chỉ nêu lựa chọn:
1. **Bỏ license** (open/self-host): hợp pháp về code (sạch), nhưng mất kiểm soát bán hàng; cần chấp nhận không bảo vệ được doanh thu.
2. **License riêng của Next**: ký số offline (Ed25519/RSA) + gắn máy bằng hash phần cứng; không phụ thuộc server Việt Lạc; cần tự phát hành key ⇒ cần quy trình cấp phép.
3. **Giữ hợp đồng với Việt Lạc**: dùng API `/api/v1/VlsLicense` + key hardcode hiện tại ⇒ phụ thuộc server/ToS của họ, và việc nhúng key của họ vào sản phẩm khác cần **văn bản cho phép**.
4. **Sync license 2 chiều**: Next đọc `KeyData/KeyDecode/LicenseInfo` từ electron-store của bản cài cũ để kế thừa license đã mua — khả thi kỹ thuật (cùng format store), nhưng cần thoả thuận vì key gắn deviceId của máy.
5. **Dùng thử có hạn**: bỏ hẳn server, dùng `dateExpired` nhúng trong key offline ký bởi Next.

Bắt buộc chung nếu chọn 2/5: không tái sử dụng `X-Api_Key_PRODUCTION`, không gọi server thật khi test, và không tái phân phối `vlslicense.dll`/`license.zip` của họ.

---

## 9. UNVERIFIED / CONFLICT

- **UNVERIFIED**: phản hồi thật của `/api/v1/GPG`, `/VlsLicense`, `/VlsOrder`, `/R2Backup` (không gọi server). Suy ra schema `{status,dateExpired,...}` chỉ từ cách đọc field.
- **UNVERIFIED**: `Object.values(LicenseInfo).includes(deviceId)` có thực sự khớp khi server trả mảng/field khác — chưa có payload mẫu.
- **UNVERIFIED**: app có thực sự vẫn cho đọc/in dữ liệu khi modal mở (chưa chạy). Code không có gate dữ liệu, nhưng overlay có thể chặn tương tác.
- **UNVERIFIED**: `initLicenseServer` (G1) không được gọi từ đâu — kết luận dựa trên grep toàn bundle (2 hit: định nghĩa + `require` side-effect trong `menu.js`); nếu có `eval`/dynamic require thì sai.
- **CONFLICT (nhẹ)**: `src/license/index.js` (dev) so `machineId !== registeredMachineId`; bản prod thay bằng `validateLicense()` so **8 ký tự cuối sau dấu `-`** + `cpu` code (`hex >>> 48`) — cùng ý định, khác thuật toán. Bản prod là bản có hiệu lực.
- **CONFLICT — lỗ hổng thiết kế (VERIFIED code)**: kiểm tra license bị **chia đôi**. Main kiểm tra đủ (`status`, `dateExpired`, `deviceId ∈ LicenseInfo`) nhưng chỉ **1 lần lúc boot**; modal renderer (`handleSubmitKey`, @167,5xx) tự gọi `GET /api/v1/VlsLicense/<keyID>` rồi chỉ xét `status==="activate" && dateExpired>=today`, **không xét deviceId**, và ghi thẳng `KeyData/KeyDecode/LicenseInfo` vào electron-store (chung store với main) rồi `onSubmit` → `set-license-status true` ⇒ **mở khoá phiên hiện tại bằng key của máy khác**; lần khởi động sau main mới phát hiện `deviceId` không khớp và khoá lại. Chưa test runtime.
- **Rủi ro (VERIFIED code)**: renderer production có tab **"DEVELOP MODE"** (`@155,9xx`) với các nút `removeGPG / removeUserInfo / removeOrder / removekeyDecode / removeAll` — xoá trực tiếp key license trong electron-store (không cần quyền).

---

## 10. Bản đồ call site license (để đối chiếu nhanh)

```
main.dev.js (ready)
  ├─ getSystemInfo()                       license_247:43
  ├─ GPGSign(systemInfo)                   license_247:105  → POST /api/v1/GPG (cache "GPGSign")
  ├─ decodeDeviceID(systemInfo, sign)      license_247:145  → HMAC-SHA512 → "deviceId"
  ├─ store.get("KeyData")
  ├─ decodeKey(KeyData, deviceId)          license/utils.js (AES-256-CBC)
  ├─ checkLicense(keyID)                   license_247:162  → GET /api/v1/VlsLicense/<keyID>
  └─ store.set("isLicense", M)
IpcMain: get-license-status / set-license-status / app-exit-confirmed
Renderer root: get-license-status → openLicenseModal
Renderer LicenseModal: /api/v1/Register | /api/v1/VlsOrder | /api/v1/VlsSoftware | /api/v1/VlsLicense/<keyID>
Socket: dumpDb | dumpDb2 (legacy Espo) | dumpDb247 (R2 presigned)
IPC: download-file-backup → GET /api/v1/Attachment/file/<id>
```
