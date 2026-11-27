# A. PRODUCT-PRINCIPLES — VLS247 Next

> Trạng thái: **đề xuất để duyệt** (giai đoạn phân tích & thiết kế, chưa sửa `packages/**`, chưa đổi DB).
> Nhãn bằng chứng dùng trong suốt bộ tài liệu: `[V]` = VERIFIED (đọc được trong mã/dữ liệu/đo được), `[I]` = INFERRED (suy ra từ mã, chưa chạy), `[?]` = UNVERIFIED.
> Nguồn số liệu: `docs/forensics/UI-PARITY/*`, `docs/forensics/*`, đo mới trong `docs/product/pdf-*.json`.

---

## 1. Vision

VLS247 Next là **bàn làm việc soạn và in sớ** cho một người hành nghề: mở lên là biết hôm nay phải làm gì, nhập dữ liệu một lần, in đúng, in nhanh, sai thì sửa ngay tại chỗ, đóng máy giữa chừng vẫn không mất việc.

Không phải bản sao giao diện của VLS247 gốc. App gốc là **tài liệu tham chiếu nghiệp vụ** (dữ liệu nào, quy tắc nào, sớ ra sao), không phải khuôn mẫu UI/UX hay kiến trúc.

**Câu hỏi trung tâm** (theo yêu cầu của anh): *Next phải vận hành thế nào để một thầy cúng làm việc nhanh hơn, ít sai hơn, ít phải nghĩ về phần mềm hơn — đồng thời đẹp và dễ dùng hơn cả gốc lẫn Next hiện tại?*

---

## 2. Người dùng

| Vai | Mô tả | Điều họ cần | Điều họ sợ |
|---|---|---|---|
| **Thầy chính** | Người hành nghề, quyết định nội dung sớ, ký/đóng dấu | Sửa được từng chữ Hán–Nôm; thấy đúng trước khi in; in hàng loạt | In sai tên/ngày/nơi cúng; mất dữ liệu khách quen |
| **Phụ việc / người nhà** | Nhập danh sách tín chủ, địa chỉ, chạy lệnh in | Nhập nhanh, ít câu hỏi, không cần hiểu Hán–Nôm | Nhập sai mà không biết; làm hỏng dữ liệu của thầy |
| **Người mới / dùng không thường xuyên** | Vài lần/tháng | Được dẫn từng bước, chữ Việt rõ nghĩa, không cần nhớ vị trí nút | Bấm sai, mất hồ sơ, không biết bắt đầu từ đâu |
| **Chủ cơ sở nhiều thầy** (định hướng, chưa nghiệm thu) | Nhiều người dùng chung máy chủ | Tách dữ liệu từng thầy; phân quyền | Dữ liệu thầy này lẫn thầy kia |

**Không phải người dùng thiết kế:** lập trình viên, người dùng CLI, người cần API. API là phương tiện, không phải sản phẩm.

---

## 2bis. Thang bằng chứng fidelity của lòng sớ (bắt buộc dùng thay cho "PASS")

"Test xanh" không nói được tờ sớ có đúng hay không. Mọi tuyên bố về độ trung thực phải chỉ rõ mức:

| Mức | Nghĩa | Ai được phép tuyên bố | Trạng thái hiện tại |
|---|---|---|---|
| **F1** | Engine cho output ổn định giữa các lần chạy | kỹ thuật | đạt, **nhưng tự tham chiếu** (baseline sinh từ chính candidate) `[V]` |
| **F2** | Khớp **chữ** với reference độc lập lấy từ app gốc | kỹ thuật | đạt một phần: 1 mẫu (504), 1 hộ, 3 ngôn ngữ `[V]` |
| **F3** | Khớp **bố cục** (vị trí/kích thước ô) với reference | kỹ thuật | `[?]` chưa có reference hình học |
| **F4** | Khớp **PDF raster** (pixel) | kỹ thuật | `[?]` |
| **F5** | Khớp **bản in vật lý** | kỹ thuật + máy in thật | `[?]` chưa có máy in |
| **F6** | **Anh nghiệm thu rõ ràng** theo mẫu/nhóm tín chủ | chỉ anh | **chưa có** |

Luật:
- Không được viết "đã nghiệm thu", "fidelity 100%", "0 rủi ro" khi chưa có F6.
- Không được coi F1 là bằng chứng nội dung: không sửa engine **không** đồng nghĩa sớ không sai — dữ liệu đầu vào, override, snapshot, cấu hình giấy và đường tạo job đều có thể làm sai bản sớ.
- Mở rộng sang mẫu khác chỉ sau khi mẫu đang làm đạt F6.
- Chi tiết: `H. DESIGN-REVIEW.md` §0.4.

---

## 3. Sáu trục chất lượng (theo chỉ đạo) và cách đo

