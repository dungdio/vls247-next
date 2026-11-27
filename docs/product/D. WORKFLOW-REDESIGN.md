# D. WORKFLOW-REDESIGN — thiết kế luồng làm việc cho VLS247 Next

> Trạng thái: **đề xuất để duyệt**. Không sửa code, không đổi DB.
> Mỗi đề xuất có đủ 7 mục theo yêu cầu: (1) vấn đề + người bị ảnh hưởng, (2) ví dụ cụ thể, (3) gốc và Next hiện tại xử lý thế nào, (4) giải pháp, (5) vì sao tốt hơn, (6) chi phí/rủi ro/hạn chế, (7) cách kiểm chứng và nghiệm thu.
> Số liệu: `C. UX-FRICTION-AUDIT.md`; số đo in: `docs/product/pdf-*.json`.

---

## 1. Nguyên tắc hình khối: **một bàn làm việc, ba vùng, một thanh lệnh**

Không dùng mô hình "mỗi chức năng một màn" của gốc, cũng không dùng mô hình "mỗi việc một tab + modal" của Next hiện tại. Dùng **workspace theo công việc**:

```
┌───────────────────────────────────────────────────────────────────────────┐
│  Thanh lệnh: [Tìm hộ…]  [+ Hộ] [In nhanh]   Đợt in: 12 dòng · 3 lỗi  [In] │
├───────────────┬───────────────────────────────────┬───────────────────────┤
│  VÙNG 1       │  VÙNG 2                           │  VÙNG 3               │
│  Nguồn dữ     │  Nơi làm việc                     │  Xem trước / Đợt in   │
│  liệu          │                                   │                       │
│  • Hộ (tìm,   │  • Lưới tín chủ (sửa tại ô)       │  • Tờ sớ (zoom, sửa   │
│    lọc, chọn  │  • Hoặc Đợt in (bảng dòng)        │    chữ tại chỗ)       │
│    nhiều)     │  • Hoặc Cài đặt in                │  • Hoặc tiến độ in    │
│  • Mẫu sớ      │                                   │  • Hoặc lịch sử       │
└───────────────┴───────────────────────────────────┴───────────────────────┘
```

- **Vùng 1** chọn *làm cho ai* và *in mẫu gì* (hộ, mẫu sớ, bộ sớ). Cố định, hẹp, luôn hiện.
- **Vùng 2** là nơi *nhập/sửa* — đổi nội dung theo việc đang làm (lưới tín chủ, bảng đợt in, cài đặt in).
- **Vùng 3** là nơi *kiểm và xuất* — xem trước tờ sớ, hoặc tiến độ in, hoặc lịch sử.
- **Thanh lệnh** giữ 3 hành động toàn cục: tìm, tạo mới, in. Trạng thái đợt in luôn hiện ở đây (P7 trong `A`).

Ba vùng này **không phải 3 tab**: chúng cùng hiện, cùng ngữ cảnh, và co giãn được. Tab chỉ dùng bên trong vùng 2/3 khi hai việc loại trừ nhau (ví dụ: "Bảng tín chủ" vs "Đợt in" — nhưng ngay cả khi đó, vùng 1 và thanh lệnh vẫn giữ nguyên).

---

## 2. Đánh giá mô hình "Đợt công việc / Đợt in" (theo yêu cầu mục 4)

### 2.1 Ba phương án

| | **PA-A: Hộ là trung tâm** (Next hiện tại, mở rộng) | **PA-B: Đợt in là trung tâm** (đề xuất trong chỉ đạo) | **PA-C: Lai — Hộ là nguồn, Đợt in là phiên làm việc** (khuyến nghị) |
|---|---|---|---|
| Đơn vị làm việc | Hộ | Đợt in (chứa nhiều yêu cầu) | Đợt in = **tập chọn tạm**, dòng trỏ tới hộ hoặc dữ liệu vãng lai |
| Nhập dữ liệu hộ | tại hộ | trong đợt hoặc trong hộ | tại hộ (vùng 2), đợt chỉ tham chiếu |
| In 1 sớ | 8 tương tác | 3–4 | **3–4** |
| In 50 hộ | 300 | 3–4 | **3–4** |
| Khách vãng lai | phải tạo hộ | dòng đợt không cần hộ | **dòng đợt loại `walkin`** |
| Override theo lần in | không có chỗ | thuộc dòng đợt | **thuộc dòng đợt** |
| Rủi ro phức tạp | thấp nhưng thiếu năng lực | **cao**: đợt thành aggregate root, dễ sinh mô hình dữ liệu thứ hai song song với hộ | trung bình: đợt là **thực thể nhẹ, có vòng đời ngắn** |
| Rủi ro dữ liệu | sửa hộ ảnh hưởng mọi lần in | sửa đợt không ảnh hưởng hộ (tốt) | như PA-B, cộng snapshot freeze |

