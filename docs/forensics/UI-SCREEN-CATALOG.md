# UI-SCREEN-CATALOG — VLS247 ("Việt Lạc Sớ 24.7") — Khảo cổ UI/UX

**Phạm vi (READ ONLY):** `C:\Users\THHTP\vls247\src-renderer` (renderer khôi phục từ sourcemap), đối chiếu `C:\Users\THHTP\vls247-next\analysis\{renderer.prod.js,dist-style.css}`.
**Phương pháp:** giải mã sourcemap → 200 file .js nguồn. Toàn bộ file renderer bị **mojibake CP1252** (byte UTF-8 bị đọc như Latin-1 rồi lưu lại); đã sửa bằng `scripts/forensics/dump.ps1` + `grep.ps1` (decode 1252 → re-encode → UTF-8). Mọi trích dẫn dưới đây là **text sau khi sửa**, khớp đúng chuỗi hiển thị cho người dùng.
**Nhãn:** `[V]`=VERIFIED (đọc trực tiếp code), `[I]`=INFERRED (suy ra từ code/config, chưa chạy app), `[U]`=UNVERIFIED, `[C]`=CONFLICT (code tự mâu thuẫn).

---

## 1. Kiểm kê màn hình

Router: `containers/App/index.js:64-70`. Không có layout/menu dùng chung ngoài `VlsToolBar` (mỗi page tự render toolbar). `ToastContainer autoClose={5000}` bọc toàn app (`App/index.js` render).

| # | Route | Component | Tiêu đề / nội dung tiếng Việt | Nút chính |
|---|-------|-----------|-------------------------------|-----------|
| 1 | `/` | `SplashScreen` | Màn khởi động (`App/index.js:64`) | — `[U]` nội dung |
| 2 | `/home` | `Home` | Danh sách hộ gia đình (bảng `TableAllCustomer`) | 7 tab con: `Thêm mới`, `DS các hộ gia đình`, `Các hộ gia đình đã xóa`, `Xóa`/`Khôi phục`, `Quản lý nhóm`, `Thêm vào nhóm`, `Xóa khỏi nhóm` (`Home/index.js:389-422`) |
| 3 | `/thong-tin-so/:familyId` | `ThongTinSo` | Hộ gia đình — 6 tab (xem §3) | Sidebar vàng `#ca9d43` + toolbar cha 4 tab |
| 4 | `/settings` | `SettingPage` | Cài đặt — chỉ 1 tab `Tổng quan` (`SettingPage/index.js:60-61`) | — |
| 5 | `/tai-nguyen` | `TaiNguyenPage` | Tài nguyên: tạo lòng sớ, từ điển, mẫu in (`TabTaoLongSo`, `TabTuDien`, `SettingTemplate`) | Nút trong từng tab (`TabTaoLongSo/index.js:361-451`) |
| 6 | `/print/*` | `PrintPage` | In sớ | 6 tab: `Chọn lòng sớ`, `Tùy chỉnh cúng`, `Xem trước`, `In ngay`, `In danh sách`, `Sửa thông tin hộ gia đình` (`PrintPage/index.js:248-276`) |
| 7 | `""` | `NotFoundPage` | Trang 404 (`App/index.js:70`) | — |
| — | (không route) | `ChonInPage`, `SettingPrint` | Có thư mục container nhưng **không được import trong `App`** | — `[I]` dead code |

Toolbar cha dùng chung (`components/UI/VlsToolBar.js:179-203`): `Danh sách` / `In sớ` / `Tài nguyên` / `Cài đặt` (icon Material), phải: `Quay lại` (`:213`, gọi `history.goBack()`), logo giữa. Tab `In sớ` **disabled** khi không có hộ nào được chọn và path không chứa `thong-tin-so` (`:187`) `[V]`.

Home – bảng khách hàng (`components/ThongTinSo/TableAllCustomer.js:29-35`): cột `Chủ hộ`, `Số điện thoại`, `Ngày đăng ký cúng`, `Địa chỉ`, `Ghi chú`; DevExtreme Grid có sort/group/filter (`Tìm kiếm` placeholder `:168`), phân trang `{from}-{to} của {count}` (`:175`), cột thao tác Sửa/Xóa (`:134-139`), chọn nhiều dòng bằng checkbox (`:160-165`). Bấm Sửa → `/thong-tin-so/:id` (`Home/index.js:457`).