| Trục | Nghĩa trong dự án này | Cách đo (đề xuất, chưa có số cho mọi mục) |
|---|---|---|
| Functional coverage | Không mất năng lực nghiệp vụ cần thiết | Bảng `F. DECISION-MATRIX` — mỗi năng lực có trạng thái + bằng chứng |
| Behavioral improvement | Cùng công việc, ít thao tác/chuyển ngữ cảnh hơn gốc và ít hơn Next hiện tại | Đếm click/màn/modal/lần gõ lại; đo thời gian hoàn thành trên 3 kịch bản chuẩn |
| UX quality | Người mới biết bước tiếp theo; người quen không bị chặn | Test 5 người (3 mới, 2 quen) cùng một kịch bản; đếm số lần hỏi trợ giúp, số lỗi |
| Visual quality | Có hệ thống, phân cấp rõ, mật độ hợp lý trên desktop | Checklist typography/spacing/contrast; không dùng "nhiều khoảng trắng" làm tiêu chí |
| Engineering quality | Render đúng, in không trùng, phục hồi sau crash | Test tự động + benchmark in 100/500/1.000/5.000 bản |
| Ritual fidelity | Sớ Phúc Thọ (và mẫu thuộc phạm vi) khớp bản gốc và được anh nghiệm thu | So HTML/PDF gốc–Next; ảnh so sánh; chữ ký nghiệm thu của anh |

Không dùng "số test PASS", "số dòng matrix EXACT" hay "số tính năng" thay cho 6 trục trên.

---

## 4. Mười nguyên tắc thiết kế (ràng buộc, không phải khẩu hiệu)

**P1. Công việc là đơn vị thiết kế, không phải màn hình.**
Mỗi vùng giao diện phải trả lời: "nó giúp hoàn thành việc nào trong bao nhiêu thao tác?" Vùng nào không trả lời được thì bỏ.

**P2. Một ngữ cảnh làm việc cho một việc đang làm.**
Dữ liệu hộ, danh sách tín chủ, yêu cầu cúng, xem trước sớ, nút in phải có khả năng ở cùng một ngữ cảnh khi công việc cần. Không bắt người dùng đi qua 3 màn để in 1 lá sớ.
*Hiện trạng Next: in 1 sớ cần ~8 tương tác qua 3 route (`#/households/:id` → picker → editor → `#/jobs`) `[V]` — `NEXT-UI-INVENTORY.md` §5.*

**P3. Hành động nằm cạnh đối tượng.**
Sửa tín chủ thì nút thêm/sửa/xoá nằm trên hàng đó; sửa chữ trên sớ thì sửa ngay trên tờ sớ. Không có "bảng chức năng" tách khỏi dữ liệu.

**P4. Không giấu chức năng thường dùng sau tab/modal/expand.**
Tab chỉ dùng khi hai việc **loại trừ nhau** và mỗi việc cần toàn bộ diện tích. Modal chỉ dùng cho quyết định ngắn (xác nhận, chọn 1 mục). Expand chỉ khi nội dung phụ thật sự phụ.
*Hiện trạng: tab Dữ liệu của editor chỉ đọc `[V]`; bảng hộ là card list, không sửa tại chỗ `[V]`.*

**P5. Nhập một lần, dùng nhiều nơi.**
Dữ liệu hộ/tín chủ/địa chỉ nhập một lần; mọi lần in dùng lại, chỉ override phần khác biệt (mẫu, nơi cúng, ngạch sớ, số bản). Override thuộc **lần in**, không ghi đè dữ liệu gốc.
*Gốc: sửa ô trên sớ lưu theo `cellsConfigRuntime` của template/hộ `[V]`; Next: `soOverrides` theo (tenant, template, household) `[V]` — cùng tinh thần, khác phạm vi.*

**P6. An toàn dữ liệu bằng Undo, không bằng hộp thoại.**
Mọi thao tác sửa dữ liệu phải hoàn tác được (Ctrl+Z/Ctrl+Shift+Z), kể cả khi đã autosave. Hộp thoại xác nhận chỉ dành cho hành động không hoàn tác được (xoá hộ, in hàng loạt, khôi phục backup).

**P7. Trạng thái luôn nhìn thấy.**
Bốn trạng thái phải hiện liên tục ở nơi làm việc: **đã lưu / chưa lưu / đang in / lỗi**. Không có cảm giác "không biết máy đã lưu chưa".
*Hiện trạng: Next autosave = 0 `[V]`, phải bấm Lưu; gốc autosave từng ô nhưng không có chỉ báo trạng thái `[V]`.*

**P8. Chữ nghề, không chữ kỹ thuật.**
Nhãn dùng từ người hành nghề dùng: "Họ tên", "Năm sinh (Tuổi âm)", "Ngày cúng", "Ngạch sớ", "Xưng hô". Không "entity", "payload", "job", "tenant" trên UI. Thông báo lỗi phải nói **phải làm gì**, không chỉ nói "không hợp lệ".

