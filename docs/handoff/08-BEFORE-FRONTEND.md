# Handoff trước thiết kế frontend

Mốc xuất phát `d615e13`. Lượt này triển khai API, engine, print agent và test. Bàn làm việc D0–D9 vẫn dùng giao diện hiện hành.

## Hợp đồng API cho bước thiết kế

| Nghiệp vụ | API và dữ liệu chính |
|---|---|
| Mở hộ trong ngữ cảnh | `GET /v1/households/:id/context` trả hộ, tín chủ, địa chỉ, thông tin cúng, tiền mã/kinh chung, chính tiến và gia tiên. Dùng các route ghi hiện có, với `rev` như trước. |
| Tìm nhanh | `GET /v1/search?q=…&limit=…` tìm hộ, tín chủ và mẫu người dùng được phép xem. Tối đa 30 kết quả mỗi nhóm. Tên và địa chỉ khớp chuỗi theo chữ có dấu, không phân biệt hoa thường. |
| Hộ đã xoá | `GET /v1/households?active=deleted` xem hộ xoá mềm. `PATCH /v1/households/:id` với `{"active":true}` khôi phục hộ. |
| Chuyển hồ sơ hộ | `GET /v1/households/:id/export` tải JSON có `version:1`. `POST /v1/households/import` nhận tệp đó và một `Idempotency-Key`, tạo bản sao trong tenant đăng nhập. Các ID từ điển/mẫu vẫn tham chiếu thư viện cùng bộ dữ liệu. Tệp bao gồm dữ liệu đang dùng và bản sửa theo ô. |
| Từ điển | `GET /v1/dict` liệt kê loại. `GET /v1/dict/:kind?q=…&limit=…&offset=…` trả kết quả tra Quốc ngữ/Nôm phân trang. |
| Xuất PDF hàng loạt | `POST /v1/print/batches` tạo lượt xuất tệp, `copies` lặp cả tài liệu trong từng PDF. `GET /v1/print/batches/:id?offset=…&limit=…` phân trang item qua `itemTotal`. Đã bỏ trần 500 hộ mỗi lượt. Kích thước body HTTP vẫn do Fastify kiểm soát. |
| Cấu hình giấy | `GET/POST /v1/print/paper-profiles` và `PATCH /v1/print/paper-profiles/:id`. Profile gắn máy in, khổ giấy, chế độ `preprinted` hoặc `blank`, độ lệch và tỉ lệ. Sửa profile cần đúng `rev` và cần đối soát lại. |
| In lẻ và in lại | `POST /v1/print/jobs` nhận `paperProfileId`, `copies` và `Idempotency-Key`. `GET /v1/print/jobs?householdId=…&status=…` tra lịch sử. `POST /v1/print/jobs/:id/reprint` tạo job mới từ nội dung gốc với khóa riêng. |
| Đợt in vật lý | `POST /v1/print/runs` tạo đợt nháp bằng profile đã xác nhận và khóa riêng. Thêm các job bằng `POST /v1/print/jobs` với `runId` và khóa riêng từng mục. `POST /v1/print/runs/:id/start` chốt danh sách. Có `pause`, `resume`, `cancel`, cùng `GET /v1/print/runs/:id` và `GET /v1/print/jobs?runId=…` để đọc tiến độ. |

Lệnh lặp cùng khóa và nội dung trả về bản ghi cũ. Dùng khóa mới cho lần tạo bản sao hoặc in lại có chủ ý. Tệp JSON xuất hộ chứa dữ liệu cá nhân của hộ nên quản lý quyền truy cập như dữ liệu nguồn.

## Chu trình xác nhận giấy

1. Tạo một profile có máy in, khổ và loại giấy đã chọn.
2. Tạo đúng một bản in thử bằng `calibrationPrint:true` và `paperProfileId`. Print agent phiên bản 2 nhận lease, lấy PDF, rồi xin quyền gửi Windows bằng `POST /v1/print/jobs/:id/spool`.
3. Người vận hành kiểm giấy đã ra rồi gọi `POST /v1/print/jobs/:id/resolve` với `{"printed":true}`. Sau khi xem vị trí chữ, gọi `POST /v1/print/paper-profiles/:id/verify` với `{"testJobId":"<id>"}` để xác nhận profile.
4. Tạo đợt in hoặc job thường bằng profile đó. Job `spooled-unknown` chờ đối soát. Nếu đã xác nhận chưa in, dùng `resolve` với `printed:false` trước khi quyết định in lại.

Print agent cũ cần được cập nhật cùng API. Kết nối máy Windows bằng `VLS_AGENT_TOKEN` và ràng tenant của API bằng `VLS_AGENT_TENANT`. Job không có profile còn thử được với `--dry-run`. Lệnh gửi driver và giấy đã ra là hai mốc riêng. Nếu mất lease trước khi xin quyền gửi, job có thể được nhận lại. Sau khi được cấp quyền gửi, không tự in lại.

## Kiểm chứng và mốc còn mở

- Bộ test API, MongoDB, print agent, PDF Chromium và trình duyệt D0–D9 chạy trên dữ liệu thử riêng. Test PDF đo khổ A3s và phân biệt chế độ có nền. Test hàng đợi xác nhận phân trang lượt 601 hộ, chưa đo năng suất render hoặc in 601 lá.
- Báo cáo đối chiếu lịch sử ghi 737 mẫu khớp byte ở lớp HTML và 7 mẫu lỗi ở cả hai bên. Chạy lại tự kiểm của bộ so sánh bằng `node scripts/audit/compare-html.mjs --self-test`. Lượt này thiếu DB và font gốc để render lại trọn thư viện, hoặc đo fidelity trên giấy.
- Quyền sửa từ điển dùng chung vẫn chờ quyết định trong [04-DECISIONS.md](04-DECISIONS.md). Cần chốt phạm vi ghi và kiểm tra kiểu dữ liệu từng loại với engine trước khi nghiệm thu CRUD từ điển.
- Nghiệm thu lô in, profile và offset cần máy in Windows, giấy thực tế và người xác nhận. Chính sách lưu khách vãng lai, tiêu chí fidelity và các nền tảng sau Windows theo các quyết định còn mở.
