# VLS247 Next — tài liệu sản phẩm (giai đoạn phân tích & thiết kế)

> Đây **không phải** kế hoạch triển khai đã được duyệt. Đây là câu trả lời cho câu hỏi: *Next nên vận hành thế nào để thầy cúng làm nhanh hơn, ít sai hơn, đỡ phải nghĩ về phần mềm hơn, và dễ dùng hơn cả app gốc lẫn Next hiện tại?*
> Không có dòng production code nào bị sửa trong giai đoạn này.

## Đọc theo thứ tự này

| File | Trả lời câu hỏi | Độ dài |
|---|---|---|
| [A. PRODUCT-PRINCIPLES.md](A.%20PRODUCT-PRINCIPLES.md) | Sản phẩm này để làm gì, cho ai, đo bằng gì, nguyên tắc nào là bất khả xâm phạm | ~150 dòng |
| [B. USER-JOURNEYS.md](B.%20USER-JOURNEYS.md) | Người dùng thật làm những việc gì, từ đơn giản đến phức tạp, kể cả tình huống gốc chưa có | ~200 dòng |
| [C. UX-FRICTION-AUDIT.md](C.%20UX-FRICTION-AUDIT.md) | Công sức hiện tại tốn ở đâu — đo theo **công việc**, gốc vs Next | ~220 dòng |
| [D. WORKFLOW-REDESIGN.md](D.%20WORKFLOW-REDESIGN.md) | Luồng mới trông thế nào, bỏ/gộp thao tác gì, mô hình đợt công việc | ~280 dòng |
| [E. PRINT-SCALE-DESIGN.md](E.%20PRINT-SCALE-DESIGN.md) | In hàng nghìn lá: kiến trúc, trạng thái, chống in trùng, benchmark | ~230 dòng |
| [F. DECISION-MATRIX.md](F.%20DECISION-MATRIX.md) | Từng nhóm chức năng: RESTORE / IMPROVE / KEEP / ADD / DEFER / NEEDS EVIDENCE + 8 thiết kế baseline | ~200 dòng |
| [G. IMPLEMENTATION-ROADMAP.md](G.%20IMPLEMENTATION-ROADMAP.md) | Làm theo thứ tự nào, mỗi bước ra được gì dùng được ngay | ~120 dòng |

## Câu trả lời ngắn

**Next nên là một không gian làm việc theo công việc, không phải một bộ màn hình nối tiếp.** Người dùng mở app với một việc cụ thể trong đầu ("in cho 12 hộ sáng nay", "sửa tên ông A rồi in lại"), và mọi thứ cần cho việc đó phải nằm trong **một ngữ cảnh**: danh sách hộ ở trái, dữ liệu và preview ở giữa, hành động ở phải — không phải đi qua 4 route và 8 modal.

Ba năng lực mất mát gây đau thật, theo thứ tự:
1. **In hàng loạt** (gốc có, Next không có) — chặn hoàn toàn công việc in nhiều hộ.
2. **Nhập liệu trực tiếp + autosave + Undo** (gốc có, Next thay bằng form + nút Lưu, có nguy cơ mất dữ liệu) — nhập 20 người: ~100 tương tác vs mục tiêu ~40.
3. **Chọn nhiều hộ trên danh sách** (gốc có, Next không có) — là điều kiện của (1).

## Các lựa chọn quan trọng cần anh duyệt

