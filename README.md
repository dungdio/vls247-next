# VLS247 — bản viết lại

Viết lại "Việt Lạc Sớ 24.7" theo hướng **web-first** (API + Web UI + Android/PWA + print agent Windows),
giữ nguyên phần khó: engine render sớ Hán–Nôm đã port từ bản Electron cũ.

Repo này **không chứa** template, từ điển, font hay dữ liệu khách hàng (bản quyền + dung lượng).
Muốn chạy golden test phải trỏ tới bản cài cũ trên máy.

## Trạng thái

**P0 — engine + golden test.** Engine cũ chạy headless (không cần Electron) và render đúng
byte-for-byte so với bản gốc trên 5 template mẫu (tradition + modern).

**P1 — engine DI + Fastify API + auth + migration.** Engine nhận dữ liệu qua `access` injection
(không biết URI/Mongoose), API có JWT auth + tenant scoping (mỗi tài khoản 1 tenant riêng, hoặc
`VLS_SINGLE_TENANT=true` để dùng chung dữ liệu migrate), `vls` migrate sang `vls2` idempotent
(có `--dry-run`, reset không xoá `users`), và render trên `vls2` vẫn khớp 7/7 baseline.
Chi tiết + bằng chứng: [`docs/P1.md`](docs/P1.md).

Chưa làm: PDF/print (P2), UI (P3), mobile (P4), read-model thuần thay Document legacy (P2).

## Cấu trúc

```
packages/engine/
  vendor/server/     # 160 file port từ src\server của bản cũ (nguồn sự thật để so)
  vendor/server/data/access.js  # seam dữ liệu: ACCESS_KEYS + setAccess()
  src/index.js       # adapter: init({access}) / render / describe / html
  src/access/models.js          # createModelsAccess({uri}) — impl mặc định
  build.mjs          # esbuild -> dist/engine.cjs
packages/api/src/    # Fastify: app / db / password / dto / server
tests/golden/        # expected.json (baseline từ app gốc) + render.mjs
tests/api/           # contract test (node:test + fastify.inject) + e2e render
scripts/migrate.mjs  # vls (read-only) -> vls2: render store + domain + integrity
scripts/golden-ref.mjs # sinh lại baseline từ bản cài cũ
docs/P1.md           # API contract, migration, rollback, bằng chứng kiểm chứng
```

## Chạy

```powershell
npm ci
npm run build:engine

$env:VLS_FONTS_DIR = 'D:\VietLac\VLSo247\fonts'      # nom\ + qn\
$env:VLS_MONGO_URI = 'mongodb://127.0.0.1:7102/vls'
npm run test:golden

node scripts/migrate.mjs --dry-run                    # xem kế hoạch, không ghi gì
node scripts/migrate.mjs --drop                       # vls -> vls2 (source không bị ghi; giữ users + dữ liệu API)
$env:VLS_MONGO_URI = 'mongodb://127.0.0.1:7102/vls2'
npm run test:golden                                   # 7/7 sau migrate
npm run test:api                                      # 21/21 (cần VLS_FONTS_DIR cho 3 e2e)

$env:VLS_JWT_SECRET = '<secret>'; npm run api         # http://127.0.0.1:3100
```

Kết quả golden đúng:

```
PASS  template=1 lang=songngu 433ms
...
GOLDEN OK — 7/7 templates khớp bản gốc
```

## Ghi chú kỹ thuật

- `mongoose` phải là 5.x, `elasticsearch` 15.5, `chevrotain` 3.0.1 — engine dùng API cũ, nâng version là vỡ.
- `.npmrc` bật `legacy-peer-deps` vì chevrotain 3 khai báo peer range cũ.
- `longsos._id` là **Number**, không phải ObjectId (đã sửa schema theo đúng bundle `main.prod.js`).
- `renderls.js` chỉ đổi 13 dòng import thành wrapper `access.*`; phần còn lại của vendor giữ nguyên.
- ponytail ceiling: `createModelsAccess` vẫn trả Document legacy (render cần method `translate*()`);
  thay bằng read-model thuần là P2, golden test là lưới an toàn.
- `templates` chỉ chứa metadata; payload (~1,5 MB/mẫu) nằm ở `vls2.longsos`, engine đọc theo `_id`.