**Không có menu trái toàn cục / không có sidebar điều hướng chung** — điều hướng chỉ bằng 4 tab AppBar + `Quay lại` `[V]`.

---

## 2. Tab Tín chủ (`NewTabTinChu`) — trọng tâm

### 2a. Luồng THÊM một tín chủ mới `[V]`

1. Home → tab con **`Thêm mới`** (index 0):
   `handleClickChildToolBar` → `this.props.history.push('/thong-tin-so/new')` (`Home/index.js:285-286`).
2. `ThongTinSo.componentWillMount` thấy `params.familyId === 'new'` → gọi `upsertFamily()` → `khachHangApi.addOrUpdateCustomer({ addOrUpdateCustomerBody: {} })` (**tạo hộ rỗng ngay trên server**, không qua form), rồi `history.push('/thong-tin-so/'+id)` (`ThongTinSo/index.js` `upsertFamily`). Lỗi → toast `'Không thể thêm mới hộ gia đình'`.
3. Tab mặc định là `tc` (Tín chủ) — `initialState.tabActive='tc'` (`ThongTinSo/index.js`).
4. **Không có dialog "thêm tín chủ".** Người dùng nhập trực tiếp vào lưới Handsontable (`HotTable`, `NewTabTinChu/index.js:355-428`):
   - Dòng trống: bấm chuột phải → `Chèn dòng dưới` (`:400-403`, action `insertRow`).
   - Ô bắt buộc theo nhãn `*`: **`* Chủ hộ`** (checkbox) và **`* Họ tên`** (`config.js:25-31`, `:37-42`). Ghi chú trên đầu trang: "Các trường có dấu * là các trường bắt buộc phải nhập để có thể lưu thông tin" (`ThongTinSo/index.js:147`).
   - Giá trị mặc định có sẵn: (a) dòng 0 luôn được tick `Chủ hộ` khi bảng khởi tạo (`NewTabTinChu/reducer.js:50`) và khi hộ chưa có ai (`NewTabTinChu/index.js` `getTinChuData`: `if (!response.body.result.length) tableData[0][CHUHO]=true`); (b) ô `In` tự bật khi có Họ tên (`reducer.js:86-87`); (c) `Giới tính` tự điền từ tên qua `suggestGender(newValue)` (`reducer.js:91-94`).
   - **Không có nút Lưu.** Lưu là tự động: mỗi lần sửa ô → `updateData` → `componentWillReceiveProps` thấy `page.tableSettings.data` đổi và `rowsModify` khác rỗng → `saveData()` gọi `tinChuApi.saveTinChu` (`NewTabTinChu/index.js:87-101` + `saveData`). Chuột phải → `Lưu dữ liệu` (`:420-423`) là lưu cưỡng bức toàn bộ (`forceSave`).
   - Xóa: chuột phải → `Xóa dòng này` (`:405-408`) → `deleteTinChu({ids})`; nếu xóa hết chủ hộ thì tự tick lại dòng 0 (`deletePerson`).

### 2b. "Họ tên": **MỘT ô duy nhất**, không tách họ/đệm/tên `[V]`

- Cột: `HOTEN: { id: 4, name: '* Họ tên', type: null, width: 150 }` (`NewTabTinChu/config.js:37-42`) → `type: null` ⇒ ô text thường (không dropdown, không mask).
- Hiển thị: `tableData[index][HOTEN] = tenNom ? captalizeString(convertName(tenNom).quocNgu) : null` (`config.js` `genTableData`) — API trả `tenNom` là **mảng từ** `{qn, nom}`, renderer nối `qn` bằng dấu cách (`core/data/FamilyManager.js:120-137` `convertName`).
- Payload gửi API (`NewTabTinChu/index.js` `convertRowData`):
  ```js
  const tinChuData = { id, printable, hoh: hoh||false, xungHoId, properName, dob, genderId, phapDanh, vaiTro, ngachSoRieng, tuoiChuoc, familyId };
  // xóa các field null/undefined/''
  ```
  ⇒ trường tên là **một string `properName`**; `xungHoId`, `genderId`, `ngachSoRieng` được map từ **nhãn hiển thị → oid** qua `suggestData` (`convertRowData`). Không có `surname/midName/firstName`.
