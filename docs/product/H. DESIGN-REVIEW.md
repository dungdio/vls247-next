# H. DESIGN REVIEW — phản biện, sửa lỗi tài liệu, roadmap V2

Trạng thái: **chỉ tài liệu** — không sửa `packages/**`, không migration, không đổi DB, không gọi license server.
Ngày: 2026-11-27. Nhãn bằng chứng: `[V]` VERIFIED (đọc mã/chạy thử được), `[I]` INFERRED, `[?]` UNVERIFIED.

Mục đích: trả lời chỉ thị review — sửa mâu thuẫn, sửa giả định sai, làm rõ chỗ thiếu bằng chứng, chỉnh roadmap, và chốt danh sách quyết định cần chủ sản phẩm duyệt.

---

## 0. Ba phát hiện làm đổi kết luận cũ

### 0.1 `printBackground` là cờ vô hiệu trong pipeline hiện tại `[V]`

Thí nghiệm: cùng một HTML preview (mẫu 504, hộ `Hộ Phúc Thọ 202611260428`, A3s), cùng Chrome, chỉ khác cờ.

| Cờ | File | Byte | yellowShare | whiteShare |
|---|---|---|---|---|
| `printBackground: true` | `docs/product/evidence/bg-true.pdf` | 62.133 | **0,0** | 0,9719 |
| `printBackground: false` | `docs/product/evidence/bg-false.pdf` | 62.130 | **0,0** | 0,9719 |

`computedBackgroundImage` trong trang in = `"none"` `[V]` (`docs/product/print-background-test.json`).

Nguyên nhân `[V]`: CSS `background-image` **chỉ** được `editor.min.js` gán ở client preview. `packages/api/src/pdf.mjs:87-104` chỉ bọc `@font-face`, `page.goto(file://)`, `emulateMedia({media:'print'})`, `page.pdf({printBackground:true})` — không có luật CSS nào vẽ nền giấy lên `#vlscontent`.

Hệ quả:
- Bỏ hẳn giả định "Next in nền, gốc không". Cả hai bản in ra **giấy trắng**; nền vàng là hiệu ứng **màn hình**.
- Muốn in nền lên giấy trắng = **năng lực mới phải thiết kế** (chèn CSS + asset vào HTML server-side), không phải bật cờ.
- Quyết định `printBackground` không còn là quyết định kỹ thuật cấp bách; quyết định thật là **chế độ giấy** (xem §C.3).

### 0.2 Undo/Redo gốc: có thật, nhưng rất hẹp `[V]`

| Câu hỏi | Trả lời |
|---|---|
| Có thư viện? | Có — `src-renderer/app/core/UndoRedo.js` |
| Được kích hoạt? | Có — mỗi tab dữ liệu một instance cấp module (`NewTabTinChu/reducer.js:167`, `NewDiaChi/reducer.js:76,87`, `NewTabChinhTien/reducer.js:88,98`, `NewTabCung/reducer.js:204,212`, `NewTabGiaTien/reducer.js:92,103`) |
| Người dùng truy cập được? | **Chỉ chuột phải trên lưới** → `'Hoàn tác'` / `'Hủy hoàn tác'` (`NewTabTinChu/index.js` ~char 14940). Không có Ctrl+Z (`grep ctrlKey\|metaKey\|keyCode` trong `containers/ThongTinSo` = 0) |
| Phạm vi | **Toàn bộ `tableData` của tab**, không phải 1 ô |
| Sau autosave? | Undo chỉ đổi state client; autosave kế tiếp ghi lại **các dòng trong `rowsModify`** ⇒ trạng thái sau undo **được ghi lên server**, không atomic |
| Giới hạn | `take([data, ...this.steps], 10)` ⇒ **10 bước**, mất khi reload (RAM) |

⇒ Sửa cả hai phía: `C. T16` (đang nói "không có") và `F. D4` (đang nói "có core", thiếu hạn chế).

