# 03 — BUG, RỦI RO, TECHNICAL DEBT

Cập nhật: 2026-12-01. Mỗi mục ghi **mức độ** · **cách tái hiện** · **nguyên nhân (file:line)** · **đã sửa chưa**.

Mức: **P0** = mất dữ liệu / in sai / không dùng được · **P1** = sai hành vi rõ ràng · **P2** = khó chịu, có workaround · **P3** = dọn dẹp.

> Nguyên tắc: các mục dưới đây là **kết quả đọc code**, không phải suy đoán từ tài liệu cũ. Chỗ nào chưa chạy được để tái hiện thì ghi rõ "chưa tái hiện bằng máy".

---

## P0

### B1. Autosave ghi thay đổi vào SAI hộ khi đổi hộ trong 700 ms — **chưa sửa**

- **Tái hiện:** mở hộ A, sửa tên hộ (hoặc ngày cúng), trong vòng <700 ms bấm sang hộ B. Sau ~1 s, hộ B có tên/ngày vừa sửa; hộ A không đổi.
- **Nguyên nhân:** `packages/web/js/views/workspace.js:912` `saveState = { pending: new Map(), timer, undo, redo }`. Job được đóng gói lúc sửa (`:1011-1016` `scheduleSave`), nhưng **flush đọc `state.hhId` tại thời điểm chạy**:
  - `:985` `const out = await HH.update(state.hhId, job.body);`
  - `:990` `await HH.saveCeremony(state.hhId, …)`
- Job không mang `hhId` của hộ phát sinh ⇒ khi `state.hhId` đã đổi, request đi sang hộ mới.
- Nhánh person còn tệ hơn: `:948` `applyPatch` → `personOf(id)` chỉ tìm trong `state.persons` hiện tại ⇒ `throw new Error('Không còn tín chủ này trong hộ')` ⇒ **mất thay đổi**.
- **Hướng sửa (chưa làm):** đóng gói `hhId` vào job lúc `scheduleSave`; flush dùng `job.hhId`; trước khi flush thì chặn đổi hộ (hoặc flush ngay khi đổi hộ — `loadHousehold` nên `await flushSaves()` trước khi thay `state.hhId`).

### B2. Lỗi lưu làm MẤT thay đổi khỏi hàng đợi — **chưa sửa**

- **Tái hiện:** tắt mạng (DevTools → Offline), sửa 3 chỗ. UI báo "Lỗi lưu · 3 thay đổi chưa gửi". Bật mạng lại → **không có gì được gửi lại**; tải lại trang là mất sạch.
- **Nguyên nhân:** `workspace.js:973-974` `const jobs = [...saveState.pending.values()]; saveState.pending.clear();` — xoá queue **trước** khi gửi. `catch` (`:995-1003`) chỉ `toast` + `failed++`, **không đưa job trở lại `pending`**. Riêng 409 (`:997-1000`) `await loadHousehold(state.hhId); return;` — **return sớm, các job còn lại trong vòng lặp bị bỏ**.
- Thông báo `:1006` sai sự thật: job không còn "chưa gửi", nó đã bị xoá khỏi bộ nhớ ⇒ user tưởng còn cơ hội cứu.
- **Hướng sửa:** chỉ xoá khỏi `pending` sau khi job thành công; lỗi → giữ + backoff; 409 → reload rồi chạy lại phần còn lại (hoặc dừng và báo rõ "N thay đổi bị huỷ do dữ liệu đã đổi ở nơi khác").

### B3. Job in bị kẹt vĩnh viễn ở `claimed` nếu agent chết — **chưa sửa**

- **Tái hiện:** agent claim 1 job rồi bị kill trước khi POST `/result`. Job nằm `claimed` mãi; không agent nào claim lại; UI hiện "đã nhận" vĩnh viễn.
- **Nguyên nhân:** `packages/api/src/app.mjs:1108-1117` claim chỉ chuyển `queued → claimed`, **không có lease/timeout, không có sweeper** đưa `claimed` quá hạn về `queued`. Không có cron nào chạy việc này.
- **Hướng sửa:** thêm `claimedAt` + sweeper (`claimed` > N phút → `queued`, tăng `attempt`, quá 3 lần → `failed`).

### B4. Không có idempotency khi tạo job in — **chưa sửa**

- **Tái hiện:** bấm "In" 2 lần (hoặc mạng chậm bấm lại) → 2 job riêng, 2 bản in giấy.
- **Nguyên nhân:** `app.mjs:1083` `printJobs.insertOne(doc)` — không có idempotency key, không kiểm tra job trùng `(householdId, templateId, contentSha256)` đang mở.
- Cùng vấn đề với xuất PDF hàng loạt: mỗi lần POST tạo batch mới.
- **Hướng sửa:** nhận `Idempotency-Key` (client sinh), unique index `(tenantId, idemKey)`; hoặc chặn nếu đã có job `queued|claimed` cùng `contentSha256`.

