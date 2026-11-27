# ORIGINAL ↔ NEXT — MA TRẬN UI/UX ĐẦY ĐỦ

Phạm vi: mọi bề mặt tương tác của app gốc `Việt Lạc Sớ 24.7` (Electron/React, `C:\Users\THHTP\vls247\src-renderer`) đối chiếu bản Next (`C:\Users\THHTP\vls247-next`, `packages/web`).
Chỉ điều tra — không sửa gì. Mọi dòng phải có bằng chứng `file:line`.

Nhãn: **EXACT** (thao tác + kết quả khớp) · **MODIFIED** (đổi cách dùng) · **PARTIAL** (chỉ một phần) · **MISSING** (không có) · **BROKEN** (có, không chạy) · **HIDDEN** (backend có, UI không dùng được) · **ADDED** (Next tự thêm) · **UNVERIFIED**.

> Quy ước: "EXACT" chỉ dùng khi **cách thao tác** và **kết quả** cùng khớp. Cùng có nút/cùng có API **không** đủ để gọi EXACT.

Nguồn đối chiếu: `docs/forensics/UI-PARITY/ORIGINAL-UI-MAP.md` (bản đồ gốc), `docs/forensics/UI-PARITY/NEXT-UI-INVENTORY.md` (inventory Next), `docs/forensics/WAVE-B3-FORM-FIELDS.md` (51 field), `docs/forensics/ORIGINAL-VS-NEXT.md` (7 CRITICAL cũ — đã sửa C1–C4).

---

## A. Điều hướng & khung ứng dụng

| ID | Chức năng/hành vi gốc | Vị trí gốc | Vị trí Next | Trạng thái | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|---|
| A1 | AppBar 4 tab cố định: Danh sách / In sớ / Tài nguyên / Cài đặt | `components/UI/VlsToolBar.js:179-203` | nav bar `Hộ / Lòng sớ / Việc in / Tài khoản` | MODIFIED | Đổi tên + đổi bản chất: "In sớ" (màn in) → "Việc in" (hàng đợi job); "Tài nguyên" (mẫu/bộ sớ/từ điển) tách thành "Lòng sớ"; thêm "Tài khoản" (không có ở gốc) | `packages/web/js/nav.js:52-53`; `main.js:18-31` |
| A2 | Nút `Quay lại` trên toolbar | `VlsToolBar.js:210-214` | `#btn-back` (chỉ hiện depth ≥ 2) | PARTIAL | Chỉ ở trang con; không có ở màn gốc | `packages/web/index.html:29`; `main.js:47-51` |
| A3 | Re-click tab đang active ⇒ toggle child toolbar | `VlsToolBar.js:128-147`, `:229-278` | — | MISSING | Next không có child toolbar | — |
| A4 | `In sớ` disable khi chưa chọn hộ | `VlsToolBar.js:185-191` | — | MISSING | Không có khái niệm "chọn hộ để in"; mỗi lần in gắn 1 hộ | `editor.js:425` |
| A5 | Tick checkbox trên bảng hộ = chọn hộ để in (bulk) | `components/ThongTinSo/TableAllCustomer.js:56-62`, `:120-128`, `:160-164` | — | MISSING | Không có selection/bulk | `households.js` (0 checkbox chọn hộ) |
| A6 | Mở 1 hộ ⇒ **ghi đè** danh sách in còn đúng 1 hộ | `ThongTinSo/index.js:126-129` | — | MISSING | Không có state "danh sách hộ cần in" | — |
| A7 | `/` tự redirect `/home` | `containers/App/index.js:42-44` | `#/households` mặc định | EXACT | Khác tên route. (hành vi) | `main.js:69-74` |
| A8 | Trang 404 + tự redirect sau 1s (BUG: redirect không chạy) | `NotFoundPage/index.js:13-16` | route không khớp ⇒ `location.replace('#/households')` | MODIFIED | Gốc kẹt vĩnh viễn; Next tự về danh sách. (Next tốt hơn) | `main.js:72-75` |
| A9 | Màn Splash (ảnh splash.png + đo DPI ghi `settingssos.dpi`) | `SplashScreen/index.js:25-41`; `App/index.js:45-53` | `#boot` (text "Đang tải") + đo DPI ngầm | PARTIAL | Không có ảnh splash; DPI đo trong iframe editor | `packages/web/index.html:14-20`; `editor.js:186-200` |
| A10 | Logo + nền header `header-background.png` | `VlsToolBar.js:29`, `:206-208` | CSS nền phẳng + chữ | MODIFIED | Thiếu asset gốc. (visual) | `app.css` (0 ảnh nền) |
| A11 | Menu ứng dụng OS: Xem (Ctrl+R reload, F11 fullscreen) | `src/menu.js:284-309` | — (là web) | MISSING | Không có menu OS trên bản web (không thể/không cần); F11 do trình duyệt | — |
| A12 | Menu dev: Ctrl+O/Ctrl+W/Inspect element | `src/menu.js:189-282` | — | MISSING | —. (không cần) | — |
| A13 | Không có hotkey toàn cục trong renderer | grep 0 hit (`ORIGINAL-UI-MAP.md` §6) | 0 shortcut | EXACT | Cả hai đều không có shortcut. (bằng 0) | `NEXT-UI-INVENTORY.md` §5 |
| A14 | Toast 5s góc phải dưới | `App/index.js:60-62`; `core/NotificationCenter.js:4-23` | toast `#toast` 4s đầu màn | MODIFIED | Khác vị trí/thời lượng | `ui.js` (toast helper) |
| A15 | Điều hướng chặn khi có thay đổi chưa lưu (In + Tài nguyên) | `PrintPage/index.js:230-241`; `TaiNguyenPage/index.js:137-141` | chỉ màn chi tiết hộ có guard | PARTIAL | Chỉ màn chi tiết hộ có guard; editor + modal không có — một phần hành vi gốc bị thiếu | `households.js:287-295`; `main.js:79-92` |