### 2.2 Phản biện đề xuất "đợt công việc" (theo yêu cầu được phản biện thẳng)

1. **Nếu "đợt" trở thành nơi lưu dữ liệu khách** (tên, tuổi, địa chỉ trong đợt), ta có **hai nguồn sự thật**: hộ và đợt. Sửa tên ở hộ, đợt cũ vẫn tên cũ; xoá hộ, đợt mồ côi. Đây đúng là loại lỗi đã thấy ở dữ liệu gốc (19.963 người mồ côi `[V]`). ⇒ **Đợt không được chứa bản sao dữ liệu hộ**; nó chỉ chứa *con trỏ + override + snapshot tại thời điểm in*.
2. **"Đợt" như một thực thể lưu lâu dài** (mở lại tuần sau) thêm khái niệm người dùng phải học, thêm migration, thêm phân quyền, thêm UI quản lý. Chưa có bằng chứng người dùng cần (`B` §Điểm chưa xác minh). ⇒ Giai đoạn 1: đợt là **phiên làm việc tự lưu**, không phải "dự án". Chỉ khi có ≥2 người dùng thật yêu cầu mới nâng thành thực thể có tên.
3. **"Đợt" đúng chỗ khi**: một lần in gồm nhiều dòng khác nhau (UC6/UC7/UC8) và cần theo dõi tiến độ/lỗi theo dòng (UC10). Đó là **hàng đợi in**, không phải nơi quản lý khách hàng.
4. **Tích Descartes mù là lỗi phải tránh**: gốc in `families × longSoIds` không có ngoại lệ `[V]`. Đợt phải là **danh sách dòng tường minh** (mỗi dòng = hộ|walkin × mẫu × nơi cúng × nhóm tín chủ × số bản), sinh ra bằng thao tác "nhân bản dòng" chứ không tự nhân.

**Kết luận**: chọn **PA-C**. Đợt in = *hàng đợi công việc có cấu trúc dòng*, lưu bền, nhưng **không sở hữu dữ liệu khách**.

---

## 3. Đề xuất P-D1 — Nhập tín chủ trực tiếp trên lưới, autosave + Undo

1. **Vấn đề**: nhập 20 tín chủ tốn ~100 thao tác (T3) vì mỗi người phải mở dialog, chọn giới tính, chọn xưng hô, bấm Lưu. Người bị ảnh hưởng: phụ việc/thầy nhập danh sách — người dùng nhiều giờ nhất. Không có Undo (T16) nên sửa nhầm là mất.
2. **Ví dụ**: hộ có 18 người, cần nhập họ tên + năm sinh + giới tính + xưng hô. Hiện tại: 18 lần mở dialog. Sau: 18 dòng, gõ liên tục, Enter xuống dòng, Tab sang cột.
3. **Gốc**: Handsontable, sửa tại ô, autosave từng ô, thêm dòng bằng menu chuột phải `[V]`; không Undo, không chỉ báo trạng thái lưu. **Next**: form trong dialog + nút Lưu `[V]`.
4. **Giải pháp**:
   - Lưới có 8 cột: `Chủ hộ` (checkbox) · `Họ tên` (**1 ô**) · `Giới tính` (select, 4 giá trị `nam/nữ/tăng/ni` từ `BaseDict.GioiTinh`) · `Xưng hô` (select + gõ tự do) · `Năm sinh (Tuổi âm)` · `Ngày sinh` · `Tháng sinh` · `Ghi chú`.
   - **Enter** = xuống ô cùng cột dòng dưới (tạo dòng mới nếu đang ở dòng cuối); **Tab** = sang phải; **Shift+Tab** = sang trái; **Esc** = bỏ sửa ô hiện tại.
   - **Autosave theo ô** (debounce 500 ms) + chỉ báo `Đã lưu / Đang lưu / Lỗi` ở góc vùng 2.
   - **Undo/Redo** trên thao tác dữ liệu (không phải trên từng ký tự): `Ctrl+Z`/`Ctrl+Shift+Z`, tối thiểu 50 bước, áp dụng cho thêm/sửa/xoá tín chủ, đổi giới tính/xưng hô, đổi thứ tự.
   - Thêm dòng: nút `+ Thêm người` và phím `Ctrl+Enter`; xoá: `Ctrl+Backspace` trên dòng + xác nhận chỉ khi dòng đã có dữ liệu.