- Tên Nôm là cột **readOnly** riêng `Họ tên (nho)` id 13 (`config.js`, `HOTENNOM`) — chỉ đọc, do server sinh.
- **`EditHoTen` không phải form họ tên** (đính chính giả định): nó là dialog **"Sửa từ"** — sửa từ điển Hán–Nôm theo từng từ: `state.words = [{qn:'', nom:'', htType:'tên'}]`, mỗi dòng 3 control `Quốc ngữ` / `Nôm` / `Loại` (Select `Tên`|`Họ`), nút `Thêm từ`, `Hủy bỏ`, `Đồng ý` (`components/UI/Dialog/EditHoTen.js:73-134`). Mở bằng **click vào ô `Họ tên (nho)` hoặc `Pháp danh (nho)`** (`NewTabTinChu/index.js` `afterOnCellMouseDown`: `if (col===HOTENNOM || col===PHAPDANHNOM) setState({editHoTenNom:true})`), lưu bằng `hoTenApi.saveMutipleHoTen({ words })` rồi nạp lại bảng (`addHoTen`). Từ không có Nôm bị bọc `<b class="person__name-red">` (`FamilyManager.js:132`) ⇒ tô đỏ chữ chưa dịch được.

### 2c. Năm sinh: **1 ô năm riêng + 2 ô ngày/tháng riêng**, không bắt buộc `[V]`

- Ba cột độc lập: `NAMSINH` id 6 `'Năm sinh (Tuổi âm)'` numeric (`config.js:43-48`); `NGAYSINH` id 7 `'Ngày sinh'` numeric; `THANGSINH` id 8 `'Tháng sinh'` numeric. **Không có dấu `*`** ⇒ không bắt buộc; mặc định rỗng.
- Thứ tự cột hiển thị = `sortBy(id)`: `... *Họ tên(4), Giới tính(5), Năm sinh (Tuổi âm)(6), Ngày sinh(7), Tháng sinh(8) ...` (id 5 < 6 nên **Giới tính đứng trước Năm sinh**).
- Nhập năm: nếu giá trị `< 200` thì được hiểu là **tuổi** → `newValue = year - (newValue - 1)` (`reducer.js:116-117`); `< 1900` → lỗi `Năm sinh phải từ 1900 đến ${year}` (`:118-121`). `[C]` comment tại `reducer.js:116` ghi "nhỏ hơn 110" nhưng code so `< 200`.
- Ngày: `> 31` → `Ngày sinh phải từ 1 đến 30` (`:148-150`) — `[C]` thông báo nói 30 nhưng điều kiện cho phép 31. Tháng: `> 12` → `Tháng sinh phải từ 1 đến 12` (`:134-136`). Không số → `Giá trị phải là một số`; `< 1` → `Giá trị không hợp lệ`.
- Payload `dob` là **chuỗi** ghép từ 3 ô (`convertRowData`):
  ```js
  if (birthYear) dob = `${birthYear}-${padStart(birthMonth||0,2,'0')}-${padStart(birthDay||0,2,'0')}`;
  ```
  ⇒ thiếu ngày/tháng gửi **`-00`** (vd `1990-00-00`); thiếu năm ⇒ `dob=null` ⇒ field bị **xóa khỏi payload**.
- Chiều ngược lại (load): `dob` từ API là **object** `{day, month, year}` và được đổ vào 3 ô qua `convertNgayThangNamSinh(dob)` (`config.js` `genTableData`: `if (dob) {...}`). Hàm: `core/data/FamilyManager.js:163-191` — `Number.parseInt` từng phần; rỗng/không parse được ⇒ trả `''`. **Không có validate chéo ngày–tháng–năm, không kiểm tra ngày tồn tại trong tháng** `[V]`. `[I]` Hai nhánh `catch` kiểm tra `'cát'/'lương'/'kim'` (tháng nhuận âm lịch) là **dead code**: `parseInt` không ném exception, trả `NaN` → các nhãn nhuận bị mất thay vì được giữ.
- `[I]` Bất đối xứng kiểu dữ liệu (gửi string `YYYY-MM-DD`, nhận object) là điểm dễ vỡ khi port sang Next: nếu API trả string, `convertNgayThangNamSinh` destructure string ⇒ cả 3 ô rỗng.

### 2d. Giới tính: **dropdown (Handsontable), không bắt buộc, mặc định rỗng** `[V]`

