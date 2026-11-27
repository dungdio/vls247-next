# E. PRINT-SCALE-DESIGN — in đúng, in hàng loạt, in không trùng

> Trạng thái: **đề xuất để duyệt**. Không sửa code, không đổi DB.
> Số đo thật trên máy hiện tại: `docs/product/pdf-latency.json`, `docs/product/pdf-throughput.json`. Mọi con số chưa đo đều ghi **ước lượng**.
> Mỗi đề xuất có 7 mục theo yêu cầu.

---

## 1. Hiện trạng (bằng chứng, không suy đoán)

### 1.1 Gốc

- 1 lệnh in = `families × longSoIds` sinh ra N lá, in **tuần tự** (`PrintingService.printMultipleTemplates`, `PrintPage/index.js:150-157`) `[V]`.
- PDF: puppeteer `page.setContent` → `page.pdf({ width, height, pageRanges, landscape:false })`, **không** `printBackground`, **không** chờ `document.fonts.ready` (`src/server/utils/html2pdf.js:203-230`) `[V]`.
- Sớ luôn `pageRanges: [1]` ⇒ **cắt bỏ trang 2+** `[V]`. Danh sách in dùng A4 và in tất cả trang `[V]`.
- Kết quả in: `printer.dll` (PdfiumViewer + `System.Drawing.Printing`) → `PrintTo` spooler; không đọc trạng thái spooler, không xác nhận "đã ra giấy" `[V]`.
- Không có lịch sử in, không có in lại, không có huỷ giữa chừng `[V]`.

### 1.2 Next hiện tại

- 1 job = 1 hộ × 1 mẫu × 1 khổ (`POST /v1/print/jobs`, `app.mjs:1000-1035`) `[V]`; không có batch.
- Job lưu `snapshotJson` (freeze nội dung) + `contentSha256` `[V]`.
- Agent polling 2 s, claim nguyên tử `queued→claimed`, tải PDF, `Start-Process -Verb PrintTo` `[V]` (`packages/print-agent/src/agent.mjs:57-95`).
- **Không** có: sweeper thu hồi job `claimed` quá hạn, pause/resume/cancel, kiểm tra spooler, phân trang lịch sử ở UI (API có `limit/offset` nhưng view gọi không offset) `[V]`.
- PDF: Playwright, **1 page/lần render**, ghi file HTML tạm rồi `page.goto(file://)`, `printBackground: true`, **không** `pageRanges` (`packages/api/src/pdf.mjs:89-107`) `[V]`.

### 1.3 Số đo (mới, dùng được ngay)

| Phép đo | Kết quả |
|---|---|
| PDF 1 trang A3s, cold | 1.947 ms |
| PDF 1 trang A3s, warm | 597–703 ms (trung vị ~650 ms) |
| 8 trang tuần tự | 5.826 ms → **728 ms/trang → 82 trang/phút** |
| 8 trang song song (1 Chrome) | 3.355 ms → **419 ms/trang → 143 trang/phút** |
| PDF 1 trang | 135.609 B |
| HTML 1 sớ | ~756 KB (trong đó 130.307 ký tự base64 nền giấy) |

**Kết luận đo**: render **không** phải điểm nghẽn ở quy mô 1.000–5.000 lá (7–61 phút render bằng 1 tiến trình). Điểm nghẽn thật là **máy in vật lý** (chưa đo được) và **spooler Windows**.

---

## 2. Quyết định printBackground (yêu cầu mục 1-B: chưa chốt — đây là phân tích, không chọn thay anh)

### 2.1 Hai chế độ giấy (khác nhau về bản chất, không phải tùy chọn thẩm mỹ)

