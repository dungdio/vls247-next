# P3 — Audit UX & kế hoạch thiết kế lại (Web + Android PWA)

Ngày: 2026-11-23 · Baseline: `2190db9` (P2.3) · Nguồn RE: `docs/re/re-uiux.md`, `docs/P2.3-research.md`
Phạm vi: giao diện + luồng nghiệp vụ của bản gốc VLS247 24.7 → ứng dụng web/PWA mới.

## 1. Feature parity matrix

Cột "Legacy" = hành vi thực tế đọc được từ source đã trích (không phải suy đoán).
Cột "API" = endpoint đã có và đã kiểm bằng test ở P1–P2.3.
Cột "P3" = việc phase này làm.

| # | Tính năng | Legacy | API hiện có | Web UI trước P3 | P3 action |
|---|---|---|---|---|---|
| 1 | Đăng nhập | Chỉ license máy, không có user | `POST /v1/auth/login` | form login cũ | **Improve** — shell auth, hết hạn phiên, đăng xuất |
| 2 | Đăng ký thầy mới | Không có (cài máy) | `POST /v1/auth/register` | form | **Improve** |
| 3 | Danh sách hộ | `Home` dx-grid, phân trang server, popover 380×500 | `GET /v1/households?limit&offset&q` | select box | **Build** — trang danh sách + tìm kiếm + phân trang |
| 4 | Tạo hộ | Tạo khách hàng rỗng rồi mở 6 tab | `POST /v1/households` | không | **Build** |
| 5 | Sửa hộ (tên/địa chỉ) | `ThongTinSo` tab đầu | `PATCH /v1/households/:id` | form | **Build** — form ngắn, lưu tại chỗ |
| 6 | Xoá hộ (soft) | Xoá khách hàng | `DELETE /v1/households/:id` | không | **Build** — confirm có tên hộ |
| 7 | Tín chủ | Tab `tc`, validate tên ≥2 từ, bằng modal | `GET/POST /v1/households/:id/persons`, `PATCH/DELETE /v1/persons/:id` | form dài | **Improve** — danh sách + sửa inline, lỗi theo trường |
| 8 | Địa chỉ | Tab `dc` | `.../addresses`, `PATCH/DELETE /v1/addresses/:id` | form | **Improve** |
| 9 | Cung / ngày cúng | Tab `cung`, tách `ngayCungAL` | `GET/PUT .../ceremony` | form | **Improve** |
| 10 | Từ điển 13 loại | `TaiNguyen > Từ điển` | `GET /v1/dict/:kind` | datalist | **Keep** |
| 11 | Chọn lòng sớ | 3 bảng cạnh nhau (lòng sớ / bộ sớ / đã chọn) | `GET /v1/templates`, `GET /v1/template-sets` | 1 select | **Build** — 1 cột + filter + chọn bộ sớ làm lối tắt |
| 12 | Liêm luật của mẫu | `Cài đặt lòng sớ` (chỉ đọc trong scope này) | `GET /v1/templates/:id/rules` | không | **Build** — xem nhanh, read-only |
| 13 | Payload template | Trong bundle 763 mẫu | `GET /v1/templates/:id/payload` | không | **Build** — nạp khi cần, cache theo id |
| 14 | Preview sớ | Render server rồi nhét HTML | `POST /v1/render/preview` | iframe | **Improve** — zoom, không render lại khi đổi tab |
| 15 | Sửa ô chữ | `cellsConfigRuntime` (double-click, ruler, context menu) | `.../templates/:id/cells` + `PUT .../overrides/:id` | list ô | **Improve** — chọn ô từ preview, sửa qn+nom, đánh dấu override |
| 16 | Sửa dữ liệu nguồn | `saveTinChu` lưu cả hộ | `PATCH /v1/persons/:id` | có | **Improve** — cảnh báo phạm vi "dùng chung" |
| 17 | Sửa nội dung template dùng chung | `updateSpecificTemplate` | **bị khoá** (`allowTemplateWrite=false`) | không | **Keep locked** — ghi rõ lý do trên UI |
| 18 | Xuất PDF | `printMultipleTemplates` (server) | `POST /v1/render/pdf` | có | **Improve** — chọn khổ, tải về |
| 19 | In qua agent | Modal `SelectPrinter` không thoát được | `POST /v1/print/jobs` + agent | có | **Improve** — chọn khổ, tạo job, copy job id |
| 20 | Hàng đợi in | Không có UI | `GET /v1/print/jobs`, `/:id`, `/:id/pdf` | không | **Build** — trạng thái trung thực (5 mức) |
| 21 | In hàng loạt từ danh sách | `Home.print()` → `/chon-in` không tồn tại | không có endpoint batch | không | **Deferred** — bản gốc hỏng; batch in cần API riêng |
| 22 | Xoá job / in lại | Không | không | không | **Deferred** — backend chưa có cancel/retry an toàn |
| 23 | Cài đặt in (khổ/margin/DPI) | `CauHinhInSo` | khổ chọn theo request | không | **Partial** — chỉ chọn khổ; margin/DPI cố định trong engine |
| 24 | Cập nhật dữ liệu từ server | `UpdateData` (nút) | migration offline | — | **Dropped** — ngoài phạm vi cloud |
| 25 | License | `renew-license` host cứng, timeout 2.7h | không | — | **Dropped** |
| 26 | Quảng cáo | `#advert-container` + `document.write` | không | — | **Dropped** |
| 27 | Nhóm hộ (`groupIds`) | Có trong schema | có trong DTO, chưa có endpoint quản lý | không | **Deferred** |
| 28 | Ngạch sớ / lòng sớ đã xoá | `TaiNguyen` tab | không | không | **Deferred** — dữ liệu chỉ đọc, không có nghiệp vụ mới |