- Nhãn chính xác: `'Giới tính'` (`NewTabTinChu/config.js:49-54`, dòng nhãn `:51`).
- Control: `HotTable` cell type `dropdown` với `source: ['', ...suggestData.gioiTinh.map(g => g.qn)]`, `strict: true, allowInvalid: false` (`config.js` `genColumns`, case `'Giới tính'`). Danh sách giá trị lấy từ server (`SuggestionData.gioitinh`), có ô rỗng đầu tiên ⇒ **không bắt buộc**, mặc định `null`.
- Tự động điền từ `Họ tên` qua `suggestGender()` (`reducer.js:91-94`).
- Xóa giới tính ⇒ xóa luôn `Sao`, `Hạn`, `Bát quái` của dòng (`reducer.js:100-105`).
- Không có radio; không có nhãn "Nam/Nữ" hard-code trong renderer — giá trị phụ thuộc dữ liệu suggestion `[V]`.

### 2e. `DialogValidateData` — có, chạy sau khi nhập sai, tự đóng `[V]`

- Chỉ render khi `page.cellError.col` truthy (`NewTabTinChu/index.js` `genDialogValidateData`); `cellError.message` do reducer set (các thông báo ở §2c/2d).
- Nội dung: `DialogTitle` = **"Nhập sai thông tin"**, body = message, 1 nút **"Đóng"**, và **tự gọi `onClose()` sau 1200ms** (`DialogValidateData.js:45-49`).
- Đây là **validate tại ô (cell-level) khi gõ**, không phải dialog xác nhận trước khi lưu. Không có màn "review dữ liệu trước khi lưu".
- Bản function-component cũ (nút Đóng thủ công) bị comment out (`DialogValidateData.js:11-35`).

---

## 3. Sáu tab trong màn hộ (`ThongTinSo`, sidebar `TabContainer`)

Sidebar `@trendmicro/react-sidenav`, nền `#ca9d43`, `top:80, bottom:30`, mở rộng 240px / thu 64px (`TabContainer.js:53`, `ThongTinSo/index.js` `Main` styled). Item: `Thông tin chung` (`ttc`), `Tín chủ - Gia quyến` (`tc`), `Địa chỉ` (`dc`), `Cúng` (`cung`), `Chính tiến` (`ct`), `Gia tiên` (`gt`) (`TabContainer.js:57-106`).

