# ARCHITECTURE PROPOSAL — Việt Lạc Sớ (bản viết lại)

Trạng thái: **chờ duyệt**. Chưa code. Mọi số liệu tham chiếu `docs/re-*.md`, `docs/db-samples.md`, `docs/RE-SUMMARY.md`.

## 0. Ràng buộc đã chốt với chủ dự án (m00553)
1. Đích: **Web (trình duyệt) + Android PWA/app**, in qua **print agent trên PC Windows** trong LAN.
2. Máy in: khổ lớn **A3s/A2 cuộn**, nối LAN với PC.
3. Người dùng: **nhiều thầy độc lập**, mỗi người một kho dữ liệu riêng → **multi-tenant + đăng nhập**.
4. **Online-first, cloud là chính** (không cần chạy offline).
5. Mẫu sớ: **phải đọc/ghi được định dạng cũ**, import 1 lần rồi chuyển sang format mới.
6. Mobile: **phải sửa được chữ trong sớ trên điện thoại**.

## 1. Quyết định stack (kèm lý do, kèm phương án bị loại)

| Lớp | Chọn | Vì sao | Loại bỏ |
|---|---|---|---|
| Engine render (template + font metrics + Hán–Nôm) | **Giữ nguyên mã JS đã khôi phục**, port sang package nội bộ `@vls/engine` | 3.460 dòng `renderls.js` + 116 KB `template.js` là tri thức nghiệp vụ thật; viết lại = rủi ro sai layout + mất 763 mẫu | Viết lại engine từ đầu; render bằng CSS/flex |
| API | **Node 20 + TypeScript (Fastify)** | Cùng runtime với engine (không cần service thứ hai); TS cho boundary mới, engine giữ JS | Express 4 (giữ) — không có lợi ích; NestJS — quá nặng |
| DB | **MongoDB 7 single-node** (Atlas free/M2 hoặc VPS) | Dữ liệu lồng nhau + template lớn; migration từ Mongo cũ gần như 1:1 | Postgres — phải bẻ lại toàn bộ cây dữ liệu; SQLite — không hợp cloud multi-tenant |
| Template payload | **Object storage (S3/R2) + metadata trong Mongo** | 1,54 MB/doc × 763 = ~1,2 GB; để trong Mongo làm chậm list/filter | Giữ Mixed trong Mongo (như cũ) |
| PDF | **Playwright/Chromium pool** (1 browser, nhiều page, font cache) | Giữ đúng fidelity mm; bỏ chi phí spawn/parse font mỗi lần | puppeteer per-request (như cũ); wkhtmltopdf (sai font metrics); PDF lib tự vẽ (mất template) |
| Job queue | **BullMQ + Redis** | In là job dài, cần retry/huỷ/theo dõi; thay queue trong RAM | Poll DB; không queue (như cũ) |
| Web UI | **React 18 + Vite + TS + TanStack Query + Tailwind + Radix** | Cần viết lại 100% UI (MUI v1-beta + jQuery + dx-grid không dùng lại được); bundle nhỏ | Giữ MUI v1-beta (chết, không build được với React 18) |
| Editor layout (kéo/thả khung sớ) | **Giữ editor jQuery hiện có trong iframe riêng**, bridge `postMessage` (giai đoạn 1) → thay dần | Không ai viết lại WYSIWYG toạ độ tuyệt đối trong 1 phase; giữ parity in ấn | Viết lại editor ngay (đắt nhất dự án); Konva/Fabric (mất font metrics/engine) |
| Sửa nội dung sớ trên mobile | **Form-driven**: sửa trường dữ liệu (tên, địa chỉ, ngày, thành viên) + preview render lại từ server | Đúng nghĩa "sửa chữ trong sớ" mà không cần kéo khung trên cảm ứng | WYSIWYG mobile (kéo khung tuyệt đối trên 360 dp = không dùng được) |
| Android | **PWA (installable) trước**, vỏ Capacitor sau nếu cần share/file | Cloud-first, in qua agent → không cần native API; 1 codebase | Flutter/RN/KMP — nhân đôi UI, không tái dùng được editor HTML/preview |
| Print agent | **Windows service (Node + `printer.dll` qua edge-js hoặc winspool thô)**, kết nối cloud bằng device token + WebSocket | DLL đã có trong bản cài, giữ nguyên đường in; agent nằm trong LAN nên cloud không cần VPN | In từ Android trực tiếp (không có driver khổ lớn); IPP/AirPrint (máy in không hỗ trợ) |