### 0.3 Từ điển gốc có quản trị đầy đủ `[V]`

`containers/TaiNguyenPage/TabTuDien/index.js` (29.216 ký tự), 12 loại (`TabTuDien/config.js`), 13 API client; có thêm/sửa/xoá thật:

| Việc | Bằng chứng |
|---|---|
| Sửa | `openModalUpdateTuDien` (:285) + `components/UI/Dialog/AddEditTuDien.js` (qn/nom/name + cờ xhType, htType…) |
| Xoá | `confirmDeleteTuDien` (:455) hỏi `Thầy có chắc chắn muốn xóa từ "${qn}"?` → `deleteTuDien` (:462) → API riêng từng loại → `router.js:67 app.delete('/tu-dien')` |
| Thêm | `components/UI/Dialog/AddTuDien.js`, tái dùng ngay trong `NewDiaChi/index.js:446` (`openModalAddTuDien('diachi', …)`) |

⇒ `F. D14 = NEEDS EVIDENCE` là **sai**; đổi thành RESTORE (có bằng chứng). Và vì sao quan trọng: sửa Nôm/Họ tên/Nơi cúng/Xưng hô **ảnh hưởng trực tiếp chữ trên sớ** lần render sau ⇒ đây là năng lực nghiệp vụ, không phải "tiện ích".

---

## A. Những mâu thuẫn đã sửa

| Tài liệu cũ | Kết luận cũ | Bằng chứng | Kết luận mới | File đã cập nhật |
|---|---|---|---|---|
| `C. UX-FRICTION-AUDIT.md` T16 | Gốc "không có Undo/Redo" | `core/UndoRedo.js`; menu chuột phải `'Hoàn tác'` `[V]` | Gốc **có** undo/redo 10 bước, theo tab, chỉ qua context menu, RAM-only, không Ctrl+Z; undo bị autosave ghi đè | C |
| `F. DECISION-MATRIX.md` D4 | "Có UndoRedo core" (không nêu hạn chế) | như trên `[V]` | RESTORE nhưng phải **tốt hơn gốc**: phím tắt, nhiều bước hơn, undo sau autosave an toàn, hiển thị trạng thái | F |
| `F. DECISION-MATRIX.md` D14 | Từ điển 12 loại "chưa rõ có quản trị" | `TabTuDien/index.js` + `router.js:67` `[V]` | Gốc **có** CRUD 12 loại; Next thiếu hẳn UI ⇒ RESTORE | F, `UI-PARITY/MATRIX.md` (D3) |
| `C`/`E` (số đo) | "cold 1.947 ms" không có trong JSON | `pdf-latency.json` chỉ có 660/635/996/589 `[V]` | Bỏ số 1.947 khỏi tài liệu; mọi số phải trích từ file đo có timestamp | C, E, README |
| `E` §2 | Ngụ ý `printBackground:false` đủ để bỏ nền | §0.1 `[V]` | Nền không hề được vẽ ở PDF; cờ vô hiệu; phải thiết kế chế độ giấy | E, F (D5) |
| `D` §10 | "100 hộ = 3 thao tác" | Chỉ đúng khi đã có nhóm/bộ lọc chọn tất cả `[I]` | Đổi thành 3 kịch bản riêng: (a) chọn theo bộ lọc, (b) chọn 100 dòng riêng lẻ, (c) chọn 100 dòng bằng Shift-range | D |
| `README` | "đã khôi phục/đã nghiệm thu" ở vài dòng | Không có văn bản chấp thuận của anh | Đổi sang "đã sửa + có bằng chứng kỹ thuật; **chờ anh nghiệm thu**" | README |

---

## B. Những thiết kế được giữ (và vì sao)

