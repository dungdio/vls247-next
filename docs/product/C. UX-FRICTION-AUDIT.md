# C. UX-FRICTION-AUDIT — gốc vs Next, đo theo công việc

> Trạng thái: **báo cáo phân tích** (giai đoạn thiết kế, chưa sửa code).
> Phương pháp: đếm trực tiếp trong mã (đường dẫn + dòng), không dùng cảm nhận. Chỗ nào không đo được bằng mã thì ghi rõ **ước lượng** và lý do.
> Số liệu đo mới: `docs/product/pdf-latency.json`, `docs/product/pdf-throughput.json`.

---

## 1. Phương pháp đếm

- **1 thao tác** = 1 lần click chuột hoặc 1 lần nhấn phím chức năng (Enter/Tab/Esc) **có chủ đích** để hoàn thành bước đó. Gõ chữ trong 1 ô = 1 thao tác (không đếm từng ký tự).
- **1 lần chuyển ngữ cảnh** = đổi route, mở/đóng modal, đổi tab, hoặc đổi vùng làm việc khiến người dùng phải nhớ lại trạng thái trước.
- **Gốc**: đếm từ mã nguồn đã trích (`C:\Users\THHTP\vls247\src-renderer`, decode CP1252) + `ORIGINAL-UI-MAP.md`.
- **Next**: đếm từ `packages/web/js/views/*.js` + `packages/web/js/api.js`.
- **Giới hạn**: chưa có người dùng thật ngồi đo; các con số là **số thao tác tối thiểu theo mã**, không phải thời gian. Thời gian chỉ đo được cho render/PDF (mục 5).

---

## 2. Bảng ma sát theo công việc

| # | Công việc | Gốc (thao tác / ngữ cảnh) | Next hiện tại | Chênh | Bằng chứng |
|---|---|---|---|---|---|
| T1 | Tìm 1 hộ theo tên | 1 gõ (ô lọc cột `Chủ hộ`, debounce 700 ms, server) / 0 | 1 gõ (`#hh-search`, debounce, server `q`) / 0 | **ngang** | `Home/index.js:339-345`; `households.js:21,121` |
| T2 | Tìm hộ theo số điện thoại | 1 gõ (lọc cột `Số điện thoại`) | **không có** (chỉ `q` theo tên/địa chỉ) | −1 năng lực | `Home/index.js:344-345`; `households.js:21` |
| T3 | Thêm 20 tín chủ vào 1 hộ | ~40 (20 × [click ô + gõ]); nhập tại lưới, Enter xuống dòng | ~100 (20 × [mở dialog + gõ + chọn giới tính + chọn xưng hô + Lưu]) | **+150%** | `NewTabTinChu/config.js` (lưới); `households.js:406-470` (dialog) |
| T4 | Sửa 1 tín chủ đã có | 1 click ô + gõ (autosave) | mở dialog + sửa + Lưu = 3 | +2 | `handlers` Handsontable `[V]`; `households.js:506+` |
| T5 | In 1 sớ cho hộ đã có | 5–6 (tick hộ → `In sớ` → chọn lòng sớ → `Xem trước` → `In ngay` → xác nhận) / 2 | ~8 (mở hộ → tab Bản sớ → Soạn sớ → picker → chọn → editor → tab In → tạo lệnh in) / 3 route | **+2…3** | `PrintPage/index.js:130-168,246-283`; `editor.js:449`; `NEXT-UI-INVENTORY.md` §5 |
| T6 | In 50 hộ cùng 1 mẫu | ~53 (tick 50 + chọn 1 mẫu + In) / 2 | ~300 (50 × 6) | **+250%** | `TableAllCustomer.js:56-62` (tick → danh sách in); Next không có batch |
| T7 | In 1 hộ × 5 mẫu | 7 (tick 1 + tick 5 mẫu + In) | 5 lần tạo lệnh in | +4 | `PrintPage/index.js:150-157` (families × longSoIds) |
| T8 | Sửa 1 chữ Hán–Nôm khi xem trước | 3–4 (click ô trên preview → sửa → lưu → in) / 0 | 5–6 (rời preview → editor → tab Ô chữ → chọn tờ → click ô → modal → Lưu → quay lại) / 2 | **+2 thao tác, +2 ngữ cảnh** | `PreviewTemplate.js:27-35`; `editor.js:352-384,449` |
| T9 | Xem tiến độ in | 1 (thanh tiến độ ngay trong tab Xem trước, socket) | 1 (route `#/jobs`, nhưng phải rời màn đang làm) | ngữ cảnh +1 | `PrintPage/index.js:379-383`; `jobs.js` |
| T10 | Xem lại lần in cũ | **0 năng lực** (gốc không có lịch sử) | 50 job gần nhất, không lọc theo hộ, không tải thêm | Next tốt hơn nhưng thiếu | `api.js:268`; `jobs.js:75` |
| T11 | In lại 1 lá đã in | **0** (phải làm lại từ đầu) | 1 (mở job → tải PDF) — chỉ với job đã có | Next tốt hơn | `app.mjs:1049` |
| T12 | Sửa thông tin hộ | 2 (bảng → `Sửa` → màn hộ) | 2 (card → hộ) | ngang | `TableAllCustomer.js:134-139`; `households.js` |
| T13 | Đổi nơi cúng cho **một lần in** | 2 (tab `Tùy chỉnh cúng` → sửa) | **không có** (đổi ở tab Cúng của hộ = đổi vĩnh viễn) | −1 năng lực | `PrintPage/index.js:253-255`; `households.js` tab ceremony |
| T14 | In khách vãng lai | **không có** (phải tạo hộ, ghi DB) | **không có** (phải tạo hộ, ghi DB) | 0 | `ThongTinSo/index.js:97-111` |
| T15 | Biết dữ liệu đã lưu chưa | mơ hồ (autosave từng ô, không chỉ báo) | rõ hơn (nút Lưu + toast) nhưng autosave = 0 | khác nhau, đều chưa tốt | `households.js`; `ui.js` |
| T16 | Hoàn tác 1 sửa nhầm | **có nhưng rất hẹp**: 10 bước, chỉ chuột phải trên lưới (`'Hoàn tác'`), RAM-only, không Ctrl+Z, bị autosave ghi đè (`core/UndoRedo.js`) | **không có** | −1 năng lực | `core/UndoRedo.js`; `NewTabTinChu/index.js` ~14940 `[V]`; grep `undo\|redo` trong `packages/web` = 0 `[V]` |

