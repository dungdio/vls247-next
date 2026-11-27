# F. DECISION-MATRIX — quyết định theo nhóm chức năng

> Trạng thái: **đề xuất để duyệt**. Không sửa code, không đổi DB.
> Quy ước: `[V]` = VERIFIED bằng mã/dữ liệu; `[I]` = INFERRED; `[?]` = UNVERIFIED.
> Cột **Duyệt**: `✅ đã duyệt` chỉ khi anh đã nói rõ; `⏳ chờ duyệt` là đề xuất của tôi.

## 0. Cách đọc và luật ra quyết định

Mỗi nhóm chức năng nhận đúng **một** nhãn:

| Nhãn | Nghĩa | Hệ quả |
|---|---|---|
| **RESTORE** | Gốc có năng lực thực sự, Next mất hẳn, người dùng cần | Phải khôi phục, có thiết kế baseline |
| **IMPROVE** | Gốc có nhưng cách làm kém; Next cũng kém | Thay bằng quy trình tốt hơn, **không** sao chép gốc |
| **KEEP** | Next đang làm tốt hơn hoặc tương đương, khác gốc có lý do | Giữ, ghi rõ lý do khác gốc |
| **ADD** | Gốc không có, người dùng cần thật | Thêm mới, có thiết kế |
| **DEFER** | Cần nhưng chưa phải lúc / chưa đủ dữ liệu / rủi ro cao | Ghi lý do + hậu quả + điều kiện mở lại |
| **NEEDS EVIDENCE** | Không đủ dữ liệu để quyết | Ghi rõ cần đo/kiểm gì |

**Luật gate (bắt buộc)**: một mục chỉ được nâng lên RESTORE/IMPROVE/ADD khi có **thiết kế baseline đủ 7 mục** (vấn đề → ví dụ → gốc/Next → giải pháp → vì sao tốt hơn → chi phí/rủi ro → cách kiểm chứng) **và** có mục "Năng lực không được làm mất". Không có baseline ⇒ giữ DEFER/NEEDS EVIDENCE. Đây là luật để tránh lặp lại lỗi cũ: khôi phục hình thức mà mất nghiệp vụ.

**Bất biến toàn cục (áp cho mọi mục)** — không được làm mất:
1. Ritual fidelity: nội dung lòng sớ phải khớp gốc **và được anh nghiệm thu rõ ràng**; hiện Phúc Thọ mới đạt mức bằng chứng kỹ thuật F1–F2 (xem `H` §0.4), **chưa có chấp thuận nghiệm thu**; mở rộng mẫu khác phải chờ duyệt.
2. Không mất dữ liệu người dùng: autosave phải có trạng thái, xoá phải có hoàn tác, xoá mềm phải khôi phục được.
3. Không in trùng ngoài ý muốn; không báo "đã in" khi chưa chắc.
4. Cách ly tenant: dữ liệu nghiệp vụ theo tenant, thư viện mẫu dùng chung.
5. In được trên Windows với máy in thật; không phụ thuộc cloud.
6. Không đổi định dạng dữ liệu cũ khi chưa có migration có rollback.

---

## 1. Bảng quyết định

