# 01 — KIẾN TRÚC & BẢN ĐỒ MÃ NGUỒN

Cập nhật: 2026-12-01 · commit `510b1b4` · mọi đường dẫn tính từ root repo `C:\Users\THHTP\vls247-next`.

> Quy ước trạng thái trong file này: **[verified]** = đã đọc code/đã chạy · **[inferred]** = suy ra từ code, chưa chạy.

---

## 1. Cây thư mục

```
C:\Users\THHTP\vls247-next\
├─ package.json                 scripts gốc (start/stop/test/build:engine/migrate)
├─ start.ps1                    script Windows: dựng mongod + API + poll /health (+ -Stop, -Test)
├─ README.md                    quickstart, kiến trúc tóm tắt
├─ .npmrc  .gitignore  package-lock.json
├─ packages\
│  ├─ engine\                   ENGINE SINH SỚ (port từ app gốc, không có UI)
│  ├─ api\                      Fastify HTTP API + PDF + batch queue
│  ├─ web\                      PWA vanilla ES modules (không bundler)
│  └─ print-agent\              agent Windows nhận job in (chưa nối máy in thật)
├─ tests\                       test gốc chạy bằng `node --test`
├─ scripts\                     migrate, golden-ref + dev/ (41 script đo/kiểm từng increment)
├─ docs\
│  ├─ handoff\                  ← bộ tài liệu này
│  ├─ product\                  A–H: nguyên tắc, hành trình, audit UX, redesign, scale, quyết định, review
│  ├─ forensics\                bằng chứng RE app gốc (33 file)
│  ├─ re\  audit\               phân tích RE ban đầu + kết quả kiểm toán dữ liệu
│  └─ uat\                      ảnh/metric bằng chứng theo từng increment (d0…d9, phuctho…)
├─ artifacts\                   hình/asset phục vụ test
└─ var\                         (gitignored) log + state của start.ps1
```

---

## 2. Bốn package — nhiệm vụ và entrypoint

### 2.1 `packages/engine` — engine sinh sớ

| Vai trò | File |
|---|---|
| **Entry công khai** (được bundle) | `packages/engine/entry.js` (261 B) re-export `packages/engine/src/index.js` |
| Logic điều phối | `packages/engine/src/index.js` (8 810 B) — `render`, `buildSnapshot`, `renderPdf`, khởi tạo env |
| Truy cập dữ liệu | `packages/engine/src/access/models.js` (2 355 B) — đọc Mongo, nạp `bosos`/`longsos` |
| Snapshot (đóng băng dữ liệu để render) | `src/snapshot/{build.js 3 401, codec.js 4 582, record.js 2 913}` |
| Build | `packages/engine/build.mjs` (1 039 B) → esbuild bundle ra **`packages/engine/dist/engine.cjs` (≈8,2 MB, gitignored, build output)** |
| **Mã kế thừa app gốc** | `packages/engine/vendor/server/**` — `caching`, `constants`, `controllers`, `data` (gồm `data/methods`), `es`, `models`, `plugins`, `router`, `services`, `socket-io`, `translator`, `utils`, `vlstpl_engine` |

`vendor/` là bản port gần như byte-identical từ bundle gốc VLS247 (xem `docs/forensics/SOURCE-COVERAGE.md`). **Không sửa tuỳ tiện**: mọi chỉnh sửa ở đây phá parity với bản gốc và phải chạy `npm run test:golden`.

### 2.2 `packages/api` — HTTP API (Fastify)

| File | Nhiệm vụ |
|---|---|
| `src/server.mjs` (6 037 B) | bootstrap: đọc env, kết nối Mongo, khởi tạo engine, `listen`. **Port đọc từ `VLS_PORT`** (`server.mjs:127`), mặc định 3100 (`server.mjs:52`) |
| `src/app.mjs` (67 119 B) | **toàn bộ route** + auth (JWT) + tenant scope + static web |
| `src/legacy.mjs` (34 170 B) | adapter dữ liệu kiểu "legacy" cho engine (household/person/address → shape mà engine mong đợi) |
| `src/batches.mjs` (16 044 B) | hàng đợi xuất PDF hàng loạt (`printBatches`/`batchItems`) |
| `src/pdf.mjs` (5 440 B) | puppeteer → PDF, `PAPER_MM` (A3s 470×300 mm, A2 600×420 mm), nền vàng |
| `src/dto.mjs` (3 185 B) | map document → DTO trả client |
| `src/db.mjs` (1 501 B) | kết nối Mongo + danh sách collection |
| `src/password.mjs` (1 161 B) | hash/verify mật khẩu |

