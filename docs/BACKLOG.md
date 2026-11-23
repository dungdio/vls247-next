# Backlog

Việc đã biết nhưng **không** thuộc phase đang chạy. Mỗi mục ghi lý do hoãn và điều kiện để bắt đầu.

Trạng thái: P0–P3 hoàn tất tại commit `bcd95d3`. Không có việc nào đang chạy.

## Từ P3 (deferred khi kết thúc P3)

| # | Việc | Lý do hoãn | Điều kiện bắt đầu |
|---|------|-----------|-------------------|
| 1 | Cài và kiểm PWA trên Android thật (qua HTTPS) | P3 chỉ kiểm được service worker + offline shell bằng Playwright; máy ảo không đại diện cho Chrome Android | Có điện thoại Android + chứng chỉ HTTPS (hoặc tunnel) — cần người dùng thật cầm máy |
| 2 | Khảo sát usability với thầy cúng thật | Cần người dùng thật; P3 mới kiểm bằng 5 journey tự động | Có 2–3 người dùng thật đồng ý thử; chốt kịch bản khảo sát trước |
| 3 | Journey còn thiếu: in hàng loạt nhiều hộ, cập nhật PWA khi đang mở, xoay màn hình/foreground trên máy thật | Ba tình huống này cần nhiều hộ thật hoặc thiết bị thật; hiện mới có 1 hộ/lần in | Sau mục 1 (có thiết bị thật) hoặc khi có dữ liệu nhiều hộ để thử |
| 4 | Nợ kỹ thuật: sweeper cho print job kẹt `claimed`, 1 token agent dùng chung, PDF phụ thuộc Chrome hệ thống, khoá sửa mẫu dùng chung, không có undo | Không chặn luồng chính; sửa trước sẽ là tối ưu hoá sớm khi chưa có tải thật | Khi có nhiều agent/tải thật, hoặc khi có sự cố job kẹt đầu tiên |
