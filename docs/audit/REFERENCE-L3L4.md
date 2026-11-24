# Reference L3/L4 — điều tra phương án độc lập (không cần admin)

Trạng thái: **BLOCKED** — chưa tạo được một reference trực quan/PDF nào từ ứng dụng gốc trên máy này.

Bất biến đang áp dụng (m04851, m04996): reference L3/L4 phải là đầu ra **độc lập** từ ứng dụng
VLS247 gốc hoặc bản in gốc. Không được dùng hai output cùng engine đã port để tự chứng minh.
Thiếu bằng chứng ⇒ UNVERIFIED, không PASS.

## 1. Bằng chứng đã kiểm trên máy này

| Hạng mục | Kết quả | Cách kiểm |
|---|---|---|
| Process app gốc đang chạy | không có | `Get-Process` không có `VLSo247` |
| Windows service Mongo của app | không có (`vlsMongoDB`) | `Get-Service`/`sc query` |
| Thư mục dữ liệu app | `C:\ProgramData\VLS` **không tồn tại** | `Test-Path` |
| Cổng server app | 10012 đóng; 7102 mở (mongod thủ công, DB `vls` + `vls2`) | `Get-NetTCPConnection` |
| Chrome mà `html2pdf.js` chấp nhận | `%LOCALAPPDATA%\Chromium\Application\chrome.exe` — **không tồn tại** | `Test-Path`, `Get-ChildItem` |
| PDF cũ do app sinh | **không có** file `.pdf` nào trong thư mục cài | `Get-ChildItem -Recurse -Include *.pdf` |
| `%TEMP%\VLS` (pdfout/htmlout của app) | **không tồn tại** | `Test-Path` |
| Thư mục AppData của app | không có (`vlso247`/`vietlac`/`247`) | `Get-ChildItem $env:APPDATA,$env:LOCALAPPDATA -Directory` |

Kết luận 1: **ứng dụng gốc chưa từng render/in trên máy này**, nên không có artifact quá khứ
(ảnh tờ sớ, PDF) để dùng làm reference. Không thể "nhặt" reference từ đĩa.

Kết luận 2: nhánh PDF của code gốc **không thể khởi tạo** ở đây, vì `GG_CHROME_BIN_LIST`
(`src/server/utils/html2pdf.js:17-23`) chỉ còn đúng một đường dẫn Chrome và các đường dẫn
Google Chrome khác đã bị comment.

## 2. Vì sao chạy app gốc trực tiếp cũng không xong (không admin)

`src/main.dev.js:241-290` — `initializeMongoService()`:

- tên service `vlsMongoDB`, cài bằng `mongod.exe --config … --install` (`src/mongo_services.js:95-105`),
  chạy bằng `net start "vlsMongoDB"` (`:114-124`) — cả hai cần Administrator;
- nếu cài/khởi chạy thất bại, app hiện hộp thoại "Vui lòng khởi động phần mềm với quyền Adminstrator."
  nhưng **không throw**, boot đi tiếp.

`src/main.dev.js:292-330` — `initMongo()`:

- ghi `config\mongo.conf` với `port=7101`, `bind_ip=127.0.0.1`, dbpath `C:\ProgramData\VLS\db`;
- dbpath đó **chưa tồn tại** ⇒ nếu service chạy được thì DB cũng rỗng, không có lòng sớ để render.

Nghĩa là: app gốc boot được về mặt tiến trình, nhưng DB rỗng + Chromium thiếu ⇒ không sinh nổi
một tờ sớ. Không có đường "miễn phí" nào cho reference ở đây.

## 3. Đường đi khả thi (đã kiểm tính sẵn có, chưa thực hiện — cần bạn duyệt)

Bản Chromium mà bản app này yêu cầu (r588429) **tải được**:

```
https://storage.googleapis.com/chromium-browser-snapshots/Win_x64/588429/chrome-win32.zip
→ HTTP 200, 136 913 619 byte
```

Nếu đặt đúng chỗ (`%LOCALAPPDATA%\Chromium\Application\chrome.exe`, thư mục người dùng, không
service, gỡ được bằng cách xoá thư mục), thì pipeline gốc chạy lại được:

L4 (PDF gốc) — `src/server/utils/html2pdf.js`:
- `convert(html, personName, tenSo, widthMm, heightMm, pageRanges=[1])`
- chrome-headless-render-pdf với `noMargins:true, includeBackground:false, landscape:false,
  windowSize:[1366,768], paperWidth/Height = mm→inch`, mặc định **chỉ trang 1**;
- PDF ghi vào `%TEMP%\VLS\pdfout\<person>.<tenSo>.<DD_MM_YYYY_HH_mm_ss>.<W>x<H>.pdf`.
- Biến thể puppeteer (`AnotherHtml2Pdf`): `page.setViewport({1366,768,isLandscape:true})` +
  `page.pdf({width:'<W>mm', height:'<H>mm', displayHeaderFooter:false, landscape:false})`.

L3 (ảnh) — cùng build Chromium đó, raster trang sớ ở đúng `windowSize` và đúng bề rộng mm.

Các bước cần duyệt trước khi làm:

1. Tải + giải nén Chromium r588429 (~137 MB) vào `%LOCALAPPDATA%\Chromium\Application` (chỉ trong
   profile người dùng, không cài đặt hệ thống, xoá được).
2. Chạy **code server gốc** (`server.bundle.js`) trỏ vào MongoDB đang có (`vls`) thay vì cài service —
   không sửa code, chỉ đặt biến môi trường; cần xác nhận licence DLL không chặn render.
3. Sinh PDF gốc cho đúng bộ mẫu, lưu vào `docs/audit/refpdf/`, kèm log + sha256.
4. So song song: PDF gốc vs PDF của ta — MediaBox/pageCount/font nhúng, và raster từng trang
   (cùng DPI, cùng build Chromium) → diff điểm ảnh, ghi mọi vùng lệch, không dùng ngưỡng để bỏ qua.
5. Lưu ý trung thực: nếu Chromium dùng để raster **khác** build app dùng, kết quả L3 chỉ là
   UNVERIFIED-with-note, không phải PASS.

Rủi ro đã biết của đường này: (a) licence DLL của bản gốc có thể chặn in/render khi chưa kích hoạt;
(b) `pageRanges` mặc định chỉ trang 1 — phải gọi đúng tham số để phủ nhiều trang; (c) thời gian
chạy lớn hơn L1/L2 vì mỗi PDF là một lần khởi động Chrome.

## 4. Điều KHÔNG được coi là reference

- Render lại HTML đã PASS L1/L2 bằng chính engine port của ta rồi gọi đó là "bản gốc".
- Ảnh/PDF do pipeline của ta sinh ra, kể cả khi HTML đầu vào giống hệt.
- Ảnh chụp màn hình app gốc ở chế độ preview UI (khác khổ in, có scale).
