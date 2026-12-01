# 02 — TIẾN ĐỘ TRIỂN KHAI THỰC TẾ

Cập nhật: 2026-12-01 · `main` = `510b1b4` · cây làm việc sạch.

## 0. Quy ước — đọc trước khi tin bất kỳ ô "xong" nào

| Mức | Nghĩa | Bằng chứng cần có |
|---|---|---|
| **[code]** | có code trong repo | đọc file |
| **[test]** | test tự động chạy và pass | log `npm test` |
| **[demo]** | đã mở UI/ảnh chụp ở môi trường thật và thấy đúng | `docs/uat/*/` + script `scripts/dev/d*.mjs` |
| **[prod]** | đã chạy với dữ liệu thật, nhiều người, có giám sát/rollback | **chưa có increment nào đạt** |

Câu "fidelity 100%" **chưa từng đạt** — đó là tiêu chuẩn nghiệm thu, không phải trạng thái. Xem `04-DECISIONS.md` §1.

**Xuất PDF hàng loạt ≠ in vật lý.** D3 chỉ tạo PDF + tải về; lệnh in thật đi qua `printJobs` + `packages/print-agent`, và **chưa từng nối vào máy in thật**. Xem §4.

---

## 1. Bảng tổng hợp

| Inc | Nội dung | Commit | Mức đạt được | Test phủ |
|---|---|---|---|---|
| P0–P3 | port engine, API, web PWA, print agent | xem §3 | [test] + [demo] | golden, api, e2e |
| D0 | Bàn làm việc: chọn hộ → chọn mẫu → xem sớ → xuất PDF trong 1 màn hình | `b36652b` | [demo] | `tests/e2e/edit-flow.test.mjs`, `scripts/dev/e2e-d0.mjs` |
| D0.1 | Vòng đời workspace: không remount khi đổi hộ, huỷ request cũ, grip đổi bề rộng, preview fit lại | `6ca36c8` | [demo] | `scripts/dev/d0-1-resize.mjs` |
| D1 | Danh sách hộ: lọc soft-delete, sắp xếp tiếng Việt, chọn nhiều + Shift-range | **không có commit riêng** | [demo] | `scripts/dev/d1-selection.mjs` |
| D2 | Sửa hộ + tín chủ tại chỗ, tự lưu 700 ms, Ctrl+Z 60 bước, `rev` 409 | `debc50a` | [demo] | `scripts/dev/d2-edit.mjs`, edit-flow e2e |
| D3 | Xuất PDF hàng loạt: hàng đợi server (tạm dừng/tiếp tục/huỷ/thử lại), sheet tiến độ, tải từng PDF | `446a566` | [demo] | `scripts/dev/d3-batch.mjs`, `d3-ui.mjs` |
| D4 | Sửa chữ trên lá sớ theo ô (override), xem trước cập nhật, bỏ sửa | `2fa7ca4` | [demo] | `scripts/dev/d4-cells.mjs` |
| D5 | Lịch sử xuất: mở lại lượt, làm tiếp, tải lại PDF, xoá | **không có commit riêng** | [demo] | `scripts/dev/d5-history.mjs` |
| D6 | Sửa ngày/giờ cúng tại chỗ, render lại, Ctrl+Z | `7e6dc50` | [demo] | `scripts/dev/d6-ceremony.mjs` |
| D7 | Tạo hộ mới, xoá hộ (xoá mềm), xoá tín chủ | `de31c41` | [demo] | `scripts/dev/d7-crud.mjs` |
| D8 | Chọn nơi cúng + ngạch sớ cho hộ, sớ đổi theo ngữ cảnh | `4bd0bc9` | [demo] | `scripts/dev/d8-context.mjs` |
| D9 | Chi tiết tín chủ: xưng hô trong sớ + tuổi chước, sửa tại chỗ | `1dc8181` | [demo] | `scripts/dev/d9-person.mjs` |

`npm test` lần cuối: **fail 0** trên toàn bộ bộ test (golden 10/10 mẫu khớp bản gốc, snapshot 6, codec 6, api 36, pdf 4, print 2, e2e 13, web 6). Log đầy đủ: `var/fulltest.log` (gitignored) — tái tạo bằng `npm test`.