| # | Nhóm | Gốc | Next hiện tại | Quyết định | Lý do (ngắn) | Duyệt |
|---|---|---|---|---|---|---|
| D1 | Không gian làm việc theo công việc (desktop) | 7 route rời, mỗi route 1 việc; quay lại bằng AppBar | 6 route + modal, mỗi bước 1 màn | **IMPROVE** | Anh chỉ rõ: nhiều khoảng trắng + nhiều thao tác; cần workspace theo nhiệm vụ | ⏳ |
| D2 | Danh sách hộ: tìm/sort/lọc theo cột, chọn nhiều | Có sort 5 cột + lọc server (`filterCustomer`, 700 ms) + tick selection `[V]` | Có ô `q`, không sort cột, không lọc theo điện thoại, không chọn nhiều `[V]` | **RESTORE** (năng lực) + IMPROVE (UI) | Thiếu chọn nhiều ⇒ mất in hàng loạt; thiếu sort/lọc ⇒ chậm với 400+ hộ | ⏳ |
| D3 | Nhập tín chủ trực tiếp trên lưới + autosave | Handsontable, autosave từng ô, thêm dòng bằng menu chuột phải `[V]` | Form + nút Lưu, ESC/Enter có thể mất dữ liệu `[V]` | **IMPROVE** | Giữ tốc độ nhập của gốc nhưng bỏ Handsontable; autosave có trạng thái + Undo | ⏳ |
| D4 | Undo/Redo | Có `UndoRedo` core nhưng **chỉ 10 bước, chỉ chuột phải trên lưới, RAM-only, bị autosave ghi đè** `[V]` | Không có `[V]` | **RESTORE** (tốt hơn gốc: Ctrl+Z/Ctrl+Shift+Z, ≥50 bước, ghi ngược server, chặn tại mốc đã gửi in) | Sửa nhầm khi nhập hàng loạt là rủi ro thật; gốc có nhưng người dùng khó chạm tới | ⏳ |
| D5 | Giới tính / xưng hô trên form tín chủ | Có cột giới tính + xưng hô trong cùng lưới `[V]` | Đã khôi phục (one-field name + gender + xưng hô) — commit `817928b` `[V]` | **KEEP** (đã xong) | Đã làm, đang chờ nghiệm thu Phúc Thọ | ✅ (đã làm theo m06542) |
| D6 | Địa chỉ cúng + nơi cúng + ngạch sớ | Có tab Địa chỉ, chọn nơi cúng/ngạch sớ trong tab Cúng `[V]` | Có UI cơ bản; `ngachSoRieng` của tín chủ không có UI `[V]` | **RESTORE** (phần thiếu) | Ngạch sớ riêng ảnh hưởng nội dung sớ | ⏳ |
| D7 | Soạn sớ: chọn mẫu, bộ sớ, ngôn ngữ, xem trước cùng ngữ cảnh | 1 màn In gồm chọn mẫu + tùy chỉnh + xem trước `[V]` | Route `#/so/:id` + tab, chuyển màn nhiều lần `[V]` | **IMPROVE** | Anh yêu cầu preview + sửa + in cùng ngữ cảnh | ⏳ |
| D8 | Sửa chữ trực tiếp trên preview lòng sớ | Sửa qua `editor.min.js` trên iframe `[V]` (không rõ UX chi tiết `[?]`) | Có override theo ô nhưng qua modal, không sửa trên preview `[V]` | **IMPROVE** | Sửa 1 chữ hiện 6 bước → mục tiêu 2 bước | ⏳ |
| D9 | In hàng loạt (nhiều hộ × nhiều mẫu) | Tick chọn trên bảng rồi In danh sách `[V]` | **Không có** — 1 job = 1 hộ × 1 mẫu `[V]` | **RESTORE** + IMPROVE (thiết kế hàng đợi) | Anh đã đồng ý khôi phục in hàng loạt | ✅ (đồng ý nguyên tắc) |
| D10 | Theo dõi tiến độ in / pause / resume / cancel / in lại phần thiếu | Không có `[V]` | Không có `[V]` | **ADD** | In 1.000 lá mà không kiểm soát được là không dùng được | ⏳ |
| D11 | Lịch sử in phân trang + lọc | Không có `[V]` | Cap 50 job, không offset `[V]` | **IMPROVE** | Mất khả năng tra cứu/in lại | ⏳ |
| D12 | Chế độ giấy + in nền | Không chèn CSS nền vào HTML in ⇒ in ra trắng `[V]`; nền vàng chỉ là hiệu ứng client (`editor.min.js`) | Bật `printBackground:true` nhưng **cờ vô hiệu**: đo 2 PDF khác cờ đều `yellowShare = 0,0`, `computedBackgroundImage = "none"` `[V]` | **IMPROVE** (thay `printBackground` bằng `paperProfile.mode: preprinted\|blank`; onboarding chọn 1 lần + in thử 1 lá; `blank` mới chèn CSS nền server-side) | Không có nền trong PDF ở cả hai bản ⇒ đây là năng lực mới, không phải bật cờ; quyết định thật là chế độ giấy | ⏳ |
| D13 | `pageRanges: [1]` cắt trang 2+ | Gốc cắt `[V]` | Không cắt `[V]` | **KEEP** (Next) | Cắt trang là lỗi gốc; Next in đủ trang đúng hơn. Nhưng phải kiểm mẫu dài > 1 trang | ⏳ |
| D14 | Từ điển 12 loại (UI quản trị) | **CÓ** màn quản trị đầy đủ: 12 loại, thêm/sửa/xoá, `TabTuDien/index.js` + `router.js:67 app.delete('/tu-dien')` `[V]` | API 12, UI khai 10, **không có màn quản trị** `[V]` | **RESTORE** | Sửa Nôm/Họ tên/Nơi cúng/Xưng hô đổi trực tiếp chữ trên sớ lần render sau ⇒ năng lực nghiệp vụ, không phải tiện ích | ⏳ |
| D15 | Liêm luật / sửa config render | Có model `liemluatsos`, engine đọc `[V]` | API đọc, **không UI**, UI sửa `templateRules` không tới engine `[V]` | **NEEDS EVIDENCE → RESTORE** | Nếu thầy cần chỉnh luật in thì đây là năng lực thật; nếu không, phải bỏ UI gây hiểu nhầm | ⏳ |
| D16 | Quản lý mẫu sớ (tạo/sửa/nhân bản mẫu) | Có tab Tài nguyên, `editor.min.js` `[V]` | Chỉ đọc (engine `allowTemplateWrite=false`) `[V]` | **DEFER** | Sửa mẫu là việc chuyên môn, rủi ro cao; chưa có yêu cầu rõ | ⏳ |
| D17 | Import/Export/Backup/Restore | Có `checkrestores`, `duplicateds`, backup? `[?]` | Không có `[V]` | **NEEDS EVIDENCE** | Chưa rõ gốc có thật; nếu có thì đây là năng lực sống còn khi đổi máy | ⏳ |
| D18 | Tìm kiếm toàn văn (ES) | 2 route + `es_indexed` `[V]` | Không có `[V]` | **DEFER** | 400 hộ thì tìm theo tên/điện thoại là đủ | ⏳ |
| D19 | License / subscription / gia hạn | 3 thế hệ, G2 gọi server 247 `[V]` | Không có `[V]` | **DEFER** | Anh chưa yêu cầu; và không được gọi server bản quyền | ⏳ |
| D20 | Phím tắt toàn cục | 0 hotkey toàn cục; 2 accelerator menu OS `[V]` | 0 `[V]` | **ADD** | Anh yêu cầu "nhanh với người thành thạo" | ⏳ |
| D21 | Bàn phím / accessibility | Có Handsontable keyboard nav `[I]` | Có tablist nhưng thiếu `aria-controls`/`role=tabpanel` `[V]` | **IMPROVE** | Người dùng lớn tuổi; a11y cũng là phím tắt | ⏳ |
| D22 | Khách vãng lai không tạo hồ sơ | Không có (mọi thứ gắn hộ) `[V]` | Không có `[V]` | **ADD** | UC2 anh nêu rõ; hiện bắt tạo hộ rồi xoá = rác dữ liệu | ⏳ |
| D23 | Đợt công việc (batch) | Không có `[V]` | Không có `[V]` | **ADD (đề xuất, phải phản biện)** | Anh nêu như đề xuất; tôi đã phản biện và chọn phương án lai | ⏳ |
| D24 | In theo lô không giữ RAM | Gốc: render tuần tự, ghi file `[V]` | 1 PDF/request, agent tải lại nếu cần `[V]` | **IMPROVE** | 5.000 lá không được giữ 675 MB PDF + HTML trong RAM | ⏳ |
| D25 | Chống in trùng (idempotency) | Không có `[V]` | Không có `[V]` | **ADD** | Retry mù = in trùng hàng trăm lá | ⏳ |
| D26 | Trạng thái "đã in xong" thật | Không có `[V]` | Chỉ `spooled`/`printed` theo agent báo `[V]` | **ADD** | Anh yêu cầu phân biệt 4 mức | ⏳ |
| D27 | Máy in: chọn máy, khổ giấy, số bản | Settings 6 khối/26 control `[V]` | Có khổ + tạo lệnh in, thiếu chọn máy in/số bản/copies `[I]` | **RESTORE** | In thật cần chọn máy + số bản | ⏳ |
| D28 | Tiếng Việt + Hán Nôm hai ngôn ngữ trong cùng màn | Có lang theo mẫu `[V]` | Có `lang` nhưng UI chọn rời `[I]` | **IMPROVE** | Người dùng cần đối chiếu qn/nom khi kiểm | ⏳ |
| D29 | Khôi phục xoá mềm | ? `[?]` | Xoá mềm nhưng không route khôi phục `[V]` | **ADD** | Xoá nhầm hộ khách quen là thảm họa | ⏳ |
| D30 | Hiệu năng UI với 400+ hộ / 20.000 tín chủ | Handsontable ảo hoá `[I]` | Chưa đo với dữ liệu lớn `[?]` | **NEEDS EVIDENCE** | Phải benchmark trước khi hứa | ⏳ |