| Tab (eventKey) | Component | Cột bảng (nguồn config) | Nút | Dialog |
|---|---|---|---|---|
| `Thông tin chung` (ttc) | `TabThongTinChung` | Form, không phải lưới: `Họ tên chủ hộ`, `Họ cúng`, `Số điện thoại`, `Số tiền lễ`, `Địa chỉ`, `Lời cầu`, `Lời cầu (nôm)`, `Ngày đăng ký cúng`, `Tiến mã chung (quốc ngữ)`, `Tiến mã chung (nôm)`, `Kinh trì tụng chung (quốc ngữ)`, `Kinh trì tụng chung (nôm)`, `Ghi chú` (`TabThongTinChung/index.js:245-444`); nút soạn từ điển `Thêm từ`/`Sửa từ` (`:208-209`) | — | `DialogValidateData`, `AddTienMaChung`, `AddKinhTungChung`, `AddEditTuDien` (`TabThongTinChung/index.js:26-31`) |
| `Tín chủ - Gia quyến` (tc) | `NewTabTinChu` | `Id`(ẩn), `In`, `* Chủ hộ`, `Xưng hô`, `* Họ tên`, `Giới tính`, `Năm sinh (Tuổi âm)`, `Ngày sinh`, `Tháng sinh`, `Vai trò`, `Tuổi chuộc (AL)`, `Pháp danh`, `Ngạch sớ riêng`, `Họ tên (nho)`, `Pháp danh (nho)`, `Năm âm`, `Tuổi âm`, `Sao`, `Hạn`, `Bát quái` (`NewTabTinChu/config.js`) | **không có nút nào**; toàn bộ qua menu chuột phải: `Chèn dòng dưới`, `Xóa dòng này`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu dữ liệu` (`index.js:400-424`) | `EditHoTen`, `AddEditXungHo`, `AddEditNgachSo`, `DialogValidateData` |
| `Địa chỉ` (dc) | `NewDiaChi` (prop `diaChiNum={3}`) | Lưới 3 cột/1 địa chỉ, header nhóm `Địa chỉ 1..3` và `['Loại địa chỉ','Quốc ngữ','Chữ nho']` (`NewDiaChi/index.js:422-423`); cột "Loại địa chỉ" tự điền theo dòng: `Quốc gia`,`Tỉnh`,`Thành phố`,`Quận`,`Xã`,`Địa chỉ nhỏ` (`NewDiaChi/config.js:8-25`) | ngữ cảnh: `+ Thêm đvhc`, `Xóa địa chỉ` (`index.js:472`) | `AddTuDien` |
| `Cúng` (cung) | `NewTabCung` | `* Tính theo lịch`, `Nơi cúng`, `* Ngày cúng`, `* Tháng cúng`, `* Năm cúng`, `Giờ tốt - xấu`, `Giờ cúng`, `Ngạch sớ chính` (`NewTabCung/config.js:28-68`) | menu ngữ cảnh | `DialogValidateData`, `AddEditNgachSo`, `AddEditNoiCung` |
| `Chính tiến` (ct) | `NewTabChinhTien` | `Người đứng cúng`, `* Xưng hô`, `* Tên chính tiến`, `* Giới tính`, `* Năm sinh`, `* Năm mất`, `Tháng mất`, `Ngày mất`, `Giờ mất`, `* Tuần cúng`, `* Địa chỉ an táng` (`NewTabChinhTien/config.js:14-69`) | menu ngữ cảnh | `AddDiaChi`, `DialogValidateData`, `AddEditXungHo`, `AddEditTuanCung`, `AddEditNguoiDungCung`, `EditHoTen` |
| `Gia tiên` (gt) | `NewTabGiaTien` | `In`, `In`, `Xưng hô`, `* Tên gia tiên`, `Ngày mất (AL)`, `Địa chỉ an táng`, `Tên gia tiên (nho)`, `Địa chỉ an táng (nho)` (`NewTabGiaTien/config.js:12-52`) | menu ngữ cảnh | `AddDiaChi`, `DialogValidateData`, `EditHoTen`, `AddEditXungHo` |

Ghi chú dùng chung cho mọi lưới: `rowNum=150`, `colNum=20` (`NewTabTinChu/config.js:10-11`), chiều cao tự tính (`core/Utils/CaculatorTableHeight`), độ rộng cột dãn theo cửa sổ (`changeColWidths`, chia đều phần dư cho 19 cột).

---

## 4. Các dialog quan trọng

| Dialog | Mục đích | Field / nội dung | Lưu – Hủy |
|---|---|---|---|
| `EditHoTen` | Từ điển từ Hán–Nôm khi click ô `(nho)` | Mỗi dòng từ: `Quốc ngữ` (TextField), `Nôm` (TextField), `Loại` (Select `Tên`/`Họ`); nút `Thêm từ` thêm dòng từ mặc định `{qn:'',nom:'',htType:'tên'}` (`:39-42`,`:105-121`) | `Đồng ý` → `save(words)` → `saveMutipleHoTen`; `Hủy bỏ` → `close()`; **không validate**, có thể lưu từ rỗng `[I]` |
| `AddDiaChi` | Thêm địa chỉ an táng trong dialog | Nhúng nguyên `NewDiaChi` (`diaChiNum={1}`, `isTabDiaChi={false}`) — lưới địa chỉ thu gọn (`AddDiaChi.js:44-51`); tiêu đề **"Thêm địa chỉ an táng"**; `disableBackdropClick` | `Thêm` → `onSave(this.addressData)`; `Hủy bỏ` → `onClose` |
| `DialogValidateData` | Báo lỗi nhập liệu theo ô | Title **"Nhập sai thông tin"** + message lỗi (tiếng Việt), 1 nút `Đóng`, tự đóng sau 1.2s (`:45-75`) | không lưu gì |
| `SelectPrinter` | Chọn máy in cho lệnh in | AppBar **"Chọn máy in"** + nút refresh (`Tooltip "Cập nhật danh sách máy in"`); danh sách máy in dạng **checkbox chọn 1** (radio-like); TextField **"Số bản copy"** mặc định 1 (`:23-27`) | `In` (disabled khi chưa chọn máy) → `handlePrint(printerName, nCopy)`; `Hủy`; `disableBackdropClick`+`disableEscapeKeyDown` ⇒ **chỉ thoát bằng nút** (`:46-47`) |
| `AddTienMaChung` | Thêm mục "tiến mã chung" | Title **"Thêm tiến mã"** | `Thêm` / `Hủy bỏ` |
| `AddKinhTungChung` | Thêm mục kinh trì tụng chung | Title **"Thêm kinh trì tụng"** | `Thêm` / `Hủy bỏ` |
| `DialogConfirmAction` | Xác nhận xóa hộ | Title `Xác nhận`, message động: `Thầy có chắc chắn muốn xóa ${n} hộ gia đình đã chọn?` (`Home/index.js:309`) / `Thầy có chắc chắn muốn xóa hộ gia đình ${chuHo} ?` (`Home/index.js:462`). Xưng hô **"Thầy"** là đặc trưng giọng điệu toàn app `[V]` | gọi `action()` (xóa) hoặc `toggle()` |

---

## 5. Màn xem trước lòng sớ (`/print/preview`)

Chuỗi render `[V]`:
1. `PrintPage.changeTab`: tab `Xem trước` (index 2) → `TabPreview` (`PrintPage/index.js:100-104`, `:259`).
2. `TabPreview.renderTemplate(familyId, longSoId, ...)` → `renderTemplateApi.renderTemplate({longSoId, familyId, cellsConfigRuntime, contentLayoutRuntime, lsOrderNo, fresh})` và đẩy URL `'/print/preview?longSoId=..&familyId=..'` (`TabPreview.js:141-198`).
3. Server trả `body.result.lshtml` → `genTemplateSuccessfully(result)` → `PreviewTemplate` render:
   ```jsx
   <div id="preview-content">
     <div id="content-wraper" dangerouslySetInnerHTML={{ __html: this.props.template }} />
   </div>
   ```
   (`components/SettingPrint/PreviewTemplate.js:57-63`).
4. Sau mỗi lần render, `componentDidUpdate` lấy script trong template và **eval** để gắn editor:
   ```js
   const scriptElement = document.getElementById('vlsscript');
   window.eval(scriptElement.innerHTML);
   window.eval(`var editor = new VlsEditor(); editor.inject(${hasRule});`);
   ```
   (`PreviewTemplate.js:27-35`) ⇒ HTML + JS + CSS của lòng sớ do **backend sinh**, renderer chỉ là khung nhúng. `VlsEditor` là biến toàn cục do script đó định nghĩa `[I]`.

- **Khung giấy/nền:** `[U]`/`[C]` — không tìm thấy style `#preview-content`, `#content-wraper`, `A4`, `paper` trong `analysis/dist-style.css` (33.191 byte, 0 match) và `src-renderer/app/css` **rỗng**. ⇒ Khung giấy (nếu có) phải nằm trong `lshtml`/CSS backend, hoặc trong `index.html` của Electron. Chưa xác minh được bằng nguồn renderer.
- Điều hướng: 2 FAB trái/phải chuyển sớ trước/sau, chặn nếu có sửa chưa lưu qua `notifiSaveTemplate` → hộp thoại "Các chỉnh sửa trên lòng sớ ... chưa được lưu. Thầy có muốn lưu lại các chỉnh sửa?" (`TabPreview.js:252-263`); giữa: `Sớ: {index+1}/{totalTemplate}` (`:334`).
- Zoom: scale CSS trên `#content-wraper`, mặc định `0.7`, bước `0.05`, biên `0.1–2`; tự căn giữa bằng `scrollTop/scrollLeft` (`:205-239`). Khi render lỗi: prepend `#notify` với message lỗi lên vùng preview, và nếu chưa có template thì chèn **khung trắng 1200×700** (`:162-179`) — đây là "khung giấy giả" duy nhất tìm được.
- In: `printingApi.printMultipleTemplates({ dataRender, printerName, nCopy })`; tiến độ realtime qua WebSocket event `printing-progress` (`TabPreview.js:55-74`).