## 2. Kiến trúc

```
[Web SPA] [Android PWA]            [Print agent Windows]  (LAN, PC nối máy in)
      |            |                        |  ^
      |  HTTPS     |                        |  | WS job + PDF tải về
      v            v                        v  |
   +---------------------------+     +---------------------+
   |  API (Fastify, TS)        |<--->|  Agent API          |
   |  auth JWT, tenant scope   |     |  device token       |
   +---------------------------+     +---------------------+
      |         |            |
      |         |            +--> Redis (BullMQ): render, pdf, print, export
      |         +--> S3/R2: template payload, PDF, backup, font pack
      +--> MongoDB 7: tenants, users, households, persons, addresses,
                     ceremonies, templates(meta), liemluat, settings
   Render worker (Node): @vls/engine (port nguyên) + Chromium pool -> PDF
```

Nguyên tắc:
- **Mọi thứ chạy trên cloud trừ lệnh in.** Agent chỉ: nhận job → tải PDF → in → báo trạng thái.
- **Tenant = user.** Mỗi document có `ownerId`; mọi query bắt buộc đi qua scope helper (không có "query trần").
- **Engine là pure function**: `render(templatePayload, data, printingConfig) -> {html, warnings}`; không đọc DB, không đọc `process.env`, không ghi file (khác bản cũ: engine ghi lại `longsos.template`).

## 3. Data model mới (migration map từ DB cũ)

| Cũ | Mới | Ghi chú |
|---|---|---|
| `khachhangs` + ref arrays | `households` (tenant, name, phone, notes, groupIds[], addressText) | bỏ mảng ref; quan hệ 1 chiều |
| `tinchus` (21k) | `persons` {householdId, role: member/offered/deceased, names:{qn,nom}, dob, gender, xungHoId, phapDanh, ...} | **gộp TinChu + ChinhTien + GiaTien** thành 1 collection, `role` phân biệt; hết trùng lặp 15 trường |
| `diachicungs` | `addresses` {householdId, lines:[{unit, value, flip}], kind: worship/burial} | giữ nguyên dạng dòng, thêm `unitId` chuẩn hoá |
| `thongtincungs` | `ceremonies` {householdId, lunarDate{d,m,y}, hour, placeId, weekId, ngachSo[]} | validate kiểu dữ liệu, giữ chuỗi âm lịch |
| `BaseDict` (41 discriminator, 42k) | `dictionaries` (type, qn, nom, meta) + seed JSON | read-mostly; cache trong RAM (đúng như cũ nhưng có version) |
| `longsos` (Mixed 1,54 MB) | `templates` meta {tenantId?, name, lang, kind, paperSizes[], placeholders[]} + `payload` ở S3 (raw JSON cũ **giữ nguyên byte**) | không còn rewrite template khi render |
| `liemluatsos` (key = nhãn tiếng Việt) | `templateRules` {templateId, config: stable keys, labelMap snapshot} | có bảng dịch nhãn → key; nhãn cũ lưu lại để hiển thị/migrate |
| `bosos` ↔ `longsos.cacBoSo` (2 chiều) | `templateSets` {tenantId, name, templateIds[]} | 1 chiều |
| `settingssos` (singleton) | `settings` {tenantId, printConfig, fonts, flags} | 1 doc/tenant |
| `autoincrements`, `recentusages`, `checkrestores`, `duplicateds` | bỏ (không có model, build cũ) | chỉ migrate `recentusages` → `recentViews` nếu cần UX |

Migration: CLI `import-legacy` đọc **mongodump archive** (`vlsdb.gz`) hoặc kết nối mongod local của khách → chuyển đổi → ghi lại báo cáo (đếm bản ghi, field không map được, template lỗi). Chạy lại được nhiều lần (idempotent theo `legacyId`).

