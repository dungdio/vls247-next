# RECOMMENDED RESTORATION ORDER — thứ tự khôi phục đề xuất

Không triển khai gì trong tài liệu này. Mục đích: cho anh một thứ tự có căn cứ để duyệt.
Tiêu chí xếp: (1) mức ảnh hưởng người dùng thật, (2) phụ thuộc kỹ thuật, (3) rủi ro khi sửa, (4) chi phí ước lượng.

Ước lượng dùng thang: **XS** ≤ 0,5 ngày · **S** ~1 ngày · **M** 2–3 ngày · **L** ≥ 1 tuần (1 người).

---

## Bước 0 — Bắt buộc trước mọi so sánh visual (không phải việc code)

**Chụp reference từ app gốc.** Không có ảnh gốc thì mọi "khôi phục cho giống" là đoán.
- Cần: 1 máy Windows có license hợp lệ, chụp 7 route + 19 dialog + 7 context menu + 6 khối Settings.
- Nếu không có license: dựng view bằng `editor.min.js` + HTML engine trong Chromium rồi chụp, **ghi rõ là view tái dựng, không phải app chạy**.
- Chặn: toàn bộ nhóm việc "visual parity" (A1/A9/A10, C6)
- Chi phí: S. Phụ thuộc: anh cấp máy/license.

## Bước 1 — Khôi phục luồng in (ảnh hưởng lớn nhất)

| Việc | Dòng matrix | Phụ thuộc | Rủi ro | Ước lượng |
|---|---|---|---|---|
| Chọn hộ để in bằng checkbox trên danh sách hộ (state `printList`) | A5, A6 | — | thấp (UI state; API job đã có) | S |
| In nhiều hộ × nhiều sớ (gọi job theo tích Descartes) | C16, C15 | A5/A6 + `POST /print/jobs` | trung bình (nhiều job, cần hiển thị tiến trình) | M |
| Màn "Chọn in" gộp: chọn sớ + xem trước + cài đặt in | C1, C2 | A5, C16 | trung bình (màn mới, không đổi engine) | L |
| "In danh sách" (A4) | C17, C18 | Bước 1 | thấp (đã có mẫu danh sách trong engine) | M |

Lý do đứng đầu: đây là **lý do tồn tại** của app với thầy cúng nhiều khách; hiện mỗi sớ ~8 thao tác.

## Bước 2 — Khôi phục nhập liệu nhanh (thay vì form + Lưu)

| Việc | Dòng | Phụ thuộc | Rủi ro | Ước lượng |
|---|---|---|---|---|
| Autosave từng ô cho lưới tín chủ (debounce + PATCH) | E1, B11 | API PATCH person (có) | trung bình (mất dữ liệu nếu gõ nhanh; cần hàng đợi) | M |
| Undo/Redo 10 bước cho thao tác dữ liệu | B20 | E1 | trung bình | M |
| Context menu lưới: thêm dòng trên/dưới, nhân bản, xoá | B19 | — | thấp | S |
| Dialog sửa từng từ Hán–Nôm của tên người | B18 | cần đọc `EditHoTen` gốc + dict `HoTen`/`NomDict` | trung bình (đụng engine dịch tên) | M |

## Bước 3 — Cài đặt in (nhỏ nhưng chặn đúng đầu ra)

| Việc | Dòng | Phụ thuộc | Rủi ro | Ước lượng |
|---|---|---|---|---|
| Màn Cài đặt tối thiểu: `CauHinhInSo` (mm, switch) + `HienThiSo` (4 radio) | C12, C13, D1 | engine đã đọc `printingConfig` | **cao về parity in**: bản gốc không in nền vàng, Next đang in ⇒ phải chốt với anh trước | S–M |
| Chọn máy in + số bản copy trong UI (thay vì agent mặc định) | C14 | print agent | thấp | S |

⚠️ Trước khi làm C12/C13 phải chốt **print parity**: `ORIGINAL-VS-NEXT.md` ghi Next `printBackground:true` còn gốc không bật. Đây là câu hỏi nghiệp vụ (sớ in trên giấy vàng sẵn?), không phải lỗi kỹ thuật.

## Bước 4 — Dữ liệu và quản trị

| Việc | Dòng | Phụ thuộc | Rủi ro | Ước lượng |
|---|---|---|---|---|
| Khôi phục hộ đã xoá | B9 | route restore (chưa có) | thấp | XS |
| Nhóm khách hàng: collection + CRUD + gán hộ + lọc | B3, B4 | migration collection `nhomkhachhangs` | trung bình (dữ liệu gốc có, Next bỏ) | M |
| Quản trị 12 loại từ điển (đọc + sửa) | D6 | `DICT_KINDS` + `BaseDict` | trung bình (sửa trực tiếp từ điển ảnh hưởng render) | M |
| Bộ sớ / ngạch sớ / từ điển phụ: cho sửa | C4, D7, D8, D9 | D6 | thấp | S |
| Ngạch sớ riêng của tín chủ (UI) | C21, B17 | — | thấp (engine đã nhận) | S |

## Bước 5 — Nội dung sớ chuyên sâu

| Việc | Dòng | Phụ thuộc | Rủi ro | Ước lượng |
|---|---|---|---|---|
| Tạo/sửa mẫu sớ (mở `allowTemplateWrite`) | C5, D10 | engine + an toàn dữ liệu thư viện | **cao** (ghi vào mẫu dùng chung) | L |
| Liêm luật sửa được (đang đọc `liemluatsos`, UI không tới engine) | C23 | cần chốt gốc có màn này không | cao (chưa rõ gốc) | ? |

## Bước 6 — Quyết định sản phẩm, không phải kỹ thuật

| Việc | Dòng | Ghi chú |
|---|---|---|
| License / dùng thử / gia hạn | D11, D12 | đã cố ý bỏ; khôi phục = quay lại mô hình bản quyền cũ ⇒ cần anh quyết |
| Handsontable/DevExtreme thay card | E1, E5 | đổi kiến trúc UI, chỉ nên làm nếu bỏ ưu tiên mobile |
| Context menu toàn bộ + bàn phím + sort/filter | E3, E4, E5, A3, C6 | "desktop mode" — làm sau cùng |

## Không nên khôi phục (đề xuất, chờ anh quyết)

- `D5` nút "Sao lưu dữ liệu": gốc gọi method **không tồn tại** ⇒ khôi phục chỉ để giống một nút hỏng.
- `A8` 404 tự redirect: Next đã tốt hơn gốc (gốc kẹt vĩnh viễn).
- `A11/A12` menu OS/dev menu: môi trường web không có; giữ nguyên khác biệt.
- `E9` không role: cả hai bên đều không có, đừng thêm.

---

## Đường tới hạn (nếu chỉ làm 3 việc)

1. **Bước 1** (chọn hộ + in nhiều) — biến app từ "xem được" thành "dùng được cho nhiều khách".
2. **Bước 2 dòng E1** (autosave) — gỡ ma sát lớn nhất khi nhập liệu.
3. **Bước 3** (cài đặt in) — chốt đúng đầu ra trước khi in thật.

Ba việc này không phụ thuộc reference ảnh gốc; các việc visual thì có.