### 2.3 `packages/web` — PWA (không bundler, không framework)

`index.html` 1 900 B · `app.css` 30 745 B · `sw.js` 2 837 B · `js/main.js` (router/hash) · `js/api.js` (HTTP client + auth) · `js/nav.js` · `js/ui.js` (esc/toast/sheet/download) · `js/views/`:
`workspace.js` 83 982 B (**màn hình làm việc chính** — D0…D9 đều sống ở đây) · `households.js` 54 801 B · `editor.js` 22 816 B · `templates.js` 7 566 B · `jobs.js` 6 180 B · `auth.js` 4 865 B · `account.js` 3 618 B.

Service worker **chỉ cache app shell**, không cache `/v1/*`. Mỗi lần sửa JS phải bump version trong `packages/web/sw.js` (hiện `vls-shell-v11`), nếu không client cũ sẽ chạy JS cũ.

### 2.4 `packages/print-agent` — agent in

`src/agent.mjs` (6 287 B): poll `POST /v1/print/agent/claim`, in, báo `POST /v1/print/jobs/:id/result`. Hỗ trợ `--dry-run`. **Chưa được nối vào máy in vật lý nào** (xem `02-IMPLEMENTATION-STATUS.md`).

---

## 3. Luồng dữ liệu end-to-end

```
[Web PWA]  packages/web/js/views/workspace.js
    │  api.js: fetch('/v1/...', Bearer JWT)
    ▼
[Fastify]  packages/api/src/server.mjs → app.mjs
    │  legacy.mjs: household + persons + addresses → shape engine
    ▼
[Engine]   packages/engine/src/index.js → access/models.js (Mongo: bosos, longsos, templates…)
    │  snapshot/build.js + snapshot/codec.js → 552 cell payload
    │  vendor/server/data/methods/*.js  → nội dung sớ (Hán/Nôm/quốc ngữ)
    ▼
[HTML]     vendor/server/utils/renderls.js (+ nền vàng bg_base64_map.js)
    ├─► POST /v1/render/preview  → HTML trả về để iframe hiển thị
    └─► POST /v1/render/pdf      → pdf.mjs (puppeteer) → Buffer PDF
                                   ▲
[Batch]    batches.mjs: freeze snapshot → render từng item → lưu PDF
    ▼
[Print]    printJobs (queued) ──claim──► print-agent ──result──► printed|failed
```

Điểm cần nhớ: **xuất PDF hàng loạt** (`batches.mjs`) và **gửi lệnh in vật lý** (`printJobs` + `print-agent`) là hai đường khác nhau; batch hiện chỉ tạo PDF, không tự đẩy sang agent.

---

## 4. API endpoints (~55 route) [verified — đọc từ `app.mjs`, `batches.mjs`]

### Auth & tài khoản
| Method | Path |
|---|---|
| POST | `/v1/auth/login`, `/v1/auth/register` |
| GET | `/v1/me` |

### Households
| Method | Path |
|---|---|
| GET/POST | `/v1/households` |
| GET/PATCH/DELETE | `/v1/households/:id` (DELETE = **xoá mềm**, `$set {active:false}` trong `app.mjs:250-260`) |
| GET | `/v1/households/:id/persons` · `/addresses` · `/ceremony` · `/common` · `/chinh-tien` · `/gia-tien` |
| GET | `/v1/households/:id/templates/:templateId/cells` |
| GET/PUT/DELETE | `/v1/households/:id/overrides/:templateId` |

### Persons / Addresses
`POST /v1/households/:id/persons` · `PATCH|DELETE /v1/persons/:id` · `POST /v1/households/:id/addresses` · `PATCH|DELETE /v1/addresses/:id`

### Ceremony / thông tin chung / chính tiến / gia tiên
`PUT /v1/households/:id/ceremony` · `PUT /v1/households/:id/common` · `POST /v1/households/:id/chinh-tien` + `PATCH|DELETE .../:rid` · `POST /v1/households/:id/gia-tien` + `PATCH|DELETE .../:rid`