---

## 6. Phím tắt, thông báo lỗi, điều kiện ẩn/hiện

**Phím tắt `[V]`:** không có shortcut toàn cục. Grep `keyCode|keydown|keyup|shortcut|ctrlKey|metaKey` toàn `app/` chỉ ra 2 chỗ: `components/Table/TableAddTienMa.js:88` và `components/Table/TableAddKinhTung.js:69` (`afterDocumentKeyDown` của Handsontable), ngoài ra `SelectPrinter.js:47 disableEscapeKeyDown`. Người dùng thao tác bằng chuột + phím mặc định của Handsontable (Enter/Tab/Arrow) và **menu chuột phải**. Không có menu phím tắt trong Help.

**Thông báo lỗi tiếng Việt (nguyên văn):**
- `Không thể thêm mới hộ gia đình` (`ThongTinSo/index.js` `upsertFamily`)
- `Giá trị phải là một số`, `Giá trị không hợp lệ`, `Năm sinh phải từ 1900 đến {year}`, `Tháng sinh phải từ 1 đến 12`, `Ngày sinh phải từ 1 đến 30` (`NewTabTinChu/reducer.js:112-150`)
- `Nhập sai thông tin` (title dialog) (`DialogValidateData.js:60`)
- `Thầy có chắc chắn muốn xóa {n} hộ gia đình đã chọn?` / `Thầy có chắc chắn muốn xóa hộ gia đình {tên} ?` (`Home/index.js:309,462`)
- `Đã chuyển lệnh in đến máy in` (`PrintPage/index.js:158`), `Thành công!` (`Home/index.js:322,332`), `Bản quyền sắp hết hạn` + `Thời gian sử dụng phần mềm còn lại {n} ngày` (`Home/index.js:429-434`)
- Toast: `react-toastify`, tự đóng 5s; 4 mức dùng trong code: `notification.success/warning/error` (`core/NotificationCenter`).
- Lỗi từ server luôn hiển thị nguyên `response.body.message` (mẫu chung `notification.error(response.body.message)`).