5. **Vì sao tốt hơn**: 20 người còn ~40 thao tác (ngang gốc), có Undo (gốc không có), có chỉ báo lưu (gốc không có), vẫn một ô họ tên (đúng nghiệp vụ gốc, khác Next hiện tại).
6. **Chi phí/rủi ro**: tự viết lưới (không Handsontable) ≈ 4–6 ngày; autosave + undo + optimistic rev là chỗ dễ sinh bug (request đến sai thứ tự, undo sau khi reload). Giới hạn: giai đoạn 1 chưa hỗ trợ copy/paste từ Excel (thêm 1–2 ngày nếu cần).
7. **Kiểm chứng**: E2E nhập 20 người chỉ bằng bàn phím; đo số thao tác; test undo sau autosave; test 2 tab cùng sửa 1 hộ (phải 409 và không ghi đè); so HTML in ra trước/sau không đổi nội dung.

---

## 4. Đề xuất P-D2 — Sửa chữ Hán–Nôm ngay trên tờ sớ (preview = nơi sửa)

1. **Vấn đề**: sửa 1 chữ phải rời preview, vào editor, mở modal (T8) — 2 lần đổi ngữ cảnh cho một thao tác 5 giây. Ảnh hưởng: thầy — người duy nhất được sửa chữ.
2. **Ví dụ**: in xong thấy tên nạn nhân sai một chữ Nôm; hiện tại: đóng preview → tab Ô chữ → chọn tờ → bấm ô → modal → lưu → quay lại tab In.
3. **Gốc**: sửa trực tiếp trên tờ sớ trong `TabPreview` (ô do engine sinh, editor gán sự kiện), có `forceSave()` trước khi rời `[V]`. **Next**: preview chỉ đọc, sửa ở màn editor riêng `[V]`.
4. **Giải pháp**:
   - Preview và editor **là một vùng** (vùng 3). Bấm đúp vào ô chữ → ô chuyển sang chế độ sửa tại chỗ (input nhỏ đúng vị trí, đúng font), `Enter` xác nhận, `Esc` bỏ.
   - Ô đã sửa hiện viền màu + chấm đánh dấu; hover hiện "sửa cho lần in này".
   - Thanh nhỏ trên preview: `Hoàn tác` · `Bỏ mọi sửa của lần in` · `Lưu vào mẫu dùng chung` (hành động thứ ba cần xác nhận, mặc định **không**).
   - Sửa thuộc **override của (đợt in, hộ, mẫu)**, không ghi vào template.
5. **Vì sao tốt hơn**: 2 thao tác thay vì 5–6; không đổi ngữ cảnh; giảm nguy cơ sửa nhầm mẫu dùng chung (mặc định an toàn).
6. **Chi phí/rủi ro**: engine trả HTML có `<script id="vlsscript">` và ô chữ là DOM do engine sinh ⇒ phải iframe `allow-scripts` (đã bật cho nền giấy) và ánh xạ ô ↔ `cellsConfigRuntime` (đã có `inspectCells`/`cells` override). Rủi ro: CSS/scale làm input lệch vị trí ở các khổ khác nhau ⇒ phải test 5 khổ. Giới hạn: chưa hỗ trợ sửa hàng loạt nhiều ô cùng lúc.
7. **Kiểm chứng**: E2E "sửa 1 ô trên preview → in → PDF chứa chữ mới"; test `Bỏ mọi sửa` trả lại đúng HTML gốc (so hash); test sửa trên 5 khổ A3s/A3/A2/long/super_long không lệch.

---

## 5. Đề xuất P-D3 — Đợt in: chọn nhiều, cấu hình theo dòng, in một lần