## 4. Pipeline render + in (thay 3 lỗi nặng nhất của bản cũ)
1. **Cache đúng**: key = `hash(templatePayloadVersion + dataSnapshotHash + printConfigHash)`; lưu HTML + PDF; invalidate theo `version` của household/template (không TTL mù).
2. **Font cache toàn cục** (một lần/process, không `freeMemory()` sau mỗi lần in); font pack tải từ S3, có checksum.
3. **Chromium pool**: 1 browser, N page, PDF song song có giới hạn; timeout + retry 1 lần; lỗi PDF **không được nuốt** (bản cũ trả `null`).
4. **Job**: `POST /print-jobs` → BullMQ → worker render → PDF → đẩy lên S3 → báo agent qua WS → agent in → `PATCH /print-jobs/:id {status}`. Tiến độ lấy từ job, không từ biến RAM.

## 5. Print agent (hợp đồng tối thiểu)
- Đăng ký: `POST /agent/register {code}` → `deviceToken`; lưu trong `%PROGRAMDATA%\VLS247\agent.json`.
- Kết nối WS `wss://.../agent?token=`; heartbeat 10 s; job đến dạng `{jobId, pdfUrl, paper, copies}`.
- In: `printer.dll` (giữ) hoặc `winspool` RawPrinterHelper (nếu DLL không ổn định); báo `queued|printing|done|failed{code}`.
- Bảo mật: token riêng từng agent, chỉ tải PDF của tenant mình, không mở port vào trong LAN.
- Đa máy in: `GET /agent/printers` → chọn máy in trong UI.

## 6. Editor & mobile (cách thoả "sửa chữ trong sớ trên điện thoại" mà không làm lại WYSIWYG)
- **Nội dung** (dữ liệu → chữ trong sớ): form theo nhóm — "Lòng sớ", "Địa chỉ", "Tín chủ", "Gia tiên" (đúng các nhóm của `liemluatsos.config`), sửa là preview render lại (debounce 300 ms, cache theo hash). Chạy tốt trên 360 dp.
- **Bố cục** (vị trí khung, font, khoảng cách): desktop web, dùng editor jQuery hiện tại nhúng iframe (giai đoạn 1–2), sau đó thay bằng editor canvas riêng nếu cần.
- Soạn thảo tự do trên điện thoại: **không** nằm trong v1 — nêu rõ để bạn quyết.

## 7. Multi-tenant, auth, hạ tầng
- Auth: email + mật khẩu (argon2) + JWT 15 phút/refresh 30 ngày; reset qua email; **không** OAuth ở v1.
- Tenant isolation: `ownerId` trên mọi bảng + middleware `withTenant()`; test tự động: query nào không có `ownerId` → fail CI.
- Hạ tầng tối thiểu: 1 VPS 2 vCPU/4 GB (API + worker + Redis) + MongoDB Atlas M0/M2 + R2 bucket; Docker Compose; backup hằng ngày (`mongodump` + version S3).
- Chi phí ước tính: 15–25 USD/tháng cho ~50 tenant nhẹ; nêu rõ để bạn duyệt.

## 8. Ngân sách hiệu năng (đo được, có test)
| Chỉ số | Mục tiêu | Cách đo |
|---|---|---|
| TTFB API (list 50 hộ) | < 150 ms p95 | k6, 50 VU |
| Preview 1 sớ (cache miss) | < 1,2 s p95 | test render 10 mẫu × 5 hộ |
| Preview (cache hit) | < 120 ms | như trên |
| PDF 1 trang A3s | < 900 ms p95 | benchmark worker |
| Lệnh in → máy in nhận | < 3 s | log agent |
| Bundle web (gzip) | < 900 KB | build output |
| RAM worker (render 1 sớ) | < 350 MB | process.memoryUsage |

