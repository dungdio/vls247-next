# UNVERIFIED REGISTER — những gì chưa chứng minh được

Nguyên tắc: một mục chỉ rời danh sách này khi có **bằng chứng trực tiếp** (file gốc + output, ảnh chụp bản gốc,
PDF gốc, hoặc phép đo lặp lại được). UNVERIFIED không được biến thành PASS.

Trạng thái: `OPEN` = chưa có bằng chứng · `BLOCKED` = có blocker cụ thể · `PARTIAL` = có bằng chứng một phần.

| ID | Nội dung | Trạng thái | Lý do / blocker | Kế hoạch xác minh |
|---|---|---|---|---|
| U1 | Visual parity pixel-level (màn soạn sớ gốc ↔ Next) | OPEN | Chưa có ảnh chụp màn hình gốc ở cùng khổ/zoom; vision backend đang rate-limit nên chưa so bằng mắt | Chạy app gốc trên máy này (không cần license), chụp preview A3s mẫu Phúc Thọ; chụp Next cùng khổ; `vision_pixel_diff` + đo RGB mép |
| U2 | PDF/bản in gốc có nền vàng hay không | PARTIAL | Code gốc: `html2pdf.js` không `printBackground` ⇒ suy ra trắng; **chưa có 1 file PDF gốc** để kiểm | Tìm PDF cũ trong `%TEMP%\VLS\pdfout` / thư mục người dùng; nếu không có, in thử 1 sớ bằng app gốc ra PDF (máy in ảo) rồi đo pixel |
| U3 | Warm drift có ảnh hưởng người dùng thật không | PARTIAL | Đã dựng lại drift (`golden-warm.js`) và thấy dấu vết trong DB (`margin.top==0` 95,7%), nhưng chưa biết 1 phiên làm việc thật render bao nhiêu lần | Đo trên app gốc: số lần render/phiên, số lần restart; log `console.log("Quá trình scaling…")` |
| U4 | Byte-identity: `main.prod.js` đã ship ↔ ghép từ 1.954 source | OPEN | Chưa build lại bundle từ sourcesContent để so hash | Build lại bằng webpack cùng config, so sha256; nếu không build được thì đóng vĩnh viễn là INFERRED |
| U5 | L3/L4: nhiều hộ, nhiều ngôn ngữ, 4 khổ còn lại | BLOCKED | Chưa có reference độc lập cho các tổ hợp này (L1/L2 chỉ 1 hộ/1 lang/A3s) | Dùng engine gốc headless làm reference, chạy 3 hộ × 3 lang × 5 khổ cho 5 mẫu Phúc Thọ, so HTML + PDF pixel |
| U6 | Ngữ nghĩa giới tính khi render | PARTIAL | `TinChu.js:415 isMale = gender === 'nam' || 'tăng'` so **chuỗi**, nhưng DB lưu **ObjectId**; chưa rõ đoạn nào chuyển ObjectId → chuỗi | Trace `translateGioiTinh`/dict lookup trong `vendor/server/data/methods/TinChu.js`; render 2 hộ chỉ khác gender, diff HTML |
| U7 | `printer.dll` — mapping paper name, copies, orientation | PARTIAL | Chỉ đọc được strings/IL-level; chưa gọi thật (không có máy in) | In thử ra "Microsoft Print to PDF" với 1 job; so khổ/copies; nếu cần, ILSpy |
| U8 | Tìm kiếm Elasticsearch | OPEN | Next không triển khai; chưa kiểm index mapping thật | Đọc `src/server/es/*`; liệt kê field index; quyết định giữ/bỏ |
| U9 | Bảng `settings` (khoá cấu hình) | PARTIAL | Chưa liệt kê đủ khoá + default | Dump `settings` từ `vls`, đối chiếu chỗ đọc trong source |
| U10 | `cacBoSo` / bộ sớ mở rộng | PARTIAL | Biết mẫu Phúc Thọ trỏ `6a5df6cd18e51569e8057a85`, chưa rõ cách bộ sớ sinh nhiều trang/nhiều sớ | Render 1 job có bộ sớ, đếm trang/kết quả |
| U11 | Font Hán/Nôm: font nào engine thực sự dùng, nhúng PDF thế nào | PARTIAL | Next nhúng `@font-face`; gốc dùng puppeteer + font hệ thống (chưa xác định danh sách) | So danh sách font trong PDF gốc vs Next (`pdffonts`), so glyph |
| U12 | Android/PWA trên máy thật | BLOCKED | Chưa có thiết bị; HTTPS qua tunnel tạm | Khi có máy: cài PWA, test touch/form/preview/PDF |
| U13 | License G2 khi offline / server không tới được | OPEN | Không được gọi server thật; chưa rõ hành vi cache | Đọc `license-247-lines.js` nhánh lỗi mạng; mô phỏng bằng local stub (chỉ đọc code, không gọi thật) |
| U14 | Hiệu năng gốc (cold start, render) | PARTIAL | Có 8,2 s cold start mongod; chưa đo end-to-end app gốc | Đo bằng log của app gốc khi khởi động |
| U15 | 6 ZIP orphan chưa khớp DB (#9, 83, 89, 90, 91, 92) | OPEN | ZIP song-ngữ tách thành 2 doc; 13/19 khớp chính xác, 6 chưa | So cell-by-cell 6 cặp này với doc tương ứng |
| U16 | Hành vi đóng overlay license = thoát app | PARTIAL | Đọc code renderer `app-exit-confirmed`; chưa chạy | Chạy app gốc không license, bấm đóng, xác nhận |
| U17 | `isVirtual` chặn cứng khi chạy trong máy ảo | PARTIAL | Chỉ thấy nhánh `return` trong bundle; chưa chạy VM | Không cần (môi trường thật không phải VM) |

## Ghi chú

- U1/U2 là hai mục **chặn nghiệm thu visual + print parity**. Không được báo "khớp gốc" khi hai mục này còn OPEN.
- U5 là mục chặn "render parity đầy đủ": hiện chỉ có bằng chứng cho 1 hộ/1 ngôn ngữ/A3s.
- U3 ảnh hưởng đến việc có nên giữ quyết định "tắt write-back" của Next (D6 trong `ORIGINAL-VS-NEXT.md`).