1. **Vấn đề**: in 50 hộ cùng mẫu tốn ~300 thao tác; in N hộ × M mẫu càng tệ (T6/T7). Ảnh hưởng: thầy mùa cao điểm — đúng tình huống khách hàng cần nhất.
2. **Ví dụ**: sáng có 40 hộ cần "Phúc Thọ", 8 hộ cần "Cầu Phúc Thọ", 3 hộ cần cả hai, 1 nơi cúng khác cho 5 hộ.
3. **Gốc**: tick trên bảng → danh sách in tự cập nhật → chọn lòng sớ → In ngay; không có ngoại lệ theo hộ, không có số bản theo dòng `[V]`. **Next**: tạo lệnh in từng hộ một.
4. **Giải pháp**:
   - Ở danh sách hộ: checkbox từng dòng + "chọn tất cả kết quả lọc"; thanh lệnh hiện `Đã chọn 40 hộ → [Thêm vào đợt in] [In ngay với mẫu…]`.
   - `In ngay với mẫu…` mở picker 1 bước, chọn 1–N mẫu ⇒ sinh 40×N dòng (có hiện trước số dòng sẽ tạo, ví dụ "40 hộ × 2 mẫu = 80 lá").
   - Vùng 2 chuyển sang **bảng đợt in**: `Hộ | Tín chủ áp dụng | Mẫu sớ | Nơi cúng | Số bản | Trạng thái | Lỗi`. Sửa mẫu/nơi cúng/số bản **theo dòng**; chọn nhiều dòng → sửa hàng loạt; `Ctrl+D` nhân bản dòng.
   - Nút `In` ở thanh lệnh: in cả đợt theo thứ tự; có `Tạm dừng/Tiếp tục/Huỷ`.
5. **Vì sao tốt hơn**: 3 thao tác cho 40 hộ; có ngoại lệ theo dòng (gốc không có); có xem trước số lá trước khi in (giảm in thừa).
6. **Chi phí/rủi ro**: đây là phần lớn nhất (≈ 8–12 ngày cho UI + API + queue). Rủi ro: biến đợt thành nơi lưu dữ liệu khách (đã bác ở §2). Giới hạn: giai đoạn 1 mỗi dòng 1 mẫu; chưa hỗ trợ "1 hộ nhiều nhóm tín chủ khác nhau" (UC12) — cần thêm field `personFilter`.
7. **Kiểm chứng**: E2E 40 hộ × 2 mẫu = 80 lá (đếm PDF phát ra), không lá nào ngoài danh sách; test sửa số bản 1 dòng không đổi dòng khác; test huỷ giữa đợt.

---

## 6. Đề xuất P-D4 — In nhanh khách vãng lai (không ghi hồ sơ)

1. **Vấn đề**: người đến in 1 lá phải tạo hộ, ghi DB, rồi mới in (T14). Gốc tạo bản ghi rỗng ngay khi mở "hộ mới" `[V]` ⇒ rác dữ liệu. Next lặp lại mô hình này.
2. **Ví dụ**: khách đưa tờ giấy tay, cần in 1 lá Phúc Thọ tại chỗ, không muốn thành khách hàng.
3. **Gốc/Next**: không có luồng vãng lai; đều bắt tạo hộ.
4. **Giải pháp**: nút `In nhanh` trên thanh lệnh → form 1 cột ở vùng 2 (họ tên, năm sinh, giới tính, xưng hô, địa chỉ, nơi cúng, ngày cúng, mẫu sớ) → preview vùng 3 → `In`. Dòng đợt có `kind: 'walkin'`, lưu **snapshot dữ liệu** để in lại được; nút `Lưu thành hộ` chuyển dòng thành hộ thật (1 click, có xác nhận).
5. **Vì sao tốt hơn**: ≤6 thao tác, không sinh rác; vẫn chuyển được thành khách quen (UC11).
6. **Chi phí/rủi ro**: 3–4 ngày; rủi ro người dùng quên lưu → mất dữ liệu khách; giảm thiểu bằng nút "Lưu thành hộ" nổi bật trên dòng + nhắc khi đóng. Giới hạn: walkin không tham gia tìm kiếm hộ.
7. **Kiểm chứng**: E2E in nhanh xong, DB `households` **không** tăng; `printJobs` có snapshot đủ để render lại; bấm "Lưu thành hộ" tạo đúng 1 hộ và liên kết dòng đợt.

---

## 7. Đề xuất P-D5 — Cài đặt in theo lần in, không theo hộ