### Trạng thái phân loại

- **Implemented & verified (P0–P2.3):** engine render, snapshot, PDF mm thật, print agent + tenant, write API persons/addresses/ceremony/overrides/cells, auth JWT, migration.
- **Implemented but not integrated (trước P3):** `GET /v1/templates/:id/rules|payload`, `GET /v1/template-sets`, `GET /v1/print/jobs`, `DELETE` hộ/person/address — có endpoint, chưa có UI.
- **Missing:** không có endpoint nào bắt buộc cho 4 journey chính (đã kiểm ở §3). Không phải bổ sung backend trong P3.
- **Deferred intentionally:** batch print, cancel/retry job, margin/DPI tuỳ chỉnh, nhóm hộ, ngạch sớ.
- **Unsupported/unverified:** hành vi in thật ra giấy (chỉ chứng minh tới mức OS/driver nhận lệnh); Android thiết bị thật (chỉ emulation).

## 2. UX weakness audit (bản gốc) và cách P3 trả lời

Mỗi mục: bằng chứng (file:line trong source đã trích) → ảnh hưởng → giải pháp → trade-off → cách kiểm.

1. **In hàng loạt là ngõ cụt.** `Home/index.js:317` push `/chon-in`; route không tồn tại (`App/index.js:63-71`); `NotFoundPage/index.js:9-19` redirect trong `setTimeout` nên vô hiệu. → Người dùng thấy "Trang không tồn tại" vĩnh viễn. → Không dựng lại nút này; mọi hành động in đi qua job có id. → Mất thao tác in nhiều hộ một lần (đã defer). → Kiểm: không có route chết, mọi CTA dẫn tới trang tồn tại (test điều hướng).
2. **Báo thành công trước khi thành công.** `PrintPage/index.js:158`, `SettingPrint/index.js:272` phát "Đã chuyển lệnh in" trước khi promise resolve. → Người dùng tin đã in khi lỗi. → Toast chỉ sau khi server trả job id; trạng thái job hiển thị riêng biệt. → Thêm 1 request chờ (đã có). → Kiểm: journey 4 đọc status từ server.
3. **Mất sửa chữ chưa lưu.** `PrintPage/index.js:286-296` nhánh cancel vẫn chạy task; không `beforeunload`, không autosave. → Mất công soạn. → Badge "chưa lưu" + chặn rời trang bằng `beforeunload` + confirm trong app + nút Lưu luôn hiện. → Chưa làm autosave (cần server draft). → Kiểm: journey 3 reload sau save; test đóng tab khi dirty có `beforeunload`.
4. **Không undo trong editor.** `editor.min.js` 0 token undo. → Kéo nhầm là mất. → Ở bản mới, ô chữ sửa qua form có nút "Khôi phục" (xoá override) — không cần undo stack. → Không có undo đa bước. → Kiểm: journey 3 xoá override trả lại bản cũ.
5. **Dialog hiện text cũ.** `AlertDialog.js:27-29` chỉ so `open`; `FullScreen.js:30-35` tương tự. → Xác nhận sai nội dung. → Dialog mới tạo DOM mỗi lần mở, text truyền vào lúc mở. → Không có. → Kiểm: unit nhỏ cho `confirmDialog` (text khác nhau giữa 2 lần).
6. **Xoá nhiều dòng chỉ ăn dòng đầu.** `TableControlledMode.js:117` `handleDelete(event.deleted[0])`. → Xoá thiếu, dữ liệu sai. → Không có multi-select; mỗi hàng 1 nút xoá, xác nhận theo tên. → Chậm hơn khi xoá hàng loạt. → Kiểm: xoá từng người, đếm lại.
7. **Filter nửa vời.** `TableControlledMode.js:167` `defaultFilters={[]}`, prop `filters` bị comment. → Lọc không khớp server. → Tìm kiếm đẩy lên server (`?q=`), UI chỉ giữ 1 ô tìm. → Không lọc đa điều kiện. → Kiểm: `q` trả đúng tập con.
8. **Cold start trắng trang.** `RouteRequireSuggestionData.js:19-37` chỉ `<Loading/>`, lỗi = spinner vô hạn. → Không biết app hỏng hay chậm. → Mọi fetch có timeout, lỗi → khối lỗi + nút Thử lại; skeleton khi tải. → Thêm code trạng thái. → Kiểm: tắt API rồi mở trang, thấy lỗi + retry.
9. **Không có empty state.** Chỉ 2 chuỗi rỗng trong cả app. → Danh sách trống trông như lỗi. → Empty state có hành động gợi ý. → Không. → Kiểm: tenant mới thấy empty state.
10. **Validate bằng modal.** `DialogValidateData.js:60-73` gộp 1 chuỗi; `validateName` chỉ đếm dấu cách. → Không biết sửa trường nào. → Lỗi hiển thị ngay dưới trường + `aria-invalid`. → Cần map lỗi server → trường. → Kiểm: gửi tên 1 từ, thấy lỗi tại trường.
11. **Hình học cứng.** `PrintPage/index.js:328` `top:105; left:550`, FAB `bottom:350px`, popover `380×500`, `custom.css` 0 `@media`. → Vỡ layout trên mọi màn khác 1366. → Layout bằng flex/grid + breakpoint 720/1080; popover thành dialog/sheet. → Không. → Kiểm: 390×844 và 1280×800, không `scrollWidth > clientWidth`.
12. **Hit target nhỏ.** `TableControlledMode.js:68` nút xoá `width:50, padding:0`; chọn dòng bằng checkbox cỡ ngón tay. → Bấm trượt trên điện thoại. → Mọi control ≥44×44 CSS px (kiểm bằng `getBoundingClientRect`). → Dày hơn về thị giác. → Kiểm: test đo hit target.
13. **Modal chọn máy in không thoát được.** `SelectPrinter.js:44-53` `disableBackdropClick disableEscapeKeyDown`. → Kẹt. → Không có modal chặn; job gửi agent theo tenant, ESC/back luôn thoát. → Không chọn máy in trực tiếp từ điện thoại (đúng thiết kế: agent Windows trong LAN). → Kiểm: journey 4 trên mobile.
14. **Editor là UI thứ hai.** Double-click/right-click/canvas ruler/Spectrum. → Không khám phá được. → Ô chữ sửa được chọn từ danh sách có nhãn + từ preview (chạm 1 lần), form rõ ràng. → Mất chỉnh kéo/thả tự do (chưa từng cần cho nghiệp vụ sớ). → Kiểm: journey 3 không cần hướng dẫn.
15. **Latency preview.** Mỗi lần lật trang POST lại + zoom in/out để ép layout (`TabPreview.js:141-183`). → Giật. → Render 1 lần cho mỗi (hộ, mẫu, ngôn ngữ); đổi tab không render lại; có `AbortController` cho request cũ. → Preview có thể cũ nếu sửa dữ liệu ở tab khác → có nút "Cập nhật preview" + tự cập nhật sau khi lưu. → Kiểm: đếm request preview khi chuyển tab (perf §6).
16. **Chuỗi "Thầy" hardcode.** `Home/index.js:321-328`. → Sai giọng với người dùng nữ. → Câu xác nhận trung tính. → Không i18n (giữ tiếng Việt). → Kiểm: grep "Thầy" trong UI = 0.
17. **Thuật ngữ không nhất quán.** "sớ"/"lòng sớ"/"bộ sớ" lẫn lộn; route `/print/longso` vs `/preview`. → Người dùng phải đoán. → Từ điển UI cố định: *hộ*, *tín chủ*, *lòng sớ (mẫu sớ)*, *bộ sớ*, *bản sớ*. → Không. → Kiểm: rà chuỗi trong `docs/P3.md` §design system.
18. **Host cứng + timeout 2.7h.** `Home/index.js:370-385`. → Treo im lặng. → Không còn license client-side. → Không. → Kiểm: không còn URL ngoài trong bundle web.
19. **Quảng cáo trong shell.** `app.electron.html` `document.write`. → Mất tin cậy, chậm. → Bỏ. → Không. → Kiểm: không có script ngoài origin.
20. **Dead code ship cho người dùng.** `SettingPrint` 471 dòng, `SettingFont`, 18 option bị comment. → Bảo trì nặng. → Chỉ ship màn hình có route + test. → Không. → Kiểm: mỗi route có test journey.