### Templates / bộ sớ / từ điển
`GET /v1/templates` · `GET /v1/templates/:id` · `/v1/templates/:id/payload` · `/v1/templates/:id/rules` · `GET /v1/template-sets` · `GET /v1/template-sets/:id` · `GET /v1/dict/:kind`

### Render (trả **HTML** hoặc **PDF**)
| Method | Path | Trả về |
|---|---|---|
| POST | `/v1/render/preview` | HTML |
| POST | `/v1/render/pdf` | PDF (`application/pdf`) — **503 nếu thiếu `VLS_FONTS_DIR`** |

### Print jobs (đường in vật lý)
`POST|GET /v1/print/jobs` · `GET /v1/print/jobs/:id` · `GET /v1/print/jobs/:id/pdf` · `POST /v1/print/jobs/:id/result` · `POST /v1/print/agent/claim`

### Print batches (xuất PDF hàng loạt)
`POST|GET /v1/print/batches` · `GET /v1/print/batches/:id` · `DELETE /v1/print/batches/:id` · `GET /v1/print/batches/:id/items/:idx/pdf` · `POST /v1/print/batches/:id/:action` (`freeze|pause|resume|cancel|retry`)

### Static / health
`GET /` · `/sw.js` · `/w/*` · `/health` → `{"ok":true,"engine":true,"db":"vls2"}`

---

## 5. Schema dữ liệu (MongoDB) [verified — `packages/api/src/db.mjs:18-30`]

| Collection | Nội dung |
|---|---|
| `users` | tài khoản, `tenantId = t_<oid>`, role |
| `households` | hộ gia đình; `legacyId` = id gốc dùng để map sang engine; `active` (soft delete); `rev` (optimistic concurrency) |
| `persons` | tín chủ thuộc hộ; `gender` là **ObjectId** trỏ từ điển `GioiTinh` |
| `templates` / `templateRules` | mẫu sớ + luật điền |
| `templateSets` | bộ sớ (26 bộ, từ `bosos` gốc) |
| `longsos` | **payload template ≈1,5 MB/doc** (`templatePayloads`) — không nhân bản sang collection domain |
| `soOverrides` | sửa chữ theo ô (`{content:{update:{after:{qn,nom}}}}`), khoá theo hộ + template |
| `printJobs` | job in vật lý, trạng thái `queued→claimed→printed|failed`, có `snapshotJson` |
| `printBatches` / `batchItems` | batch xuất PDF, `pending→frozen→rendering→rendered|failed|cancelled` |

Quan hệ: `households 1—n persons`, `households 1—n addresses`, `households 1—n soOverrides`, `households n—n templates` (qua chọn mẫu), `households 1—n printJobs/printBatches`.

Quy ước quan trọng: **`familyId` gửi xuống engine phải là `household.legacyId`, không phải `_id` Mongo.**

---

## 6. Build / test / source-of-truth

| Loại | Đường dẫn | Ghi chú |
|---|---|---|
| **Source of truth — code** | `packages/*/src`, `packages/engine/vendor`, `packages/web/js` | sửa ở đây |
| **Build output** | `packages/engine/dist/engine.cjs` | gitignored, tạo bởi `npm run build:engine`; `start.ps1` tự build nếu thiếu |
| **Source of truth — tài liệu sản phẩm** | `docs/product/H. DESIGN-REVIEW.md` | thay thế `G. IMPLEMENTATION-ROADMAP.md` (SUPERSEDED) |
| Bằng chứng RE | `docs/forensics/**` | 33 file, không chép lại vào đây |
| Bằng chứng UAT | `docs/uat/{d0..d9}/` | ảnh + `metrics.json`/`report.json` |
| Tài liệu ĐÃ LỖI THỜI | `docs/product/G. IMPLEMENTATION-ROADMAP.md` | roadmap cũ, đã bị H §D thay thế |
| Tài liệu ĐÃ LỖI THỜI | các con số "cold 1 947 ms" từng nằm trong C/E | không có trong file đo thật, đã bỏ |

Lệnh: xem `05-RUN-AND-TEST.md`.

---

## 7. Biến môi trường (chỉ tên + ý nghĩa, KHÔNG kèm giá trị bí mật)