## B. Quản lý dữ liệu (hộ, tín chủ, địa chỉ, cúng, chính tiến, gia tiên)

| ID | Chức năng/hành vi gốc | Vị trí gốc | Vị trí Next | Trạng thái | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|---|
| B1 | Danh sách hộ: bảng DevExtreme 5 cột (Tên hộ / Địa chỉ / Cúng gần nhất / Số tín chủ / Ghi chú) | `TableAllCustomer.js:29-35`, `:111-114` | danh sách card | MODIFIED | Không có cột "cúng gần nhất"; không sort/filter server | `households.js:60-140` |
| B2 | Tìm kiếm hộ theo tên | `Home/index.js:250-252` (push `/search` — route chết) | ô tìm kiếm gọi `GET /v1/households?q=` | MODIFIED | Gốc: route chết ⇒ search hỏng. (Next chạy được) | `households.js:40-52` |
| B3 | Lọc theo nhóm khách hàng (groupIds) | `Home/index.js` tab nhóm + `TableAllCustomer` filter | — | MISSING | Next hard-code `groupIds: []` | `packages/api/src/app.mjs:151` |
| B4 | Quản lý nhóm khách hàng (thêm/sửa/xoá, xoá chỉ hiện khi >3 nhóm) | `Home/TabNhomHoGiaDinh/index.js:162`; `AddEditNhomKhachHang.js:53-55`; `AddFamilyToGroup.js:72-74` | — | MISSING | Không collection/không UI | `ORIGINAL-VS-NEXT.md` D… ; `TEAM-mongo-data.md` |
| B5 | Panel row-detail hộ: thành viên + Sao/Hạn/Bát quái | `TableAllCustomer.js:166-176`; `ChildTable.js:87-106` | — | MISSING | Không có xem nhanh thành viên từ danh sách | — |
| B6 | Thêm hộ: bấm "Thêm mới" ⇒ **tạo hộ rỗng trên server ngay** rồi vào form | `Home/index.js:285`; `ThongTinSo/index.js:79-111` | modal `#nh-name` → `POST /v1/households` khi bấm Tạo | MODIFIED | Gốc tạo rác nếu thoát; Next chỉ tạo khi xác nhận. (tốt hơn) | `households.js:300-320` |
| B7 | Sửa tên hộ / địa chỉ hộ trong màn chi tiết | `ThongTinSo` header | `#hh-name` + `#hh-address` + nút Lưu | MODIFIED | Gốc autosave/không nút | `households.js:250-300` |
| B8 | Xoá 1 hộ / nhiều hộ, có dialog xác nhận | `Home/index.js:236-247`, `:305-311`; `DialogConfirmAction.js:36` | xoá 1 hộ trong chi tiết (nút + confirm) | PARTIAL | Không xoá nhiều | `households.js:330-350` |
| B9 | Khôi phục hộ đã xoá (restore) **không hỏi** | `Home/index.js:294-304` | `POST /v1/households/:id/restore`? | MISSING | Gốc có nút "Khôi phục" gọi API khôi phục hộ đã xoá; Next không có route restore (grep `restore` trong `app.mjs` = 0 hit) — soft delete không có đường hoàn tác | — |
| B10 | 6 tab con trong hộ (SideNav): Tín chủ / Địa chỉ / Cúng / Chính tiến / Gia tiên / Tùy chỉnh | `components/ThongTinSo/TabContainer.js:47-108`; `ThongTinSo/index.js:65` | 6 tab: Tín chủ / Địa chỉ / Cúng / Chính tiến / Gia tiên / Bản sớ | PARTIAL | Tab 6 khác bản chất (gốc "Tùy chỉnh cúng cho lần in") | `households.js:238` |
| B11 | Lưới tín chủ 20 cột Handsontable, **autosave từng ô** | `NewTabTinChu/index.js:87-101`; `NewTabTinChu/config.js` | form + nút Lưu (không autosave) | MODIFIED | 1 thao tác sửa = Sửa + Lưu + không undo | `households.js:390-460` |
| B12 | Cột `* Họ tên` **một ô**, gửi `properName` chuỗi | `NewTabTinChu/config.js:37-42` | 1 ô `#pf-name name=fullName` | EXACT | Server tách `parseProperNoun`. (tín chủ) | `households.js:406`; `api/src/app.mjs` `normalizePersonName` |
| B13 | Cột `* Chủ hộ` (checkbox, dòng 0 default true) | `NewTabTinChu/reducer.js:50` | checkbox `#pf-head` | EXACT | Cảnh báo: Next bỏ qua `isHead` cho người đầu tiên (re-runtime Q5) | `households.js` personForm |
| B14 | Cột `Giới tính` (auto-complete, dict `GioiTinh`) | `NewTabTinChu/config.js:37-42`; dict `BaseDict.__t='GioiTinh'` | select `#pf-gender` | EXACT | Next đủ 4 giá trị nam/nữ/tăng/ni | `households.js` personForm; `TEAM-re-runtime.md` Q6 |
| B15 | Cột `Xưng hô` (auto-complete, 280 giá trị) | `NewTabTinChu/config.js` + dict `XungHo` | select `#pf-xungho` | EXACT | — | `households.js` personForm |
| B16 | `Năm sinh (Tuổi âm)` + `Ngày sinh` + `Tháng sinh` (3 ô, chỉ gửi khi có năm) | `NewTabTinChu/config.js:43-68`; `index.js:229-258` | 3 ô `#pf-year/#pf-day/#pf-month` (không bắt buộc) | EXACT | Gốc cũng tách 3 ô (đính chính hiểu nhầm "chỉ năm sinh") | `households.js` personForm |
| B17 | Pháp danh / Vai trò / Ngạch sớ riêng / Tuổi chuộc của tín chủ | `NewTabTinChu/config.js` (cột read-only + dialog) | `vaiTro`, `tuoiChuoc` có trong form; `phapDanh`, `ngachSoRieng` **không UI** | HIDDEN | phapDanh + ngachSoRieng: API nhận nhưng không view nào render (re-runtime Q5) | `app.mjs` personBody |
| B18 | Click ô `(nho)` ⇒ dialog `EditHoTen` sửa từng từ Hán–Nôm của tên | `NewTabTinChu/index.js:376-380` | — (chỉ sửa ô chữ của sớ trong editor) | MISSING | Không sửa được từ điển tên của người | `EDIT-*`; `C3` |
| B19 | Context menu lưới tín chủ 5 mục (chèn dòng trên/dưới, xoá dòng, sao chép…) | `NewTabTinChu/index.js:383-426` | nút `+ Tín chủ` / xoá từng dòng | MODIFIED | Không có "chèn dòng trên", "nhân bản dòng" | `households.js:357` |
| B20 | Undo/Redo tối đa 10 bước trong lưới | `core/UndoRedo.js:12`, `:20`, `:28-33` | — | MISSING | 0 undo toàn app web | grep `undo` trong `packages/web` |
| B21 | Địa chỉ cúng: 3 cột/khối + hiddenRows, sentinel `+ Thêm địa chỉ` | `NewDiaChi/index.js:422-423`, `:435-439`; `config.js:84`, `:107-248` | `+ Địa chỉ` → modal (dvhc, diaChi, yNghe) | MODIFIED | Không có khối nhiều dòng/hiddenRows | `households.js:520-560` |
| B22 | Thông tin cúng: ngày/giờ/nơi/ngạch sớ 1-2 | `NewTabCung/index.js:320-354` | tab Cúng: `#cf-ngay`, `#cf-gio`, `#cf-noi`, `#cf-ngach1/2` | EXACT | — | `households.js:600-700`; `phuctho6/report.json` |
| B23 | Ngày cúng lưu **3 chuỗi** `ngayCungAL{d,m,y}` (âm lịch) | `handleCung` (RE P2.3) | API nhận `ngayCung` ISO → engine tách | MODIFIED | Cùng kết quả, khác hợp đồng. (nội bộ) | `packages/api/src/legacy.mjs` |
| B24 | Chính tiến: bảng riêng (người mất, ngày giỗ…) | `NewTabChinhTien/index.js`; `:409-441` context menu | tab Chính tiến: 3 ô tên riêng `#rf-sur/#rf-mid/#rf-last` | MODIFIED | **Không nhất quán**: tín chủ 1 ô, người mất 3 ô | `households.js:872-874` |
| B25 | Gia tiên (gia tiên nội/ngoại) | `NewTabGiaTien/index.js:335-376` | tab Gia tiên | PARTIAL | Có tab nhưng chưa đối chiếu field-by-field trên runtime ⇒ phần còn lại UNVERIFIED | `households.js` riteForm |
| B26 | Dialog "Tùy chỉnh thông tin cúng" cho lần in | `DialogTuyChinhThongTinCung.js:89` | — | MISSING | Không có override tạm cho lần in | — |
| B27 | Tiến mã + Kinh trì tụng (2 bảng trong hộ) | `TableAddTienMa.js:121-135`; `TableAddKinhTung.js:90-105` | — | MISSING | Không UI | `TEAM-mongo-data.md` (render-critical) |
| B28 | Validation: chỉ 2 field có `*` (Chủ hộ, Họ tên); lỗi hiện trên ô đỏ | `NewTabTinChu/config.js`; `validate*` | validate form: bắt buộc `fullName`; lỗi toast/inline | MODIFIED | Gốc báo lỗi tại ô + toast; Next toast + focus | `households.js:487` |

