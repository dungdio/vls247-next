# VLS247 — bản viết lại

Viết lại "Việt Lạc Sớ 24.7" theo hướng **web-first** (API + Web UI + Android/PWA + print agent Windows),
giữ nguyên phần khó: engine render sớ Hán–Nôm đã port từ bản Electron cũ.

Repo này **không chứa** template, từ điển, font hay dữ liệu khách hàng (bản quyền + dung lượng).
Muốn chạy golden test phải trỏ tới bản cài cũ trên máy.

## Trạng thái

**P0 — engine + golden test.** Engine cũ chạy headless (không cần Electron) và render đúng
byte-for-byte so với bản gốc trên template mẫu (tradition + modern).

**P1 — engine DI + Fastify API + auth + migration.** Engine nhận dữ liệu qua `access` injection
(không biết URI/Mongoose), API có JWT auth + tenant scoping (mỗi tài khoản 1 tenant riêng, hoặc
`VLS_SINGLE_TENANT=true` để dùng chung dữ liệu migrate), `vls` migrate sang `vls2` idempotent
(có `--dry-run`, reset không xoá `users`). Chi tiết: [`docs/P1.md`](docs/P1.md).

**P2.0 — engine decoupled khỏi Mongoose.** Render path dùng **hợp đồng dữ liệu thuần (snapshot JSON)**:
55 schema method được tách thành hàm thuần, virtual (`properName.fullname`, `diaChi.dc`) được materialize
khi encode, DB chỉ được đọc trong loader. Render từ snapshot **không cần MongoDB**, và output khớp
byte-for-byte với bản gốc: `GOLDEN OK — 10/10`, test `33/33`.
Chi tiết + bằng chứng + giới hạn còn lại: [`docs/P2.0.md`](docs/P2.0.md).

**P2.1 — API mẫu sớ / bộ sớ / liêm luật.** Đọc được metadata 744 mẫu, 26 bộ sớ (resolve thành viên),
liêm luật in của từng mẫu, và payload bố cục (5 khổ giấy × 552 ô/mẫu) — tất cả lọc theo tenant.
Chi tiết: [`docs/P2.1.md`](docs/P2.1.md).

**P2.2 — PDF đúng khổ in + print agent Windows.** `POST /v1/render/pdf` sinh PDF đúng khổ thật
(A3s 470×300mm mặc định; A2/A3/long/super_long), font Hán Nôm nhúng từ thư mục font của bản cài.
Hàng đợi in `queued → claimed → printed|failed` + agent Windows (`--dry-run` để nghiệm thu không cần
máy in thật). Chi tiết + số đo: [`docs/P2.2.md`](docs/P2.2.md).

**P2.3 — sửa dữ liệu và sửa chữ trên sớ (core editing).** Write API cho tín chủ / địa chỉ / cung /
override chữ từng bản sớ (optimistic concurrency `rev` → 409, soft delete, tenant isolation), editor
`packages/web` mobile-first (4 tab + preview + PDF + tạo việc in), print job đóng băng `snapshotJson`.
Test thật: golden 10/10, api 32/32, e2e 13/13, editor browser 390×844 1/1.
Chi tiết: [`docs/P2.3.md`](docs/P2.3.md) · nghiên cứu gốc: [`docs/P2.3-research.md`](docs/P2.3-research.md).

**P3 — ứng dụng Web hoàn chỉnh + Android PWA.** UI tách khỏi editor một-màn của P2.3: app shell
(sidebar ≥1080px / bottom nav mobile), 4 đích đến (Hộ → Lòng sớ → Soạn sớ → Việc in) + Tài khoản,
design system "giấy và mực", loading/empty/error/offline/conflict states, PWA (manifest + service
worker cache app shell, **không** cache `/v1/*`). Sửa 8 lỗi thật (nặng nhất: thầy mới đăng ký không
thấy lòng sớ nào; PDF luôn 404 vì `apiBlob` gửi GET). Số đo hiệu năng: shell 68 ms DCL / 616 ms
networkidle / 15 request / 129 KB; preview 714 ms lần đầu, 233 ms khi đã cache.
Chi tiết + bằng chứng: [`docs/P3.md`](docs/P3.md) · [`docs/P3-UX-Audit.md`](docs/P3-UX-Audit.md) ·
[`docs/P3-Performance.md`](docs/P3-Performance.md) · [`docs/P3-PWA.md`](docs/P3-PWA.md).