## 3. Kiến trúc thông tin mới (workflow-first)

Bản gốc tổ chức theo *màn hình* (Home / Thông tin sớ / In / Tài nguyên / Cài đặt) và dùng 4 tab toolbar + 6 tab con + dialog chồng nhau. P3 tổ chức theo **công việc** và chỉ giữ 4 đích đến:

```
Đăng nhập
└── Shell (sidebar desktop / bottom-nav mobile)
    ├── Hộ gia đình ............ danh sách + tìm + tạo; mở hộ
    │   └── Hộ (chi tiết) ...... tín chủ, địa chỉ, cung, sửa tên/địa chỉ, xoá
    │       └── Soạn sớ ........ chọn lòng sớ/bộ sớ → editor
    ├── Lòng sớ ................ duyệt mẫu, tìm, xem liêm luật; chọn hộ để soạn
    ├── Việc in ................ hàng đợi job + trạng thái + tải PDF
    └── Tài khoản .............. email, tenant, đăng xuất, cài PWA
```

Editor (`#/so/:householdId/:templateId`) là **màn hình làm việc**, không phải tab: 3 khối *Xem sớ* / *Dữ liệu* / *In*, và luôn có context bar "hộ · mẫu · khổ giấy · trạng thái lưu".

Luồng chính (đúng 4 journey bắt buộc):
1. **Quản lý hộ:** Hộ gia đình → hộ → thêm/sửa tín chủ → Lưu → tải lại còn nguyên.
2. **Soạn & xuất:** hộ → Soạn sớ → chọn mẫu → preview → PDF.
3. **Sửa chữ:** editor → chọn ô → sửa qn/nom → Lưu → tải lại → preview/PDF đúng.
4. **In:** editor → chọn khổ → Tạo lệnh in → Việc in → trạng thái từ server (queued → claimed → printed/simulated/failed) → tải PDF của job.