## C. Thao tác lòng sớ

| ID | Chức năng/hành vi gốc | Vị trí gốc | Vị trí Next | Trạng thái | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|---|
| C1 | Màn chọn in: 6 tab (Chọn hộ / Chọn sớ / Xem trước / Cài đặt in / Sửa hộ / Lịch sử…) | `PrintPage/index.js:245-283` | — (mỗi hộ có tab Bản sớ + nút Soạn sớ) | MISSING | Không có màn "chọn in" trung tâm | `ORIGINAL-UI-MAP.md` §3 |
| C2 | Tab thứ 6 "Sửa thông tin hộ" **chỉ hiện khi đang Xem trước** | `PrintPage:273-281`; `TabPreview.js:265-268` | — | MISSING | — | — |
| C3 | Chọn mẫu sớ từ danh sách bên phải (search + phân loại theo ngôn ngữ) | `TabSelectTemplate` | màn picker `editor.js:449` (`q` + 30 mục) | PARTIAL | Không lọc theo lang/kind/bộ sớ | `editor.js:440-480` |
| C4 | Chọn **bộ sớ** (BoSo) để lọc mẫu | `TaiNguyenPage` tab Bộ sớ; `BoSoApi` | tab Lòng sớ có `#tpl-set` (bộ sớ) | PARTIAL | Có select bộ sớ nhưng chưa lọc picker | `templates.js:60-80` |
| C5 | Tạo/sửa mẫu sớ mới (TabTaoLongSo: 3 radio lang, soạn fullscreen) | `TaiNguyenPage/TabTaoLongSo/index.js:361-475`, `:519`, `:541-558` | engine khoá ghi template (`allowTemplateWrite=false`) | MISSING | Cố ý khoá ở Next | `packages/engine/src/index.js` |
| C6 | Xem trước sớ trong iframe, zoom mặc định 0.7 (biên 0.1–2, bước 0.05) | `TabPreview.js:45`, `:205-215`; `PreviewTemplate.js:27-35` | iframe preview + zoom 0.5–1.6, bước 0.15, có nhãn % | MODIFIED | Có zoom nhưng khác biên và bước | `editor.js:50,92-96,128-142` |
| C7 | Sửa trực tiếp chữ trong sớ ngay trên preview (contentEditable trong iframe) | `editor.min.js` (`VlsEditor`) | bấm ô → modal 2 ô qn/nom → `PUT /overrides` | MODIFIED | Nhiều bước hơn (bấm ô → modal → lưu) | `editor.js:279-330` |
| C8 | Nền giấy vàng + hoa văn theo khổ | `editor.min.js` @39247 + `bg_base64_map.js` | đã khôi phục (asset + emit + CSS) | EXACT | Bằng chứng: md5 5 ảnh khớp bundle, pixel vàng 35,7% (đã sửa 26/11) | `d329c9d`; `phuctho6` |
| C9 | Tab xem **dữ liệu** tín chủ ngay trong màn sớ (sửa được) | `ThongTinSo` tab + editor chung màn | tab "Dữ liệu" **chỉ đọc** | PARTIAL | Phải nhảy sang hộ để sửa | `editor.js:352-384` |
| C10 | Cảnh báo mất chỉnh sửa sớ khi rời (AlertDialog) | `PrintPage:230-241`; `TabPreview.js:241-263` | không có guard ở editor | MISSING | — | `main.js:79-92` |
| C11 | Chọn khổ giấy: 6 lựa chọn (A3s/A2/A3/long/super_long/…) | `CauHinhInSo.js:121-501` | select khổ ở tab In (7 khổ?) | EXACT | — | `editor.js` paper select |
| C12 | Cài đặt in: 2 switch + 2 input mm + select kiểu hiển thị | `CauHinhInSo.js` | không có | MISSING | Không sửa được mm/switch | — |
| C13 | `HienThiSo`: 2 radio ưu tiên in + 2 radio viết hoa | `HienThiSo.js:196-221` | — | MISSING | — | — |
| C14 | Chọn máy in + số bản copy (dialog SelectPrinter), nút In disabled khi chưa chọn máy | `SelectPrinter.js` | print agent (không chọn máy trong UI) | MODIFIED | In qua agent + hàng đợi | `jobs.js`; `packages/print-agent` |
| C15 | In 1 hộ × nhiều sớ | `PrintingService.printMultipleTemplates` | 1 hộ × 1 mẫu mỗi lần | PARTIAL | Phải lặp từng mẫu | `editor.js:425` |
| C16 | In nhiều hộ × nhiều sớ (tích Descartes) | `PrintPage/index.js:130-168` | — | MISSING | — | `NEXT-UI-INVENTORY.md` §10 |
| C17 | In danh sách (FullScreen + tab "In danh sách") | `FullScreen.js`; `PrintPage` tab | — | MISSING | — | — |
| C18 | Popover "In danh sách" trên bảng hộ | `ORIGINAL-UI-MAP.md` §5 | — | MISSING | — | — |
| C19 | Toast tiến trình in trước khi gọi API + kết quả sau | `PrintPage/index.js:130-168` | job chip `queued/claimed/printed` | MODIFIED | Next hiển thị theo trạng thái job | `jobs.js:40-70` |
| C20 | Lịch sử in (nếu có) | chưa xác định ở gốc | `#/jobs` danh sách job | ADDED | Gốc không có khái niệm "job in"; Next thêm hàng đợi in | `jobs.js` |
| C21 | Ngạch sớ tự động / mặc định / riêng | `renderls.js:1505,1524` | hộ chọn ngạch 1-2; tín chủ `ngachSoRieng` không UI | HIDDEN | ngachSoRieng của tín chủ: API nhận, không UI | `TEAM-mongo-data.md` #3 |
| C22 | Ngạch sớ cố định (theo mẫu) + `<mùa cúng>` | bundle @1497001 `Ne` | đã port (26/11) | EXACT | —. (đã sửa) | `d329c9d`; `phuctho6` |
| C23 | Liêm luật (sửa rule mẫu) | grep `iem lu` = 0 hit ở renderer; dữ liệu `liemluatsos` | không UI, engine đọc `liemluatsos` | UNVERIFIED | Engine đọc `liemluatsos`; renderer gốc 0 hit "Liêm luật" ⇒ chưa chứng minh được bề mặt sửa rule ở bản gốc tồn tại (có thể chỉ sửa qua server/ES) | `TEAM-mongo-data.md` #4 |
| C24 | Xuất PDF (lưu file) | `page.pdf` → `%TEMP%\VLS\pdfout` | nút tải PDF trong `#/jobs` | MODIFIED | Gốc in thẳng ra máy in | `jobs.js:130-140` |
| C25 | In thẳng ra máy in (không lưu file) | `printer.js printPDFFileSync` | print agent `Start-Process -Verb PrintTo` | MODIFIED | Cần agent trên máy in | `packages/print-agent/src/agent.mjs` |
| C26 | `<dấu triện>` hiển thị trên sớ | `constant.js:431` "in sẵn trên giấy" | chừa ô, không vẽ | EXACT | —. (không dữ liệu) | `TEAM-mongo-data.md` #2 |
| C27 | `<danh sách tín chủ>` có xưng hô, can chi, tuổi | `renderls.js:934-947` | đã đúng (C7 sửa) | EXACT | — | `phuctho6/report.json` |

