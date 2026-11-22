# RE SUMMARY — Việt Lạc Sớ 24.7 → sản phẩm mới (Phase 0 exit)

Nguồn: `docs/re-backend.md` (531 dòng), `docs/re-uiux.md` (458 dòng), `docs/re-runtime.md` (268 dòng),
`docs/db-samples.md` (dữ liệu thật từ `vlsdb.gz`). Tất cả đều từ mã nguồn đã khôi phục 100%
(`main.prod.js.map` 1954/1954 sourcesContent, `renderer.prod.js.map` 1050/1050) + bản cài thật 768 MB.

## 1. Sản phẩm là gì (đã xác minh)
Electron + Express 4 + Mongoose 5 + MongoDB nhúng **3.4.15** + `ws` + puppeteer + `printer.dll` (.NET qua edge-js).
`productName: Việt Lạc Sớ 24.7`, v0.0.26, build 1427. 106 route, 60 file model (41 là discriminator vào **một**
collection `BaseDict` 41.955 bản ghi), ~90 hàm `buildXxx` trong `renderls.js` (3.460 dòng) dựng dữ liệu cho template.
Nghiệp vụ: quản lý hộ gia đình (tín chủ / chính tiến / gia tiên / địa chỉ cúng / thông tin cúng) → chọn "lòng sớ" (763 mẫu)
→ render HTML tuyệt đối theo mm trên khổ A3s (470×300) → in PDF qua DLL, hoặc xuất danh sách A4.

## 2. Feature inventory (nhóm → quyết định đề xuất)

| # | Nhóm | Hiện trạng | Đề xuất |
|---|---|---|---|
| F1 | Hộ gia đình (khách hàng) + nhóm | CRUD + ref arrays, 6 tab, không validate | **Giữ + sửa**: 1 form, validate inline, lưu 1 lần |
| F2 | Tín chủ / gia quyến (21k docs) | tên Quốc ngữ + Nôm, sao/hạn/bát quái, tuổi, vai trò | **Giữ**, gộp thành 1 bảng sửa nhanh |
| F3 | Chính tiến / gia tiên | schema trùng lặp 15 trường, ngày mất dạng từ vựng | **Gộp 1 model "người"**, giữ nguyên ngữ nghĩa ngày |
| F4 | Địa chỉ cúng | danh sách dòng `{dvhc, diaChi, flipFlags}` tự do | **Giữ dữ liệu, chuẩn hoá UI** (không đổi format lưu) |
| F5 | Thông tin cúng | ngày âm `{d,m,y}` dạng chuỗi, giờ, tuần, nơi cúng | Giữ, thêm validate + chuyển đổi lịch |
| F6 | Dị từ điển (13 loại) | 1 collection `BaseDict`, 41 discriminator | **Giữ** (read-mostly), tách bảng tra cứu |
| F7 | Lòng sớ (763 mẫu) | Mixed 1,54 MB/doc, cell tuyệt đối, rewrite khi render | **Bắt buộc tương thích** — xem Q5 |
| F8 | Bộ sớ | 26 bộ, tham chiếu 2 chiều | Giữ, bỏ tham chiếu 2 chiều |
| F9 | Liêm luật sớ | config key = **nhãn tiếng Việt**, 762 bản ghi | **Giữ + ánh xạ** sang field ổn định |
| F10 | Cài đặt in (singleton) | ~25 boolean + hộp mm + 7 khối font size | Giữ, gom thành preset |
| F11 | Render preview | `/render-template`, cache TTL=1s, mỗi lần lật trang gọi lại | **Viết lại**: cache đúng key, render 1 lần/nhiều trang |
| F12 | In | puppeteer PDF + `printer.dll` (sync trong callback) | **Tách print agent Windows** |
| F13 | In danh sách (cúng lễ đầu năm, dâng sao giải hạn) | render A4 bằng nối chuỗi | Viết lại bằng template HTML |
| F14 | Tìm kiếm | ES (tắt) + fallback regex 15 nhánh, pageSize 10 cứng | Thay bằng index thật (FTS) |
| F15 | Trạng thái in | poll `/printing-status` + event ws, queue trong RAM | Job queue có persist |
| F16 | Soạn sớ trực tiếp trong preview | jQuery WYSIWYG, không undo, không save, không autosave | **Quyết định lớn** — xem Q6 |
| F17 | Bản quyền | `150.95.109.81:4567`, license.zip + `vlslicense.dll` | Bỏ (sản phẩm mới) |
| F18 | Backup/restore, import CSV, reindex, ad slot, autoUpdater | có, nhiều cái chết | Bỏ / làm lại tối thiểu |