**Điều kiện ẩn/hiện `[V]`:**
- Tab `In sớ` disabled nếu `!familySelect.length && !pathname.includes('thong-tin-so')` (`VlsToolBar.js:187`).
- `Xóa`, `Thêm vào nhóm`, `Xóa khỏi nhóm` disabled khi không chọn dòng / đang ở tab "đã xóa" (`Home/index.js:406,415,420`).
- `Xóa` ↔ `Khôi phục` đổi nhãn + icon theo `isGetFamilyDelete` (`Home/index.js:404-405`); ở chế độ khôi phục, cột xóa bị ẩn (`TableAllCustomer.js:137`).
- Mỗi hộ **chỉ 1 chủ hộ**: tick dòng mới sẽ bỏ tick toàn bộ dòng khác; nếu bỏ tick thì tự tick lại dòng đầu có tên (`NewTabTinChu/reducer.js:70-84`).
- Cột `Id` bị ẩn (`hiddenColumns`, `NewTabTinChu/reducer.js:35-38`); 5 cột đầu bị ghim (`fixedColumnsLeft: HOTEN.id+1`, `:34`).
- Banner bản quyền chỉ hiện khi `isElectron()` và còn `<= 20` ngày (`Home/index.js:136-147`).
- Chip tên nhóm hiện khi vào Home kèm `?groupId=...` (`Home/index.js:161-167`, `:441-451`).

---

## 7. UNVERIFIED / cần kiểm chứng khi port

1. `[U]` Nội dung màn `SplashScreen` và `NotFoundPage` (chưa đọc file).
2. `[U]` Khung giấy / nền giấy của preview: không có trong `dist-style.css` và `app/css` rỗng — phải xem `index.html` hoặc CSS backend.
3. `[U]` `VlsEditor` API (`inject`, `isSaved`, `saveTheOne`, `reSave`) — định nghĩa nằm trong `lshtml` do backend sinh, không có trong renderer.
4. `[U]` Bố cục chi tiết `TabSelectTemplate` (danh sách lòng sớ) và `TaiNguyenPage/TabTaoLongSo` (chỉ mới thấy nhãn `ID`, `Tên lòng sớ`, `Khổ giấy`, `Quốc ngữ`, `Nôm`, `Song ngữ`, `Verified`).
5. `[U]` Field chính xác của `AddTienMaChung` / `AddKinhTungChung` (mới xác nhận title + 2 nút).
6. `[U]` `ChonInPage`, `SettingPrint` (container không có route) có còn được dùng qua đường khác (IPC/menu Electron) không.
7. `[C]` `NewTabCung` "Giờ tốt - xấu" và `NewTabCung/config.js` `* Tính theo lịch` — kiểu control chưa đọc hết.
8. `[I]` `[C]` `convertNgayThangNamSinh`: nhánh `catch` cho tháng nhuận là dead code; kiểu `dob` gửi/nhận bất đối xứng (string ↔ object) — rủi ro cao nhất khi port sang `packages/api`.