1. **Vấn đề**: khổ giấy/máy in/số bản/nơi cúng hiện gắn vào hộ hoặc vào form tạo lệnh in; không có "cấu hình cho lần in này" (T13/F5).
2. **Ví dụ**: cùng hộ, in 2 bản khổ A3s cho chùa A, 1 bản khổ long cho đền B, máy in khác nhau.
3. **Gốc**: `Tùy chỉnh cúng` theo lần in (bị disable khi xem trước) `[V]`; cài đặt in toàn cục trong Settings. **Next**: chọn khổ + tạo lệnh in từng lần, không lưu cấu hình.
4. **Giải pháp**: mỗi dòng đợt có `paper`, `printer`, `copies`, `noiCung`, `ngachSoIds`; panel `Cài đặt in` ở vùng 3 sửa cho dòng đang chọn hoặc toàn đợt; **mặc định** lấy từ lần dùng gần nhất của hộ, có nút "Áp cho tất cả dòng".
5. **Vì sao tốt hơn**: 1 nơi cấu hình, không sửa dữ liệu gốc; hỗ trợ UC5/UC6.
6. **Chi phí/rủi ro**: 2–3 ngày; rủi ro "quên đang sửa 1 dòng hay cả đợt" ⇒ phải hiện rõ phạm vi ("Đang sửa: 1 dòng / 12 dòng") + undo.
7. **Kiểm chứng**: E2E 1 hộ × 2 khổ × 2 máy in ra đúng 2 cấu hình; đổi cấu hình 1 dòng không đổi dòng khác; in lại dùng đúng cấu hình cũ.

---

## 8. Ngữ nghĩa Autosave + Undo (yêu cầu mục 6) — quyết định kỹ thuật

| Câu hỏi | Quyết định đề xuất | Lý do |
|---|---|---|
| Autosave ghi gì? | PATCH từng thực thể (person/household/ceremony), không ghi cả hộ | Nhỏ, ít xung đột, dễ retry |
| Thứ tự request | Hàng đợi tuần tự theo `(entityId)`; mỗi entity 1 queue | Tránh ghi đè ngược thứ tự |
| Xung đột | `rev` optimistic; 409 → hiện "dữ liệu đã đổi ở nơi khác" + cho chọn giữ/bỏ | Đã có `rev` trong API `[V]` |
| Undo lưu ở đâu? | Client (stack trong bộ nhớ) + **server-side log** cho thao tác xoá | Undo sau reload cần log; stack client đủ cho trong phiên |
| Undo có hoàn tác autosave? | Có — undo phát PATCH ngược (không phải "xoá lịch sử") | Đơn giản, không cần versioning toàn bộ |
| Xoá tín chủ | Xoá mềm + có route khôi phục + undo 10 s | Hiện Next xoá mềm nhưng **không có route khôi phục** `[V]` (`MISSING-FUNCTIONALITY`) |
| Ctrl+Z khi đang ở ô | Ưu tiên undo văn bản trong ô; ngoài ô = undo dữ liệu | Tránh tranh chấp browser |
| Sau khi in | Vẫn undo được override của lần in cho tới khi đợt hoàn tất | In không khoá sửa |

**Phản biện chính mình**: Undo + autosave + in hàng loạt là tổ hợp dễ sinh lỗi "undo xong nhưng job đã in". Quy tắc: **job đã tạo thì snapshot đã freeze**; undo dữ liệu **không** sửa job đã tạo, chỉ sửa nội dung cho lần in sau. Muốn sửa job đã tạo phải huỷ job (nếu chưa in) rồi tạo lại.

---

## 9. So sánh 2 luồng chuẩn (đo theo thiết kế)

| Luồng | Hiện tại | Thiết kế | Ghi chú |
|---|---|---|---|
| **A. Thêm + sửa 20 tín chủ** | 20 × 5 = **100** thao tác, 20 modal | **~40** thao tác (gõ + Tab/Enter), 0 modal, 0 lần Lưu | Đo bằng E2E bàn phím |
| **B. Phát hiện 1 chữ Hán sai khi xem trước → sửa → in** | **6** thao tác, 2 lần đổi ngữ cảnh, 1 modal | **2** thao tác (double-click chữ → sửa; bấm In lại), 0 ngữ cảnh | Gồm cả bước kiểm lại preview |