| Giữ | Vì sao |
|---|---|
| B1 Workspace theo công việc (không theo module CRUD) | Khớp cách thầy làm việc: một hộ → nhập → xem → in, không nhảy màn |
| B2 Danh sách hộ có sort/lọc/chọn nhiều | Vừa khôi phục năng lực gốc (sort cột, lọc theo cột), vừa là đầu vào của in hàng loạt |
| B3 Lưới nhập + autosave có trạng thái + undo | Giữ ưu điểm thực dụng của gốc (nhập nhanh), bỏ nhược điểm (mất dữ liệu, undo ẩn) |
| B5 Soạn sớ cùng ngữ cảnh + sửa chữ trên preview | Gốc không làm được; đây là lợi thế rõ rệt, đo được (6 → 2 thao tác) |
| B6 Đợt in = danh sách dòng tường minh, không tích Descartes | Chặn sinh bản ngoài yêu cầu; mỗi dòng là một ý định in thật |
| B7 Profile giấy theo máy in/loại giấy | Cần vì hai chế độ giấy cho ra kết quả khác nhau hoàn toàn |
| "Không khôi phục" (NotFoundPage, hộ rỗng, tab ẩn, prop chết, Handsontable) | Lỗi/thiết kế tồi của gốc, không phải năng lực |

---

## C. Những thiết kế phải sửa

### C.1 Xác nhận trạng thái in hàng loạt — thiết kế lại

Vấn đề với bản E cũ: nếu hệ thống không biết đã in hay chưa, ép xác nhận **từng lá** là vô dụng với 1.000 lá.

Thiết kế mới — **ba tầng bằng chứng, mặc định không hỏi từng lá**:

| Tầng | Bằng chứng | Kết luận được phép | Không được nói |
|---|---|---|---|
| M1 | Spooler **nhận** job (job xuất hiện trong queue, `Get-PrintJob`) | `accepted` | "đã in xong" |
| M2 | Job rời queue + driver/printer có bộ đếm trang tăng (chỉ một số driver) `[I]` | `likely-printed` | "chắc chắn đã ra giấy" |
| M3 | Người dùng xác nhận **một khoảng liên tục** (không phải từng dòng) | `confirmed` | — |

Trạng thái item (state machine rút gọn):

```
draft → ready → queued → rendering → rendered → submitting → accepted ─┬→ likely-printed → confirmed
                                                     │                 └→ failed(reason)
                                                     └→ unknown  (spooler không trả lời / app chết giữa lúc gửi)
```

Quy tắc:
- `unknown` **chỉ** phát sinh khi mất kết nối/app chết **giữa** lúc gửi job — không phải trạng thái mặc định.
- Không auto-retry item ở `accepted`/`likely-printed`/`unknown`. Chỉ auto-retry `failed` khi lỗi thuộc loại "chưa tới spooler" (ví dụ: agent không online, file PDF chưa tạo).
- UI nhóm theo **dải liên tục**: "600 lá chưa gửi · 380 đã nhận · 20 chưa rõ" + 3 nút cho nhóm 20: `In lại nhóm này` / `Đánh dấu đã in` / `Bỏ qua`. Không hiện 1.000 checkbox.
- Tiến độ hiển thị theo **4 con số tuyệt đối** trên, không hiện "% hoàn thành" gộp (gộp là nói dối).
- Nhiều bản sao: mỗi bản sao là **item riêng** với `copyIndex` 1..n ⇒ không in thừa/thiếu.
- Pause khi máy in đang chạy: chỉ **ngừng gửi item mới**; item đã gửi vẫn đi tiếp (không huỷ job của OS — không kiểm soát được).
- Cancel: `cancelled` chỉ cho item chưa gửi.

### C.2 Idempotency — tách 5 danh tính

Bản E cũ dùng `contentSha256` trong key ⇒ **sai**: hai lần in cùng nội dung là hai ý định hợp lệ.