## 3. Điểm yếu đã xác minh (ưu tiên sửa khi viết lại)
1. GET có side-effect: `GET /khach-hang/:cId` ghi `address`; render ghi lại `longsos.template`; `POST /dia-chi` sửa corpus gợi ý.
2. Cache render hỏng: mọi trang lưu 1 key → chỉ trang cuối còn; TTL 1s (prod) → render lại toàn bộ mỗi lần xem.
3. Filter nhóm bị nuốt: `loadCustomersByPage` gán nhầm biến → `?groupId=` trả tất cả.
4. Không transaction ở bất kỳ đâu → mất tín chủ / sai chủ hộ khi 2 tab cùng sửa.
5. Mọi response HTTP 200 (`{success:false}`) → không phân biệt "không tìm thấy" vs "mất DB".
6. `opentype.loadSync` + `freeMemory()` xoá cache font **sau mỗi lần in** → parse lại TTF tới 33,8 MB trong request path.
7. Queue in trong RAM, `resetCounters` mỗi request → 2 job báo sai tiến độ; gọi DLL .NET **đồng bộ** trong callback.
8. Không có index cho tên/SĐT khách; search regex `.*x.*` không dùng được index; `searchCustomers` cứng page 10.
9. `shortUID` mất `unique`, `LiemLuatSo.shortUID` gõ `require:` thay `required:` → 2 bản ghi cùng UID, luật nào thắng là ngẫu nhiên.
10. Nút "In" ở Home trỏ `/chon-in` không tồn tại + redirect NotFound hỏng → **in hàng loạt từ danh sách bất khả thi**.
11. Toast "Đã chuyển lệnh in" phát **trước khi** API trả về.
12. Editor không có undo/save/autosave; huỷ ở dialog "lưu?" vẫn chạy tiếp tác vụ.

## 4. Hiệu năng (đo được, không suy diễn)
- `asar` 173,9 MB; `main.prod.js` 21,1 MB (chứa aws-sdk); `dist` 46 file/33,1 MB; fonts 217,4 MB; bin 136,3 MB (12/13 công cụ mongo không dùng); installer 249,2 MB; bản cài 768,2 MB.
- **mongod khởi động lạnh 8,2 s** (log: 15:18:00.191 → 15:18:08.419 "waiting for connections"), cache_size 3563 M.
- DB: 405,8 MB file, ~83 MB dữ liệu sống, 315 MB là log/preplog; `longsos` trung bình **1,54 MB/doc**.
- Không có Chromium r588429 đi kèm → trên máy này app **quit ngay khi boot** (không có dialog, splash biến mất).
- Splash tối thiểu 5 s; license check timeout 30 s gọi mạng trước khi bất cứ thứ gì load.

## 5. Ma trận tin cậy
- **VERIFIED**: danh sách route/model/field, 106 route, schema từ DB thật, kích thước file, boot order (đọc code), 8,2 s cold start (log), Chromium thiếu, license không chặn cứng ở prod.
- **INFERRED**: thời gian render/template, RSS/RAM, khả năng chịu tải 10k hộ, mapping ES trên máy khách thật.
- **UNKNOWN**: ngữ nghĩa nhị phân của `template` (1,54 MB Mixed), giao thức `printer.dll` (DLL không có trong bản khôi phục), chất lượng từ điển Hán–Nôm, dữ liệu `autoincrements/recentusages` thuộc build cũ.

## 6. Ràng buộc kỹ thuật cho sản phẩm mới
- Render lòng sớ phụ thuộc font metrics (opentype) + toạ độ tuyệt đối mm → **phải chạy server-side hoặc trong worker**, không render bằng CSS thường.
- In giấy khổ A3s/A2/long cần Windows spooler + driver máy in → **không thể từ Android/iOS trực tiếp**; cần print agent.
- 763 mẫu + dữ liệu khách đang dùng là tài sản thật → migration phải đọc được định dạng cũ.