| | **Chế độ A: giấy trắng** | **Chế độ B: giấy sớ in sẵn nền** |
|---|---|---|
| Người dùng | Mới bắt đầu, in thử, in số lượng ít | Thầy chuyên nghiệp, in hàng nghìn |
| Giấy | A3s/A2 trắng | Giấy sớ vàng có hoa văn + triện in sẵn |
| Cần in nền? | **Có** (nếu không, tờ giấy trắng trơn) | **Không** (đã có nền; in nền nữa = tốn mực + lệch màu) |
| `printBackground` | `true` | `false` |
| Rủi ro | Tốn mực, khô chậm, màu có thể lệch | Không khớp hoa văn nếu canh lề sai 1–3 mm |
| Cách kiểm | So ảnh PDF với ảnh nền gốc | So **vị trí chữ** với ô in trên giấy thật |

### 2.2 Ma trận 4 tổ hợp (bắt buộc phải phân biệt)

| # | PDF xem trước trên màn hình | PDF gửi máy in | Dùng khi |
|---|---|---|---|
| 1 | Có nền | Có nền | Giấy trắng, in ít |
| 2 | Có nền | **Không nền** | Giấy sớ in sẵn — xem trên màn hình vẫn thấy nền để canh chữ |
| 3 | Không nền | Không nền | Kiểm chữ thuần (đối chiếu ký tự) |
| 4 | Không nền | Có nền | Không khuyến nghị (khó kiểm trước khi in) |

**Đề xuất**: tách **2 loại PDF** trong hệ thống, không dùng 1 cờ cho tất cả:
- `previewPdf`: luôn có nền (để người dùng thấy tờ sớ thật). Dùng cho màn hình, không gửi máy in.
- `printPdf`: theo **profile giấy** của lần in: `paperProfile = 'blank' | 'preprinted'`.
  - `blank` → `printBackground:true`.
  - `preprinted` → `printBackground:false`.
- Profile lưu ở **cài đặt in của máy in** (không phải của hộ), hiện rõ trên dòng đợt in ("Máy A3s — giấy in sẵn").

### 2.3 Vị trí nội dung (rủi ro lớn nhất của chế độ B)

Chế độ B sai nếu chữ lệch so với ô in sẵn. Ba biện pháp:
1. **Hiệu chuẩn máy in** (per printer): in 1 trang canh (registration sheet) → người dùng nhập offset X/Y (mm) → lưu vào profile. Không tự đoán.
2. **Canh theo lề vật lý** của PDF hiện tại: A3s = 470×300 mm, PDF hiện tại `1332.96×851.04 pt` (đo trước đây, lệch 0.68 pt so với lý thuyết) — sai số này **nhỏ hơn** sai số cơ khí của máy in, nên offset người dùng là bắt buộc.
3. **Không scale**: `page.pdf` với đúng mm, không `scale`, không `preferCSSPageSize` khác đi; cấm "fit to page" ở driver (ghi trong hướng dẫn, không kiểm soát được từ app).

**Không được tuyên bố "in đúng vị trí" khi chưa in thử trên máy in thật.** Trạng thái hiện tại: `[?]` UNVERIFIED cho cả 2 chế độ.

### 2.4 Đề xuất P-E1 (7 mục)

1. **Vấn đề**: hiện Next luôn `printBackground:true`, gốc luôn không ⇒ không chế độ nào đúng cho cả hai kiểu giấy; người dùng giấy sớ in sẵn sẽ tốn mực và lệch màu.
2. **Ví dụ**: thầy in 800 lá trên giấy sớ vàng in sẵn; nếu bật nền, mỗi lá in đè cả nền + hoa văn ⇒ chậm, bẩn, lệch.
3. **Gốc**: không bật nền (đúng cho giấy in sẵn), nhưng cũng không có chế độ cho giấy trắng. **Next**: luôn bật nền ⇒ sai cho giấy in sẵn.
4. **Giải pháp**: profile giấy theo máy in (`blank|preprinted`), 2 loại PDF (preview/print), hiệu chuẩn offset X/Y, hiện profile trên dòng đợt in.
5. **Vì sao tốt hơn**: đúng cho cả hai nhóm người dùng; giảm mực/thời gian; kiểm soát được lệch.
6. **Chi phí/rủi ro**: ~2–3 ngày (profile + 2 loại PDF + UI chọn). Rủi ro: người dùng chọn sai profile ⇒ phải có preview khác biệt rõ + cảnh báo khi in hàng loạt > 50 lá.
7. **Kiểm chứng**: PDF preview có nền (kiểm pixel vàng > 30%); PDF print của profile `preprinted` **không** có ảnh nền (kiểm 0 `DCTDecode` của ảnh nền, hoặc so bytes giảm ~95 KB); in thử 1 lá trên giấy thật + ảnh chụp (cần máy in).