**Tổng hợp** (đã cập nhật theo `H` §A): **RESTORE 7** (D2, D4, D6, D9, D14, D27, +D15 nếu anh xác nhận cần liêm luật) · **IMPROVE 10** (gồm D12) · **ADD 6** · **KEEP 2** · **DEFER 3** · **NEEDS EVIDENCE 3** (D15, D17, D30 — giảm 1 vì D14 đã có bằng chứng).

**Chỉ 2 mục đã được anh duyệt rõ**: D5 (đã làm theo m06542) và D9 (đồng ý nguyên tắc khôi phục in hàng loạt). Còn lại đều là đề xuất.

---

## 2. Baseline design cho các mục RESTORE / IMPROVE / ADD

Mỗi mục dưới đây là **một đơn vị thiết kế**, không phải việc triển khai.

### B1 — Workspace theo công việc (D1) `IMPROVE`

1. **Vấn đề**: mỗi bước phải đổi màn; mở modal để sửa; không thấy dữ liệu và kết quả cùng lúc; người mới không biết bắt đầu. Người bị ảnh hưởng: tất cả, nặng nhất là người ít thành thạo.
2. **Ví dụ**: thêm 12 tín chủ rồi kiểm sớ: hiện phải Hộ → (modal × 12) → Soạn sớ → chọn mẫu → tab → preview → In → Jobs ≈ 40 tương tác + 6 lần đổi màn.
3. **Gốc**: 1 màn "Thông tin sổ" với 6 tab, quay lại bằng AppBar; in ở màn khác `[V]`. **Next**: 6 route + modal, mỗi tab là route riêng `[V]`.
4. **Giải pháp**: 1 workspace 3 vùng: **trái** danh sách hộ/đợt; **giữa** nội dung theo nhiệm vụ (bảng tín chủ | preview sớ | hàng đợi in); **phải** thanh hành động + thuộc tính. Vùng giữa đổi theo nhiệm vụ, không đổi route; trạng thái giữ nguyên khi chuyển.
5. **Vì sao tốt hơn**: giảm 6 lần đổi màn còn 0–1; dữ liệu và kết quả cùng thấy; một cơ chế điều hướng duy nhất.
6. **Chi phí/rủi ro**: ~2–3 tuần cho khung + chuyển 3 màn đầu. Rủi ro: làm khung quá sớm khi chưa rõ nhiệm vụ ⇒ chốt bằng 3 nhiệm vụ thật (nhập tín chủ, soạn sớ, in hàng loạt) trước khi mở rộng.
7. **Kiểm chứng**: đo số tương tác + số lần đổi vùng cho 3 nhiệm vụ; mục tiêu giảm ≥ 50% so với hiện tại; người mới hoàn thành nhiệm vụ không cần hướng dẫn (5 người thử).
- **Không được mất**: dữ liệu đang nhập khi chuyển nhiệm vụ; khả năng mở nhiều hộ; phím tắt.