Đọc bảng: Next **hơn** gốc ở T10/T11 (lịch sử job) và T15 (ý thức lưu), **kém** nặng ở T3/T6/T8 (nhập liệu, in hàng loạt, sửa tại chỗ), **mất** năng lực ở T2/T13/T14.

---

## 3. Ba mâu thuẫn tài liệu cũ — đã kiểm lại và sửa

Theo yêu cầu mục 8 của chỉ đạo, ba điểm `B1`, `B10`, `C1` trong `MATRIX.md` không thống nhất với `ORIGINAL-UI-MAP.md`. Đọc lại mã gốc:

### 3.1 B1 — cột bảng hộ (MATRIX ghi sai tên cột)

- `MATRIX.md` dòng B1 ghi: "5 cột (Tên hộ / Địa chỉ / Cúng gần nhất / Số tín chủ / Ghi chú)".
- Mã gốc `components/ThongTinSo/TableAllCustomer.js:29-35` khai **đúng 5 cột**:
  `chuHo` = **Chủ hộ**, `cellphone` = **Số điện thoại**, `ngayDangKiCung` = **Ngày đăng ký cúng**, `address` = **Địa chỉ**, `notes` = **Ghi chú**.
- ⇒ **MATRIX B1 sai tên cột**. Sửa: cột gồm "Chủ hộ / Số điện thoại / Ngày đăng ký cúng / Địa chỉ / Ghi chú".
- Ngoài ra gốc **có** sắp xếp (`IntegratedSorting` + `SortingState`, `:95-98,126`) và **có** dòng lọc theo cột nối server (`TableFilterRow` placeholder "Tìm kiếm", `onFiltersChange={this.props.filterCustomer}` → `Home/index.js:339-345` map `chuHo→name`, `cellphone→phone`, debounce 700 ms `:120`).
- ⇒ Câu "Next không sort/filter server" trong MATRIX cũng cần sửa: Next **có** tìm kiếm text server (`q`) + phân trang `limit/offset` (`households.js:44,60`), **không** có sort theo cột và không có lọc theo số điện thoại.
- Nhãn B1 giữ **MODIFIED** (khác mô hình hiển thị: card list vs bảng có cột/sort/filter).

### 3.2 B10 — 6 tab trong hộ (MATRIX ghi sai tab thứ 6)

- `MATRIX.md` ghi: "Tín chủ / Địa chỉ / Cúng / Chính tiến / Gia tiên / **Tùy chỉnh**".
- Mã gốc `components/ThongTinSo/TabContainer.js:56-107` khai **6 mục SideNav**, đúng thứ tự:
  `ttc` **Thông tin chung** · `tc` **Tín chủ - Gia quyến** · `dc` **Địa chỉ** · `cung` **Cúng** · `ct` **Chính tiến** · `gt` **Gia tiên**. Mặc định `tc` (`:56`, `ThongTinSo/index.js:65`).