### B5. `copies` là no-op — **chưa sửa**

- **Tái hiện:** tạo job in với `copies: 5` → vẫn chỉ 1 bản in; batch lưu `copies: 5` nhưng không ai dùng.
- **Nguyên nhân:** `app.mjs:1237` (schema 1–20), `app.mjs:1258` (`copies: req.body.copies || 1`), `batches.mjs:225` (`copies: clamp`) — nhưng `batches.mjs:142` `renderPdf({ snapshotJson, paper })` **không truyền `copies`**; print agent cũng không nhận.
- Đây là API hứa một thứ không làm ⇒ tệ hơn là không có field.
- **Hướng sửa:** hoặc bỏ field, hoặc truyền xuống (`copies` ở agent = số bản gửi máy in).

---

## P1

### B6. `POST /v1/print/jobs/:id/result` không kiểm tra trạng thái — **chưa sửa**

- `app.mjs:1171` lọc `{ _id, tenantId: req.agentTenant }` — **không** ràng `status: 'claimed'`, không ràng `claimedBy`. Hệ quả: (a) agent khác ghi đè kết quả job mình không nhận; (b) POST lại lần 2 (`ok:false`) biến job đã `printed` thành `failed`; (c) `pages: null` khi client không gửi (`:1176`) **xoá** số trang đã có.
- Hướng sửa: thêm điều kiện `status:'claimed'` + `claimedBy: agentId`; chỉ set field có mặt.

### B7. Undo/redo ghi vào hộ hiện tại, không phải hộ của thao tác — **chưa sửa**

- `workspace.js:1034`, `:1036`, `:1054`, `:1056` dùng `state.hhId`. Undo thao tác của hộ A sau khi đã sang hộ B ⇒ ghi `before` của A vào B.
- Cùng gốc với B1: entry undo không mang `hhId`. Hướng sửa: lưu `hhId` trong entry, và **xoá undo stack khi đổi hộ** (an toàn nhất, khớp tâm lý người dùng).

### B8. Batch giới hạn cứng 500 hộ/lượt — trái nguyên tắc "in khối lượng rất lớn"

- `batches.mjs:24` `const MAX_ITEMS = 500;` → `:215-216` trả 422 `TOO_MANY`.
- Con số 500 là **DSH tự chọn**, user chưa duyệt. Với hộ 40 tín chủ thì 1 lượt 500 hộ ≈ 20 000 trang — có thể hợp lý về vận hành, nhưng phải user chốt (Q1/Q2 trong `04`).
- Chưa có hàng đợi nhiều batch song song: `tick()` chỉ xử lý **1 batch** (`batches.mjs:78` `findOne({status:'running'})`) ⇒ 3 batch lớn xếp hàng tuần tự, không có ưu tiên.

### B9. Batch queue chạy trong process API — rủi ro vận hành

- `batches.mjs:180` `setInterval(tick, 350)` + `timer.unref()`; `recover()` được gọi 1 lần khi API khởi động (`app.mjs:1226`).
- Chết giữa lúc render: item `rendering` → `recover()` đưa về `frozen` (tốt, đã có). Nhưng: không có health cho queue, không có cảnh báo khi `failed` tăng, không có cách "thử lại các item failed" từ UI.
- Nhiều process API cùng trỏ 1 DB: `tick` chọn item bằng `findOneAndUpdate` nguyên tử nên **không** render trùng; nhưng `running` là cờ trong RAM ⇒ có thể 2 process cùng tick — chấp nhận được, ghi lại để biết.

### B10. Golden test chỉ phủ 10 mẫu — chưa đủ để nói "khớp bản gốc"

- `tests/golden/render.mjs` + `tests/golden/expected.json`: 10 mẫu. DB có **26 bộ / 744 mẫu**.
- "GOLDEN OK — 10/10" **không** đồng nghĩa fidelity. Đã ghi đúng trong `02`, nhưng đây là rủi ro thật: mẫu thứ 11 có thể lệch mà không ai biết.
- Hướng sửa: mở rộng golden theo lô (chạy 744 mẫu, so hash), hoặc chọn mẫu đại diện theo nhóm bố cục.

### B11. PDF hàng loạt ≠ in vật lý (một khoảng trống, không phải bug)

- Đường `batches.mjs` chỉ sinh PDF ra `VLS_DATA_DIR`. Đường `printJobs` + `print-agent` mới là in, và **chưa từng chạy với máy in thật** (test chỉ `--dry-run`, status `simulated`).
- Không được báo cáo "đã in được" cho tới khi có lần in giấy thật, có ảnh chụp bản in.

---

## P2