### B2 — Danh sách hộ: lọc/sort/chọn nhiều (D2) `RESTORE`

1. **Vấn đề**: 400+ hộ; không sort, không lọc theo điện thoại, không chọn nhiều ⇒ không in hàng loạt được, tìm khách chậm.
2. **Ví dụ**: cần in cho 50 hộ ở 3 xã: hiện phải mở từng hộ, in từng lá.
3. **Gốc**: sort 5 cột + filter row gọi server (debounce 700 ms) + tick selection để đưa vào danh sách in `[V]`. **Next**: chỉ `q` + `limit/offset` `[V]`.
4. **Giải pháp**: bảng ảo hoá; sort server-side theo 5 cột gốc (chủ hộ, điện thoại, ngày đăng ký cúng, địa chỉ, ghi chú); lọc theo cột (tên/điện thoại/địa chỉ) debounce 300 ms; chọn nhiều (checkbox + shift-range + Ctrl+A trong trang + "chọn tất cả theo bộ lọc"); hiện số đã chọn + hành động hàng loạt.
5. **Vì sao tốt hơn**: lấy lại năng lực in hàng loạt; tìm nhanh hơn; ít cú click.
6. **Chi phí/rủi ro**: ~1 tuần (API đã có `q`, thêm sort/filter). Rủi ro: chọn "tất cả theo bộ lọc" dễ in nhầm ⇒ luôn hiện số lượng + xem trước danh sách trước khi tạo đợt.
7. **Kiểm chứng**: 500 hộ: sort đúng; lọc điện thoại ra đúng; chọn 50 → tạo đợt đúng 50 dòng; không chọn sót khi chuyển trang.
- **Không được mất**: chọn theo bộ lọc phải tường minh, không ngầm.