- ⇒ Không có tab "Tùy chỉnh" trong hộ; "Tùy chỉnh cúng" là **thanh hành động trên màn In** (`PrintPage/index.js:253-255`).
- Next hiện có **7 tab**: Tín chủ / Địa chỉ / **Cung** / Thông tin chung / Chính tiến / Gia tiên / **Bản sớ** (`households.js` `TABS`).
  - Lỗi chính tả: nhãn **"Cung"** phải là **"Cúng"**.
  - Tab "Bản sớ" là **ADDED** (gốc không có trong hộ; gốc chọn sớ ở màn In).
- Nhãn B10 giữ **PARTIAL** nhưng lý do đổi: thứ tự khác, thêm tab, sai nhãn — không phải "tab 6 khác bản chất".

### 3.3 C1 — "màn chọn in 6 tab" (MATRIX mô tả sai cấu trúc)

- `MATRIX.md` ghi: "Màn chọn in: 6 tab (Chọn hộ / Chọn sớ / Xem trước / Cài đặt in / Sửa hộ / Lịch sử…)".
- Mã gốc `PrintPage/index.js:245-283`: **không có 6 tab**. Đó là **thanh hành động con** gồm 5 mục:
  `Chọn lòng sớ` · `Tùy chỉnh cúng` · `Xem trước` · `In ngay` · `In danh sách`,
  cộng mục thứ 6 **chỉ hiện khi `tabActive===2`** (đang xem trước): `Sửa thông tin hộ gia đình` (`:273-281`).
  Chỉ có **2 pane** thực sự: `tabActive===0` → `TabSelectTemplate` (`:374-376`), `tabActive===2` → `TabPreview` (`:377-384`).
- ⇒ Sửa C1 thành: "Màn In sớ: thanh hành động 5 mục + 1 mục theo ngữ cảnh; 2 pane (chọn lòng sớ / xem trước); không có tab cài đặt in, không có tab lịch sử".
- Nhãn C1 giữ **MISSING** ở Next (không có màn In trung tâm), nhưng mô tả phải đúng.

### 3.4 Các nhãn khác cần siết

- **EXACT chỉ đúng trong phạm vi bằng chứng.** Ví dụ C11/C22/C26/C27 EXACT nghĩa là "cùng tồn tại và cùng ngữ nghĩa theo mã", **không** có nghĩa "giao diện giống" — vì **0 ảnh chụp app gốc** (`BLIND-SPOTS.md` §1).
- **BROKEN phải tách 2 loại**:
  - BROKEN-reproduced: đã tái hiện được trên Next (ví dụ job kẹt `claimed` không có sweeper — quan sát được bằng mã + trạng thái DB).
  - BROKEN-inferred: suy ra từ mã, **chưa** tái hiện (E6 Enter đóng dialog và mất dữ liệu; E7 ESC xoá dialog không hỏi). Hai mục này phải ghi `[I]` và có test tái hiện trước khi sửa.
- **API nội bộ print agent không cần UI**: `POST /print/agent/claim`, `POST /print/jobs/:id/result`, `GET /print/jobs/:id/pdf` do print agent gọi (`packages/print-agent/src/agent.mjs`), không phải chức năng người dùng. Chúng nằm trong nhóm "HIDDEN" là **đúng thiết kế**, không phải thiếu UI. Chỉ `GET /templates/:id/rules|payload` và `DELETE /overrides/:templateId` là loại "backend có, UI thiếu" thật.
- **97 dòng MATRIX là dữ liệu tham chiếu, không phải checklist đưa tất cả về EXACT.** Mục tiêu là 6 trục chất lượng ở `A. PRODUCT-PRINCIPLES` §3.

---

## 4. Tổng hợp ma sát — 6 phát hiện

| ID | Phát hiện | Bằng chứng | Ảnh hưởng |
|---|---|---|---|
| F1 | Nhập liệu 20 tín chủ đắt gấp ~2,5 lần gốc | T3 | Người nhập liệu là người dùng nhiều giờ nhất |
| F2 | In hàng loạt mất hoàn toàn mô hình "tick là in" | T6 | Chặn đúng năng lực khách hàng cần nhất (mùa cao điểm) |
| F3 | Sửa chữ Hán–Nôm phải rời preview, 2 lần đổi ngữ cảnh | T8 | Chính là công việc của thầy; sửa gấp là tình huống thật |
| F4 | Không có Undo/Redo dùng được (gốc chỉ có 10 bước qua chuột phải, RAM-only); Next không autosave | T15/T16 | Sửa nhầm = mất dữ liệu; người mới sợ bấm |
| F5 | Không có override theo lần in (nơi cúng/địa chỉ/số bản) | T13 | Buộc sửa dữ liệu gốc hoặc in sai địa chỉ |
| F6 | Job in kẹt vĩnh viễn, không phân biệt "đã gửi" và "đã in" | T9/T10 + `app.mjs:1059-1070` | In trùng hoặc mất việc, không ai biết |