---

## 3. Kiến trúc hàng đợi in (yêu cầu mục 5)

### 3.1 Mô hình dữ liệu đề xuất (2 collection mới, không sửa collection cũ)

```
printBatches: { _id, tenantId, name?, createdBy, createdAt, state,
                totalItems, printedItems, failedItems, cancelledItems,
                printerId, paperProfile, note }
printItems:   { _id, tenantId, batchId, seq, kind: 'household'|'walkin',
                householdId?, walkinSnapshot?, templateId, lang, paper,
                copies, printerId, noiCungOverride?, ngachSoOverride?,
                personFilter?, snapshotJson, contentSha256, idempotencyKey,
                state, attempts, leaseUntil, claimedBy, spoolJobId?,
                renderedAt, spooledAt, acceptedAt, printedAt, error }
```

- `printJobs` hiện tại **giữ nguyên** (không phá v1 API), nhưng trở thành **lớp thực thi** cho item: mỗi item khi tới lượt sinh 1 `printJobs` tương ứng (hoặc chuyển hẳn sang `printItems`, cần quyết định — đề xuất giữ `printJobs` cho tương thích print agent đã có).

### 3.2 Trạng thái item (phải phân biệt — yêu cầu mục 5)

| Trạng thái | Nghĩa | Ai đặt |
|---|---|---|
| `queued` | Đã có snapshot, chưa render | API |
| `rendering` | Đang render PDF | API (lease) |
| `rendered` | Có PDF trên đĩa, chưa gửi máy in | API |
| `spooling` | Đã gọi driver/spooler, chưa xác nhận | Agent |
| `spooled-unknown` | Đã gửi nhưng **không** xác nhận được (agent chết/mất điện) | Sweeper |
| `printed` | Người dùng/agent xác nhận đã ra giấy | Agent hoặc người dùng |
| `failed` | Lỗi có mã (PDF lỗi, máy in offline, giấy hết) | Agent/API |
| `cancelled` | Người dùng huỷ | API |

Quy tắc vàng: **`spooled-unknown` không bao giờ tự in lại**. Phải hỏi người dùng ("lá này đã ra giấy chưa?") và ghi quyết định (`reprinted` / `confirmed-printed`).

### 3.3 P-E2 — Hàng đợi bền, có lease (7 mục)

1. **Vấn đề**: job kẹt `claimed` vĩnh viễn khi agent chết; không có huỷ/tạm dừng; không có lịch sử theo đợt. Người bị ảnh hưởng: thầy in hàng loạt — mất kiểm soát giữa chừng.
2. **Ví dụ**: in 300 lá, agent crash ở lá 120; 180 lá còn lại nằm `claimed`/`queued` mà không ai in; người dùng không biết lá nào đã ra giấy.
3. **Gốc**: không có khái niệm hàng đợi (in tuần tự trong 1 request) `[V]`. **Next**: có job + claim nhưng thiếu lease/sweeper/dedupe.
4. **Giải pháp**: lease `leaseUntil = now + 120 s` khi claim; agent heartbeat mỗi 30 s; sweeper mỗi 60 s: item `rendering/spooling` quá lease → `spooled-unknown` (không tự retry), item `queued` giữ nguyên; `attempts` tối đa 3 cho lỗi **chắc chắn** (PDF lỗi, máy in offline phát hiện được).
5. **Vì sao tốt hơn**: không job mồ côi; không in trùng; người dùng thấy chính xác trạng thái từng lá.
6. **Chi phí/rủi ro**: ~4–5 ngày. Mongo hiện là **3.4.15** (không transaction, không `$expr` mới) ⇒ claim bằng `findOneAndUpdate` + index `{tenantId, state, seq}`; phải test trên cả 3.4 và 7.
7. **Kiểm chứng**: kill agent giữa lúc in 20 lá → mở lại: không lá nào ở `claimed` quá 3 phút; đúng số `printed`; `spooled-unknown` = số lá đang in dở; retry chỉ in phần chưa chắc.