### B3 — Lưới nhập tín chủ + autosave + Undo (D3, D4) `IMPROVE`

1. **Vấn đề**: form + modal cho từng người = chậm; ESC/Enter có thể mất dữ liệu; không Undo.
2. **Ví dụ**: nhập 20 tín chủ: hiện ~100 tương tác; mục tiêu ~40. Sửa nhầm 1 dòng không lùi được.
3. **Gốc**: lưới Handsontable, autosave từng ô, thêm dòng bằng menu chuột phải `[V]`; có core UndoRedo `[V]`. **Next**: form + nút Lưu, mất dữ liệu tiềm ẩn `[V]`.
4. **Giải pháp**: lưới editable (không Handsontable): cột Họ tên (một ô), Giới tính, Xưng hô, Năm/Ngày/Tháng sinh, In, Chủ hộ; thêm dòng bằng Enter ở dòng cuối + nút `+`; autosave theo ô với debounce 600 ms, hiện trạng thái "Đang lưu/Đã lưu/Lỗi" cạnh dòng; Undo/Redo theo **thao tác người dùng** (gộp autosave của cùng ô trong 1 giây thành 1 bước), undo phát PATCH ngược với `rev` (409 → hỏi ghi đè).
5. **Vì sao tốt hơn**: nhanh như gốc, an toàn hơn gốc (undo có ngữ nghĩa rõ), không mất dữ liệu khi ESC.
6. **Chi phí/rủi ro**: ~2 tuần. Rủi ro: autosave + undo + 409 là chỗ dễ sinh lỗi dữ liệu ⇒ bắt buộc test 3 ca (mất mạng, 2 tab cùng hộ, undo sau khi job in đã freeze snapshot).
7. **Kiểm chứng**: nhập 20 người ≤ 40 tương tác; ESC không mất; Undo 10 bước đúng; 2 tab sửa cùng ô → tab sau nhận 409 và không ghi đè im lặng.
- **Không được mất**: không tự lưu khi người dùng đang gõ dở gây nhảy dòng; không undo xuyên hộ khác.

