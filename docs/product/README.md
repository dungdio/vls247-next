# VLS247 Next — tài liệu sản phẩm (giai đoạn phân tích & thiết kế)

> Đây **không phải** kế hoạch triển khai đã được duyệt. Đây là câu trả lời cho câu hỏi: *Next nên vận hành thế nào để thầy cúng làm nhanh hơn, ít sai hơn, đỡ phải nghĩ về phần mềm hơn, và dễ dùng hơn cả app gốc lẫn Next hiện tại?*
> Không có dòng production code nào bị sửa trong giai đoạn này; không migration DB; không gọi license server.
> **Bản mới nhất cần đọc trước:** `H. DESIGN-REVIEW.md` — nó sửa một số kết luận của A–G và chứa Roadmap V2 + Decision gates.

## Đọc theo thứ tự này

| File | Trả lời câu hỏi | Ghi chú |
|---|---|---|
| [A. PRODUCT-PRINCIPLES.md](A.%20PRODUCT-PRINCIPLES.md) | Sản phẩm để làm gì, cho ai, đo bằng gì, nguyên tắc bất khả xâm phạm | có **thang fidelity F1–F6** (§2bis) |
| [B. USER-JOURNEYS.md](B.%20USER-JOURNEYS.md) | Người dùng thật làm việc gì, từ đơn giản đến phức tạp | UC1–UC10 |
| [C. UX-FRICTION-AUDIT.md](C.%20UX-FRICTION-AUDIT.md) | Công sức hiện tại tốn ở đâu — gốc vs Next | đã sửa T16/§5/§6 |
| [D. WORKFLOW-REDESIGN.md](D.%20WORKFLOW-REDESIGN.md) | Luồng mới, bỏ/gộp thao tác gì | §9.1 tách 3 cách chọn 100 hộ; §9.2 workspace sớm |
| [E. PRINT-SCALE-DESIGN.md](E.%20PRINT-SCALE-DESIGN.md) | In hàng nghìn lá: kiến trúc, trạng thái, chống in trùng | §2 viết lại: `printBackground` vô hiệu |
| [F. DECISION-MATRIX.md](F.%20DECISION-MATRIX.md) | Từng nhóm chức năng: RESTORE/IMPROVE/KEEP/ADD/DEFER/NEEDS EVIDENCE | D4, D12, D14 đã sửa |
| [G. IMPLEMENTATION-ROADMAP.md](G.%20IMPLEMENTATION-ROADMAP.md) | ~~thứ tự increment~~ | **đã bị H §D thay thế** (giữ để tra lịch sử) |
| [H. DESIGN-REVIEW.md](H.%20DESIGN-REVIEW.md) | **Đọc trước**: mâu thuẫn đã sửa, thiết kế phải đổi, Roadmap V2, gates, 8 acceptance scenarios | bản gần nhất |

## Câu trả lời ngắn

**Next nên là một không gian làm việc theo công việc, không phải một bộ màn hình nối tiếp.** Người dùng mở app với một việc cụ thể trong đầu ("in cho 12 hộ sáng nay", "sửa tên ông A rồi in lại"), và mọi thứ cần cho việc đó phải nằm trong **một ngữ cảnh** — không phải đi qua 4 route và 8 modal.

Ba năng lực mất mát gây đau thật, theo thứ tự:
1. **In hàng loạt** (gốc có, Next không có) — chặn hoàn toàn công việc in nhiều hộ.
2. **Nhập liệu trực tiếp + autosave + Undo** — gốc có autosave từng dòng và undo 10 bước qua chuột phải (hẹp nhưng có thật); Next thay bằng form + nút Lưu, không autosave, không undo. Nhập 20 người: ~100 tương tác vs mục tiêu ~40.
3. **Chọn nhiều hộ trên danh sách** (gốc có, Next không có) — là điều kiện của (1).

## Quyết định cần anh chốt (rút gọn — chi tiết ở `H` §E)

| # | Quyết định | Đề xuất |
|---|---|---|
| G1 | Chế độ giấy khi onboarding | Hỏi một lần (không mặc định ngầm), kèm in thử 1 lá trước khi in hàng loạt |
| G2 | Mức xác nhận khi in hàng loạt | Tự động; chỉ hỏi khi có nhóm trạng thái `unknown`, xác nhận **theo khoảng liên tục** |
| G3 | Lưu khách vãng lai | Đến hết phiên + nút "lưu thành hộ"; **không** TTL tự động |
| G4 | Bố cục workspace | Preset theo nhiệm vụ (`nhập`/`soạn`/`in`) + co giãn tay |
| G5 | Phạm vi đợt đầu | I0 → I1 → I2 → I3 (đường tới hạn) |
| G6 | Ai sửa từ điển | Mọi tài khoản thầy (như gốc), có audit |