Chưa làm: cài thử trên Android thật (mới kiểm bằng emulation), in hàng loạt nhiều hộ, sửa nội dung mẫu
dùng chung (đang khoá), sweeper cho job kẹt `claimed`.

## Cấu trúc

```
packages/engine/
  vendor/server/     # 160 file port từ src\server của bản cũ (nguồn sự thật để so)
  vendor/server/data/loaders.js   # 11 loader = hợp đồng dữ liệu của render path
  vendor/server/data/methods/     # 55 hàm thuần tách từ schema method (không cần Document)
  vendor/server/data/helpers.js   # isObjectRef / toPlain (thay instanceof + toObject)
  src/index.js       # init / render / buildSnapshot / renderSnapshot / describe / html
  src/snapshot/      # codec.js (JSON-safe) + record.js (recorder/replay) + build.js
  src/access/models.js            # createModelsAccess({uri}) — impl đọc DB mặc định
  build.mjs          # esbuild -> dist/engine.cjs
packages/api/src/    # Fastify: app / db / password / dto / server / pdf
packages/print-agent/src/agent.mjs  # claim job -> tải PDF -> in (PrintTo) hoặc --dry-run
tests/golden/        # expected.json (baseline từ app gốc) + render.mjs
tests/snapshot/      # parity.test.mjs (cần DB+font) + codec.test.mjs (offline, chạy trên CI)
tests/api/           # contract test (node:test + fastify.inject) + e2e render
tests/pdf/           # PDF: khổ mm, font nhúng, tenant isolation (cần Chrome + font)
tests/print/         # agent: claim/result/dry-run, chạy API thật trên port tạm
tests/e2e/           # luồng thật: engine + API + Mongo + Chrome (sửa dữ liệu -> PDF -> job in)
tests/web/           # journey browser: hộ/tín chủ/ô chữ/PDF, job in, 409, tenant, PWA (390×844)
packages/web/        # UI P3: index.html, app.css, manifest, sw.js, icons, js/{api,ui,nav,main,views/*}
scripts/migrate.mjs  # vls (read-only) -> vls2: render store + domain + integrity
scripts/golden-ref.mjs # sinh lại baseline từ bản cài cũ (GOLDEN_SPEC="id:family,...")
scripts/dev/         # công cụ một lần: extract/rewire method, probe codec/pdf, make-icons, measure-web
docs/DISCOVERY.md, docs/P1.md … docs/P3.md (+ P3-UX-Audit / P3-Performance / P3-PWA), docs/re/
```

## Chạy

### Chạy nhanh — một lệnh (Windows)

`start.ps1` dựng sẵn mọi thứ và tự dò đường dẫn trên máy:

```powershell
npm ci                  # lần đầu
.\start.ps1 -Open       # dựng mongod (nếu chưa chạy) + API 3110 + web, mở browser
.\start.ps1 -Stop       # tắt API (và mongod do script này bật)
npm test                # golden → snapshot → codec → api → pdf → print → e2e → web
```

Script tự dò `mongod.exe` (`VLS_MONGOD` → `vendor\mongod.exe` → bản cũ → PATH), thư mục DB
(`VLS_MONGO_DATA` → `C:\Users\THHTP\vls247\data` → `var\mongo`) và thư mục font (`VLS_FONTS_DIR`).
Override bằng tham số: `-Port`, `-MongoPort`, `-MongoUri`, `-MongoDataDir`, `-MongoExe`,
`-FontsDir`, `-AdminEmail`, `-AdminPassword`, `-NoMongo`, `-Open`, `-Stop`.
Thiếu font thì PDF trả 503 (render vẫn chạy). Tài khoản chưa có trong DB được tạo ở lần chạy đầu:
`.\start.ps1 -AdminEmail you@example.com -AdminPassword '<mat-khau>'`.
Log: `var\logs\api.log`, `var\logs\mongod.log`. Trạng thái: `var\started.json`.

