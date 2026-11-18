# VLS247 — bản viết lại

Viết lại "Việt Lạc Sớ 24.7" theo hướng **web-first** (API + Web UI + Android/PWA + print agent Windows),
giữ nguyên phần khó: engine render sớ Hán–Nôm đã port từ bản Electron cũ.

Repo này **không chứa** template, từ điển, font hay dữ liệu khách hàng (bản quyền + dung lượng).
Muốn chạy golden test phải trỏ tới bản cài cũ trên máy.

## Trạng thái

**P0 — engine + golden test.** Engine cũ chạy được headless (không cần Electron) và render ra
đúng byte-for-byte so với bản gốc trên 5 template mẫu (tradition + modern).

Chưa làm: PDF/print (P2), API (P1), UI (P3), mobile (P4), schema mới (P1).

## Cấu trúc

```
packages/engine/
  vendor/server/     # 160 file port từ src\server của bản cũ (nguồn sự thật để so)
  src/index.js       # adapter: init / render / describe / disconnect
  build.mjs          # esbuild -> dist/engine.cjs
tests/golden/
  expected.json      # baseline sinh từ CHÍNH app gốc
  render.mjs         # so sha256(worships) + lsname + kind + htmlLength
scripts/golden-ref.mjs  # sinh lại baseline từ bản cài cũ
docs/                   # (ở repo cũ) RE + kiến trúc
```

## Chạy golden test

Cần: MongoDB đang chạy với DB mẫu (`vlsdb.gz` restore sẵn), và thư mục `fonts` của bản cài cũ.

```powershell
npm install
$env:VLS_FONTS_DIR = 'D:\VietLac\VLSo247\fonts'      # nom\ + qn\
$env:VLS_MONGO_URI = 'mongodb://127.0.0.1:7102/vls'
npm run test:golden
```

Kết quả đúng:

```
PASS  template=1 lang=songngu 1180ms
...
GOLDEN OK — 5/5 templates khớp bản gốc
```

Sinh lại baseline (khi cố ý đổi engine, phải review diff):

```powershell
$env:LEGACY_APP = 'D:\VietLac\VLSo247'; npm run golden:ref
```

## Ghi chú kỹ thuật

- `mongoose` phải là 5.x, `elasticsearch` 15.5, `chevrotain` 3.0.1 — engine dùng API cũ, nâng version là vỡ.
- `.npmrc` bật `legacy-peer-deps` vì chevrotain 3 khai báo peer range cũ.
- `longsos._id` là **Number**, không phải ObjectId (đã sửa schema theo đúng bundle `main.prod.js`).
- ponytail ceiling: engine vẫn đọc DB qua model mongoose của bản cũ; tách repo-injection ở P1,
  golden test là lưới an toàn cho lần refactor đó.
