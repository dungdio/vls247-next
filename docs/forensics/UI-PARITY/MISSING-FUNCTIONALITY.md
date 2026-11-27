# MISSING FUNCTIONALITY — mọi chức năng gốc chưa có trên giao diện Next

Nguồn: `docs/forensics/UI-PARITY/MATRIX.md` (97 dòng, nhãn đếm tự động).
Bộ này gồm **35 dòng MISSING + 3 dòng HIDDEN** (+ 16 dòng PARTIAL nêu riêng ở §5 vì chỉ thiếu một phần).

Không có dòng nào ở đây được "đề xuất bỏ"; danh sách chỉ để anh quyết định khôi phục gì.

---

## 1. Nhóm nghiệp vụ in — thiệt hại lớn nhất

| ID | Chức năng gốc | Vì sao quan trọng | Bằng chứng gốc |
|---|---|---|---|
| A5 | Tick checkbox trên bảng hộ = chọn hộ để in | Đây là **cơ chế chọn đầu vào của toàn bộ luồng in**; bỏ ⇒ không thể in nhiều hộ | `components/ThongTinSo/TableAllCustomer.js:56-62`, `:120-128`, `:160-164`; `PrintDataManager.setListFamilyIdPrint` |
| A6 | Mở 1 hộ ⇒ ghi đè danh sách in còn đúng hộ đó | Quy tắc ngầm điều khiển "in gì" | `ThongTinSo/index.js:126-129` |
| C1 | Màn "Chọn in" trung tâm 6 tab (Chọn sớ / Xem trước / Cài đặt in / Sửa hộ / In danh sách…) | Là màn làm việc chính khi in; Next thay bằng "mỗi hộ một tab Bản sớ" | `PrintPage/index.js:245-283` |
| C16 | In nhiều hộ × nhiều sớ (tích Descartes) | Chức năng in hàng loạt cho thầy cúng | `PrintPage/index.js:130-168`; `PrintingService.printMultipleTemplates` |
| C17 | "In danh sách" (in bảng danh sách tín chủ khổ A4) | Đầu ra riêng, không phải sớ | `FullScreen.js`; `PrintPage` tab |
| C18 | Popover "In danh sách" trên bảng hộ | Điểm vào nhanh của C17 | `ORIGINAL-UI-MAP.md` §5 |
| C12 | Cài đặt in: 2 switch + 2 input mm + select kiểu hiển thị | Chỉnh lề/khổ in thực tế | `CauHinhInSo.js` |
| C13 | `HienThiSo`: 2 radio ưu tiên in + 2 radio viết hoa | Quyết định chữ in ra | `HienThiSo.js:196-221` |

## 2. Nhóm quản lý dữ liệu

| ID | Chức năng gốc | Vì sao quan trọng | Bằng chứng gốc |
|---|---|---|---|
| B3 | Lọc hộ theo nhóm khách hàng | Với thầy nhiều khách, đây là cách duy nhất gom nhóm | `Home` tab nhóm; Next hard-code `groupIds: []` tại `packages/api/src/app.mjs:151` |
| B4 | Quản lý nhóm khách hàng (thêm/sửa/xoá, gán hộ vào nhóm) | CRUD đầy đủ ở gốc | `Home/TabNhomHoGiaDinh/index.js:162`; `AddEditNhomKhachHang.js:53-55`; `AddFamilyToGroup.js:72-74` |
| B5 | Panel row-detail: thành viên + Sao/Hạn/Bát quái của hộ | Xem nhanh không cần mở hộ | `TableAllCustomer.js:166-176`; `ChildTable.js:87-106` |
| B9 | Khôi phục hộ đã xoá | Next xoá mềm nhưng **không có đường hoàn tác** (route restore 0 hit) | `Home/index.js:294-304` |
| B18 | Dialog `EditHoTen` sửa từng từ Hán–Nôm của tên người | Sửa tên khi engine dịch sai | `NewTabTinChu/index.js:376-380` |
| B20 | Undo/Redo 10 bước trong lưới | Cứu thao tác sai khi autosave | `core/UndoRedo.js:12`, `:28-33` |
| B26 | Dialog "Tùy chỉnh thông tin cúng" cho riêng lần in | Sửa tạm mà không đổi dữ liệu hộ | `DialogTuyChinhThongTinCung.js:89` |
| B27 | Tiến mã + Kinh trì tụng | Hai bảng dữ liệu cúng của hộ | `TableAddTienMa.js:121-135`; `TableAddKinhTung.js:90-105` |

## 3. Nhóm tài nguyên / cấu hình / bản quyền