Journey 5 (hai phiên, 409) và 6 (cách ly tenant) đi qua cùng UI, không có màn hình riêng.

## 4. Hướng thiết kế

Cảm giác: **giấy và mực** — công cụ làm việc lâu dài cho người soạn sớ, không phải dashboard.

- Nền: giấy ấm `#f7f5f0`; bề mặt `#fffefb`; chữ mực `#1d1c1a`; chữ phụ `#6b655c`.
- Accent: đỏ son `#8f2d21` **chỉ** cho hành động chính/điểm nhấn nghi lễ (nút Lưu, Lưu ý), không dùng cho khối trang trí.
- Trạng thái: xám (queued), vàng đất (claimed), xanh rêu (printed), xanh dương xám (simulated), đỏ (failed) — mỗi màu kèm nhãn chữ, không dựa riêng vào màu.
- Typography: 1 họ font hệ thống cho UI (`system-ui, "Segoe UI", Roboto…`) — không tải web font, không đánh đổi LCP; tiêu đề dùng serif hệ thống (`Georgia, "Times New Roman"`) để phân cấp mà không tốn byte. Chữ Hán/Nôm **chỉ** nằm trong iframe preview (font do engine nhúng) → UI không phải tải font nặng.
- Thang chữ: 13/14/16/20/26px, line-height 1.45–1.6, `text-wrap: balance` cho tiêu đề.
- Khoảng cách: 4/8/12/16/24/32; bán kính 6px; viền 1px `#e2ddd2`; bóng chỉ cho overlay.
- Chuyển động: chỉ 120ms cho trạng thái hover/press và toast; tôn trọng `prefers-reduced-motion`.
- Icon: ký tự Unicode có nghĩa (▤ hộ, ⌘?…) **không** dùng — dùng SVG inline 1 path cho 4 mục nav + trạng thái, tránh bộ icon rời.