Giải pháp cho F1–F6 nằm ở `D. WORKFLOW-REDESIGN.md` (F1, F3, F4, F5) và `E. PRINT-SCALE-DESIGN.md` (F2, F6).

---

## 5. Số đo mới (dùng cho thiết kế in)

Đo trên máy hiện tại (Windows, API 127.0.0.1:3110, Mongo 7102, Chrome hệ thống), mẫu Phúc Thọ `504` qn, khổ A3s, 1 trang/1 sớ:

| Phép đo | Kết quả | Nguồn |
|---|---|---|
| PDF 1 trang, các lần sau (warm) | **660 / 635 / 996 / 589 ms** — trung vị **660 ms** | `pdf-latency.json` (đo 2026-11-27) |
| 8 trang tuần tự | 5.826 ms → **728 ms/trang → 82 trang/phút** | `pdf-throughput.json` |
| 8 trang song song (cùng 1 tiến trình Chrome) | 3.355 ms → **419 ms/trang → 143 trang/phút** | `pdf-throughput.json` |
| Kích thước PDF 1 trang A3s | 135.609 B | `pdf-latency.json` |
| Kích thước HTML 1 sớ A3s | ~756 KB (chuỗi) | `tests/api/render.e2e.test.mjs` assert |
| Kích thước base64 nền giấy nhúng trong mỗi HTML | 130.307 ký tự (~95 KB) | `template.js` emit + đo |

**Suy ra (ước lượng có cơ sở)**: 1.000 trang ≈ 7–12 phút render nếu 1 worker; 5.000 trang ≈ 35–61 phút. Nhưng tốc độ **in thật** của máy A3s/A2 trên LAN thường thấp hơn nhiều ⇒ **máy in là điểm nghẽn**, không phải render. Kết luận này phải kiểm bằng benchmark trên máy in thật (chưa có) — xem `E. PRINT-SCALE-DESIGN.md` §7.

---

## 6. Điều chỉnh cách hiểu "parity"

Phân biệt 4 loại, không gộp:

1. **Data parity** — cùng dữ liệu vào, engine sinh cùng nội dung chữ. Đã có bằng chứng một phần (golden 10/10, L1/L2 737 PASS) nhưng baseline do chính candidate sinh (`REF-STALENESS.md`, `TEAM-re-runtime` Q4) ⇒ **không** dùng để khẳng định khớp gốc; cần reference độc lập.
2. **Visual parity** — nhìn giống. **UNVERIFIED 100%** vì không có ảnh gốc; hiện chỉ có số liệu pixel của Next (`yellowShare 0.3568`) và md5 asset khớp bundle.
3. **Behavioral parity** — cùng thao tác cho cùng kết quả. Có bằng chứng theo mã (bảng UC), nhưng **không phải mục tiêu** — Next được phép tốt hơn.
4. **Print parity** — bản in giấy giống bản gốc. **UNVERIFIED**; gốc không bật `printBackground`, cắt trang 2+ (`pageRanges:[1]`). **Sửa so với bản trước**: Next bật `printBackground:true` nhưng **cờ này vô hiệu** — đo 2 PDF (cùng HTML, khác cờ) đều `yellowShare = 0,0`, `computedBackgroundImage = "none"` `[V]` (`docs/product/print-background-test.json`) ⇒ cả hai bản đều in trên giấy trắng nền; muốn in nền phải chèn CSS server-side (năng lực mới). Xem `H. DESIGN-REVIEW.md` §0.1, §C.3.

---

## 7. Kết luận audit

- Next hiện tại **không** "gần đủ": thiếu mô hình in hàng loạt, thiếu nhập liệu nhanh, thiếu override theo lần in, thiếu Undo — tức thiếu đúng những việc chiếm nhiều thời gian nhất của người dùng.
- Gốc **không** phải chuẩn UX: nhập liệu tốt nhưng điều hướng rời rạc, undo chỉ 10 bước qua chuột phải, tạo rác dữ liệu (hộ rỗng), không có lịch sử in.
- Vì vậy thiết kế mới phải **lấy hành vi tốt của gốc** (nhập tại lưới, tick-là-in, sửa trên preview) **và** bỏ mô hình màn hình của gốc.