### 3.4 P-E3 — Render theo lô, không giữ cả đợt trong RAM (7 mục)

1. **Vấn đề**: 1.000 lá × 135 KB PDF + 756 KB HTML mỗi lá ⇒ nếu render hết vào RAM là ~890 MB; sẽ chết máy 4 GB.
2. **Ví dụ**: in 1.000 lá A3s.
3. **Gốc**: render từng lá tuần tự, ghi ra `%TEMP%\VLS\pdfout` (không giữ RAM) `[V]`. **Next**: mỗi request render 1 PDF rồi trả bytes; job PDF render **theo yêu cầu của agent** ⇒ RAM thấp nhưng render lặp lại nếu agent tải 2 lần.
4. **Giải pháp**: worker render theo lô `chunk = 20–50` lá: render → ghi file PDF tạm (hoặc object storage nếu có) → đánh dấu `rendered` → xoá HTML ngay; giữ tối đa `maxOpenPages` (mặc định 4) page Playwright; dọn file tạm sau khi `printed` hoặc sau 24 h.
5. **Vì sao tốt hơn**: RAM ổn định theo chunk (≈ 50 × 135 KB = 7 MB PDF + 756 KB HTML mỗi lần render), không phụ thuộc tổng số lá.
6. **Chi phí/rủi ro**: ~3 ngày; rủi ro đĩa đầy (1.000 lá = 135 MB, 5.000 lá = 675 MB) ⇒ cần kiểm tra dung lượng + dọn dẹp + cảnh báo.
7. **Kiểm chứng**: benchmark 1.000 lá đo peak RSS (mục tiêu < 600 MB), số file tạm còn lại sau khi xong = 0; test đĩa còn 200 MB → báo lỗi rõ, không crash.

### 3.5 P-E4 — Chống in trùng (idempotency) (7 mục)

1. **Vấn đề**: retry mù sau lỗi mạng/spooler ⇒ in trùng lá; với 800 lá thì thành thảm họa giấy/mực.
2. **Ví dụ**: agent gửi `PrintTo`, Windows nhận, nhưng HTTP callback timeout ⇒ job vẫn `spooling`; người dùng bấm "Thử lại" ⇒ in 2 lần.
3. **Gốc**: không có khái niệm (không retry) `[V]`. **Next**: `printJobs` không có `attempts`/`leaseUntil`; retry thủ công có thể trùng.
4. **Giải pháp**: `idempotencyKey = sha256(tenantId|householdId|templateId|paper|lang|copyIndex|contentSha256)`; agent báo `spoolJobId` (nếu lấy được từ driver) + thời điểm; UI hiện rõ "Lá này chưa xác nhận đã in" và **chỉ in lại khi người dùng bấm** (không tự).
5. **Vì sao tốt hơn**: không tự nhân đôi; người dùng giữ quyền quyết định.
6. **Chi phí/rủi ro**: ~2 ngày; rủi ro `PrintTo` không trả spool job id ⇒ không xác nhận được tự động. Giới hạn: xác nhận thật cần đọc spooler (xem §3.6) hoặc cảm biến/người dùng.
7. **Kiểm chứng**: mô phỏng timeout sau `PrintTo` → job thành `spooled-unknown`, không tự retry; bấm "Đã ra giấy" → `printed`; bấm "In lại" → tạo item mới với `reprintOf` (không ghi đè item cũ).

### 3.6 P-E5 — Biết "đã in xong" thật (7 mục)