Ngoài ra `F` §4 còn 6 câu chi tiết (liêm luật, backup/restore, mô hình đợt, thứ tự…).

## Điều tôi phản biện lại (không đồng ý hoàn toàn với đề xuất ban đầu)

- **"Đợt công việc" như thực thể trung tâm**: nguy cơ thành nguồn sự thật thứ hai và biến việc đơn giản thành quy trình nhiều bước. Đề xuất: **đợt = hàng đợi dòng tường minh**, mỗi dòng trỏ về hộ hoặc dữ liệu vãng lai; không "tích Descartes mù" (gốc in `families × longSoIds` — nguồn sinh bản ngoài yêu cầu).
- **Xác nhận "đã in"**: không thể đảm bảo tuyệt đối khi OS/máy in không cung cấp bằng chứng đủ mạnh. Thiết kế 3 tầng M1/M2/M3 và **không** báo "đã in xong" khi chỉ có "đã gửi lệnh".
- **Khách vãng lai**: cần, nhưng chính sách lưu phải do anh chốt (đề xuất: hết phiên), không đặt TTL chỉ vì dễ.
- **Autosave**: autosave không có Undo nguy hiểm hơn không autosave; hai thứ phải đi cùng nhau và phải định nghĩa với `rev`/409 + snapshot đã freeze.
- **In hàng nghìn lá**: khả thi về render (đo 82–143 lá/phút), nhưng **máy in vật lý** mới là điểm nghẽn và chưa đo; không hứa 5.000 lá.

## Giới hạn bằng chứng (đọc trước khi tin bất kỳ con số nào)

| Điều | Trạng thái |
|---|---|
| Nội dung lòng sớ khớp gốc | **F1 đạt (tự tham chiếu)**, **F2 đạt một phần** (1 mẫu 504, 1 hộ, 3 ngôn ngữ); F3–F5 `[?]`; **F6 chưa có** (chưa được anh nghiệm thu) |
| Nền giấy vàng trên màn hình | **VERIFIED** có asset 5 JPEG trong bundle gốc; Next thiếu lớp áp dụng ⇒ preview trắng |
| Nền giấy trong PDF/in | **VERIFIED là không có** ở cả gốc và Next (`yellowShare = 0,0` với cả hai giá trị cờ) |
| Hình thức/preview khớp gốc từng pixel | **UNVERIFIED** — không có ảnh chụp app gốc đủ tin cậy; so sánh dựa trên pixel + DOM |
| PDF in ra đúng vị trí trên giấy | **UNVERIFIED** — chưa in thử máy in thật; mới đo PDF (135.609 B/lá, khổ đúng mm) |
| Hiệu năng render | **VERIFIED** ở mức 1–8 lá (warm 660 ms/lá; 82 lá/phút tuần tự, 143 song song); số "cold 1.947 ms" **không có trong file đo** nên đã bỏ |
| Hiệu năng 1.000–5.000 lá | **Chưa đo** |
| Số tương tác gốc | Đếm từ mã + cấu trúc UI; một phần **INFERRED** (không chạy được app gốc) |
| App gốc chạy được | **Không** (license) — không vượt license, không gọi server bản quyền |
| Dữ liệu `vls` gốc | **Hỏng tham chiếu** (19.963/21.160 tín chủ mồ côi) ⇒ không dùng làm baseline nghiệp vụ |

## Bước tiếp theo

1. Anh duyệt/sửa 6 gates ở `H` §E (và 6 câu ở `F` §4 nếu muốn chốt luôn).
2. Tôi chốt phạm vi increment đầu (đề xuất I0 + I1) và viết kịch bản đo trước khi sửa bất kỳ dòng code nào.
3. Chỉ sau khi anh duyệt mới bắt đầu implement.

Bằng chứng nền: `docs/forensics/` (đọc gộp: `docs/forensics/audit-viewer.html`). Hồ sơ Phúc Thọ: `docs/forensics/PHUC-THO-ACCEPTANCE.md` — trạng thái **chờ anh nghiệm thu (F6)**, không phải "đã nghiệm thu".