| Danh tính | Khoá | Dùng để |
|---|---|---|
| Request identity | `itemId` (UUID client sinh khi thêm dòng) | định danh ý định in |
| Copy identity | `(itemId, copyIndex)` | phân biệt bản sao hợp lệ |
| Attempt identity | `attemptId` (UUID mỗi lần gửi) | **chống trùng do retry** |
| Content identity | `contentSha256` | hiển thị "nội dung giống X", audit — **không** dùng để từ chối |
| Reprint identity | `reprintOf: itemId` + `reason` | in lại có chủ đích, ghi audit |

Luật: server **chỉ** từ chối khi `attemptId` đã tồn tại (idempotent submit). Không bao giờ từ chối vì nội dung trùng. In lại = `attemptId` mới + `reprintOf`.
Vòng đời: item `ready` giữ tối đa 7 ngày, sau đó `expired` (chưa gửi); item đã gửi giữ vĩnh viễn trong lịch sử (chỉ số, không giữ PDF bytes > 30 ngày nếu không cần).

### C.3 Profile giấy — làm sớm, tối thiểu, an toàn

Đồng ý với anh: in hàng loạt **không được nghiệm thu** khi chưa có cấu hình giấy.

Thiết kế tối thiểu (đưa vào increment in, không đợi increment sau):

```
paperProfile {
  id, name,
  printerId?,            // gắn theo máy in nếu có
  paperKey: 'A3s'|'A2'|'A3'|'long'|'super_long',
  mode: 'preprinted' | 'blank',   // giấy sớ in sẵn | giấy trắng
  offsetXMm, offsetYMm,           // hiệu chuẩn vị trí (mặc định 0)
  scale: 1.0,                     // hiệu chuẩn co giãn (mặc định 1.0)
  isDefault: boolean
}
```

- **Không mặc định ngầm** `blank` hay `preprinted`: onboarding **bắt chọn một lần** (2 nút, kèm ảnh minh hoạ giấy sớ vs giấy trắng), lưu theo máy in.
- Trước khi cho in > N lá với profile mới: **in thử 1 lá** và bắt xác nhận "vị trí chữ đúng trên giấy này".
- Preview **luôn** hiện nền giấy (mô phỏng), kèm toggle "xem như giấy trắng" và badge rõ chế độ hiện hành — để không ai in đè nền lên giấy sớ.
- `mode='blank'` mới là lúc bật năng lực mới: chèn CSS nền (asset 5 JPEG + `background-size:cover`) vào HTML **server-side**, đo lại pixel (kỳ vọng yellowShare > 0,3) — hiện tại là **0,0** `[V]`.
- Khi chưa in thử máy thật: mọi tuyên bố "đúng vị trí" giữ mức `[?]`.

Bỏ khỏi phạm vi cấp bách: hiệu chuẩn nâng cao (scale/offset per printer) → increment riêng sau, nhưng **schema phải có sẵn** để không migration đau.

### C.4 Workspace và thứ tự triển khai

Đồng ý: không để workspace ở cuối. Nhưng cũng không xây framework lớn khi chưa đủ nghiệp vụ.

Cách cân bằng: **khung tối thiểu (W0) ở increment đầu**, mỗi increment sau chỉ **đổ thêm một nhiệm vụ vào khung**, không mở màn mới rời rạc.

W0 gồm (nhỏ, làm được trong 1 increment):
- 1 route duy nhất `#/w/<id>` — vùng làm việc, không phải 6 màn rời.
- 3 vùng co giãn: danh sách (trái) · nội dung (giữa) · ngữ cảnh/preview (phải); **preset** chứ không cố định tỉ lệ: `nhập` (60/40/0) · `soạn` (25/0/75) · `in` (35/65/0).
- 1 thanh lệnh theo nhiệm vụ (đổi theo tab đang mở), 1 breadcrumb, không nút "quay lại" trùng.
- Giữ lựa chọn khi đổi vùng (selection store tối thiểu).
- Trạng thái lưu/in luôn hiện ở góc (autosave: `đã lưu 14:32` / `đang lưu` / `lỗi`).