| Biến | Ý nghĩa | Mặc định trong code |
|---|---|---|
| `VLS_PORT` | port HTTP API | `3100` (`server.mjs:127`) |
| `VLS_MONGO_URI` | chuỗi kết nối Mongo | `mongodb://127.0.0.1:7102/vls2` (`server.mjs:52`) |
| `VLS_DATA_DIR` | nơi ghi file batch/PDF | `data` (`app.mjs:48`) |
| `VLS_FONTS_DIR` | **bắt buộc để xuất PDF** (thư mục có `nom/`, `qn/`); thiếu → `renderPdf: thiếu fontsDir` (`pdf.mjs:81`), route trả 503 | không có |
| `VLS_JWT_SECRET` | khoá ký JWT | dev secret trong code — **phải đổi khi triển khai thật** |
| `VLS_ADMIN_EMAIL` / `VLS_ADMIN_PASSWORD` | seed owner lúc khởi động (chỉ tạo nếu email chưa tồn tại) | không có |
| `VLS_ALLOWED_EMAILS` | allowlist email cho UAT remote | không có |
| `VLS_SKIP_ES` | bỏ qua bước khởi tạo ElasticSearch của engine | `false` |
| `VLS_MONGOD` / `VLS_MONGO_DATA` | dùng bởi `start.ps1` để dò binary/dbpath mongod | tự dò |

---

## 8. Phụ thuộc ngoài & phần kế thừa

- **MongoDB 3.4.15** — binary vendor của app gốc, chạy port **7102**; driver mongodb 3.7.4 (lưu ý: `findOneAndUpdate` trả `{value, ok, ...}`, không trả doc trực tiếp).
- **Chromium (qua puppeteer)** — render PDF; bản gốc dùng Chromium trong `%LOCALAPPDATA%`.
- **Fonts** — thư mục ngoài repo (`nom/` 12 file, `qn/` 15 file) trỏ bởi `VLS_FONTS_DIR`; không commit vào repo.
- **esbuild** (devDependency) — bundle engine.
- **Kế thừa từ VLS247 gốc**: toàn bộ `packages/engine/vendor/server/**`, 5 file JPEG base64 nền vàng (`vendor/server/vlstpl_engine/bg_base64_map.js`), 26 bộ sớ + payload `longsos`, bộ từ điển 12–13 loại, font Hán/Nôm.
- **Không kế thừa**: license service (`.dll`), Electron shell, printer.dll (PdfiumViewer), socket.io runtime.

---

## 9. Đọc gì trước (module → file → trạng thái)

| Muốn hiểu | Đọc |
|---|---|
| Màn hình làm việc, toàn bộ D0–D9 | `packages/web/js/views/workspace.js` — **file lớn nhất, đọc theo hàm** (`paintMid`, `flushSaves`, `openPersonSheet`, `openCellsSheet`, `openBatchSheet`) |
| Hợp đồng HTTP | `packages/api/src/app.mjs` (67 KB, đọc theo route) |
| Cách engine nhận dữ liệu | `packages/api/src/legacy.mjs` + `packages/engine/src/index.js` |
| Chỗ engine sinh chữ trên sớ | `packages/engine/vendor/server/data/methods/{TinChu,ChinhTien,GiaTien,DiaChiCung,ThongTinCung}.js` |
| PDF + nền vàng | `packages/api/src/pdf.mjs`, `packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js` |
| Hàng đợi xuất hàng loạt | `packages/api/src/batches.mjs` |
| Đường in vật lý | `packages/api/src/app.mjs` (print jobs), `packages/print-agent/src/agent.mjs` |

---

## 10. Điểm chưa xác minh trong tài liệu này

- [inferred] Số route "~55" đếm theo khai báo `app.<method>(`; route nào đó có thể bị đăng ký có điều kiện.
- [inferred] Mô tả cột trong schema dựa trên `db.mjs` + cách `app.mjs`/`legacy.mjs` ghi; **chưa đọc toàn bộ document thật trong DB** (xem `docs/forensics/DATA-MODEL.md`).
- [inferred] `packages/engine/vendor/server/es/**` (ElasticSearch) không được dùng khi `VLS_SKIP_ES=true` — chưa kiểm tra nhánh code nào còn gọi ES.