---

## 2. Chi tiết từng increment

### D0 — Bàn làm việc (`b36652b`)
- **Chức năng**: một màn hình `#/w/<householdId>`: cột trái chọn hộ, giữa chọn mẫu sớ, phải xem sớ thật (HTML từ engine) + nút xuất PDF thật (puppeteer, có nền vàng).
- **File**: `packages/web/js/views/workspace.js` (mới), `packages/web/js/main.js` (route), `packages/web/app.css`, `packages/api/src/app.mjs` (`/v1/households/:id/templates/:templateId/cells`), `packages/api/src/pdf.mjs`.
- **Test**: `tests/e2e/edit-flow.test.mjs`; đo: `scripts/dev/e2e-d0.mjs`, `d0-pdf-check.mjs`.
- **Bằng chứng**: `docs/uat/d0/` (7 file ảnh) + `docs/uat/phuctho*/` (6 bộ ảnh mẫu thật).
- **Đã xác minh độc lập**: PDF mở được, có nền vàng, kích thước A3s 470×300 mm; preview HTML trùng nội dung PDF.
- **Chưa hoàn thành**: chưa có undo cho mọi thao tác; chưa có in thật.
- **Rủi ro**: preview và PDF là hai lần render riêng → có thể lệch nếu dữ liệu đổi giữa hai lần.

### D0.1 — Vòng đời workspace (`6ca36c8`)
- **Chức năng**: đổi hộ không remount cả màn hình (`replaceState` + `AbortController` huỷ request cũ); grip kéo đổi bề rộng phần chi tiết; preview fit lại khi đổi kích thước.
- **Test**: `scripts/dev/d0-1-resize.mjs`, `d0-layout-probe.mjs`.
- **Chưa xong**: layout ở màn hình rất nhỏ (<1024 px) chưa được thiết kế lại; chỉ "không vỡ".

### D1 — Danh sách hộ
- **Chức năng**: lọc hộ đã xoá mềm, sắp xếp theo collation `vi`, chọn nhiều hộ + Shift-range để xuất hàng loạt.
- **File**: `packages/web/js/views/households.js`, `packages/api/src/app.mjs` (query `active`).
- **Test**: `scripts/dev/d1-selection.mjs`.
- **⚠ Commit**: **không có commit riêng** — thay đổi nằm lẫn trong commit khác; khi bàn giao phải coi đây là "có trong cây hiện tại", không truy vết được theo commit.

### D2 — Sửa tại chỗ + tự lưu (`debc50a`)
- **Chức năng**: sửa hộ/tín chủ ngay trên bàn làm việc; tự lưu debounce **700 ms** (`workspace.js:1015`); Ctrl+Z/Ctrl+Shift+Z trong **60 bước** (`workspace.js:1005`); xung đột `rev` → 409 → nạp lại.
- **File**: `workspace.js`, `packages/web/js/api.js` (`persons.update/remove`), `packages/api/src/app.mjs` (PATCH + `rev`).
- **Test**: `scripts/dev/d2-edit.mjs`; e2e 13/13.
- **Đã xác minh**: gõ → 700 ms sau PATCH → reload vẫn còn; Ctrl+Z hoàn tác.
- **Chưa xong**: Ctrl+Z chỉ trong bộ nhớ trang, mất khi reload (giống bản gốc RAM-only, nhưng bản gốc chỉ 10 bước).
- **Rủi ro**: xem `03-BUGS-AND-RISKS.md` #1 (autosave khi đổi hộ trước khi flush).