Điều **không** làm ở W0: kéo-thả panel tự do, multi-window, theming.

### C.5 Snapshot / override / draft — phân biệt rõ

| Loại | Ví dụ | Bất biến? | Ghi chú |
|---|---|---|---|
| Dữ liệu tham chiếu | hộ, tín chủ, địa chỉ, từ điển, mẫu sớ | Không | sửa được, ảnh hưởng lần render **sau** |
| Override theo hộ+mẫu | `soOverrides` (sửa 1 chữ cho riêng hộ) | Không | thuộc "ý định", không thuộc "bản đã in" |
| Draft của đợt | dòng đợt chưa gửi | Không | đọc lại dữ liệu sống tại thời điểm render |
| Snapshot của item đã gửi | `snapshotJson` + `contentSha256` | **Có** (freeze) | in lại dùng đúng snapshot cũ, không đọc lại DB |

Luật chống sai:
- Item `ready` chưa gửi: nếu dữ liệu nguồn đổi ⇒ đánh dấu `stale` + hiện "dữ liệu hộ đã thay đổi sau khi thêm vào đợt — render lại?" (không tự render lại ngầm).
- Item đã gửi: sửa hộ **không** đổi bản đã in; muốn bản mới ⇒ tạo item mới (reprint).
- Sửa chữ trên preview của một item ⇒ ghi vào override **theo item** (không đụng mẫu chung, không đụng hộ khác).

### C.6 Autosave và Undo/Redo

Đồng ý: không giữ form+modal; nhưng undo phải an toàn hơn gốc.

Luật đề xuất:
- Autosave **theo dòng** (giống tinh thần gốc: chỉ gửi dòng đã sửa), có debounce 400–600 ms, trạng thái hiển thị, và `rev` optimistic concurrency (đã có: 409 CONFLICT).
- Undo **theo hành động người dùng**, không theo snapshot cả bảng: mỗi sửa ô/dòng = 1 entry; giữ ≥50 bước (hơn gốc 10), có Ctrl+Z / Ctrl+Shift+Z.
- Undo phải ghi **ngược lên server** bằng PATCH ngược (không chỉ đổi state), và nếu gặp 409 thì dừng + báo "dòng này đã bị sửa ở nơi khác".
- Ranh giới: undo không vượt qua mốc "đã gửi in" (item đã in thì không undo được nội dung — phải reprint).
- Xoá dòng = soft delete + undo khôi phục được (khác gốc: xoá là mất).

### C.7 Đo UX — minh bạch phương pháp

Thay mọi con số "N thao tác" bằng bảng có **điều kiện**:

| Bối cảnh | Trạng thái đầu | Cách chọn | Số click | Số lần đổi ngữ cảnh | Số lần gõ lại | Ghi chú |
|---|---|---|---|---|---|---|
| 100 hộ in 1 mẫu — theo bộ lọc | đã lọc sẵn | "chọn tất cả kết quả" | 3 | 1 | 0 | con số cũ chỉ đúng ở đây |
| 100 hộ in 1 mẫu — chọn tay | danh sách đầy đủ | Shift-range | ~6 | 1 | 0 | `[I]` |
| 100 hộ in 1 mẫu — chọn lẻ | không lọc | click từng dòng | ~103 | 1 | 0 | không được quảng cáo là 3 |

Nguyên tắc: một bước xác nhận thêm **được phép** nếu chặn hậu quả nghiêm trọng (in đè 1.000 lá) — không áp dụng máy móc "ít bước = tốt".

---

## D. Roadmap V2

Khác roadmap cũ ở 4 điểm: (1) workspace có từ I1 chứ không phải I8; (2) profile giấy tối thiểu nằm **trong** increment in, không tách ra sau; (3) mỗi increment ra **một luồng UI dùng được**, không có increment chỉ backend; (4) thêm I0 là bằng chứng fidelity, vì "golden PASS" không đủ.