### 9.1 Con số "100 hộ = 3 thao tác" — phải nói kèm điều kiện

Con số cũ chỉ đúng trong **một** trường hợp. Bảng dưới đây là cách đo minh bạch (`H` §C.7):

| Bối cảnh | Trạng thái đầu | Cách chọn | Click | Đổi ngữ cảnh | Gõ lại |
|---|---|---|---|---|---|
| 100 hộ in 1 mẫu — **theo bộ lọc** | đã lọc sẵn (ví dụ "có in tháng 7") | `Chọn tất cả kết quả` | **3** | 1 | 0 |
| 100 hộ in 1 mẫu — **Shift-range** | danh sách đầy đủ, 100 hộ liền nhau | click đầu + Shift+click cuối | **~6** | 1 | 0 |
| 100 hộ in 1 mẫu — **chọn lẻ** | không lọc, rải rác | click từng dòng | **~103** | 1 | 0 |

Nguyên tắc: **không quảng cáo con số của trường hợp tốt nhất cho mọi trường hợp**; và một bước xác nhận thêm có thể hợp lý nếu nó chặn hậu quả nghiêm trọng (in đè hàng trăm lá). Xem `H` §C.1.

### 9.2 Workspace phải có từ increment đầu

Bản trước để workspace ở increment cuối (I8) — **sai**: nó tái diễn lỗi cũ (làm nhiều màn rồi mới gộp). Nay: khung tối thiểu W0 (1 route `#/w/<id>`, 3 vùng với preset `nhập/soạn/in`, thanh lệnh theo nhiệm vụ, trạng thái lưu luôn hiện) nằm trong **I1**, các increment sau chỉ đổ nhiệm vụ vào khung. Chi tiết: `H` §C.4 + §D.

---

## 10. Kịch bản xuyên suốt (bắt buộc theo yêu cầu mục 4-D)

**Bối cảnh**: thầy nhận 3 yêu cầu trong ngày.

| Bước | Người dùng làm | Hệ thống làm |
|---|---|---|
| 1 | Mở app → thấy "Đợt in hôm nay" trống + 3 hộ gần nhất | Khôi phục phiên trước (nếu có) |
| 2 | `In nhanh` cho khách vãng lai (1 lá, khổ long) | Tạo dòng `walkin`, render preview |
| 3 | Sửa 1 chữ Nôm trên preview, in | Override lưu theo dòng; in 1 lá |
| 4 | Chọn 12 hộ ở vùng 1 → `In ngay với mẫu…` → chọn "Phúc Thọ (qn)" | Hiện "12 hộ × 1 mẫu = 12 lá", sinh 12 dòng |
| 5 | Trong đợt: 5 hộ đổi `Nơi cúng` sang "Chùa A" (sửa hàng loạt), 2 hộ đổi số bản = 2 | Chỉ 7 dòng đổi, 5 dòng còn lại giữ nguyên |
| 6 | 1 hộ cần thêm mẫu "Cầu Phúc Thọ" → `Ctrl+D` dòng đó, đổi mẫu | 13 dòng |
| 7 | Bấm `In` | 13 job vào queue; tiến độ hiện ở vùng 3; dòng lỗi đánh dấu đỏ |
| 8 | Mất điện giữa lúc in | Mở lại: 5 dòng `printed`, 2 dòng `spooled-unknown` (hỏi "đã ra giấy chưa?"), 6 dòng `queued` |
| 9 | Trả lời 2 dòng "chưa ra giấy" → `Tiếp tục` | In lại đúng 8 dòng, **không** in lại 5 dòng đã xong |

Kịch bản này là **tiêu chí nghiệm thu E2E** cho `G. IMPLEMENTATION-ROADMAP` giai đoạn 2.

---

## 11. Điều KHÔNG làm (và vì sao)

- **Không** làm wizard nhiều trang cho "tạo đợt in" (thêm bước cho UC3).
- **Không** dùng tab cho 3 vùng chính (mất ngữ cảnh; tab chỉ bên trong vùng).
- **Không** đưa toàn bộ 12 loại từ điển lên UI chính (chỉ trong `Cài đặt → Từ điển`).
- **Không** làm "dashboard" nhiều biểu đồ (không có việc nào cần).
- **Không** đổi engine/render/nền giấy trong các giai đoạn này (theo chỉ đạo tạm dừng).