Mobile (390×844 là mốc kiểm):
- Bottom nav 4 mục, mỗi mục ≥48px cao, có `env(safe-area-inset-bottom)`.
- Header gọn: tiêu đề + nút hành động; context bar cuộn ngang nếu dài.
- Danh sách = card (không bảng, không kéo cột); preview cho phép cuộn ngang trong khung riêng; form 1 cột; input `font-size:16px` để iOS không zoom.
- Không phụ thuộc hover; mọi hành động có nút thật.

Desktop (≥1080):
- Sidebar 232px cố định, vùng nội dung tối đa 1080px.
- Editor: 2 cột — trái form (người/ô chữ), phải preview sticky.

## 5. Definition of done của P3 (đối chiếu §12 của directive)

| Tiêu chí | Cách chứng minh |
|---|---|
| Parity audit | tài liệu này §1 |
| UI thật cho core | 5 route + editor, không mock |
| Workflow E2E | `tests/web/journeys.test.mjs` (4 journey) + `concurrency` + `tenant` |
| Responsive | test 390×844 & 1280×800: không tràn ngang, hit target ≥44px |
| Editor hoàn chỉnh | journey 3 pass, dirty/409/restore override |
| Preview/PDF/print | journey 2, 3, 4 pass |
| PWA | manifest + SW cài được (kiểm `beforeinstallprompt`/manifest qua CDP), offline shell |
| Auth/tenant | api test 32/32 + journey 6 |
| Loading/error/empty/offline/conflict | khối trạng thái + test |
| Performance | `docs/P3-Performance.md` số đo trước/sau |
| E2E + regression | `npm test` exit 0 |
| Docs + commit | P3.md, P3-Performance.md, P3-PWA.md, commit sạch |