### B4 — Địa chỉ / nơi cúng / ngạch sớ (D6) `RESTORE`

1. **Vấn đề**: `<địa chỉ>`, `<nơi cúng>`, `<ngạch sớ cố định>` là placeholder trong mẫu; thiếu dữ liệu ⇒ sớ trống/sai. Ngạch sớ riêng của tín chủ không có UI.
2. **Ví dụ**: hộ có 3 nơi cúng (chùa, đình, gia tiên) × 2 mẫu; nếu không chọn đúng nơi cúng, sớ ghi sai địa chỉ.
3. **Gốc**: tab Địa chỉ + tab Cúng (chọn nơi cúng, ngày/giờ, ngạch sớ) `[V]`. **Next**: có UI cơ bản; `ngachSoRieng` nhận qua API nhưng không view nào render `[V]`.
4. **Giải pháp**: panel "Nơi cúng" trong workspace: danh sách nơi cúng của hộ (thêm/sửa/xoá), mỗi dòng chọn được cho lần in; hiện ngay placeholder nào sẽ được điền; cảnh báo khi placeholder thiếu dữ liệu (trước khi render, không phải sau).
5. **Vì sao tốt hơn**: không in ra sớ thiếu địa chỉ; thấy trước khi in.
6. **Chi phí/rủi ro**: ~1 tuần. Rủi ro: dữ liệu cũ 420/1132 bản ghi cúng có ngày/tháng không phải số `[V]` ⇒ phải chuẩn hoá khi nhập, không sửa DB gốc.
7. **Kiểm chứng**: mẫu Phúc Thọ: đổi nơi cúng → địa chỉ trong sớ đổi; thiếu nơi cúng → cảnh báo trước khi in; `ngachSoRieng` hiện trên sớ khi bật.
- **Không được mất**: dữ liệu địa chỉ/nơi cúng cũ phải hiển thị được (kể cả bản ghi lỗi), chỉ cảnh báo.

### B5 — Soạn sớ trong cùng ngữ cảnh (D7, D8, D28) `IMPROVE`

1. **Vấn đề**: chọn mẫu, xem trước, sửa chữ, chọn khổ nằm ở nhiều màn; sửa 1 chữ 6 bước.
2. **Ví dụ**: phát hiện 1 chữ Hán sai khi xem trước; hiện: đóng preview → tab Ô chữ → tìm ô → modal → lưu → quay lại → in.
3. **Gốc**: 1 màn In có chọn mẫu + tùy chỉnh + xem trước; sửa chữ qua `editor.min.js` trên iframe `[V]` (chi tiết UX `[?]`). **Next**: route riêng + modal `[V]`.
4. **Giải pháp**: vùng giữa = preview sớ (iframe sandbox có `allow-scripts` + nền giấy); cạnh phải = danh sách mẫu (kèm bộ sớ, ngôn ngữ), thanh trên = khổ giấy + tờ đang xem + "Sửa chữ"; click 1 ô chữ trên preview → sửa tại chỗ (inline) hoặc panel nhỏ, lưu phát override theo ô; nút "Xem như bản in" (bật/tắt nền theo profile giấy).
5. **Vì sao tốt hơn**: 6 bước → 2; không mất ngữ cảnh; kiểm chữ ngay chỗ nhìn thấy.
6. **Chi phí/rủi ro**: ~2 tuần; rủi ro: iframe + `allow-scripts` là bề mặt XSS ⇒ chỉ render HTML do server mình sinh, CSP chặt; override theo ô phải giữ đúng `contentSha256` khi in.
7. **Kiểm chứng**: sửa 1 ô → 2 bước; sớ in ra đổi đúng ô đó; job đã tạo trước khi sửa **không** đổi (snapshot freeze).
- **Không được mất**: không cho sửa cấu trúc mẫu; không đổi nội dung đã in của job cũ.