| ID | Chức năng gốc | Bằng chứng gốc |
|---|---|---|
| A3 | Re-click tab ⇒ toggle child toolbar | `VlsToolBar.js:128-147`, `:229-278` |
| A4 | `In sớ` disable khi chưa chọn hộ | `VlsToolBar.js:185-191` |
| A11 | Menu ứng dụng OS (Xem: Ctrl+R / F11) | `src/menu.js:284-309` |
| A12 | Menu dev (Ctrl+O/Ctrl+W/Inspect) | `src/menu.js:189-282` |
| C2 | Tab 6 "Sửa thông tin hộ" chỉ hiện khi đang Xem trước | `PrintPage:273-281`; `TabPreview.js:265-268` |
| C5 | Tạo/sửa mẫu sớ (TabTaoLongSo, 3 radio lang, soạn fullscreen) | `TaiNguyenPage/TabTaoLongSo/index.js:361-475`, `:519`, `:541-558` |
| C10 | Cảnh báo mất chỉnh sửa sớ khi rời màn | `PrintPage:230-241`; `TabPreview.js:241-263` |
| D1 | Màn Cài đặt 1 tab / 6 khối, autosave từng field | `SettingPage/index.js:60-62`; `TabTongQuan/index.js:87-123` |
| D2 | Khối "Cập nhật dữ liệu" | `TabTongQuan` |
| D3 | `ImportBox` (nhập dữ liệu) | `TabTongQuan` |
| D5 | Nút "Sao lưu dữ liệu" — **gốc gọi hàm không tồn tại** ⇒ cả hai bên đều không có | `TabTongQuan/index.js:90-92` |
| D6 | Quản trị 12 loại từ điển (xem/sửa/xoá + index ES) | `TabTuDien/config.js:1-139` |
| D10 | Tạo lòng sớ mới | `TaiNguyenPage` tab |
| D11 | License/subscription/gia hạn (HTTP thô `150.95.109.81:4567/renew-license`) | `Home/index.js:136-147`, `:254-269`, `:426-440` |
| D12 | Dùng thử 7 ngày (`/register-trial`) | main bundle `checkLicense` |
| D16 | Thao tác hàng loạt (chọn nhiều hộ/sớ) | trùng A5/C16 |

## 4. HIDDEN — backend có, UI không dùng được

| ID | Chức năng | Bằng chứng |
|---|---|---|
| B17 | `phapDanh` + `ngachSoRieng` của tín chủ: API nhận, không view nào render | `packages/api/src/app.mjs` personBody; re-runtime Q5 |
| C21 | Ngạch sớ riêng của tín chủ: `ngachSoRieng` vào DB nhưng không UI | `TEAM-mongo-data.md` #3 |
| D4 | Định nghĩa Sao/Nàng: engine có `astro`, không màn sửa | `packages/engine/src/index.js` `astro` |

Ngoài ra **6 route API không có UI** (HIDDEN cấp route, không phải dòng matrix): `GET /v1/templates/:id/rules` (`app.mjs:762`), `GET /v1/templates/:id/payload` (`:774`), `DELETE /v1/overrides/:templateId` (`:689`), `GET /v1/print/jobs/:id` (`:1049`), `POST /v1/print/agent/claim` (`:1058`), `POST /v1/print/jobs/:id/result` (`:1098`); cùng 4 hàm chết trong `packages/web/js/api.js` (`dropOverride:195`, `rules:229`, `payload:230`, `print.job:270`).

## 5. PARTIAL — có nhưng chỉ một nửa (cần biết trước khi quyết định)

`A2` nút Quay lại chỉ ở trang con · `A9` không có splash/DPI UI · `A15` guard mất dữ liệu chỉ ở 1 màn · `B8` không xoá nhiều hộ · `B10` tab 6 khác bản chất · `B25` gia tiên chưa đối chiếu field · `C3` picker không lọc lang/kind/bộ sớ · `C4` chọn bộ sớ nhưng không lọc mẫu · `C9` tab dữ liệu chỉ đọc · `C15` in 1 hộ × 1 mẫu mỗi lần · `D7` bộ sớ chỉ đọc · `D8` danh mục ngạch sớ chỉ đọc · `D9` từ điển phụ chỉ đọc · `E4` không sort/lọc · `E8` thiếu thông báo lỗi theo field · `E10` tab thiếu `aria-controls`/`tabpanel`.

---

**Con số tổng**: 97 dòng đối chiếu → **14 EXACT**, 21 MODIFIED, 16 PARTIAL, 35 MISSING, 3 HIDDEN, 3 BROKEN, 4 ADDED, 1 UNVERIFIED ⇒ **83/97 dòng chưa đạt EXACT**.