**P9. Bàn phím là công dân hạng nhất, chuột là mặc định.**
Tab/Enter/Arrow/Ctrl+Z/Ctrl+S/Ctrl+P hoạt động ở mọi vùng dữ liệu; không có thao tác nào chỉ làm được bằng chuột. Phụ việc nhập 20 tín chủ không được rời bàn phím.
*Hiện trạng: Next 0 keyboard shortcut `[V]`; gốc Handsontable có điều hướng ô + menu chuột phải, 0 hotkey toàn cục `[V]`.*

**P10. Máy yếu vẫn dùng được; máy mạnh không bị chặn.**
Mục tiêu tối thiểu: Windows 10, 4 GB RAM, Chrome/Edge còn hỗ trợ. Trang đầu < 1 s trên máy đó; 1 sớ xem trước < 1 s khi đã cache; không tải cả 744 mẫu vào một lần.

---

## 5. Đánh đổi: chấp nhận / không chấp nhận

**Chấp nhận**
- Bỏ mô hình "mỗi chức năng một tab" của gốc, gộp thành workspace theo công việc.
- Bỏ Handsontable (nặng, khó kiểm soát, license) → lưới tự viết hoặc thư viện nhẹ hơn, **giữ hành vi**: sửa tại ô, Enter xuống dòng, Tab sang phải, autosave + undo.
- Desktop-first; mobile chỉ cho việc đã chốt (xem, sửa nhanh, ký nhận) — không ép mobile-first.
- Giữ nguyên hành vi nghiệp vụ đã kiểm chứng của engine (Hán–Nôm, rule, ngạch sớ) — không "cải tiến" cách sinh chữ.

**Không chấp nhận**
- Đánh đổi độ chính xác nội dung sớ để lấy tốc độ hay giao diện đẹp.
- In trùng bản khi retry job chưa chắc trạng thái.
- Tự tạo hồ sơ rỗng trên server khi người dùng chỉ muốn in nhanh (lỗi của gốc: mở "hộ mới" là tạo bản ghi ngay `[V]` — `ThongTinSo/index.js:97-111`).
- Giới hạn số bản in ở tầng ứng dụng vì "dễ code".
- "Nhiều khoảng trắng = hiện đại", "ít nút = dễ dùng".

---

## 6. Non-goals (giai đoạn này)

- Không thiết kế lại engine render, không đổi nền giấy/renderer (đang tạm dừng theo chỉ đạo).
- Không mở rộng sang 744 mẫu; phạm vi nội dung vẫn là Phúc Thọ tới khi nghiệm thu.
- Không làm subscription/cloud/multi-tenant UI khi chưa có quyết định sản phẩm.
- Không hứa hẹn hiệu năng in khi chưa benchmark trên máy in thật.

---

## 7. Định nghĩa "tốt hơn gốc" (để nghiệm thu, không phải để tuyên bố)

Một increment chỉ được coi là "tốt hơn gốc" khi, trên cùng kịch bản và cùng dữ liệu:

1. Số thao tác ≤ gốc (đo bằng bảng đếm, không ước lượng cảm tính).
2. Số lần chuyển ngữ cảnh ≤ gốc.
3. Không thêm bước bắt buộc nào mà gốc không có.
4. Có ít nhất một điểm mạnh gốc không có (ví dụ: undo, tìm kiếm, trạng thái in rõ, không tạo hồ sơ rỗng).
5. Không làm giảm độ chính xác nội dung sớ (đối chiếu HTML/PDF với reference đã chốt).
6. Có test/kiểm chứng tương ứng và có ảnh/HTML nghiệm thu cho anh xem.

Nếu không đạt 1–3, gọi là "khác", không gọi là "cải tiến".

---

## 8. Liên kết

- Hành trình người dùng: `docs/product/B. USER-JOURNEYS.md`
- Đo ma sát gốc vs Next: `docs/product/C. UX-FRICTION-AUDIT.md`
- Thiết kế luồng mới: `docs/product/D. WORKFLOW-REDESIGN.md`
- In quy mô lớn: `docs/product/E. PRINT-SCALE-DESIGN.md`
- Quyết định từng năng lực: `docs/product/F. DECISION-MATRIX.md`
- Thứ tự làm: `docs/product/G. IMPLEMENTATION-ROADMAP.md`
- Bằng chứng nền: `docs/forensics/UI-PARITY/MATRIX.md`, `ORIGINAL-UI-MAP.md`, `NEXT-UI-INVENTORY.md`, `MISSING-FUNCTIONALITY.md`, `UNAPPROVED-CHANGES.md`, `BLIND-SPOTS.md`