| # | Tên | Nội dung | Đầu ra dùng được | Phụ thuộc |
|---|---|---|---|---|
| **I0** | Fidelity harness | thang bằng chứng F1–F6 (§0.4), bộ so sánh text/geometry/PDF-raster, bảng trạng thái theo mẫu | báo cáo "mẫu nào đạt mức nào", chạy lại được | — |
| **I1** | Workspace V0 + danh sách hộ | W0 (§C.4), danh sách hộ sort/lọc/chọn nhiều, mở hộ trong workspace | tìm hộ, chọn nhiều hộ, mở ngữ cảnh — dùng thật được | I0 (để biết cái gì đang đúng) |
| **I2** | Nhập liệu nhanh | lưới sửa tại chỗ tín chủ + autosave trạng thái + undo (Ctrl+Z, ≥50 bước, ghi ngược server) + soft delete | thêm/sửa 20 tín chủ không mở modal, không nút Lưu | I1 |
| **I3** | In hàng loạt V1 | chọn nhiều → đợt; snapshot freeze; queue render theo lô; agent lease + sweeper; profile giấy tối thiểu (onboarding + in thử 1 lá); 4 con số tiến độ; pause/resume/cancel; nhóm `unknown` | in 100–500 lá trên giấy sớ in sẵn, có kiểm soát | I1, I2 |
| **I4** | Lịch sử & in lại | lịch sử phân trang/lọc, reprint từ snapshot, audit attempt, cảnh báo dữ liệu bẩn (420/1132 ngày cúng không phải số) chặn ở mức item | tra cứu "hộ này in gì, khi nào", in lại đúng bản cũ | I3 |
| **I5** | Soạn sớ trong ngữ cảnh | preview cạnh dữ liệu, sửa chữ theo ô, diff trước/sau, in lại item | sửa 1 chữ Hán–Nôm rồi in, không rời màn | I2, I4 |
| **I6** | Từ điển & ngạch sớ | UI CRUD 12 loại từ điển, ngạch sớ riêng của tín chủ, ảnh hưởng hiển thị rõ | sửa Nôm/Họ tên/Nơi cúng → lần render sau đổi đúng | I2 |
| **I7** | Giấy trắng & hiệu chuẩn | `mode='blank'` chèn nền server-side, wizard hiệu chuẩn offset/scale, benchmark 100/500/1.000/5.000 | in nền lên giấy trắng, số đo thật | I3 |
| **I8** | Nền tảng khác | Web tra cứu/duyệt (không in), macOS print agent | dùng trên mac | I3–I7 |

Mỗi increment khi nghiệm thu phải chỉ rõ nó đang ở mức nào: **prototype UX** (chưa nối API) / **UI nối API** (chạy được trên dữ liệu thật) / **đã nghiệm thu trên máy thật** (có in giấy khi liên quan in).

Đường tới hạn để có giá trị sớm: **I0 → I1 → I2 → I3**. I4–I7 có thể đổi thứ tự nếu anh ưu tiên khác; I8 chỉ sau khi Windows được nghiệm thu.

---

## §0.4 Thang bằng chứng fidelity (thay cho "golden PASS")

| Mức | Nghĩa | Trạng thái hiện tại |
|---|---|---|
| F1 | Engine cho ra output ổn định (không đổi giữa các lần) | **đạt nhưng tự tham chiếu** — `tests/golden/regen.mjs` sinh baseline từ chính candidate `[V]` |
| F2 | Khớp **chữ** với reference độc lập | đạt một phần: 1 mẫu (504), 1 hộ, 3 ngôn ngữ `[V]` |
| F3 | Khớp **bố cục** (vị trí ô, kích thước) | `[?]` chưa có reference hình học |
| F4 | Khớp **PDF raster** (pixel) | `[?]` |
| F5 | Khớp **bản in giấy thật** | `[?]` — chưa có máy in |
| F6 | **Anh nghiệm thu** theo mẫu/nhóm tín chủ | **chưa có** — không được viết "đã nghiệm thu" |

