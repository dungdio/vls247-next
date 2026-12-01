# 05 — CHẠY, BUILD, TEST, DEMO

Mọi lệnh chạy trong PowerShell tại root repo: `C:\Users\THHTP\vls247-next`.

## 1. Chạy nhanh — một lệnh (Windows)

```powershell
cd C:\Users\THHTP\vls247-next
npm start            # dựng mongod + build engine (nếu thiếu) + API + poll /health + mở browser
npm run stop         # tắt API (mongod dùng chung KHÔNG bị tắt)
```

`start.ps1` tự dò: binary `mongod.exe` của bản gốc, dbpath, thư mục fonts. Nếu dò sai → truyền tham số (xem §3).

Tham số hữu ích:

```powershell
.\start.ps1 -Test              # chạy toàn bộ test (≈109 s), exit 0 nếu pass; log var\fulltest.log
.\start.ps1 -NoMongo           # không dựng mongod (đã có sẵn)
.\start.ps1 -Open              # mở browser khi /health xanh
.\start.ps1 -Port 3110 -MongoPort 7102
```

Trạng thái ghi ở `var\started.json`, log ở `var\logs\`.

## 2. Chạy từng bước (khi cần debug)

```powershell
# 1) MongoDB (bản gốc vendor, port 7102)
& "C:\Users\THHTP\Downloads\vlso247\x\VLSo247\bin\mongod.exe" `
  --dbpath C:\Users\THHTP\vls247\data --port 7102 --bind_ip 127.0.0.1

# 2) build engine (chỉ cần khi sửa packages/engine)
npm run build:engine          # → packages/engine/dist/engine.cjs (gitignored)

# 3) API
$env:VLS_PORT       = '3110'
$env:VLS_MONGO_URI  = 'mongodb://127.0.0.1:7102/vls2'
$env:VLS_DATA_DIR   = 'C:\Users\THHTP\vls247-uat\data'
$env:VLS_FONTS_DIR  = 'C:\Users\THHTP\Downloads\vlso247\x\VLSo247\fonts'   # BẮT BUỘC để xuất PDF
$env:VLS_SKIP_ES    = 'true'
node packages\api\src\server.mjs
```

Kiểm tra: `curl http://127.0.0.1:3110/health` → `{"ok":true,"engine":true,"db":"vls2"}`

## 3. Biến môi trường (tên + ý nghĩa)

| Biến | Bắt buộc? | Ý nghĩa |
|---|---|---|
| `VLS_PORT` | không (default 3100) | Port HTTP. **`server.mjs:127` đọc `VLS_PORT`, không đọc `PORT`** — đặt `PORT` là server nghe 3100 và bạn tưởng nó chết |
| `VLS_MONGO_URI` | không | Chuỗi kết nối (default `mongodb://127.0.0.1:7102/vls2`) |
| `VLS_DATA_DIR` | không | Nơi ghi PDF/batch |
| `VLS_FONTS_DIR` | **CÓ, nếu muốn xuất PDF** | Thiếu → `pdf.mjs:81` throw, `/v1/render/pdf` trả 503 |
| `VLS_JWT_SECRET` | nên đặt | Khoá ký JWT; code có dev secret, **phải đổi khi triển khai thật** |
| `VLS_ADMIN_EMAIL`, `VLS_ADMIN_PASSWORD` | không | Seed owner lần đầu |
| `VLS_ALLOWED_EMAILS` | không | Allowlist cho UAT remote |
| `VLS_SKIP_ES` | nên `true` | Bỏ khởi tạo ElasticSearch của engine |

Không có file `.env` trong repo (và không nên thêm). Không có secret nào được ghi trong bộ tài liệu này.

## 4. Tài khoản UAT hiện có

Chỉ dùng cho môi trường local/UAT — **không phải tài khoản sản xuất**:
`uat@vlso247.test` / `UatTest2026!` → tenant `t_6b0504176cff5d7be87b93a3`, 15 hộ seed.

## 5. Test

```powershell
npm test                # toàn bộ (node --test), ≈109 s
npm run test:golden     # chỉ so 10 mẫu với bản gốc (diff HTML)
node --test tests/api.test.mjs
node --test tests/e2e/edit-flow.test.mjs
```