| # | Lựa chọn | Đề xuất | Nếu anh chọn khác |
|---|---|---|---|
| 1 | Mô hình công việc | **Lai**: hộ là nguồn sự thật; "đợt in" chỉ là hàng đợi dòng tường minh (không phải thực thể nghiệp vụ thứ hai) | Đợt làm trung tâm: mạnh hơn cho in hàng loạt nhưng có nguy cơ dữ liệu hai nguồn + phức tạp cho việc đơn giản |
| 2 | Cách nhập tín chủ | **Lưới editable** (không Handsontable) + autosave có trạng thái + Undo theo thao tác | Giữ form/modal: an toàn hơn cho người mới nhưng chậm gấp ~2,5 lần |
| 3 | Preview + sửa chữ | Preview và sửa chữ **cùng một chỗ**, sửa tại ô | Giữ modal: ít rủi ro kỹ thuật hơn nhưng 6 bước/lần sửa |
| 4 | `printBackground` | **2 profile giấy** (blank/preprinted), mặc định `blank`, cấu hình theo máy in | Cố định true/false: đơn giản nhưng sai một nửa số máy in thực tế |
| 5 | Phạm vi nền tảng | **Windows desktop trước** → Web đơn giản → macOS → Android chỉ tra cứu | Mobile-first: mất tốc độ nhập liệu, không phù hợp công cụ hàng loạt |
| 6 | Thứ tự làm | **I1 danh sách hộ → I2 in hàng loạt → I3 profile giấy** (không đụng engine) | Làm workspace trước: đẹp hơn nhưng chưa giải quyết việc bị chặn |

## Điều tôi phản biện lại (không đồng ý hoàn toàn với đề xuất ban đầu)

- **"Đợt công việc" như một thực thể trung tâm**: có nguy cơ trở thành nguồn sự thật thứ hai, và biến việc đơn giản (1 hộ 1 sớ) thành quy trình nhiều bước. Đề xuất của tôi: **đợt = hàng đợi dòng tường minh**, mỗi dòng trỏ về hộ hoặc dữ liệu vãng lai; không có "tích Descartes mù" (gốc đang in `families × longSoIds` — đó chính là nguồn sinh bản ngoài yêu cầu).
- **Khách vãng lai**: đồng ý cần, nhưng phải có chính sách lưu/xoá (đề xuất 30 ngày) và **không** trộn vào bảng hộ, nếu không sẽ tạo đúng loại rác dữ liệu mà việc "bắt tạo hộ" đang tạo ra.
- **Autosave**: đồng ý cần, nhưng autosave **không có Undo** là nguy hiểm hơn không autosave. Hai thứ phải đi cùng nhau, và phải định nghĩa rõ tương tác với `rev`/409 và với job in đã freeze snapshot.
- **In hàng nghìn lá**: khả thi về render (đo được 82–143 lá/phút), nhưng **máy in vật lý mới là điểm nghẽn** và chưa đo. Không cam kết "in 5.000 lá" cho tới khi có benchmark trên máy in thật.

## Giới hạn bằng chứng (đọc trước khi tin bất kỳ con số nào)

| Điều | Trạng thái |
|---|---|
| Nội dung lòng sớ Phúc Thọ khớp gốc | **VERIFIED** một phần: engine port byte-identical cho 10 mẫu golden; nền giấy khớp md5; ngạch sớ cố định đã port; **chưa** có ảnh gốc để so pixel 1:1 |
| Hình thức/preview khớp gốc từng pixel | **UNVERIFIED** — không có ảnh chụp app gốc; mọi so sánh visual hiện dựa trên số liệu pixel + DOM |
| PDF in ra đúng vị trí trên giấy | **UNVERIFIED** — chưa in thử máy in thật; chỉ đo PDF (135.609 B/lá, khổ đúng mm) |
| Số tương tác gốc | Đếm từ mã + cấu trúc UI, một phần **INFERRED** (không chạy app gốc) |
| App gốc chạy được | **Không** chạy (license) — không vượt license, không gọi server bản quyền |
| Hiệu năng với 5.000 lá | **Chưa đo** — mới đo tới 8 lá song song |
| Dữ liệu `vls` gốc | **Hỏng tham chiếu** (19.963/21.160 tín chủ mồ côi) ⇒ không dùng làm baseline nghiệp vụ |

## Bước tiếp theo

1. Anh trả lời 6 câu ở `F. DECISION-MATRIX.md` §4.
2. Tôi chốt phạm vi increment đầu tiên (đề xuất I1) và viết kịch bản đo trước khi sửa bất kỳ dòng code nào.
3. Chỉ sau khi anh duyệt mới bắt đầu implement.

Tài liệu forensics gốc (bằng chứng nền): `docs/forensics/`, đọc gộp tại `docs/forensics/audit-viewer.html`. Báo cáo nghiệm thu Phúc Thọ: `docs/forensics/PHUC-THO-ACCEPTANCE.md`.
