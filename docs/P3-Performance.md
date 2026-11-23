# P3 — Performance: số đo thật

Đo bằng `scripts/dev/measure-web.mjs` (Playwright + Chrome thật, `channel: 'chrome'`), chạy
`node scripts/dev/measure-web.mjs` khi API + Mongo local đang chạy. Kết quả ghi ra `p3-perf.json`.

Không có số nào trong tài liệu này là ước lượng: mọi con số lấy từ một lần chạy thật trên máy dev
(Windows, Chrome 158, viewport 390×844 `isMobile`, mạng localhost).

## Baseline (bản gốc Electron + React, từ `docs/re/re-runtime.md`)

| Hạng mục | Bản gốc | Ghi chú |
|---|---|---|
| Cold start | mongod nhúng 8,2 s + Electron boot | mỗi lần mở app |
| Bundle renderer | ~1,7 MB `renderer.prod.js` (chưa nén) | tải một lần, không cache theo route |
| Preview | render đồng bộ trong tiến trình main, chặn UI | `TabPreview` re-render mỗi lần lật trang |
| Mobile | không viewport meta, 0 `@media`, `dx-grid` kéo/thả | không dùng được trên điện thoại |

Bản gốc **không có số đo tải trang** (app desktop không có khái niệm đó), nên so sánh chỉ ở phần
preview và khối lượng tải.

## Kết quả P3 (đo 2026-11-23, `p3-perf.json`)

| Chỉ số | Giá trị |
|---|---|
| Shell: DOMContentLoaded / `load` | 68 ms / 68 ms |
| Shell: đủ dữ liệu màn đầu (networkidle) | 616 ms |
| Số request cho app shell | 15 |
| Byte app shell (chưa nén) | 131 645 B (~129 KB) |
| DOM node của shell | 104 |
| JS heap sau khi vào app | 14 MB |
| Preview lần đầu (snapshot + render + HTML) | 714 ms |
| Preview lần hai (chuyển tab, dùng lại HTML đã có) | 233 ms |

Phân bố byte lớn nhất: `views/households.js` 33 051 B, `views/editor.js` 21 816 B, `app.css` 17 725 B,
`js/api.js` 9 596 B, `views/templates.js` 7 566 B, `js/main.js` 6 875 B.

## Thay đổi so với baseline

1. **Preview tách khỏi UI**: render chạy ở server trên snapshot plain-data; client chỉ nhận HTML
   (~575 KB cho mẫu Hà Bá Thủy Quan) và nhúng vào iframe `sandbox`. Không còn render đồng bộ trong
   tiến trình UI như bản gốc.
2. **Preview có cache trong trang**: `state.previewHtml` giữ HTML đã render; chuyển tab qua lại không
   gọi lại API (233 ms so với 714 ms lần đầu).
3. **Abort request cũ**: đổi mẫu/hộ liên tiếp thì `AbortController` huỷ request trước, tránh HTML cũ
   về sau ghi đè HTML mới.
4. **Search debounce 300 ms** cho danh sách hộ và lòng sớ: gõ 5 ký tự = 1 request thay vì 5.
5. **Poll việc in 5 s** chỉ khi còn job `queued|claimed`, tự dừng khi xong; lỗi mạng vẫn hẹn lại.
6. **Không framework**: 0 dependency frontend; toàn bộ JS là ES module tĩnh, không bundler. Đổi lại
   không có code-splitting — chấp nhận vì tổng JS chỉ ~90 KB và đã nằm trong ngân sách tải 1 request
   mỗi file qua HTTP/1.1 local.

## Việc đã cân nhắc và **không** làm (có lý do)

- **Chuyển sang React/Vue**: không có lợi ích đo được ở quy mô này, tăng byte tải và rủi ro regression
  cho editor. Giữ vanilla (xem `docs/P3.md` phần UI architecture).
- **Virtualize danh sách**: danh sách hộ/lòng sớ phân trang 50 dòng server-side; DOM tối đa ~50 item,
  không phải điểm nghẽn (shell 104 node).
- **Nén HTTP**: chưa bật `@fastify/compress` (thêm dependency). Nếu triển khai qua reverse proxy
  (nginx/Caddy) thì bật gzip/brotli ở proxy, không cần đổi code.
- **Cache API response dài hạn**: chỉ cache trong RAM theo tenant (`vls.tenant:<tenantId>:*`), xoá khi
  đăng xuất. Không cache xuống localStorage vì dữ liệu hộ là dữ liệu cá nhân.

## Giới hạn của phép đo

- Mạng localhost, không có độ trễ WAN; số `networkidle` sẽ cao hơn khi deploy thật.
- Chrome desktop ở chế độ `isMobile` + viewport 390×844, **không phải** thiết bị Android thật.
- `performance.memory` chỉ có trong Chrome; heap 14 MB là sau khi vào app, chưa render preview lớn.
- Chưa đo FPS/animation: UI P3 gần như không có animation (chỉ shimmer skeleton, tôn trọng
  `prefers-reduced-motion`), nên không có gì để tuyên bố.