Bộ test hiện có (`tests/`):

| File | Phủ |
|---|---|
| `render.e2e.test.mjs` + `expected.json`/`regen.mjs` | **golden** — render 10 mẫu rồi so với bản gốc đã lưu |
| `parity.test.mjs` | parity engine với bản gốc |
| `codec.test.mjs` | snapshot encode/decode |
| `api.test.mjs` | 36 test HTTP API (auth, hộ, persons, dict, render, override) |
| `pdf.test.mjs` | 4 test PDF (kích thước, nền, số trang) |
| `agent.test.mjs` | 2 test print agent (`--dry-run`) |
| `edit-flow.test.mjs` | e2e 13 test luồng sửa–lưu–xuất |
| `bg.test.mjs` | nền vàng có trong PDF |
| `journeys.test.mjs`, `offline.test.mjs` | hành trình cơ bản, PWA offline |

Đọc log: `var\fulltest.log` (khi chạy `.\start.ps1 -Test`).

## 6. Demo từng increment (cách tự mở lại)

Mỗi increment có script Playwright riêng, chạy lại được để tự kiểm:

| Inc | Lệnh | Ảnh đã lưu |
|---|---|---|
| D0 | `node scripts/dev/e2e-d0.mjs` | `docs/uat/d0/` |
| D0.1 | `node scripts/dev/d0-1-resize.mjs` | — |
| D1 | `node scripts/dev/d1-selection.mjs` | `docs/uat/d1/` |
| D2 | `node scripts/dev/d2-edit.mjs` | `docs/uat/d2/` |
| D3 | `node scripts/dev/d3-batch.mjs`, `d3-ui.mjs` | `docs/uat/d3/` |
| D4 | `node scripts/dev/d4-cells.mjs` | `docs/uat/d4/` |
| D5 | `node scripts/dev/d5-history.mjs` | `docs/uat/d5/` |
| D6 | `node scripts/dev/d6-ceremony.mjs` | `docs/uat/d6/` |
| D7 | `node scripts/dev/d7-crud.mjs` | `docs/uat/d7/` |
| D8 | `node scripts/dev/d8-context.mjs` | `docs/uat/d8/` |
| D9 | `node scripts/dev/d9-person.mjs` | `docs/uat/d9/01-person-sheet.png` |

Script cần API đang chạy ở `http://127.0.0.1:3110` và Playwright đã cài.

## 7. Sự cố thường gặp

| Triệu chứng | Nguyên nhân | Cách sửa |
|---|---|---|
| Server "không chạy" nhưng `curl` :3110 fail | Đặt `PORT` thay vì `VLS_PORT` → server nghe 3100 | Dùng `VLS_PORT` |
| `/v1/render/pdf` trả **503** | Thiếu `VLS_FONTS_DIR` hoặc thư mục không có `nom/`, `qn/` | Trỏ đúng thư mục fonts của bản gốc |
| Sửa JS mà UI không đổi | Service worker phục vụ bundle cũ | Bump version trong `packages/web/sw.js` (hiện `vls-shell-v11`), hoặc DevTools → Unregister SW |
| Test e2e flaky / thấy hành vi lạ | SW cache can thiệp | Test phải chạy `serviceWorkers: 'block'` |
| `findOneAndUpdate` trả về doc rỗng | driver mongodb 3.7.4 trả `{value, ok, ...}` | `const doc = x ? x.value : null` |
| DELETE chạy 2 lần → 409 | listener gắn trên container bị nhân bản mỗi lần vẽ | Gắn listener trên element mới trong `paintMid()` |
| Render treo vô hạn, không log | ReferenceError trong promise không await (TDZ) | Đã fix `085df0b`; nếu tái diễn, kiểm tra biến trùng tên hàm trong `vendor/server/data/methods/` |
| Preview đúng nhưng PDF sai | Hai lần render khác nhau | Kiểm tra `pdf.mjs` dùng cùng snapshot với preview |

## 8. Dọn dẹp / tắt

```powershell
npm run stop                                   # tắt API theo port
Get-NetTCPConnection -LocalPort 7102 -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }   # tắt mongod
```

`npm run stop` **không** tắt mongod (vì có thể dùng chung với app gốc).