### B6 — In hàng loạt / hàng đợi (D9, D10, D11, D24, D25, D26) `RESTORE + ADD`

1. **Vấn đề**: không có in nhiều hộ; không có tiến độ/dừng/huỷ; retry có thể in trùng; không phân biệt đã gửi spooler vs đã in.
2. **Ví dụ**: 300 lá cho 100 hộ × 3 mẫu; hết giấy ở lá 120.
3. **Gốc**: tick nhiều hộ → In danh sách; render tuần tự; không hàng đợi `[V]`. **Next**: 1 job/lần, không batch `[V]`.
4. **Giải pháp**: xem `E. PRINT-SCALE-DESIGN.md` §3 — `printBatches` + `printItems`, 8 trạng thái, lease + sweeper, chunk render 20–50, `idempotencyKey`, 3 mức xác nhận in, pause/resume/cancel/in lại phần thiếu, lịch sử phân trang.
5. **Vì sao tốt hơn**: in được quy mô lớn có kiểm soát; không in trùng; biết chính xác lá nào đã ra giấy.
6. **Chi phí/rủi ro**: ~3–4 tuần (queue + UI đợt in + agent lease). Rủi ro: Mongo 3.4 không transaction `[V]`; driver không báo trạng thái ⇒ mặc định M1 (người dùng xác nhận).
7. **Kiểm chứng**: xem E §7 (7 tiêu chí), đặc biệt: kill agent giữa 100 lá → không lá nào `printed` sai; retry không in trùng; resume đúng chỗ.
- **Không được mất**: quy tắc `spooled-unknown` không tự in lại; snapshot freeze.

### B7 — Cài đặt in: máy in, khổ, số bản, profile giấy (D12, D27) `RESTORE`

1. **Vấn đề**: không chọn máy in/số bản; `printBackground` cố định ⇒ sai cho một trong hai kiểu giấy.
2. **Ví dụ**: 2 máy in (A3s giấy sớ in sẵn, A2 giấy trắng), cùng lúc.
3. **Gốc**: Settings 6 khối/26 control, `disablePrintButton` chết `[V]`; gốc không bật nền `[V]`. **Next**: `printBackground:true` cố định, không copies `[V]`.
4. **Giải pháp**: "Hồ sơ in" theo máy in: tên, khổ, `paperProfile` (blank/preprinted), copies mặc định, offset hiệu chuẩn X/Y, ghi chú. Preview hiện đúng profile đang chọn. Mặc định an toàn: `preprinted` nếu tên máy in chứa "A3s/A2" và người dùng chưa cấu hình? **Không** — mặc định `blank` (an toàn về nội dung), nhắc cấu hình khi tạo đợt > 20 lá.
5. **Vì sao tốt hơn**: đúng cho cả hai kiểu giấy; một chỗ cấu hình rõ ràng.
6. **Chi phí/rủi ro**: ~4–5 ngày. Rủi ro: người dùng chọn sai ⇒ cảnh báo + preview khác biệt rõ.
7. **Kiểm chứng**: PDF `preprinted` không có nền; `blank` có nền; copies = 3 → 3 lá; đổi máy in đổi profile theo.
- **Không được mất**: không tự ghi đè cấu hình máy in của người dùng ngoài app.

### B8 — Khách vãng lai (D22) `ADD`