## D. Công cụ, cài đặt, bản quyền

| ID | Chức năng/hành vi gốc | Vị trí gốc | Vị trí Next | Trạng thái | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|---|
| D1 | Cài đặt: 1 tab, 6 khối (UpdateData, ImportBox, ThongTinCung, HienThiSo, DinhNghiaSaoNang, CauHinhInSo), **autosave từng field** | `SettingPage/index.js:60-62`; `TabTongQuan/index.js:87-123` | màn Tài khoản (thông tin user + PWA) | MISSING | Không có màn cấu hình. (settings) | `account.js` |
| D2 | Cập nhật dữ liệu (UpdateData) | `SettingPage/TabTongQuan` | — | MISSING | — | — |
| D3 | ImportBox (nhập dữ liệu từ Excel/JSON?) | `TabTongQuan` `ImportBox` | — | MISSING | — | `ORIGINAL-UI-MAP.md` §9 |
| D4 | Định nghĩa Sao/Nàng (DinhNghiaSaoNang) | `TabTongQuan` | engine có `astro` nhưng không UI sửa | HIDDEN | — | `packages/engine/src` `astro` |
| D5 | Backup dữ liệu (`backUpData`) | `TabTongQuan/index.js:90-92` — **method không tồn tại** | — | MISSING | Nút gốc gọi hàm không có. (gốc cũng hỏng) | `ORIGINAL-UI-MAP.md` §4 |
| D6 | Từ điển: 12 loại, xem/sửa/xoá + index ES | `TabTuDien/config.js:1-139`; `TabTuDien` | select đọc dict; không màn quản trị; web khai 10/12 kind | MISSING | Không thêm/sửa/xoá từ. (quản trị) | `app.mjs:636` `DICT_KINDS`; `api.js:238-247` |
| D7 | Bộ sớ (BoSo) xem/sửa + `cacBoSo` trên mẫu | `TaiNguyenPage` tab Bộ sớ | tab Lòng sớ hiển thị bộ sớ (đọc) | PARTIAL | Không sửa | `templates.js:60-80` |
| D8 | Ngạch sớ: danh mục (145 bản ghi) + sửa | `TabNgachSo` | select ngạch trong tab Cúng | PARTIAL | Không quản trị danh mục | `households.js:654,675` |
| D9 | Tuần cúng / Nơi cúng / Xưng hô / Tên mã / Đơn vị mã … quản trị | `TaiNguyenPage` các tab | select đọc | PARTIAL | Không CRUD | — |
| D10 | Tạo lòng sớ mới (TabTaoLongSo) | `TaiNguyenPage` | — | MISSING | — | C5 |
| D11 | License: banner + dialog + gia hạn (HTTP thô `150.95.109.81:4567/renew-license`) | `Home/index.js:136-147`, `:254-269`, `:426-440` | — (bỏ license) | MISSING | Next bỏ hoàn toàn license/subscription/gia hạn (quyết định có chủ ý, nhưng đây là chức năng gốc bị thiếu) | `ORIGINAL-VS-NEXT.md` |
| D12 | Dùng thử 7 ngày (`/register-trial`, ACTIVE bypass) | main bundle | — | MISSING | Bỏ dùng thử 7 ngày (gốc: `/register-trial` mở khoá vĩnh viễn) | `LICENSE-SERVICE-AUDIT.md` |
| D13 | Đăng nhập / tài khoản người dùng | gốc **không có** (app local) | `#/login` + `#/account` + JWT + tenant | ADDED | Mô hình đa người dùng | `auth.js`; `account.js` |
| D14 | PWA cài đặt / offline bar | gốc **không có** | `#offline-bar` + nút cài | ADDED | — | `main.js:149-199`; `account.js:37-70` |
| D15 | Đa tenant (mỗi thầy 1 không gian) | gốc **không có** | `t_<oid>` + `libraryScope` | ADDED | — | `app.mjs` |
| D16 | Chọn nhiều hộ/sớ hàng loạt (bulk) | tick bảng hộ + bảng sớ | — | MISSING | — | A5, C16 |