Không được nói "fidelity = 0 rủi ro vì không sửa engine": dữ liệu đầu vào, override, snapshot, cấu hình giấy và đường tạo job đều có thể làm sai bản sớ.

---

## E. Decision gates — chỉ những việc cần anh chốt

### G1. Chế độ giấy mặc định khi onboarding
- **A.** Hỏi một lần, không mặc định (khuyến nghị) — an toàn nhất, thêm 1 bước cho người mới.
- **B.** Mặc định `preprinted` (khớp gốc) — nhanh, nhưng ai dùng giấy trắng sẽ in ra sớ trắng nền.
- **C.** Mặc định `blank` — rủi ro in đè nền lên giấy sớ (tốn giấy thật).
- Ảnh hưởng nếu chọn khác: B/C đổi hành vi mặc định của I3; chặn I3 nếu chưa chốt. **Khuyến nghị A.**

### G2. Mức xác nhận khi in hàng loạt
- **A.** Tự động hoàn toàn (M1/M2), chỉ hỏi khi có nhóm `unknown` — khuyến nghị.
- **B.** Tự động + bắt xác nhận 1 lần cho mỗi đợt ("đã kiểm tra 5 lá đầu").
- **C.** Xác nhận theo khoảng cho mọi đợt > 100 lá.
- Chặn I3.

### G3. Lưu khách vãng lai
- **A.** Đến hết phiên (mất khi đóng app) + nút "lưu thành hộ" — khuyến nghị.
- **B.** Lưu 30 ngày (TTL) — cần lý do, không chọn chỉ vì dễ.
- **C.** Lưu đến khi người dùng xoá — tốt cho in lại, rủi ro dữ liệu cá nhân.
- Không chặn I3 (mặc định A), nhưng chặn I4 (lịch sử in của khách vãng lai).

### G4. Bố cục workspace
- **A.** Preset theo nhiệm vụ (nhập/soạn/in) + co giãn tay — khuyến nghị.
- **B.** 3 cột cố định mọi lúc.
- **C.** Tabs toàn màn.
- Chặn I1.

### G5. Phạm vi khôi phục đợt đầu
- **A.** Đúng đường tới hạn I0–I3 (khuyến nghị).
- **B.** Thêm I6 (từ điển) trước I3 — nếu thầy cần sửa Nôm gấp.
- **C.** Thêm I5 (sửa chữ trên preview) trước I3.
- Chặn thứ tự increment.

### G6. Ai được sửa từ điển
- **A.** Mọi tài khoản thầy (như gốc) — khuyến nghị, kèm audit ai sửa gì.
- **B.** Chỉ chủ hộ/tài khoản admin.
- Chặn I6.

---

## F. Acceptance scenarios

Mỗi kịch bản: điều kiện đầu · kết quả cần đạt · lỗi phải ngăn · cách đo.

**F1. Khách quen in một sớ.**
Đầu: hộ đã có 5 tín chủ, 1 mẫu, giấy sớ in sẵn. Đạt: ≤6 thao tác từ mở app đến lệnh in; preview hiện trước khi in; nền giấy hiển thị đúng chế độ. Ngăn: in nhầm khổ, in khi hộ rỗng, mất lựa chọn khi đổi tab. Đo: đếm click + thời gian, log thao tác.

**F2. Khách vãng lai in nhanh.**
Đầu: không có hộ. Đạt: nhập tên + năm sinh + giới tính + nơi cúng → in, **không** tạo hộ; có nút "lưu thành hộ". Ngăn: rác dữ liệu (không tạo hộ rỗng như gốc), mất dữ liệu khi đóng app giữa lúc in. Đo: số trường bắt buộc, số thao tác, số hộ rỗng tạo ra (phải = 0).