### Chạy từng bước

```powershell
npm ci
npm run build:engine

$env:VLS_FONTS_DIR = 'D:\VietLac\VLSo247\fonts'      # nom\ + qn\
$env:VLS_MONGO_URI = 'mongodb://127.0.0.1:7102/vls'
npm run test:golden                                   # 10/10
node --test tests/snapshot/parity.test.mjs            # 6/6, cần DB + font
node --test tests/snapshot/codec.test.mjs             # 6/6, offline

node scripts/migrate.mjs --dry-run                    # xem kế hoạch, không ghi gì
node scripts/migrate.mjs --drop                       # vls -> vls2 (source không bị ghi; giữ users + dữ liệu API)
$env:VLS_MONGO_URI = 'mongodb://127.0.0.1:7102/vls2'
npm run test:golden                                   # 10/10 sau migrate
npm run test:api                                      # 32/32 (cần VLS_FONTS_DIR cho 3 e2e)
node --test tests/pdf/                                # 4/4, cần Chrome hệ thống + font
node --test tests/print/                              # 2/2, cần DB (agent gọi HTTP thật)
node --test tests/e2e/                                # 13/13, engine + Mongo + Chrome
node --test tests/web/                                # 5/5 journey browser (Chrome + Mongo)

$env:VLS_JWT_SECRET = '<secret>'; npm run api         # http://127.0.0.1:3000 (API + UI + /sw.js)
$env:VLS_AGENT_TOKEN = '<token-in>'
npm run agent -- --api http://127.0.0.1:3000 --token <token-in> --tenant t_xxx --out C:\vls-spool --dry-run --once
node scripts/dev/measure-web.mjs                      # đo hiệu năng thật -> p3-perf.json
```

Kết quả golden đúng:

```
PASS  template=1 lang=songngu 664ms
...
GOLDEN OK — 10/10 templates khớp bản gốc
```

## Ghi chú kỹ thuật

- `mongoose` phải là 5.x, `elasticsearch` 15.5, `chevrotain` 3.0.1 — engine dùng API cũ, nâng version là vỡ.
- `.npmrc` bật `legacy-peer-deps` vì chevrotain 3 khai báo peer range cũ.
- `longsos._id` là **Number**, không phải ObjectId (đã sửa schema theo đúng bundle `main.prod.js`).
- Render core không gọi Document method nào (kiểm bằng `node scripts/dev/check-methods.mjs`); nó chỉ
  thấy plain data do loader trả về. `engine.render()` (đọc DB) vẫn giữ để đối chiếu với bản gốc.
- Snapshot phải materialize **virtual** (`toObject({virtuals:true})`): thiếu `properName.fullname` thì
  bản replay in "Chủ hộ Vô Danh" — parity test bắt được đúng lỗi này.
- `templates` chỉ chứa metadata; payload (~1,5 MB/mẫu) nằm ở `vls2.longsos`, engine đọc theo `_id`.
- Snapshot ~1.2 MB/case (template rất lớn); chưa nén/tách payload — nằm trong kế hoạch P2.
- Thư viện mẫu/bộ sớ/liêm luật là dữ liệu tham chiếu dùng chung: `libraryScope(tenantId)` cho tenant
  khác đọc thêm tenant `legacy`, còn hộ/tín chủ/job in thì **luôn** lọc đúng `tenantId`.
- Mặt quốc ngữ khi in đi qua `capitalismWord` (viết hoa chữ đầu, hạ phần còn lại) — `ZZPROBE` in ra
  `Zzprobe`. Mặt Nôm giữ nguyên. Đừng viết test so khớp hoa/thường trên mặt qn.
- Service worker chỉ cache app shell; `/v1/*` không bao giờ vào cache (ranh giới tenant trên thiết bị
  dùng chung). Xem `docs/P3-PWA.md`.
