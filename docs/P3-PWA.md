# P3 — PWA (Android)

Mục tiêu: cài web app lên Android như một app, mở toàn màn hình, mất mạng vẫn mở được khung ứng
dụng và báo rõ. Không làm APK native, không làm offline mutation queue.

## Tệp

| Tệp | Vai trò |
|---|---|
| `packages/web/manifest.webmanifest` | tên, icon, `display: standalone`, màu, `start_url: "/"` |
| `packages/web/sw.js` | service worker cache **app shell**, không cache `/v1/*` |
| `packages/web/icons/icon-192.png`, `icon-512.png` | icon sinh bằng `scripts/dev/make-icons.mjs` |
| `packages/api/src/server.mjs` | phục vụ `/` (index), `/sw.js`, `/w/*` (asset), `manifest` |

`start_url` và phạm vi đều là `/` nên SW kiểm soát toàn bộ app; `/sw.js` được trả với
`cache-control: no-cache` để bản mới được nhận ngay, còn `.html` cũng `no-cache`.

## Chiến lược cache

- **App shell** (`/`, CSS/JS của UI, icon, manifest): cache-first, cập nhật ngầm (stale-while-revalidate).
  Mở app khi mất mạng vẫn có khung + form đăng nhập; dữ liệu thì không.
- **`/v1/*` và `/health`**: **không bao giờ** chạm cache (cả đọc lẫn ghi). Đây là ranh giới tenant:
  response chứa hộ/tín chủ của một mã thầy, cache chung trên cùng máy sẽ rò dữ liệu giữa các thầy.
- **Điều hướng (`mode: navigate`)**: network-first, khi lỗi thì trả bản `/` đã cache → app khởi động
  được rồi tự hiện thanh "Mất kết nối" (`#offline-bar`) và các màn hình báo lỗi tải dữ liệu.
- **Cache có version**: tên cache `vls-shell-v1`. Khi đổi version, `activate` xoá mọi cache khác.
  Tăng version mỗi lần đổi danh sách `SHELL` hoặc CSS/JS cốt lõi.

## Phân loại chức năng theo mạng

| Chức năng | Offline |
|---|---|
| Mở app, thấy khung + form đăng nhập | Có (app shell đã cache) |
| Đăng nhập | Không — cần server |
| Xem hộ/tín chủ đã tải trước đó | Không — không cache dữ liệu nghiệp vụ |
| Sửa dữ liệu, lưu | Không — báo lỗi mạng rõ ràng, không hàng đợi |
| Preview/PDF/lệnh in | Không — cần server (và agent Windows) |
| Theo dõi job in | Không — poll dừng, hiện "Mất kết nối" |

Không có hàng đợi thao tác offline: dữ liệu sớ là dữ liệu nghiệp vụ, ghi lệch rồi đồng bộ ngầm dễ
sinh bản ghi ma. Nếu sau này cần, phải làm cùng optimistic concurrency đã có (`rev` + 409).

## Cài trên Android

1. Deploy sau HTTPS (PWA đòi secure context; `localhost` là ngoại lệ duy nhất).
2. Mở bằng Chrome Android → menu ⋮ → **Thêm vào màn hình chính** (hoặc banner cài trong tab
   **Tài khoản** — nút này dùng `beforeinstallprompt`, chỉ hiện khi Chrome cho phép cài).
3. Mở từ icon: chạy `standalone`, thanh địa chỉ biến mất.

## Đã kiểm bằng gì

`tests/web/journeys.test.mjs` → Journey 7 (chạy thật, Chrome qua Playwright):

- `GET /w/manifest.webmanifest` trả 200, JSON có `name`, `short_name`, `display: standalone`,
  `start_url`, `theme_color`, `icons` với 192 và 512.
- `GET /w/icons/icon-192.png` và `icon-512.png` trả 200, `content-type: image/png`.
- `GET /sw.js` trả 200 và chứa `vls-shell-v`.
- Sau khi nạp app: `navigator.serviceWorker.getRegistrations()` có ≥ 1 registration.
- Chặn mạng (`context.setOffline(true)`) rồi tải lại: trang vẫn có `#shell` hoặc `#view-login`
  (app shell từ cache) và `#offline-bar` hiện ra.

## Chưa kiểm (và không tuyên bố)

- **Chưa cài trên điện thoại Android thật.** Mọi kiểm tra ở trên là Chrome desktop với
  `isMobile: true, hasTouch: true, viewport 390×844` — mô phỏng viewport, **không tương đương** thiết bị
  thật. Cần một lượt cài trên máy Android + HTTPS thật trước khi nói "PWA đã nghiệm thu trên Android".
- Bàn phím ảo che form: chưa đo trên thiết bị thật (đã dùng `scroll-margin`, input 16px, dialog dạng
  bottom-sheet < 720px để giảm rủi ro).
- Tải PDF trên Chrome Android: dùng blob + `<a download>`; Chrome Android có thể mở trình xem PDF thay
  vì tải — chưa xác minh trên máy thật.
- Chuyển foreground/background, xoay màn hình, mất mạng giữa lúc in: chưa có test tự động.
- Cập nhật app (SW mới): có cơ chế version + `skipWaiting`, nhưng chưa diễn tập "user đang mở app khi
  deploy bản mới".

## Triển khai

```bash
# phục vụ trực tiếp (dev)
node packages/api/src/server.mjs          # http://127.0.0.1:3000

# production: đặt sau reverse proxy có HTTPS, ví dụ nginx
#   proxy_pass http://127.0.0.1:3000;
# Bật gzip/brotli ở proxy (app không tự nén).
```

Biến môi trường liên quan: `VLS_PORT`, `VLS_HOST`, `VLS_URI` (Mongo), `VLS_JWT_SECRET`,
`VLS_AGENT_TOKEN`, `VLS_FONTS_DIR`. Không đặt token/secret vào frontend — UI chỉ giữ JWT của người dùng
trong `localStorage` và xoá khi đăng xuất.