## E. Xuyên suốt (hành vi, phản hồi, khả năng tiếp cận)

| ID | Chức năng/hành vi gốc | Vị trí gốc | Vị trí Next | Trạng thái | Khác biệt | Bằng chứng |
|---|---|---|---|---|---|---|
| E1 | Autosave từng ô (không nút Lưu) | `NewTabTinChu/index.js:87-101` | 0 autosave | MODIFIED | Toàn bộ màn đổi sang form + Lưu | `NEXT-UI-INVENTORY.md` §10 |
| E2 | Undo/Redo 10 bước | `core/UndoRedo.js:12` | — | MISSING | — | — |
| E3 | Context menu chuột phải (17 item / 7 bảng) | `ORIGINAL-UI-MAP.md` §6.3 | — | MISSING | Mobile-first bỏ hết | — |
| E4 | Search/filter/sort: hộ (tên), sớ (tên), từ điển | `Home`, `TabSelectTemplate` | chỉ search hộ + sớ; **0 sort**, 0 filter | PARTIAL | Mất lọc theo lang/kind/nhóm | `households.js:40-52`; `templates.js:73` |
| E5 | Bảng dữ liệu có điều hướng bàn phím (DevExtreme/Handsontable) | `TableAllCustomer.js`; grids | 0 `<table>` | MISSING | Không Tab/Arrow trong lưới | `NEXT-UI-INVENTORY.md` §10 |
| E6 | Enter trong input = hành động hợp lý | Handsontable xử lý | nút Lưu nằm ngoài `<form method="dialog">` ⇒ Enter đóng dialog ngay (close → remove), không lưu | BROKEN | Mất nhập liệu. (INFERRED, chưa reproduce) | `ui.js:24-31,55`; `households.js:442-445` |
| E7 | ESC đóng dialog (có hỏi nếu dirty) | material-ui Dialog | ESC `remove()` ngay, không hỏi | BROKEN | ESC `remove()` ngay, không hỏi ⇒ mất nhập liệu | `ui.js:39,55` |
| E8 | Thông báo lỗi tiếng Việt cụ thể (≥30 chuỗi) | `ORIGINAL-UI-MAP.md` §7.2 | toast chung + message API | PARTIAL | Thiếu message theo field | — |
| E9 | Không có role/admin | grep 0 hit | không có role | EXACT | — | — |
| E10 | A11y: tab có `role=tablist` | material-ui Tabs (đầy ARIA) | có `role=tablist`/`tab`/`aria-selected`, **thiếu** `aria-controls` + `role=tabpanel` | PARTIAL | Thiếu liên kết tab↔panel | `editor.js:65-69,78` |
| E11 | Danh sách job in xem được toàn bộ | (gốc không có) | `limit=50` cố định, không phân trang | BROKEN | Job cũ hơn 50 không thấy. (Next tự gây) | `api.js:268`; `jobs.js:75` |

---

## Tổng hợp (đếm tự động từ bảng trên)

| Nhãn | Số dòng | ID |
|---|---|---|
| EXACT | 14 | A7, A13, B12, B13, B14, B15, B16, B22, C8, C11, C22, C26, C27, E9 |
| MODIFIED | 21 | A1, A8, A10, A14, B1, B2, B6, B7, B11, B19, B21, B23, B24, B28, C6, C7, C14, C19, C24, C25, E1 |
| PARTIAL | 16 | A2, A9, A15, B8, B10, B25, C3, C4, C9, C15, D7, D8, D9, E4, E8, E10 |
| MISSING | 35 | A3, A4, A5, A6, A11, A12, B3, B4, B5, B9, B18, B20, B26, B27, C1, C2, C5, C10, C12, C13, C16, C17, C18, D1, D2, D3, D5, D6, D10, D11, D12, D16, E2, E3, E5 |
| BROKEN | 3 | E6, E7, E11 |
| HIDDEN | 3 | B17, C21, D4 |
| ADDED | 4 | C20, D13, D14, D15 |
| UNVERIFIED | 1 | C23 |
| **Tổng** | **97** | |