1. **Vấn đề**: mọi thứ gắn hộ; in cho khách lẻ phải tạo hộ rồi xoá ⇒ rác dữ liệu + rủi ro xoá nhầm.
2. **Ví dụ**: khách đưa 3 tên, in 1 sớ, không quay lại.
3. **Gốc**: không có `[V]`. **Next**: không có `[V]`.
4. **Giải pháp**: "In nhanh": form tối thiểu (họ tên, giới tính, năm sinh tùy chọn, nơi cúng, mẫu) → tạo `printItem` với dữ liệu nhúng (không tạo hộ) → in; cuối có nút "Lưu thành khách quen" (tạo hộ từ dữ liệu nhúng).
5. **Vì sao tốt hơn**: không rác dữ liệu; nhanh; vẫn chuyển đổi được thành khách quen.
6. **Chi phí/rủi ro**: ~1 tuần (cần `walkinSnapshot` trong item + không đụng schema hộ). Rủi ro: dữ liệu vãng lai không được tính vào báo cáo hộ; cần chính sách lưu/xoá (đề xuất: lưu 30 ngày).
7. **Kiểm chứng**: in 1 sớ không tạo `households`; "Lưu thành khách quen" tạo đúng hộ + tín chủ.
- **Không được mất**: không trộn dữ liệu vãng lai vào hộ thật; không mất dữ liệu khi chuyển thành khách quen.

---

## 3. Việc **không** khôi phục (và vì sao)

| Mục | Lý do |
|---|---|
| `NotFoundPage` không redirect `[V]` | Lỗi gốc; Next hiện đúng hơn |
| Tạo hộ rỗng ngay khi bấm "Thêm mới" `[V]` | Sinh rác dữ liệu; Next tạo khi có tên |
| Tab 6 chỉ hiện khi xem trước `[V]` | Bề mặt ẩn gây bối rối; thay bằng panel luôn thấy |
| `disablePrintButton` là prop chết `[V]` | Không có hành vi |
| Handsontable (thư viện) `[V]` | Nặng, giấy phép, UX lạc hậu; giữ **hành vi** nhập nhanh, không giữ thư viện |
| Menu OS Electron + accelerator `[V]` | Next là Web/PWA; thay bằng phím tắt trong app |
| Gọi server license 247 `[V]` | Không được gọi; chưa có yêu cầu |

---

## 4. Cần anh quyết để mở khoá

1. **D12 chế độ giấy**: chốt cách chọn `preprinted`/`blank` khi onboarding (G1 trong `H`). Bỏ câu hỏi `printBackground` — đo cho thấy cờ này vô hiệu, nền không được vẽ ở PDF `[V]`.
2. **D15 liêm luật**: thầy có cần chỉnh luật in không? Nếu không, tôi đề xuất **ẩn UI sửa `templateRules`** để tránh hiểu nhầm "đã đổi mà bản in không đổi".
3. **D17 backup/restore**: đây là câu **duy nhất** còn thiếu bằng chứng trong nhóm này (D14 đã xác minh gốc có CRUD từ điển `[V]`). Nếu anh không nhớ, cần chạy app gốc hợp lệ hoặc giữ UNVERIFIED.
4. **D23 đợt công việc**: đồng ý mô hình **lai** (hộ là nguồn sự thật; đợt chỉ là hàng đợi dòng tường minh) thay vì "đợt là trung tâm"?
5. **D22 khách vãng lai**: lưu bao lâu — đề xuất **đến hết phiên + nút "lưu thành hộ"**, **không** TTL tự động (xem `H` G3).
6. **Thứ tự increment**: xem `H` §D (Roadmap V2) — đề xuất **I0 fidelity harness → I1 workspace V0 + danh sách hộ → I2 nhập liệu nhanh → I3 in hàng loạt V1 kèm profile giấy tối thiểu**. Roadmap cũ (`G`) đã được thay; xem `G` để biết lý do đổi.