## 9. Kế hoạch kiểm chứng (quan trọng nhất để không "clone hỏng")
- **Golden output test**: dùng `server.bundle.js` (đã build được) chạy engine cũ với bộ dữ liệu cố định → lưu HTML+PDF chuẩn; engine mới phải ra **cùng HTML** (so hash sau khi chuẩn hoá thứ tự attribute) cho ít nhất 20 mẫu × 5 hộ, gồm cả song ngữ, mẫu "modern", mẫu có ảnh.
- **Round-trip template**: import 763 mẫu → export lại → so byte payload gốc (phải giống 100%).
- **Migration test**: import `vlsdb.gz` → đếm bản ghi khớp (266 hộ, 21.160 người, 744 mẫu, 762 liêm luật).
- **Tenant isolation test**: 2 tenant, mọi endpoint trả 404/403 chéo.
- **Print e2e**: agent thật + máy in thật (cần bạn cho phép chạy 1 bản in thử) — nếu không có, dừng ở PDF + log giả lập và ghi rõ là chưa xác minh.

## 10. Rủi ro (xếp theo mức thiệt hại)
1. **Bản quyền tài sản**: 763 mẫu sớ, bộ từ điển Hán–Nôm, 27 font (207 MB) là tài sản của nhà cung cấp `vietlacso.com`. Dùng lại cho sản phẩm mới có thể vi phạm. Cần bạn xác nhận quyền sử dụng (mua bản quyền/được tác giả cho phép/chỉ dùng cho chính khách hàng đã mua).
2. **`printer.dll` không nằm trong source**, chỉ có binary trong bản cài → nếu DLL không chạy trên máy mới, phải thay bằng winspool (rủi ro: sai khổ, sai canh lề).
3. **Fidelity PDF**: engine cũ dựa font metrics + toạ độ; nếu đổi Chromium/font pack, output lệch mm → golden test là chốt chặn.
4. **Chất lượng từ điển Hán–Nôm** (42k mục, `origin: seal|customize`) không rõ mục nào đã kiểm duyệt → lỗi chữ là lỗi niềm tin, không phải bug UI.
5. **Online-first + in LAN**: cloud chậm/mất mạng = không in được. Giảm thiểu: agent giữ hàng đợi cục bộ, retry, và cho phép tải PDF về in tay.

## 11. Roadmap (mỗi phase có cổng thoát)
| Phase | Nội dung | Cổng thoát (bằng chứng) | Ước lượng |
|---|---|---|---|
| P0 | Repo, CI, schema mới, `@vls/engine` port, golden test harness | golden test 20 mẫu pass; round-trip 763 mẫu | 1,5–2 tuần |
| P1 Core | Auth/tenant, hộ gia đình + người + địa chỉ + cúng, import legacy, list/search có index | migration khớp số; e2e tạo hộ → in PDF | 3–4 tuần |
| P2 In ấn | render worker, cache, Chromium pool, job queue, print agent, PDF | 50 hộ × 3 mẫu in thành công liên tiếp; p95 đạt mục tiêu | 2–3 tuần |
| P3 Web UI | shell mới, 5 màn chính, editor iframe, trạng thái loading/empty/error | usability checklist + không còn màn trắng | 3–4 tuần |
| P4 Mobile | PWA, form sửa nội dung, preview, gửi lệnh in | thao tác trên 360 dp, in từ điện thoại | 2–3 tuần |
| P5 Mở rộng | in danh sách, export, backup/restore, soạn mẫu mới | parity checklist F1–F18 | 2–3 tuần |

Ước lượng tổng: **14–19 tuần người** (1 dev + agent hỗ trợ), chưa gồm thời gian chờ bạn duyệt/quyết định bản quyền.

## 12. Ngoài phạm vi v1 (nói rõ để khỏi trôi)
Offline mode, đồng bộ thiết bị, mobile WYSIWYG, đa ngôn ngữ ngoài Việt, mobile app store native, in trực tiếp từ điện thoại, SSO, phân quyền nhiều cấp.

## 13. Cần bạn quyết để bắt đầu P0
1. **Duyệt kiến trúc này** (hoặc chỉ định chỗ sửa).
2. **Quyền dùng tài sản** (mẫu sớ/từ điển/font) — nếu chưa rõ, tôi vẫn làm P0 (engine + golden test trên dữ liệu bạn đang có) nhưng không phát hành.
3. **Hạ tầng**: dùng VPS hiện có `160.30.157.71` hay tạo mới? Domain? (chỉ cần khi tới P1)