### B12. Tiền xem trước có thể hiển thị nội dung cũ hơn bản đã lưu

- `workspace.js:1019-1021` preview debounce 900 ms sau flush (flush debounce 700 ms). Nếu flush lỗi, preview vẫn được vẽ từ `state` (dữ liệu RAM) ⇒ **preview đúng, DB sai**. Người dùng tin preview rồi in từ DB là in thiếu.
- Đã có `seq` + `AbortController` (`:1513-1541`, `:1568`) chống response cũ ⇒ phần "đua response" đã được xử lý; phần "preview đúng nhưng chưa lưu" thì **chưa**.

### B13. Service worker dễ phục vụ JS cũ

- `packages/web/sw.js` cache-first cho app shell. Sửa JS mà quên bump `vls-shell-vNN` ⇒ trình duyệt chạy code cũ. Đã gặp nhiều lần khi test.
- Hướng sửa: build step gắn hash vào cache name, hoặc `network-first` cho `js/*.js`.

### B14. `state.hhId` / `state.seq` dễ lệch khi thao tác nhanh

- Test đã phải dùng `serviceWorkers:'block'` mới ổn định; một số script e2e phải `waitForTimeout` thay vì chờ trạng thái. Không có hàng đợi tuần tự cho thao tác UI ⇒ thao tác rất nhanh (chuyển hộ liên tiếp) tạo chồng request.
- Đã giảm bằng `AbortController`, chưa loại bỏ hẳn.

### B15. Xoá hộ là xoá mềm nhưng không có UI khôi phục/xem đã xoá

- `app.mjs:250-260` `$set {active:false}`; GET vẫn trả 200 khi lọc đúng. Không có màn hình "thùng rác" ⇒ xoá nhầm thì phải sửa DB tay. Chấp nhận được ở giai đoạn này, nhưng phải nói rõ cho người dùng.

### B16. Sai số fidelity khi warm-render (đã xử lý bằng cách tắt write-back)

- Lỗi **của bản gốc**: `vendor/server/.../style.js:378,388` alias `style.margin`, `:245` không bù margin sau write-back ⇒ render lần 2 lệch lề (28→27 px).
- Next đã tắt write-back (`packages/engine/src/index.js:35`). Nghĩa là Next **khác bản gốc ở lần render thứ 2** — khác theo hướng đúng, nhưng là khác ⇒ phải ghi vào biên bản nghiệm thu.

---

## P3 / technical debt

| # | Nợ | Ghi chú |
|---|---|---|
| T1 | `app.mjs` 67 KB một file, ~55 route | Nên tách theo miền (households/persons/render/print/dict) |
| T2 | `workspace.js` 84 KB một file | Nên tách state / view / autosave |
| T3 | Không có CI | `npm test` chỉ chạy tay trên Windows |
| T4 | Không có migration/versioning DB | 10 collection, chưa có script migrate |
| T5 | Không có observability (log, metric, trace) | Batch/print lỗi chỉ thấy qua UI |
| T6 | `docs/` 71 file .md, một số đã lỗi thời | `docs/product/G. IMPLEMENTATION-ROADMAP.md` SUPERSEDED; cần dọn |
| T7 | Không có `LICENSE`, không có `CONTRIBUTING` | Repo public |
| T8 | Script forensics `asar-main.prod.js` 20,2 MB trong repo | Bundle gốc đã dịch ngược — cân nhắc bỏ khỏi lịch sử nếu repo thành public lâu dài |
| T9 | `D1`, `D5` không có commit riêng | Truy vết khó; xem `02` §2 |
| T10 | Không có test cho `copy`, `pause/resume`, `cancel` ở mức API | Đã có e2e nhưng phủ mỏng |

---

## Điều ĐÃ kiểm tra và KHÔNG thấy lỗi (để ChatGPT không đi lại)

- **Đua response preview**: có `seq` + `AbortController`, response cũ bị bỏ (`workspace.js:1513-1575`) — OK.
- **Claim in nguyên tử**: `findOneAndUpdate({status:'queued'})` — 2 agent không lấy trùng 1 job — OK (nhưng xem B3).
- **`dry-run` không giả làm "đã in"**: status `simulated` (`app.mjs:1170`), `printJobDto` phân biệt — OK.
- **Batch render không trùng**: chuyển `frozen → rendering` bằng `findOneAndUpdate` nguyên tử (`batches.mjs:129-133`) — OK.
- **`findOneAndUpdate` driver 3.7.4 trả `{value}`**: đã xử lý ở `batches.mjs:92`, `:134`, `app.mjs:1114`, `:1184` — OK.
- **Snapshot đóng băng trước khi render**: `buildSnapshot` + `JSON.stringify` lưu `snapshotJson`; job in đọc `snapshotJson` chứ không đọc lại DB (`app.mjs:1131`) — OK.