**F3. Nhập và sửa 20 tín chủ.**
Đầu: hộ rỗng. Đạt: nhập liên tục bằng bàn phím, autosave hiện trạng thái, Ctrl+Z hoàn tác ≥1 lần và **server cũng quay lại**; soft delete + khôi phục. Ngăn: mất dữ liệu khi Enter/ESC, ghi đè chéo giữa 2 tab. Đo: số lần mở modal (0), số click, kiểm tra DB sau mỗi bước.

**F4. Một hộ đi nhiều nơi, dùng nhiều mẫu sớ.**
Đầu: 1 hộ, 3 nơi cúng, 3 mẫu. Đạt: 3 item riêng, mỗi item đúng nơi cúng + đúng mẫu; không sinh tổ hợp thừa. Ngăn: tích Descartes mù, dùng sai nơi cúng. Đo: số item tạo ra = số ý định (3), đối chiếu text từng PDF.

**F5. Chọn 100 hộ in cùng mẫu.**
Đầu: 100 hộ thoả bộ lọc. Đạt: chọn theo bộ lọc + "chọn tất cả" ≤6 thao tác; đợt hiện 4 con số tiến độ; không có lá nào ngoài 100. Ngăn: in trùng khi retry, in thiếu, treo UI. Đo: số PDF tạo = 100, số bản in = 100, RAM đỉnh.

**F6. In 1.000 lá, tạm dừng và tiếp tục.**
Đầu: 1.000 item. Đạt: pause dừng gửi mới trong ≤2 s; resume tiếp đúng chỗ; không in lại phần đã `accepted`; nhóm `unknown` (nếu có) xử lý theo nhóm. Ngăn: in trùng, mất tiến độ khi restart, treo spooler. Đo: số item theo trạng thái trước/sau, thời gian, RAM/CPU, log agent.

**F7. Crash hoặc mất kết nối trong lúc in.**
Đầu: đợt 200 lá, kill agent giữa chừng. Đạt: sau restart, trạng thái từng item khôi phục đúng; item `unknown` được nhóm lại, không auto-in lại; `failed` retry được. Ngăn: in trùng, mất item, tiến độ ảo. Đo: so số liệu 4 nhóm trước/sau crash.

**F8. Sửa chữ ngay trên preview, không đổi mẫu chung.**
Đầu: item đã render. Đạt: sửa 1 ô chữ → chỉ item đó đổi; mẫu chung và hộ khác không đổi; in lại cho ra bản mới có chữ đã sửa; snapshot cũ vẫn đọc được. Ngăn: ghi vào template dùng chung, mất override khi in lại. Đo: so HTML/sha của mẫu trước-sau, so 2 hộ.

---

## G. Việc đã làm trong lượt này (bằng chứng)

| Việc | Bằng chứng |
|---|---|
| Đo `printBackground` 2 chiều | `docs/product/print-background-test.json`, `docs/product/evidence/bg-true.pdf`, `bg-false.pdf`, `scripts/dev/analyze-pdf-bg.py` |
| Xác minh Undo/Redo gốc | `src-renderer/app/core/UndoRedo.js`, `NewTabTinChu/{index,reducer}.js` |
| Xác minh quản trị từ điển | `src-renderer/app/containers/TaiNguyenPage/TabTuDien/index.js`, `src/server/router/router.js:67` |
| Xác minh autosave theo dòng | `NewTabTinChu/index.js:87-105` |
| Sửa tài liệu | C, F, E, D, G, README (xem bảng §A) |
| Ghi rõ ranh giới nền giấy ở hồ sơ Phúc Thọ | `docs/forensics/PHUC-THO-ACCEPTANCE.md` §1 (trạng thái CHƯA nghiệm thu) + §3 (nền chỉ ở preview, PDF `yellowShare = 0,0`) |

Điều **chưa** làm và không được cho là đã làm: in thử giấy thật `[?]`, đo 1.000–5.000 lá `[?]`, so khớp pixel với bản gốc `[?]`, nghiệm thu của anh `[chưa có]`.