### D3 — Xuất PDF hàng loạt (`446a566`)
- **Chức năng**: chọn nhiều hộ × mẫu → tạo batch; server render tuần tự; UI sheet tiến độ; tạm dừng/tiếp tục/huỷ/thử lại; tải từng PDF.
- **File**: `packages/api/src/batches.mjs` (queue: `printBatches`/`batchItems`, `pending→frozen→rendering→rendered|failed|cancelled`, `MAX_ATTEMPT 3`, `TICK_MS 350`, `MAX_ITEMS 500`), `workspace.js` (sheet + poll 800 ms), `app.mjs` (routes `/v1/print/batches*`).
- **Test**: `scripts/dev/d3-batch.mjs`, `d3-ui.mjs`; pdf 4/4.
- **Đã xác minh**: batch 3 hộ chạy hết, tải được từng PDF, pause/resume hoạt động.
- **Chưa xong / rủi ro**: (a) **không** gửi sang máy in — dừng ở PDF; (b) crash API giữa batch → cần xem lại recovery (xem bugs #5); (c) chưa test >500 item; (d) chưa có ước lượng thời gian/thông báo khi xong.

### D4 — Sửa chữ trên lá sớ (`2fa7ca4`)
- **Chức năng**: sheet "Sửa chữ trên sớ" theo **index cell**, payload `{content:{update:{after:{qn,nom}}}}`; lưu vào `soOverrides`; preview cập nhật; bỏ sửa được.
- **File**: `workspace.js` (`openCellsSheet`), `app.mjs` (`/v1/households/:id/overrides/:templateId`), `packages/engine/vendor/server/vlstpl_engine/template.js` (nhánh non-songngu đọc `after[this.wsLang]`).
- **Test**: `scripts/dev/d4-cells.mjs`.
- **Rủi ro**: override theo **index cell** — nếu engine đổi cấu trúc mẫu thì override trỏ sai ô (không có versioning theo template revision).

### D5 — Lịch sử xuất
- **Chức năng**: danh sách lượt xuất trước, mở lại, làm tiếp, tải lại PDF, xoá.
- **File**: `workspace.js`, `app.mjs` (đọc `printJobs`/batches cũ).
- **Test**: `scripts/dev/d5-history.mjs`.
- **⚠ Commit**: không có commit riêng (như D1).

### D6 — Ngày/giờ cúng (`7e6dc50`)
- **Chức năng**: sửa ngày + giờ cúng tại chỗ → sớ render lại; Ctrl+Z; xoá ngày thì `$unset {ngayCungAL:1}`.
- **File**: `workspace.js`, `app.mjs` (`PUT /v1/households/:id/ceremony`), `legacy.mjs`.
- **Test**: `scripts/dev/d6-ceremony.mjs`.

### D7 — CRUD hộ/tín chủ (`de31c41`)
- **Chức năng**: "+ Hộ mới" (phải tắt chip "Có tín chủ" để thấy hộ 0 tín chủ), xoá hộ = **xoá mềm** (`app.mjs:250-260` `$set {active:false}` → GET vẫn 200, kiểm tra qua danh sách), xoá tín chủ.
- **Test**: `scripts/dev/d7-crud.mjs`.
- **Chưa xong**: chưa có khôi phục hộ đã xoá; chưa có xác nhận 2 bước khi xoá hộ nhiều tín chủ.

### D8 — Nơi cúng + ngạch sớ (`4bd0bc9`)
- **Chức năng**: chọn từ điển `NoiCung` (104 mục) và `NgachSo` (146 mục); sớ đổi theo ngữ cảnh; lưu chung nhánh `job.kind === 'cere'`.
- **File**: `workspace.js`, `app.mjs` (`GET /v1/dict/:kind`), `legacy.mjs`.
- **Test**: `scripts/dev/d8-context.mjs`, `check-groupA.mjs`.

### D9 — Chi tiết tín chủ (`1dc8181`)
- **Chức năng**: nút `⋯` mở `openPersonSheet`: họ tên, năm sinh, tuổi chước, giới tính, **xưng hô 280 mục**, in/không in; sửa tại chỗ; Ctrl+Z sau `blur()`.
- **Test**: `scripts/dev/d9-person.mjs`; ảnh `docs/uat/d9/01-person-sheet.png`.
- **Rủi ro**: xưng hô phụ thuộc từ điển 280 mục — chưa có UI quản trị từ điển (xem 04 §3).

---

## 3. Các phần đã ship TRƯỚC D0 (nền tảng)

| Mốc | Nội dung | Commit | Bằng chứng |
|---|---|---|---|
| P0 | Port engine, render headless | `aa0090d` (lịch sử cũ) | golden 10/10 |
| P1 | Tách seam dữ liệu khỏi mongoose, API Fastify, migrate | `0cd2819` | api 21/21 lúc đó |
| P2.0 | Bỏ phụ thuộc mongoose khỏi engine (55 schema method → hàm thuần) | `42d8929` | parity 6/6 |
| P2.1 | API mẫu sớ từ `bosos` (26 bộ), payload 5 giấy × 552 cell | `a110d48` | 29/29 |
| P2.2 | PDF + print agent (hàng đợi job) | `ae868a1` | pdf 4/4, print 2/2 |
| P2.3 | API ghi (sửa hộ/tín chủ, override), `rev` 409, snapshot có `cells` | `2190db9` | e2e 13/13 |
| P3 | Web PWA vanilla, SW cache app shell | `bcd95d3` | web 6/6 |
| Audit | Kiểm toán 763 zip vs 744 document (exact 726, mismatch 18, orphan 19) | `9aba1db` | `docs/audit/` |
| Forensics | 33 file bằng chứng RE app gốc, A1–A9 + B1–B3 | nhiều commit | `docs/forensics/` |
| Fix TDZ | `const namChuoc = namChuoc(...)` làm chết process | `085df0b` | render 744 mẫu |
| Group A | thông tin chung, chính tiến, gia tiên, sao hạn/bát quái | `85e4a6a` | api 36/36 |

---

## 4. Xuất PDF hàng loạt vs in vật lý — KHÔNG đánh đồng

| | D3 batch (xuất PDF) | In vật lý (print job) |
|---|---|---|
| Đã có code | ✅ `packages/api/src/batches.mjs` | ✅ `app.mjs` (print jobs) + `packages/print-agent/src/agent.mjs` |
| Đã test tự động | ✅ (pdf 4/4) | ✅ print 2/2, có `--dry-run` |
| Đã chạy với máy in thật | ❌ | ❌ **chưa từng** |
| Có retry/crash recovery | một phần (MAX_ATTEMPT 3) | một phần |
| Dùng được trong sản xuất | ❌ | ❌ |

`print-agent` hiện chỉ **giả lập** đường in (claim → xử lý → result). Chưa có driver máy in, chưa có xử lý kẹt giấy/hết mực/lệch khổ, chưa có đối soát số bản in thực tế.

---

## 5. Chức năng MỚI CHỈ CÓ TRONG TÀI LIỆU (chưa có code)

Theo `docs/product/H. DESIGN-REVIEW.md` (roadmap I0–I8), các mục sau **chỉ là kế hoạch**:

- I0–I1: ổn định vòng lặp sửa–lưu–xuất, phân quyền chi tiết hơn owner
- I2: tìm nhanh toàn cục (hiện chỉ có ô lọc trong danh sách hộ)
- I3: xuất/nhập hộ (import/export) — **chưa có**
- I4: chính tiến/gia tiên trong ngữ cảnh sớ — **chưa có** (hiện sửa qua màn hình riêng)
- I5: quản trị từ điển (12–13 loại) — **chưa có UI**, chỉ đọc
- I6: in vật lý thật + đối soát
- I7: migration/schema production
- I8: đa người dùng, phân quyền, audit log

Đừng đọc bảng roadmap trong H rồi tưởng là đã có.

---

## 6. Những gì CHƯA được nghiệm thu (dù test pass)

1. **Chưa ai dùng thật** ngoài các phiên UAT do chính DSH chạy.
2. **Chưa có dữ liệu khách hàng thật** — toàn bộ test dùng dữ liệu seed/`ZZ*`.
3. **Chưa chạy trên máy thứ hai** (mới chỉ một máy Windows của user).
4. **Chưa kiểm tra tải**: chưa biết 500 hộ × 20 mẫu thì sao.
5. **Fidelity sớ**: golden 10/10 chứng minh **10 mẫu đó** khớp bản gốc, không chứng minh toàn bộ 744 mẫu.
6. **Bảo mật**: JWT secret dev trong code, chưa rate-limit, chưa audit log, allowlist UAT chỉ là tạm.
7. **Sao lưu/phục hồi**: chưa có.