1. **Vấn đề**: `Start-Process -Verb PrintTo` chỉ chứng minh **đã gửi**, không chứng minh **đã in**; không biết kẹt giấy/hết mực.
2. **Ví dụ**: 800 lá, máy in hết giấy ở lá 300; app báo 800 "printed" ⇒ sai hoàn toàn.
3. **Gốc**: cũng không biết (chỉ gọi printer.dll) `[V]`.
4. **Giải pháp (3 mức, chọn theo khả năng)**:
   - **M1 (chắc chắn làm được)**: trạng thái = `spooled-unknown` cho tới khi người dùng xác nhận; UI cho xác nhận theo lô ("Đã ra giấy 200 lá đầu").
   - **M2 (khả thi trên Windows)**: đọc hàng đợi spooler qua PowerShell `Get-PrintJob -PrinterName` để biết job còn trong queue hay đã biến mất; **không** chứng minh ra giấy nhưng phát hiện kẹt.
   - **M3 (không khuyến nghị giai đoạn này)**: đọc event log PrintService hoặc SNMP máy in.
5. **Vì sao tốt hơn**: không tuyên bố sai; phát hiện kẹt sớm.
6. **Chi phí/rủi ro**: M1 ~1 ngày; M2 ~2 ngày + khác biệt theo driver/máy in (phải test trên máy thật). Giới hạn: không có cách phần mềm nào đảm bảo "đã ra giấy" nếu driver không báo.
7. **Kiểm chứng**: rút giấy giữa lúc in 20 lá → app không báo `printed`; `Get-PrintJob` phản ánh đúng; sau khi nạp giấy và tiếp tục, số lá đúng.

### 3.7 P-E6 — Tạm dừng / tiếp tục / huỷ / in lại phần thiếu (7 mục)

1. **Vấn đề**: không có điều khiển giữa đợt in 1.000 lá.
2. **Ví dụ**: cần dừng để đổi giấy/mực, rồi tiếp tục đúng chỗ.
3. **Gốc**: không có. **Next**: không có.
4. **Giải pháp**: batch state `running|paused|cancelled|done`; pause = không claim item mới (item đang spooling vẫn xong); cancel = item `queued` → `cancelled`, item đã `rendered` giữ PDF 24 h; "In lại phần thiếu" = tạo batch mới chỉ gồm item `failed|spooled-unknown`.
5. **Vì sao tốt hơn**: kiểm soát được việc lớn; không phải làm lại từ đầu.
6. **Chi phí/rủi ro**: ~2–3 ngày; rủi ro người dùng huỷ giữa lúc spooler đang chạy ⇒ phải ghi rõ "huỷ không rút lại được lá đang in".
7. **Kiểm chứng**: pause giữa 100 lá → số lá in ra ≤ số đã claim; resume → tổng đúng; cancel → không lá nào mới được in sau 5 s.

### 3.8 P-E7 — Lịch sử không giới hạn 50, có phân trang + lọc (7 mục)

1. **Vấn đề**: UI `#/jobs` gọi `limit` cố định 50, không offset `[V]` ⇒ job thứ 51 trở đi không xem được; người dùng không tìm lại được lần in cũ.
2. **Ví dụ**: tháng trước in 300 lá cho chùa A, cần xem lại để in lại.
3. **Gốc**: không có lịch sử `[V]`. **Next**: API có `limit/offset` nhưng UI không dùng.
4. **Giải pháp**: bảng job có phân trang server-side (mặc định 50/trang, chọn 50/100/200), lọc theo: ngày, hộ, mẫu, trạng thái, máy in; tìm theo `contentSha256` khi cần đối chiếu.
5. **Vì sao tốt hơn**: tìm lại được; in lại có kiểm soát.
6. **Chi phí/rủi ro**: ~1,5 ngày (API đã có). Rủi ro: index Mongo cho lọc theo ngày/hộ (thêm 2 index).
7. **Kiểm chứng**: 500 job mẫu → chuyển trang tới job 500; lọc theo hộ ra đúng; không đếm sai tổng.

---

## 4. Điều tiết theo năng lực hệ thống (yêu cầu "không đặt giới hạn tùy tiện")

**Không** có hằng số "tối đa 500 lá". Thay bằng **backpressure đo được**:

| Tín hiệu | Ngưỡng đề xuất | Hành động |
|---|---|---|
| Số page Playwright mở | > 4 | Hàng đợi render chờ (không mở thêm) |
| RSS tiến trình API | > 70% RAM khả dụng | Giảm chunk 50 → 20; ghi cảnh báo |
| Dung lượng đĩa trống | < 500 MB | Dừng render, báo lỗi rõ (không xoá file của người dùng) |
| Spooler queue length (M2) | > 10 job | Giãn nhịp gửi máy in (sleep tăng dần) |
| Tỉ lệ lỗi 60 s | > 20% | Tự pause batch + báo |

Con số trên là **cấu hình**, có thể chỉnh; mục tiêu là hệ thống tự giảm tốc thay vì từ chối việc.

---

## 5. Benchmark cần làm (kịch bản, không phải cam kết)

| Quy mô | Kịch bản | Chỉ số phải đo | Ngưỡng đề xuất (máy 4 core/8 GB, SSD) |
|---|---|---|---|
| 100 lá | 1 hộ × 100 bản? Không — 100 hộ × 1 mẫu | thời gian, RSS đỉnh, lỗi | < 2 phút render; RSS < 500 MB; 0 lỗi |
| 500 lá | 500 hộ × 1 mẫu | như trên + kích thước đĩa | < 8 phút; đĩa < 70 MB PDF |
| 1.000 lá | 1.000 hộ × 1 mẫu | như trên + độ trễ UI | < 15 phút; UI phản hồi < 200 ms |
| 5.000 lá | 5.000 hộ × 1 mẫu (hoặc 500 hộ × 10) | như trên + phục hồi | < 70 phút render; không crash; dừng/tiếp tục được |

**Bắt buộc đo thêm** (không chỉ thời gian):
- Peak RSS, peak CPU, số file tạm, dung lượng đĩa.
- Kill agent ở 30% và 70% tiến độ → số lá in lại, số lá trùng (phải = 0 trùng ngoài ý muốn).
- Rút mạng LAN giữa lúc in → agent retry đúng.
- Đóng app giữa lúc in → mở lại thấy đúng trạng thái.

**Không cam kết** tốc độ in thật khi chưa đo máy in. Dựa trên số đo render, dự phòng: 1.000 lá ≈ 8–15 phút render; nếu máy in A3s ~10 giây/lá thì in thật ≈ 2,8 giờ ⇒ **máy in là điểm nghẽn**, thiết kế phải ưu tiên theo dõi/khôi phục chứ không tối ưu render.

---

## 6. Rủi ro và giới hạn (nói trước, không giấu)

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| In trùng khi retry | Cao (giấy/mực) | `spooled-unknown` + người dùng xác nhận; không auto-retry |
| Lệch vị trí trên giấy in sẵn | Cao | hiệu chuẩn offset per printer; in canh 1 lá trước |
| Đĩa đầy khi render 5.000 lá | Trung bình | kiểm tra dung lượng + dọn sau in |
| Mongo 3.4 không transaction | Trung bình | claim nguyên tử 1 document; sweeper idempotent |
| Driver máy in không báo trạng thái | Cao | M1 (xác nhận người dùng) là mặc định |
| Nhiều máy in cùng lúc | Trung bình | `printerId` theo dòng; agent theo dõi 1 máy in/instance |

---

## 7. Tiêu chí nghiệm thu in (đề xuất, để anh chốt)

1. 100 hộ × 1 mẫu: đúng 100 lá, không thừa/thiếu, PDF nội dung khớp preview.
2. 1.000 lá: không crash, không kẹt, resume đúng sau khi kill agent.
3. Chế độ `preprinted`: PDF gửi máy in **không** có nền; preview **có** nền.
4. Chế độ `blank`: PDF có nền; in thử 1 lá trên giấy trắng (cần máy in thật).
5. Không lá nào `printed` mà chưa xác nhận; không lá nào in 2 lần ngoài ý muốn.
6. Lịch sử: xem được job thứ 1.001; lọc theo hộ/ngày/mẫu đúng.
7. Tài liệu cho người dùng: cách chọn profile giấy, cách hiệu chuẩn lệch, cách xử lý kẹt giấy.
