# ORIGINAL-UI-MAP — Bản đồ bề mặt tương tác đầy đủ của "Việt Lạc Sớ 24.7" (Electron + React)

**Nguồn (chỉ đọc, không sửa):**
- `C:\Users\THHTP\vls247\src-renderer\app` — renderer khôi phục từ sourcemap (193 file), **toàn bộ bị mojibake CP1252**, đã decode bằng script `_tools/scan.mjs` (fatal-UTF8 → fallback latin1→utf8).
- `C:\Users\THHTP\vls247\src\menu.js` — menu Electron bản dev (ESM source thật).
- `C:\Users\THHTP\vls247\main.prod.js` — bundle main đã minify (không đọc được template menu ⇒ menu prod lấy từ `src/menu.js`, đối chiếu bundle).
- Báo cáo cũ đối chiếu: `docs/forensics/UI-SCREEN-CATALOG.md`, `WAVE-B2-FEATURE-MATRIX.md`, `WAVE-B3-FORM-FIELDS.md`, `FEATURE-INVENTORY-ORIGINAL.md`, `COVERAGE-GAPS.md`, `PRINT-AUDIT.md`.

**Nhãn bằng chứng:** `[V]` = VERIFIED (đọc trực tiếp file:line) · `[I]` = INFERRED (suy ra từ code, chưa chạy app) · `[U]` = UNVERIFIED · `[C]` = CONFLICT (code tự mâu thuẫn).

**Stack [V]:** React 16 class components, `react-router` v4 (`Switch/Route`), Redux + `reselect`, `material-ui` v1-beta (`material-ui/AppBar`, `material-ui/Button`), `@trendmicro/react-sidenav`, `Handsontable` qua `react-handsontable` (`HotTable`), `react-toastify`, `electron-store` (đọc license), elasticsearch qua swagger client (`src-renderer/swagger`).

---

## 1 Navigation

### 1.1 Router — 7 route + 2 container mồ côi `[V]`

`containers/App/index.js:63-71`:

| # | path | component | Điều kiện vào | Ghi chú |
|---|---|---|---|---|
| 1 | `/` (exact) | `SplashScreen` | mặc định | `componentDidMount` **tự đẩy** `/` → `/home` (`App/index.js:42-44`) ⇒ SplashScreen gần như không bao giờ thấy `[V]` |
| 2 | `/home` | `Home` | tab "Danh sách" | không `exact` |
| 3 | `/thong-tin-so/:familyId` | `ThongTinSo` | bấm Sửa trên bảng, tab "Thêm mới", hoặc `?groupId` | bọc `RouteRequireSuggestionData` |
| 4 | `/settings` | `SettingPage` | tab "Cài đặt" | bọc `RouteRequireSuggestionData` |
| 5 | `/tai-nguyen` | `TaiNguyenPage` | tab "Tài nguyên" | — |
| 6 | `/print` | `PrintPage` | tab "In sớ" (disabled theo điều kiện, x. §1.2) | 2 route con ảo qua query/state: `/print/longso`, `/print/preview` |
| 7 | `""` | `NotFoundPage` | mọi path khác | `NotFoundPage/index.js` |

- `PrintPage` **không** khai báo `<Route>` con: `/print/longso` và `/print/preview` chỉ là path do renderer tự push, `componentWillMount` đọc `pathname.includes('longso'|'preview')` để chọn tab 0 hoặc 2 (`PrintPage/index.js:76-80`). `[V]`
- **Dead containers `[V]`:** `containers/ChonInPage/` và `containers/SettingPrint/` có đủ actions/reducer/selectors nhưng **không được import** trong `App/index.js:18-25` (chỉ Home/Splash/ThongTinSo/TaiNguyen/Setting/NotFound/PrintPage). `[V]`
- Không có route `/search` dù `Home.handleSearch` push `/search?q=` (`Home/index.js:250-252`) — **route chết, rơi vào NotFoundPage** `[V]`.

### 1.2b Hai màn đặc biệt `[V]`

- **SplashScreen** (`containers/SplashScreen/index.js:37-41`): chỉ là `div` full-screen `background-image: url(images/splash.png)`. `componentDidMount` (`:25-35`) đo DPI bằng `#hidden` rồi `settingsSoApi.saveSettingsSo({ dpi })` — **trùng lặp** với `containers/App/index.js:45-53` (cùng phép đo, cùng API) `[C]`.
- **NotFoundPage** (`containers/NotFoundPage/index.js:12-23`): render `<h1>Trang không tồn tại.</h1>`; dòng `setTimeout(() => <Redirect to="/home"/>, 1000)` **nằm trong render và trả JSX cho setTimeout** ⇒ redirect **không bao giờ xảy ra**, người dùng kẹt ở trang này, thoát duy nhất bằng toolbar `Quay lại` / tab cha `[C]`.

### 1.2 AppBar cha — `components/UI/VlsToolBar.js` `[V]`

Thanh `AppBar` cao 50px, `position: sticky, top: 0, zIndex: 2` (`:154-161`), nền `images/header-background.png` (`:29`), logo giữa (`:206-208`).

| # | Nhãn | Icon (material-ui-icons) | Điều kiện disabled | Hành động | line |
|---|---|---|---|---|---|
| 1 | `Danh sách` | `FormatListNumbered` | — | `history.push('/home')` | `:179-184`, `:134-135` |
| 2 | `In sớ` | `Print` | `!familySelect.length && !pathname.includes('thong-tin-so')` | `history.push('/print/longso')` | `:185-191`, `:187`, `:136-137` |
| 3 | `Tài nguyên` | `Work` | — | `history.push('/tai-nguyen')` | `:192-197`, `:138-139` |
| 4 | `Cài đặt` | `Settings` | — | `history.push('/settings')` | `:198-203`, `:140-141` |
| 5 | `Quay lại` | `ArrowBack` | — | `history.goBack()` | `:210-214`, `:124-126` |

- Tab đang active suy từ pathname trong `componentDidMount` (`:107-122`); **không cập nhật lại** khi path đổi sau đó (chỉ `setState` khi user click) ⇒ điều hướng bằng `history.push` từ trong page có thể lệch highlight `[I]`.
- **Re-click tab cha đang active ⇒ toggle ẩn/hiện child toolbar** (`openChildMenu`), không điều hướng lại (`:128-147`, `:229-278`). Child toolbar: sticky `top: 50`, cao 50, nền `rgb(248,243,209)`, `zIndex: 9` (`:230-243`).
- Màu tab: nền `#cc9933`, hover `#cc3333`, disabled `#dec798` (`:68-83`).
- **`[V]` prop chết:** `SettingPage/index.js:55-57` và `TaiNguyenPage/index.js:121-122` truyền `disablePrintButton` nhưng `VlsToolBar.propTypes` (`:284-293`) **không có** prop này và render không dùng ⇒ nút `In sớ` **vẫn enabled** trên 2 màn đó; bấm vào khi chưa chọn hộ ⇒ `/print/longso` với danh sách rỗng.
- `Home` và `TaiNguyenPage`/`SettingPage` **không** truyền `isCompParentHandle`, còn `ThongTinSo` (`index.js:121-135`) và `PrintPage` (`:298-316`) truyền ⇒ 2 màn sau chặn điều hướng qua callback để kịp hỏi "lưu chỉnh sửa chưa?" (`PrintPage/index.js:230-241`, `:311-315`).

---

## 2 Data (Households / Persons / Address / Ceremony / ChinhTien / GiaTien)

### 2.1 `Home` — danh sách hộ, 7 tab con `[V]`

Tab con khai báo `Home/index.js:389-422`, map index trong `constructor` (`:121-129`):

| idx | Nhãn | Icon | Disabled khi | Hành động | line |
|---|---|---|---|---|---|
| 0 | `Thêm mới` | `PersonAdd` | — | `push('/thong-tin-so/new')` | `:285-286` |
| 1 | `DS các hộ gia đình` | `List` | — | `changeGetFamilyType(false)` + clear filter nhóm | `:287-291` |
| 2 | `Các hộ gia đình đã xóa` | `Delete` | — | `changeGetFamilyType(true)` | `:292-293` |
| 3 | `Xóa` **/** `Khôi phục` (đổi nhãn+icon theo `isGetFamilyDelete`) | `DeleteForever` / `Restore` | `!tableSettings.selection.length` | xóa: mở `DialogConfirmAction` (`:305-311`); khôi phục: `updateCustomers({data:[{id,active:true}]})` không hỏi (`:294-304`) | `:403-407`, `:294-311` |
| 4 | `Quản lý nhóm` | `Group` | — | render `<TabNhomHoGiaDinh/>` thay bảng (`:452-453`) | `:408-411` |
| 5 | `Thêm vào nhóm` | `GroupAdd` | `!selection.length \|\| tabActive===btnListCustomerDelete` | mở `DialogAddFamilyToGroup` với `addMode=true` | `:412-416`, `:314-316` |
| 6 | `Xóa khỏi nhóm` | `RemoveCircle` | như trên | mở dialog `addMode=false` | `:417-421` |

Bulks đã có `[V]`: chọn nhiều hộ bằng checkbox cột đầu → `tableSettings.selection` (`TableAllCustomer` truyền `selection`), xóa nhiều qua `deleteManyCustomer({ids})` (`Home/index.js:236-247`), thêm/xóa nhiều khỏi nhóm qua `addCustomerIntoGroup` / `deleteCustomerFromGroup` (`:319-337`), **in nhiều hộ** qua `PrintDataManager.getListFamilyIdPrint()` (`PrintPage/index.js:146`).

Thông báo `[V]`: `Thành công!` (`:322`,`:332`), `Thầy có chắc chắn muốn xóa ${n} hộ gia đình đã chọn?` (`:309`), `Thầy có chắc chắn muốn xóa hộ gia đình ${chuHo} ?` (`:462`).

### 2.1b Bảng hộ — `TableAllCustomer` = DevExtreme DX Grid `[V]`

`components/ThongTinSo/TableAllCustomer.js` (207 dòng, `@devexpress/dx-react-grid` + `-material-ui`), **không** dùng `TableControlledMode`.

- **5 cột** (`:29-35`): `Chủ hộ` (chuHo), `Số điện thoại` (cellphone), `Ngày đăng ký cúng` (ngayDangKiCung), `Địa chỉ` (address), `Ghi chú` (notes). Header font `UTM Davida`, cỡ 20px, màu `#cc3333`, cao 65px (`ChildTable.js:53-71`); ô dữ liệu 16px, `chuHo` được capitalize chữ cái đầu (`ChildTable.js:25-46`).
- **Dòng thao tác** width 120, có nút `Sửa` (icon Edit, title `Chỉnh sửa thông tin hộ gia đình`) và `Xóa` (icon Delete, title `Xóa hộ gia đình`); ở chế độ thùng rác (`isRestoreMode`) nút Xóa đổi thành `Khôi phục` (icon Restore, title `Khôi phục hộ gia đình`) (`GenButton.js:26-62`, `TableAllCustomer.js:134-139`). Có cả command `add` (`Tạo mới`, variant raised) khai báo nhưng **không bật** trên `TableEditColumn` ⇒ nút chết `[C]`.
- **Chọn nhiều**: `TableSelection` `showSelectionColumn` + `showSelectAll` + `highlightRow` (`:160-165`); `IntegratedSelection`.
- **`[V]` Điểm mấu chốt cho in nhiều hộ:** mỗi lần đổi selection, `tableChange('selection')` gọi `PrintDataManager.setListFamilyIdPrint(value)` rồi `dispatch(selectFamily(value))` (`TableAllCustomer.js:56-62`). ⇒ *tick hộ nào thì danh sách in là các hộ đó*, không cần bấm gì thêm.
- **Bộ lọc**: `TableFilterRow` + `FilterInput`, placeholder `Tìm kiếm` (`:166-169`); `FilteringState.onFiltersChange → this.props.filterCustomer` ⇒ **lọc phía server** (`Home/index.js` truyền handler gọi ES/API) `[V]`; không có `IntegratedFiltering` (bị comment `:125`).
- **Sắp xếp**: `SortingState` + `IntegratedSorting`, bấm header đổi chiều, lưu vào Redux `tableSettings.sorting` (`:95-98`).
- **Nhóm**: `GroupingState` + `TableGroupRow` + `IntegratedGrouping` — kéo header vào vùng nhóm (`:99-104`, `:173`).
- **Phân trang**: `PagingState` + `CustomPaging totalCount={family.count}` + `PagingPanel` info `{from}-{to} của {count}` (`:105-110`, `:143-145`, `:174-176`); đổi trang gọi lại server (không có `IntegratedPaging`).
- **Cột**: `DragDropProvider` + `TableColumnReordering` + `TableColumnResizing` — người dùng **kéo đổi thứ tự và độ rộng cột**, lưu vào Redux (`:141-155`).
- **`[V]` Panel ẩn — chi tiết hộ (row detail):** `RowDetailState` + `TableRowDetail` (`:111-114`, `:170-172`); mở ra bảng con tiêu đề **"Các thành viên gia đình tín chủ {Chủ hộ}"** với 5 cột `Họ tên` / `Năm sinh` / `Sao` / `Hạn` / `Bát quái`, dữ liệu `row.giaQuyen` (`ChildTable.js:10-16`, `:87-106`). Đây là bề mặt **không có trong 7 route**, dễ bị bỏ khi port.

### 2.1c `TabNhomHoGiaDinh` — quản lý nhóm hộ `[V]`

`containers/Home/TabNhomHoGiaDinh/index.js` (209 dòng), render thay bảng hộ khi `tabActive === 4`:

- `TableControlledMode` với `showButtonAdd`, `showFilterRow`, `allowReSize={false}`, `labelButtonAdd='Thêm'` (`:159-179`) ⇒ nút `Thêm` (nền `#cc9933`), icon `Sửa`/`Xóa` mỗi dòng, page size + lọc dòng + sort + kéo đổi thứ tự cột (x. §2.1d).
- **`[V]` Điều kiện ẩn:** `showButtonDelete={count > 3}` (`:162`) ⇒ **chỉ được xóa nhóm khi còn nhiều hơn 3 nhóm** (bảo vệ dữ liệu tối thiểu).
- Thêm/sửa qua dialog `AddEditNhomKhachHang` (field `id`, `name`, `description` — `:110-114`), xóa qua `AlertDialog` với câu `Thầy có chắc chắn muốn xóa nhóm hộ gia đình ${name}?` (`:130`), toast `Thành công` (`:137`).
- Tìm kiếm: debounce 1000ms → ES `indexName:'vlsnhomkhachhang'`, `docType:'nhomkhachhang'`, `bool.should`, sort `latestModified desc`, reset `currentPage` về 0 (`:74-104`, `:170-175`); lỗi ⇒ `Có lỗi trong quá trình tìm kiếm` (`:100`).

### 2.1d `TableControlledMode` — khung bảng dùng chung (8 bảng) `[V]`

`components/Table/TableControlledMode.js` (290 dòng) — mọi bảng CRUD trong app (nhóm hộ, lòng sớ, bộ sớ, ngạch sớ, từ điển, danh sách chọn sớ…) đều dựng từ đây.

- **Nút/control trên bảng:** `Thêm mới` (prop `labelButtonAdd`, `:39-50`), icon `Sửa` (title `Sửa`, `:57-61`), icon `Xóa` (title `Xóa`, `:67-71`); `TableEditColumn` chỉ render nếu ít nhất 1 trong 3 cờ bật (`:236-250`).
- **Cờ bật/tắt:** `showButtonAdd` (default false), `showButtonEdit` (true), `showButtonDelete` (true), `showSelection` (false), `showFilterRow` (false), `showPageSize` (true), `allowReSize` (true), `pagingOnServerSide` (true) (`:129-131`).
- **Paging:** `PagingPanel` nhãn `Số dữ liệu mỗi trang` + `{from}-{to} của {count}` (`:257-263`); server-side thì `CustomPaging` (`:202-206`), client-side thì `IntegratedPaging` (`:183`).
- **Lọc:** `TableFilterRow` placeholder `Tìm kiếm` (`:220`), `FilterInput` (có nút X xóa) làm editor (`components/Table/FilterInput.js`).
- **Cột:** kéo đổi thứ tự (`DragDropProvider` + `TableColumnReordering`, `:193`, `:208-211`), đổi độ rộng khi `allowReSize` (`:213-218`), sort bấm header (`showSortingControls`, `:222-235`).

### 2.2 `ThongTinSo` — 6 tab dọc (SideNav) `[V]`

`components/ThongTinSo/TabContainer.js:47-108`: `@trendmicro/react-sidenav`, `top: 80, bottom: 30`, nền `#ca9d43`, mở 240px / thu 64px (`ThongTinSo/index.js:34-40`), item uppercase 16px.

| eventKey | Nhãn | Icon | Component | line |
|---|---|---|---|---|
| `ttc` | Thông tin chung | `Home` | `TabThongTinChung` | `:57-66` |
| `tc` (mặc định) | Tín chủ - Gia quyến | `PeopleOutline` | `NewTabTinChu` | `:67-74` |
| `dc` | Địa chỉ | `LocationCity` | `NewDiaChi` (`isTabDiaChi`, `diaChiNum=3`) | `:75-82` |
| `cung` | Cúng | `FormatAlignCenter` | `NewTabCung` | `:83-90` |
| `ct` | Chính tiến | `MoodBad` | `NewTabChinhTien` | `:91-98` |
| `gt` | Gia tiên | `VisibilityOff` | `NewTabGiaTien` | `:99-106` |

- Tab mặc định `tc` (`ThongTinSo/index.js:65`), render theo `this.state.tabActive` (`:150-185`).
- Dòng nhắc cố định trên mọi tab: **"Các trường có dấu * là các trường bắt buộc phải nhập để có thể lưu thông tin"** (`ThongTinSo/index.js:147`) `[V]`.
- **`[V]` Hành vi ẩn quan trọng:** vào `/thong-tin-so/new` ⇒ renderer **tạo ngay hộ rỗng trên server** rồi thay URL bằng id thật (`index.js:79-84` → `upsertFamily` `:97-111`); đồng thời `PrintDataManager.setListFamilyIdPrint([newId])` (`:102`). Lỗi ⇒ toast `Không thể thêm mới hộ gia đình` + về `/home` (`:107-108`).
- Bấm tab `In sớ` từ màn hộ ⇒ **ghi đè danh sách hộ cần in bằng đúng hộ đang mở** (`index.js:126-129`) và clear selection Home. Đây là cách "in 1 hộ" hoạt động `[V]`.

### 2.3 `TabThongTinChung` — form hộ (không phải lưới)

Trường: `Họ tên chủ hộ`, `Họ cúng`, `Số điện thoại`, `Số tiền lễ`, `Địa chỉ`, `Lời cầu`, `Lời cầu (nôm)`, `Ngày đăng ký cúng`, `Tiến mã chung (quốc ngữ/nôm)`, `Kinh trì tụng chung (quốc ngữ/nôm)`, `Ghi chú`; nút soạn từ điển `Thêm từ` / `Sửa từ`; dialog `AddTienMaChung`, `AddKinhTungChung`, `AddEditTuDien`, `DialogValidateData`. `[V]` theo `UI-SCREEN-CATALOG.md:97` (đọc trực tiếp `TabThongTinChung/index.js:245-444`, `:26-31`).

### 2.4 `NewTabTinChu` — lưới tín chủ, **không có nút Lưu** `[V]`

- 20 cột (`NewTabTinChu/config.js`), `rowNum=150`, `colNum=20`; cột `Id` ẩn, 5 cột đầu ghim (`fixedColumnsLeft: HOTEN.id+1`).
- Bắt buộc: `* Chủ hộ` (checkbox), `* Họ tên` (text thường, `type:null`). Không bắt buộc: `Xưng hô`, `Giới tính` (dropdown, có ô rỗng), `Năm sinh (Tuổi âm)`, `Ngày sinh`, `Tháng sinh`, `Vai trò`, `Tuổi chuộc (AL)`, `Pháp danh`, `Ngạch sớ riêng`.
- Chỉ đọc (server sinh): `Họ tên (nho)` (id 13), `Pháp danh (nho)`, `Năm âm`, `Tuổi âm`, `Sao`, `Hạn`, `Bát quái`.
- **Autosave:** không có nút Lưu; mỗi lần sửa ô → `updateData` → `componentWillReceiveProps` → `saveData()` → `tinChuApi.saveTinChu` (`NewTabTinChu/index.js:87-101`). Lưu cưỡng bức: chuột phải → `Lưu dữ liệu` → `forceSave()` (`:420-424`).
- Click ô `(nho)` (cột `HOTENNOM` hoặc `PHAPDANHNOM`) ⇒ mở dialog `EditHoTen` ("Sửa từ" Hán–Nôm) (`:376-380`).

### 2.5 `NewDiaChi` — 3 khối địa chỉ, header nhóm `[V]`

- `nestedHeaders` + `hiddenRows` (`[0]` khi là tab Địa chỉ, `[0,1]` khi nhúng trong dialog `AddDiaChi`) (`NewDiaChi/index.js:435-439`).
- Mỗi địa chỉ = 3 cột `['Loại địa chỉ','Quốc ngữ','Chữ nho']`, lặp tối đa `diaChiNum` khối (`NewDiaChi/index.js:422-423`).
- Click ô "Chữ nho" (`col % 3 === 2 && row !== 1`) ⇒ `openModalAddTuDien('diachi', qn, nom, row, blockIndex, dvhc)` ⇒ dialog `AddTuDien` (`:440-448`).
- Giá trị sentinel trong dropdown loại địa chỉ: `'+ Thêm đvhc'` (`config.js:84`), `'+ Thêm địa chỉ'` (`config.js:107-248`) — chọn vào thì renderer chèn dòng mới thay vì lưu chuỗi (`NewDiaChi/reducer.js:54-66`).

### 2.6 `NewTabCung` / `NewTabChinhTien` / `NewTabGiaTien`

- **Cúng** (`NewTabCung/config.js:28-68`): `* Tính theo lịch`, `Nơi cúng`, `* Ngày cúng`, `* Tháng cúng`, `* Năm cúng`, `Giờ tốt - xấu`, `Giờ cúng`, `Ngạch sớ chính`. Click cột 1 tại dòng `NOICUNG` ⇒ mở `AddEditNoiCung`; tại dòng `NGACHSOCHINH` ⇒ mở `AddEditNgachSo` với `nsType:'chính'` (`NewTabCung/index.js:295-318`).
- **Chính tiến** (`NewTabChinhTien/config.js:14-69`): `Người đứng cúng`, `* Xưng hô`, `* Tên chính tiến`, `* Giới tính`, `* Năm sinh`, `* Năm mất`, `Tháng mất`, `Ngày mất`, `Giờ mất`, `* Tuần cúng`, `* Địa chỉ an táng`. Dialog: `AddDiaChi`, `AddEditXungHo`, `AddEditTuanCung`, `AddEditNguoiDungCung`, `EditHoTen`, `DialogValidateData`.
- **Gia tiên** (`NewTabGiaTien/config.js:12-52`): `In`, `Xưng hô`, `* Tên gia tiên`, `Ngày mất (AL)`, `Địa chỉ an táng`, `Tên gia tiên (nho)`, `Địa chỉ an táng (nho)`. Dialog: `AddDiaChi`, `AddEditXungHo`, `EditHoTen`, `DialogValidateData`.

---

## 3 Sớ (chọn mẫu, bộ sớ, xem trước, sửa ô, ngạch, liêm luật, in)

### 3.1 Tab con màn In — `PrintPage/index.js:245-283` `[V]`

| idx | Nhãn | Icon | Disabled | Hành động thật |
|---|---|---|---|---|
| 0 | `Chọn lòng sớ` | `Translate` | — | render `TabSelectTemplate` (`:374-376`) |
| 1 | `Tùy chỉnh cúng` | `BrightnessAuto` | `disableSettingCung` (true khi đang ở tab Xem trước) | **mở dialog** `DialogTuyChinhThongTinCung` (`:98-99`, `:351-360`) — không phải tab |
| 2 | `Xem trước` | `Visibility` | `!longSoSelect.length` | render `TabPreview` + `LinearProgress` (`:100-104`, `:377-391`) |
| 3 | `In ngay` | `Print` | `!longSoSelect.length` | `getPrintersOnline()` ⇒ mở `SelectPrinter` (`:105-106`, `:116-128`) |
| 4 | `In danh sách` | `LocalPrintshop` | — | toggle `openPopoverExport` — popover 2 nút `Xuất danh sách dâng sao giải hạn` / `Xuất danh sách cúng lễ đầu năm` (`:107-108`, `:327-341`) |
| 5 | `Sửa thông tin hộ gia đình` | `Edit` | **chỉ render khi `tabActive===2`** (`:273-281`) | `this.tabPreview.editFamilyInfo()` (`:109-110`) |

### 3.2 `TabSelectTemplate` — 3 cột `[V]`

`containers/PrintPage/TabSelectTemplate.js:184-259`:
1. **Trái — Lòng sớ:** `TableControlledMode` có `showSelection`, `showFilterRow`, `allowReSize=false`, không nút add/edit/delete, không đổi page size (`:187-212`). Filter dòng ⇒ debounce 1000ms ⇒ ElasticSearch `indexName:'vlslongso'`, `docType:'longso'`, `bool.should` theo từng cột; riêng cột `lang` map `Nôm|nôm|nom → 'nom'`, còn lại → `'qn'` (`:145-178`).
2. **Giữa — Bộ sớ:** cùng kiểu bảng, chọn 1 hay nhiều bộ ⇒ `getListBoSoByIds(ids.join())` trả danh sách lòng sớ trong bộ ⇒ merge vào cột phải (`:99-109`, `:217-239`).
3. **Phải — Đã chọn:** bảng `pagingOnServerSide={false}`, có nút xóa từng dòng ⇒ `unSelectLongSo(longSoId)` bỏ khỏi cả 2 nguồn (`:242-257`, `:111-116`).
- Hợp nhất 2 nguồn chọn bằng `unionWith(..., (a,b)=>!(a.id!==b.id))` (`:181`, lặp lại `PrintPage/index.js:147`, `:244`) — **so sánh ngược, trả true khi id bằng nhau** `[C]` (code mơ hồ nhưng cho kết quả union đúng theo id `[I]`).
- Lỗi tìm kiếm ⇒ toast `Có lỗi trong quá trình tìm kiếm` (`:138`, `:173`).

### 3.3 `TabPreview` — xem trước & sửa trực tiếp trên lòng sớ `[V]`

- Render HTML backend: `PreviewTemplate` với `dangerouslySetInnerHTML`, sau đó `componentDidUpdate` **eval script trong template** + `new VlsEditor(); editor.inject(hasRule)` (`components/SettingPrint/PreviewTemplate.js:27-35`, `:57-63`). Toàn bộ editor sửa ô nằm ở backend script, **không có trong renderer** `[I]`.
- Zoom: mặc định `0.7` (`TabPreview.js:45`), `+/-` bước `0.05`, biên `0.1…2` (`:205-215`), áp `transform: translateX scale()` lên `#content-wraper` và tự căn giữa bằng scroll (`:222-239`); 2 `IconButton` zoom (`:349`, `:352`).
- Điều hướng sớ: 2 FAB trái/phải gọi `notifiSaveTemplate(this.handleRenderTemplate,[index])` trước khi đổi (`:291`, `:313`); nhãn giữa `Sớ: {index+1}/{total}` (`:334`).
- Chặn mất dữ liệu: nếu `checkTemplateModifined().isSaved === false` ⇒ `AlertDialog` "Các chỉnh sửa trên lòng sớ {name} chưa được lưu. Thầy có muốn lưu lại các chỉnh sửa?" (`PrintPage/index.js:230-241`; `AlertDialog.js:50` title `Xác nhận`), nhánh `confirm` gọi `forceSave()` rồi chạy tiếp task, nhánh `cancel` chạy task **không lưu** (`PrintPage/index.js:286-296`).
- Tiến độ in realtime: `LinearProgress` theo `page.printingProgress.progress` (`PrintPage/index.js:379-383`), cập nhật qua socket event `printing-progress` (`TabPreview.js:55-74`) `[V theo catalog]`.

### 3.4 Luồng in thực tế `[V]`

`PrintPage.startPrint(printerName, nCopy)` (`:130-168`):
1. Sinh ma trận `familiesIds × longSoIds` từ `PrintDataManager.getListFamilyIdPrint()` (`:146`) và union lòng sớ chọn + lòng sớ trong bộ (`:147`).
2. Toast ngay **trước** khi gọi API: `Đã chuyển lệnh in đến máy in` (`:158`).
3. `printingApi.printMultipleTemplates({dataRender, printerName, nCopy})` (`:159`); thành công ⇒ bật theo dõi tiến độ `changeGetPrintingProgress(true)` (`:161`), thất bại ⇒ `notification.warning(response.body.message)` (`:163`).
4. Đóng dialog chọn máy in (`:167`).
- 2 lối in danh sách (không phải sớ): `renderDangSaoGiaiHan` / `renderCungLeDauNam` → HTML → `FullScreenDialog` (`:170-196`, `:361-372`) → nút In trong dialog ⇒ `printDangSaoGiaiHan` / `printCungLeDauNam` (`:198-228`), toast thành công `Xuất danh sách dâng sao giải hạn thành công!` / `Xuất danh sách cúng lễ đầu năm thành công!`.
- **Không có** dialog chọn khổ giấy/hộp thoại cấu hình in ở luồng in sớ: cấu hình in nằm ở Settings (`CauHinhInSo`, §4.1) `[V]`.

### 3.5 Liêm luật / ngạch sớ

Ngạch sớ có màn riêng trong Tài nguyên (`TabNgachSo`, §4.3) và 2 dialog `AddEditNgachSo` (chọn ngạch cho dòng cúng / ngạch sớ riêng của tín chủ). **Không tìm thấy** màn hình hay dialog nào tên "Liêm luật" trong `src-renderer/app` — chưa xác định được bề mặt tương ứng `[U]` (x. §7 câu hỏi mở).

---

## 4 Tools (từ điển, settings, license, backup/export)

### 4.1 `Settings` — 1 tab `Tổng quan`, 3 cột `[V]`

`SettingPage/index.js:60-62` chỉ render `TabTongQuan` (không có tab bar con dù import `ScrollTabHorizontal` `:25` không dùng). `TabTongQuan/index.js:87-123` bố cục `Grid`:

| Cột | Khối | Nội dung / kiểu lưu | line |
|---|---|---|---|
| xs6/sm4 | `UpdateData` | cập nhật dữ liệu + `backUpData` | `:90-92` |
| | `ImportBox` | import dữ liệu | `:93` |
| | `ThongTinCung` | `thayCung` (dropdown `suggestData.pdtc`), `thayCungNom` | `:94-99` |
| xs6/sm3 | `HienThiSo` | cờ hiển thị sớ | `:107-110` |
| | `DinhNghiaSaoNang` | danh sách sao nặng (load `getListSao`) | `:111-114`, `:54-60` |
| xs6/sm5 | `CauHinhInSo` | `cauHinhIn` + `dpi` | `:116-122` |
| — | `SettingFont` | **bị comment out** (`:101-104`) ⇒ không còn trong UI | `[V]` |

- Cách lưu: **từng thay đổi gọi API ngay**, `settingsSoApi.saveSettingsSo({[prop]: value})` (`TabTongQuan/index.js:63-71`) — không có nút Lưu; server trả lại object settings và dispatch `setSettings` (`:73-83`). `ngayCungMacDinh` convert `Date → 'YYYY-MM-DD'`, `noiCungMacDinh` lấy `.id` (`:78-79`).
- `dpi` được renderer **tự đo** bằng div 1in×1in và lưu lúc mount app (`containers/App/index.js:45-53`).

### 4.2 `Tài nguyên` — 6 tab con `[V]`

`TaiNguyenPage/index.js:143-174`:

| idx | Nhãn | Icon | Component | Sửa được? |
|---|---|---|---|---|
| 0 | `Lòng sớ` | `ArtTrack` | `TabTaoLongSo` | có (tạo/sửa/xóa lòng sớ) |
| 1 | `Cài đặt lòng sớ` | `Settings` | `SettingTemplate` | có |
| 2 | `Bộ sớ` | `ViewList` | `TabTaoBoSo` | có |
| 3 | `Từ điển` | `FindInPage` | `TabTuDien` | có (Hán–Nôm) |
| 4 | `Ngạch sớ` | `ViewHeadline` | `TabNgachSo` | có |
| 5 | `Lòng sớ đã xóa` | `Delete` | `TabTaoLongSo` với `isGetLongSoDelete` | chỉ xem/khôi phục |

- Tab 5 dùng **cùng component** với tab 0, chỉ đổi cờ `changeGetLongSoType(true)` + reset page 0 (`:85-91`).
- Cảnh báo mất dữ liệu khi rời màn: nếu đang sửa lòng sớ, `notifiSaveTemplate` chặn điều hướng (`:137-141`).

### 4.3 Từ điển / Ngạch sớ / Bộ sớ — bề mặt

- `TabTuDien/index.js` (29.3 KB) + `config.js` (3.5 KB): bảng từ điển nhiều loại, dialog `AddTuDien` (title động `AddTuDien.js:49`), `AddEditTuDien` (`:71-73`).
- `TabNgachSo/index.js` (8 KB) + dialog `AddEditNgachSo` (title động `:86-88`), dùng chung cho cả ngạch "chính"/"phụ" và ngạch riêng của tín chủ.
- `TabTaoBoSo/index.js` (16.1 KB): tạo bộ sớ từ danh sách lòng sớ.
- `SettingTemplate/index.js` (11.5 KB): cấu hình layout/khổ cho lòng sớ.

### 4.4 License / bản quyền `[V]`

- Nguồn: `electron-store` keys `ACTIVED_TIME` (unix seconds) và `userId` (`Home/index.js:136-147`), chỉ đọc khi `isElectron()`.
- **Chỉ một bề mặt UI:** banner `Paper` ở Home khi `restDate <= 20`: tiêu đề `Bản quyền sắp hết hạn`, nội dung `Thời gian sử dụng phần mềm còn lại {n} ngày`, 1 nút `Gia hạn` (`Home/index.js:426-440`).
- `Gia hạn` gọi **HTTP thô** tới `http://150.95.109.81:4567/renew-license` body `{userId}` (`:254-269`) — không qua swagger client, `timeout: 10000000`, toast message từ server; lỗi ⇒ `error.response.data.message` (`[C]` nếu response không có `data` ⇒ TypeError `[I]`).
- Không có dialog nhập key, không có màn trạng thái license, không có chặn cứng khi hết hạn ở renderer `[V]` (server chặn).

### 4.5 Backup / export `[V]`

- `UpdateData` trong Settings có `backUpData` (prop truyền nhưng handler **không định nghĩa** trong `TabTongQuan` — `:90-92` truyền `this.backUpData` mà class không có method này) ⇒ nút backup là **no-op/undefined** `[C]`.
- Export danh sách (dâng sao giải hạn / cúng lễ đầu năm) nằm trong luồng In (§3.4), không ở Tài nguyên.

### 4.6 Chi tiết control của từng khối Settings `[V]`

**`CauHinhInSo`** (`components/SettingPage/TabTongQuan/CauHinhInSo.js`, 19.7 KB — khối lớn nhất). State lồng `{cauHinhIn: {...}, dpi}` (`:75-79`), mọi thay đổi gọi `changeCauHinhIn(key, value, true)` (save ngay, `:97`):

| Control | Key | Giá trị | line |
|---|---|---|---|
| Switch `Tự động dãn chữ` | `columnDisplay` | bool | `:121` |
| Switch `Cho phép chỉnh lề` | `globalPadding` | bool | `:139` |
| Dropdown `Khổ giấy` (select) | `paper` | `A3 29.7 x 42 cm`, `A3s 30 x 47 cm`, `Dài 30 x 55 cm`, `Siêu dài 30 x 79 cm`, `A2 42 x 60 cm`, `Tùy chọn` | `:164`, `:211`, `:255`, `:300`, `:344`, `:428` |
| 2 ô số `Dọc (mm)` / `Ngang (mm)` | kích thước tùy chọn | số (hiện khi `paper = Tùy chọn`) | `:435`, `:458` |
| Dropdown `Kiểu hiển thị` | `flexDirection` | `Nôm Qn ngang` (row) / `Nôm Qn dọc` (column) / `Qn Nôm ngang` (row-reverse) / `Qn Nôm dọc` (column-reverse) | `:490-501` |
| Nút mở hộp thoại in của OS | — | (nút test in, `:152`/`:180`/`:199`…) `[I]` | — |

**`HienThiSo`** (`HienThiSo.js`, 6.9 KB): danh sách checkbox sinh từ `option.label` (nội dung do backend trả, `:180`), 2 radio **`Ưu tiên in theo hộ gia đình`** / **`Ưu tiên in theo lòng sớ`** (`:196`, `:202`), 2 radio **`Viết hoa toàn bộ từ`** / **`Viết hoa chữ cái đầu`** (`:215`, `:221`).

**`ThongTinCung`** (`ThongTinCung.js`, 7.8 KB): `thayCung` (chọn pháp danh thầy cúng, dropdown từ `suggestData.pdtc`), `thayCungNom`, ngày cúng mặc định (`ngayCungMacDinh`, lưu `YYYY-MM-DD`), nơi cúng mặc định (`noiCungMacDinh`, lưu `.id`) — map tại `TabTongQuan/index.js:94-99`, `:78-79`.

**`DinhNghiaSaoNang`** (`DinhNghiaSaoNang.js`, 2.7 KB): checkbox theo `sao.name` (`:69`), dữ liệu từ `getListSao` (`TabTongQuan/index.js:54-60`) — định nghĩa sao nào là "sao nặng".

**`UpdateData`** (`UpdateData.js`, 10.4 KB): dropdown chọn loại dữ liệu (`option.name`, `:189`), nút lập chỉ mục ES theo lô, kết quả `<p>Lập chỉ mục thành công</p>` (`:265`); nhánh `backUpData` không tồn tại ⇒ no-op `[C]`.

**`ImportBox`** (`ImportBox.js`, 3.7 KB): khối import dữ liệu (chọn file → gọi API) `[I]` — chưa đọc chi tiết field.

**`NgayThang.js`** (10.2 KB) — **không** được `TabTongQuan/index.js` render; chứa input `DD-MM-YYYY` (`:118`) + dropdown 12 địa chi `Tý, Sửu, Dần, Mão, Thìn, Tị, Ngọ, Mùi, Thân, Dậu, Tuất, Hợi` (`:201-212`) ⇒ **module mồ côi** hoặc dùng gián tiếp `[U]`.

### 4.7 Từ điển — 12 loại, mỗi loại 1 index ES `[V]`

`containers/TaiNguyenPage/TabTuDien/config.js:1-139`:

| id | Tên | indexName / docType | Cột |
|---|---|---|---|
| 0 | Họ tên | `vlshoten` / `hoten` | Quốc ngữ, Nôm, **Loại (htType)**, Ngày cập nhật |
| 1 | Địa chỉ | `vlsdiachi` / `diachi` | Quốc ngữ, Nôm, Ngày cập nhật |
| 2 | Đơn vị hành chính | `vlsdvhc` / `dvhc` | Quốc ngữ, Nôm, Ngày cập nhật |
| 3 | Tên mã | `vlstenma` / `tenMa` | Quốc ngữ, Nôm, Ngày cập nhật |
| 4 | Đơn vị mã | `vlsdonvima` / `donvima` | Quốc ngữ, Nôm, Ngày cập nhật |
| 5 | Tên kinh trì tụng | `vlskinhtritung` / `kinhtritung` | Quốc ngữ, Nôm, Ngày cập nhật |
| 6 | Từ điển chung | `vlsnomdict` / `nomdict` | Quốc ngữ, Nôm, Ngày cập nhật |
| 7 | Nơi cúng | `vlsnoicung` / `noicung` | **Tên nơi cúng**, Quốc ngữ, Nôm, Ngày cập nhật |
| 8 | Tuần cúng | `vlstuancung` / `tuancung` | Quốc ngữ, Nôm, Ngày cập nhật |
| 9 | Xưng hô | `vlsxungho` / `xungho` | Quốc ngữ, Nôm, **Loại (xhType)**, Ngày cập nhật |
| 10 | Người đứng cúng | `vlsnguoidungcung` / `nguoidungcung` | **Tên người đứng cúng**, Quốc ngữ, Nôm, Ngày cập nhật |
| 11 | Pháp danh thầy cúng | `vlsthaycung` / `thaycung` | Quốc ngữ, Nôm, Ngày cập nhật |

`TabTuDien/index.js` (29.3 KB) — có bộ chọn loại từ điển (12 tab/segmented), bảng CRUD qua `TableControlledMode`, dialog `AddEditTuDien`.

### 4.8 Các màn Tài nguyên còn lại `[V]`

- **`TabTaoLongSo`** (23.6 KB — màn lớn nhất app): danh sách lòng sớ + form sửa: `ID`, `Tên lòng sớ`, `Khổ giấy`, 3 radio `Quốc ngữ` / `Nôm` / `Song ngữ`, `Kiểu hiển thị` (4 hướng Nôm/Qn như Settings), switch `Verified`, nút xóa/khôi phục (`Delete`↔`Restore` icon theo `isGetLongSoDelete`), nút **fullscreen** toggle (`ZoomOutMap` ↔ `FullscreenExit`, màu `#cc9933`) (`index.js:361-475`, `:519`, `:541-558`); phân trang qua `PaginationListLongSo` (back/next icon button, `:24`, `:30`).
- **`SettingTemplate`** (11.5 KB): bảng `Lòng sớ` / `Loại` (`longso.name`, `longso.lang`) + dropdown `option` (`index.js:280`) — gán template/layout cho từng lòng sớ.
- **`TabTaoBoSo`** (16.1 KB): 3 bảng — lòng sớ (`name`,`lang`,`latestModified`), bộ sớ (`Bộ sớ`,`Số lượng`=`cacLongSo`,`Cập nhật`), `Lòng sớ đã chọn` (`name`,`lang`) (`reducer.js:14-60`).
- **`TabNgachSo`** (8 KB): bảng `Tên` (nsName), `Quốc ngữ`, `Nôm`, `Loại` (nsType), `Cập nhật` (`reducer.js:24-28`); dialog `AddEditNgachSo`.

---

## 5 Hidden / conditional

| # | Điều kiện | Hiệu ứng | Bằng chứng |
|---|---|---|---|
| 1 | `isElectron()` | banner license mới xuất hiện | `Home/index.js:136-147` `[V]` |
| 2 | `restDate <= 20` | banner "Bản quyền sắp hết hạn" | `Home/index.js:144-146` `[V]` |
| 3 | `?groupId=&groupName=` trên `/home` | auto chọn tab `DS các hộ gia đình`, lọc theo nhóm, hiện `Chip` tên nhóm bấm X để bỏ lọc | `Home/index.js:161-167`, `:441-451` `[V]` |
| 4 | `isGetFamilyDelete` | nhãn tab 3 đổi `Xóa`↔`Khôi phục`, icon đổi, cột xóa trên bảng ẩn | `Home/index.js:403-407`; `TableAllCustomer.js:137` (theo catalog) `[V]/[I]` |
| 5 | `tabActive === 2` trên màn In | tab thứ 6 `Sửa thông tin hộ gia đình` mới xuất hiện | `PrintPage/index.js:273-281` `[V]` |
| 6 | `tabActive === 2` | `Tùy chỉnh cúng` bị disable | `PrintPage/index.js:255`, `:102` `[V]` |
| 7 | `!familySelect.length && !pathname.includes('thong-tin-so')` | tab `In sớ` disable | `VlsToolBar.js:187` `[V]` |
| 8 | Mở 1 hộ rồi bấm `In sớ` | danh sách hộ cần in bị **ghi đè** bằng 1 hộ | `ThongTinSo/index.js:126-129` `[V]` |
| 9 | Vào `/thong-tin-so/new` | tạo hộ rỗng ngay trên server (side effect trước khi nhập gì) | `ThongTinSo/index.js:79-84`, `:97-111` `[V]` |
| 10 | `page.cellError.col` truthy | dialog `Nhập sai thông tin`, tự đóng sau 1200ms | `DialogValidateData.js:45-75` `[V]` (catalog) |
| 11 | Click ô `Chữ nho` ở tab Địa chỉ | mở `AddTuDien` (không có nút riêng) | `NewDiaChi/index.js:440-448` `[V]` |
| 12 | Click cột 1 dòng `Nơi cúng`/`Ngạch sớ chính` | mở dialog tương ứng | `NewTabCung/index.js:295-318` `[V]` |
| 13 | Click ô `Họ tên (nho)`/`Pháp danh (nho)` | mở `EditHoTen` | `NewTabTinChu/index.js:376-380` `[V]` |
| 14 | Thêm dòng/cột địa chỉ bằng sentinel `+ Thêm địa chỉ` / `+ Thêm đvhc` trong dropdown | chèn dòng thay vì lưu giá trị | `NewDiaChi/config.js:84,107-248`; `reducer.js:54-66` `[V]` |
| 15 | `NODE_ENV=development` / `DEBUG_PROD` / `FORCE_MENU_DEBUG` | menu Electron đổi từ 1 menu "Xem" sang menu File/View/Help + DevTools + context-menu "Inspect element" | `src/menu.js:12-32`, `:34-48`, `:189-282` `[V]` |
| 16 | Có bản ghi nhóm (customer group) | 2 tab `Thêm vào nhóm`/`Xóa khỏi nhóm` có tác dụng; không có nhóm ⇒ dialog rỗng `[I]` | `Home/index.js:412-421` |
| 17 | Admin / phân quyền | **không có** khái niệm role/admin trong renderer (không tìm thấy `role`, `isAdmin`, `permission`) `[V]` grep | — |
| 18 | `count > 3` (số nhóm hộ) | nút xóa nhóm **biến mất** khi còn ≤ 3 nhóm | `TabNhomHoGiaDinh/index.js:162` `[V]` |
| 19 | `isRestoreMode` (thùng rác) | nút Xóa đổi thành Khôi phục (icon Restore), cột xóa không xóa thật | `TableAllCustomer.js:137`, `GenButton.js:36-50` `[V]` |
| 20 | Click mũi tên đầu dòng trên bảng hộ | mở panel chi tiết "Các thành viên gia đình tín chủ {tên}" + bảng 5 cột Sao/Hạn/Bát quái | `TableAllCustomer.js:111-114`, `:170-172`; `ChildTable.js:87-106` `[V]` |
| 21 | Đang ở tab `Xem trước`, bấm điều hướng bất kỳ | `AlertDialog` "…chưa được lưu. Thầy có muốn lưu lại…" chặn đi trước | `PrintPage/index.js:230-241`, `TabPreview.js:241-263` `[V]` |
| 22 | Rời màn Tài nguyên khi đang sửa lòng sớ | `notifiSaveTemplate` chặn điều hướng | `TaiNguyenPage/index.js:137-141` `[V]` |
| 23 | Bấm tab cha đang active (lần 2) | mở/đóng **child toolbar** thay vì điều hướng | `VlsToolBar.js:128-147` `[V]` |
| 24 | Hộ chưa có tên Hán–Nôm | chữ hiển thị **màu đỏ** trong bảng tín chủ (tín hiệu thiếu dữ liệu) | `core/.../FamilyManager.js:132` `[I]` (theo `UI-SCREEN-CATALOG.md`) |

---

## 6 Keyboard + Menu

### 6.1 Menu Electron `[V]`

`src/menu.js` → `MenuBuilder.buildMenu()` (`:10-32`):

- **Production** (`buildVLSMenuTemplate` `:284-309`): **1 menu duy nhất** `&Xem`, 2 item:
  | Nhãn | Accelerator | Hành động |
  |---|---|---|
  | `&Làm mới` | `Ctrl+R` | `mainWindow.webContents.reload()` |
  | `&Toàn màn hình` | `F11` | toggle fullscreen |
  ⇒ **không có** File/Edit/Help, không có Copy/Paste/Undo menu, không có menu "Giới thiệu/Bản quyền".
- **Dev** (`buildDefaultTemplate` `:189-282`): `&File` (`&Open` Ctrl+O, `&Close` Ctrl+W), `&View` (`&Reload` Ctrl+R, `Toggle &Full Screen` F11, `Toggle &Developer Tools` Alt+Ctrl+I), `Help` (4 link electronjs ngoài). macOS (`buildDarwinTemplate` `:50-187`): Electron/Edit/View/Window/Help với Command+*.
- Không có IPC nào từ menu vào renderer (không `webContents.send`) `[V]` — menu chỉ reload/fullscreen.
- Không có `globalShortcut`, không có tray menu, không có autoUpdater UI trong `src/menu.js` `[V]`.

### 6.2 Phím tắt do renderer xử lý `[V]`

- **Không có hotkey toàn cục.** Grep `keyCode|keydown|keyup|shortcut|ctrlKey|metaKey` trên `src-renderer/app` chỉ ra:
  - `components/Table/TableAddTienMa.js:88-92` — `afterDocumentKeyDown` đặt cờ `acceptDelete` khi đang chọn cột 0/1.
  - `components/Table/TableAddKinhTung.js:69` — tương tự.
  - `components/UI/Dialog/SelectPrinter.js:47` — `disableEscapeKeyDown` (**chặn** Esc đóng dialog chọn máy in).
- Phím còn lại là mặc định Handsontable: `Enter` xuống dòng, `Tab` sang phải, mũi tên, `Ctrl+Z/Ctrl+Y` **không được map** — undo/redo chỉ qua menu chuột phải `[V]` (x. §6.3).
- Toast `react-toastify` tự đóng 5000ms, góc trên phải (`containers/App/index.js:60-62`; `core/NotificationCenter.js:4-23`).

### 6.3 Context menu chuột phải trên lưới (Handsontable) `[V]`

| Màn | Item (đúng thứ tự) | Key nội bộ | Hành động | file:line |
|---|---|---|---|---|
| Tín chủ | `Chèn dòng dưới`, `Xóa dòng này`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu dữ liệu` | `addRow`,`delete`,`undo1`,`redo1`,`save` | insertRow(row+1) / deleteTinChu / undo / redo / forceSave | `NewTabTinChu/index.js:383-426` |
| Địa chỉ | `Chèn dòng dưới`, `─────────`, `Xóa địa chỉ`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu thay đổi` | `addrow`,`delete`,`undo1`,`redo1`,`save` | addRow / deleteDiaChi / undo / redo / forceSave | `NewDiaChi/index.js:449-492` |
| Cúng | `Xóa dòng này`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu dữ liệu` (**không có chèn dòng**) | `delete`,`undo1`,`redo1`,`save` | deleteCung / undo / redo / forceSave | `NewTabCung/index.js:320-354` |
| Chính tiến | `Xóa dòng này`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu dữ liệu` | `delete`,`undo1`,`redo1`,`save` | — | `NewTabChinhTien/index.js:409-441` |
| Gia tiên | `Chèn dòng dưới`, `Xóa dòng này`, `Hoàn tác`, `Hủy hoàn tác`, `Lưu dữ liệu` | `addRow`,`delete`,`undo1`,`redo1`,`save` | — | `NewTabGiaTien/index.js:335-376` |
| Bảng tiến mã (trong dialog) | `Xóa dòng này` | `delete` | `alter('remove_row')` + `deleteTienMa` | `components/Table/TableAddTienMa.js:121-135` |
| Bảng kinh trì tụng (trong dialog) | `Xóa dòng này` | `delete` | tương tự | `components/Table/TableAddKinhTung.js:90-105` |

Tổng: **17 item context-menu** trên 7 bảng (5 lưới hộ + 2 bảng dialog), 6 hành động khác nhau (chèn dòng, xóa dòng/địa chỉ/cúng, hoàn tác, hủy hoàn tác, lưu).

### 6.4 Undo/redo + autosave `[V]`

- `core/UndoRedo.js`: lưu tối đa **10** step (`take([data,...steps],10)` `:12`), `undo()` chỉ tiến khi `index < 9 && index < steps.length-1` (`:20`), `redo()` lùi khi `index > 0` (`:28-33`), `reset()` xóa sạch (`:36-39`). Không có `Ctrl+Z` toàn cục, chỉ dùng qua context menu; mỗi tab giữ instance riêng.
- Autosave theo ô: x. §2.4 (`NewTabTinChu/index.js:87-101`). Không có autosave định kỳ theo thời gian `[V]` (không có `setInterval` trong `app/`).
- Hủy (cancel) không tồn tại: dialog đóng là bỏ thay đổi cục bộ; dữ liệu đã autosave từ trước đó `[I]`.

---

## 7 Đếm tổng

| Loại | Số lượng | Ghi chú |
|---|---|---|
| Route | **7** (+2 container mồ côi: `ChonInPage`, `SettingPrint`; +1 path chết `/search`) | `containers/App/index.js:63-71` |
| Màn hình lớn | **5** (Home, ThongTinSo, PrintPage, TaiNguyenPage, SettingPage) + Splash + 404 | — |
| Tab con | **7** (Home) + **6** (In) + **6** (Tài nguyên) + **6** (SideNav hộ) = **25** | §1-§4 |
| Dialog/modal | **19** (bảng §7.1) + **3** popup/panel ẩn (child toolbar, popover `In danh sách`, panel row-detail) + **1** banner (license) | §7.1 |
| Context-menu item | **17** trên **7** bảng | §6.3 |
| Bảng (grid/table) | **16**: 5 lưới Handsontable (Tín chủ, Địa chỉ, Cúng, Chính tiến, Gia tiên) + 2 bảng trong dialog (tiến mã, kinh trì tụng) + 1 DevExtreme (hộ) + 1 bảng con row-detail + 6 `TableControlledMode` (nhóm hộ, lòng sớ, bộ sớ, ngạch sớ, từ điển, template) + 1 bảng chọn sớ bên phải `TabSelectTemplate` | §2, §3, §4 |
| Shortcut | **0** toàn cục; **3** hành vi phím (`2× afterDocumentKeyDown`, `1× disableEscapeKeyDown`); menu OS: **2** accelerator prod (`Ctrl+R`, `F11`), **5** dev (`Ctrl+O`, `Ctrl+W`, `Ctrl+R`, `F11`, `Alt+Ctrl+I`) | §6.1-6.2 |
| Khối Settings | **6** (UpdateData, ImportBox, ThongTinCung, HienThiSo, DinhNghiaSaoNang, CauHinhInSo) + 1 bị comment (`SettingFont`) + 1 mồ côi (`NgayThang`) | §4.1, §4.6 |
| Control trong CauHinhInSo | **6** (2 switch, 1 select khổ giấy 6 lựa chọn, 2 input mm, 1 select kiểu hiển thị) | §4.6 |
| Loại từ điển | **12** (mỗi loại 1 ES index riêng) | §4.7 |
| Chuỗi UI tiếng Việt | **≥ 30** (14 toast/confirm đã liệt kê §7.2 + ~16 label/title) | §7.2 |
| API surface renderer dùng | `swagger` client: KhachHangApi, TinChuApi, SettingsSoApi, PrintingApi, LongSoApi, BoSoApi, NhomKhachHangApi, ElasticSearchApi, DiaChi/TuDien/NgachSo/TuanCung/NoiCung/XungHo/NguoiDungCung/TienMa/KinhTung… + **1 HTTP thô** (`150.95.109.81:4567/renew-license`) | `src-renderer/swagger`, `Home/index.js:254-269` |

### 7.0 Bảng kiểm kê bằng chứng (mục | file:line | nhãn)

| Mục | file:line | Nhãn |
|---|---|---|
| Router 7 route + path `""` | `containers/App/index.js:63-71` | VERIFIED |
| `/` tự redirect `/home` | `containers/App/index.js:42-44` | VERIFIED |
| NotFoundPage không redirect (setTimeout trả JSX) | `containers/NotFoundPage/index.js:13-15` | VERIFIED |
| Splash chỉ là ảnh + đo DPI trùng App | `containers/SplashScreen/index.js:25-41` | VERIFIED |
| AppBar 4 tab + Quay lại | `components/UI/VlsToolBar.js:179-214` | VERIFIED |
| Tab `In sớ` disable | `components/UI/VlsToolBar.js:187` | VERIFIED |
| `disablePrintButton` prop chết | `VlsToolBar.js:284-293` vs `SettingPage/index.js:55-57`, `TaiNguyenPage/index.js:121-122` | VERIFIED |
| Re-click tab toggle child toolbar | `VlsToolBar.js:128-147`, `:229-278` | VERIFIED |
| Home 7 tab con + disable rules | `containers/Home/index.js:389-422`, `:403-421` | VERIFIED |
| Tick hộ → PrintDataManager | `components/ThongTinSo/TableAllCustomer.js:56-62` | VERIFIED |
| Xóa nhiều hộ | `Home/index.js:236-247`, `:305-311` | VERIFIED |
| Khôi phục không hỏi | `Home/index.js:294-304` | VERIFIED |
| Banner license + gia hạn HTTP thô | `Home/index.js:136-147`, `:254-269`, `:426-440` | VERIFIED |
| Bảng hộ 5 cột + row detail | `TableAllCustomer.js:29-35`, `:111-114`, `:166-176`; `ChildTable.js:10-16` | VERIFIED |
| Nhóm hộ: xóa chỉ khi >3 nhóm | `Home/TabNhomHoGiaDinh/index.js:162` | VERIFIED |
| ThongTinSo 6 SideNav + mặc định `tc` | `components/ThongTinSo/TabContainer.js:47-108`; `ThongTinSo/index.js:65` | VERIFIED |
| Tạo hộ rỗng ngay khi vào `/new` | `ThongTinSo/index.js:79-84`, `:97-111` | VERIFIED |
| Mở 1 hộ → ghi đè danh sách in | `ThongTinSo/index.js:126-129` | VERIFIED |
| Lưới tín chủ 20 cột, autosave, không nút Lưu | `NewTabTinChu/index.js:87-101`; `NewTabTinChu/config.js` | VERIFIED |
| Click ô `(nho)` → EditHoTen | `NewTabTinChu/index.js:376-380` | VERIFIED |
| Địa chỉ: 3 cột/khối, hiddenRows | `NewDiaChi/index.js:422-423`, `:435-439` | VERIFIED |
| Sentinel `+ Thêm địa chỉ` chèn dòng | `NewDiaChi/config.js:84`, `:107-248`; `reducer.js:54-66` | VERIFIED |
| Context menu 5 mục/bảng (17 item) | `NewTabTinChu:383-426`, `NewDiaChi:449-492`, `NewTabCung:320-354`, `NewTabChinhTien:409-441`, `NewTabGiaTien:335-376`, `TableAddTienMa:121-135`, `TableAddKinhTung:90-105` | VERIFIED |
| Undo tối đa 10 bước | `core/UndoRedo.js:12`, `:20`, `:28-33` | VERIFIED |
| PrintPage 6 tab + tab 5 chỉ ở Xem trước | `PrintPage/index.js:245-283` | VERIFIED |
| In = families × longSoIds, toast trước API | `PrintPage/index.js:130-168` | VERIFIED |
| Chặn mất chỉnh sửa sớ (AlertDialog) | `PrintPage/index.js:230-241`, `:286-296`; `TabPreview.js:241-263` | VERIFIED |
| `Sửa thông tin hộ gia đình` → push route hộ | `TabPreview.js:265-268` | VERIFIED |
| Preview eval script + VlsEditor | `components/SettingPrint/PreviewTemplate.js:27-35`, `:57-63` | VERIFIED |
| Zoom 0.7 / biên 0.1–2 / bước 0.05 | `TabPreview.js:45`, `:205-215` | VERIFIED |
| Settings: 1 tab, 6 khối, autosave từng field | `SettingPage/index.js:60-62`; `TabTongQuan/index.js:87-123`, `:63-83` | VERIFIED |
| `backUpData` không tồn tại | `TabTongQuan/index.js:90-92` (không có method trong class) | VERIFIED |
| CauHinhInSo 6 control + 6 khổ giấy | `CauHinhInSo.js:121-501` | VERIFIED |
| HienThiSo 2 radio ưu tiên in + 2 radio viết hoa | `HienThiSo.js:196-221` | VERIFIED |
| Từ điển 12 loại + index ES | `TabTuDien/config.js:1-139` | VERIFIED |
| TabTaoLongSo: 3 radio ngôn ngữ, `Verified`, fullscreen | `TabTaoLongSo/index.js:361-475`, `:519`, `:541-558` | VERIFIED |
| Tài nguyên chặn rời khi chưa lưu | `TaiNguyenPage/index.js:137-141` | VERIFIED |
| Menu prod chỉ "Xem" (Ctrl+R, F11) | `src/menu.js:284-309` | VERIFIED |
| Menu dev File/View/Help + Inspect element | `src/menu.js:189-282`, `:34-48` | VERIFIED |
| Không có IPC menu / globalShortcut / tray | `src/menu.js` (không `webContents.send`, `globalShortcut`, `Tray`) | VERIFIED |
| Không có hotkey trong renderer | grep `keyCode\|keydown\|shortcut\|ctrlKey` toàn `app/` | VERIFIED |
| Toast 5000ms góc phải | `containers/App/index.js:60-62`; `core/NotificationCenter.js:4-23` | VERIFIED |
| Không có role/admin | grep `role\|isAdmin\|permission` toàn `app/` (0 hit) | VERIFIED |
| "Liêm luật" không tồn tại trong renderer | grep `iem lu` toàn `components/ containers/` (0 hit) | VERIFIED (âm tính) |
| Panel chi tiết hộ dùng `row.giaQuyen` | `ChildTable.js:95-97` | VERIFIED |
| Hộ rỗng rác khi vào `/new` rồi thoát | suy ra từ `ThongTinSo/index.js:97-111` (không có rollback) | INFERRED |

### 7.1 Bảng dialog (19) `[V]`

| # | Component | file | Mở từ | Field chính | Nút |
|---|---|---|---|---|---|
| 1 | `DialogConfirmAction` | `components/UI/Dialog/DialogConfirmAction.js:36` | Home xóa 1/nhiều hộ | title `Xác nhận` + message | xác nhận/hủy |
| 2 | `AddFamilyToGroup` | `.../AddFamilyToGroup.js:72-74` | Home tab 5/6 | chọn nhiều nhóm khách hàng | lưu/đóng (`isAddMode`) |
| 3 | `AddEditNhomKhachHang` | `.../AddEditNhomKhachHang.js:53-55` | `TabNhomHoGiaDinh` | tên nhóm… | lưu/hủy |
| 4 | `AlertDialog` | `.../AlertDialog.js:50` | `PrintPage` (mất chỉnh sửa sớ) | title cố định `Xác nhận` | confirm/cancel |
| 5 | `SelectPrinter` | `.../SelectPrinter.js` | `In ngay` / In danh sách | danh sách máy in (checkbox 1), `Số bản copy` mặc định 1 | `In` (disabled khi chưa chọn máy), `Hủy`, nút refresh |
| 6 | `DialogTuyChinhThongTinCung` | `.../DialogTuyChinhThongTinCung.js:89` | tab `Tùy chỉnh cúng` | thông tin cúng áp cho lần in | áp dụng/đóng |
| 7 | `FullScreen` | `.../FullScreen.js` | `In danh sách` | HTML danh sách | In/đóng |
| 8 | `EditHoTen` (thực chất "Sửa từ") | `.../EditHoTen.js:73-75` | click ô `(nho)` | mỗi dòng: `Quốc ngữ`, `Nôm`, `Loại` (Tên/Họ); `Thêm từ` | `Đồng ý`, `Hủy bỏ` |
| 9 | `AddDiaChi` | `.../AddDiaChi.js:44` | Chính tiến/Gia tiên | nhúng `NewDiaChi(diaChiNum=1)` | `Thêm`, `Hủy bỏ` |
| 10 | `AddTuDien` | `.../AddTuDien.js:49` | click ô chữ nho (Địa chỉ) | qn/nom/dvhc theo ngữ cảnh | lưu/hủy |
| 11 | `AddEditTuDien` | `.../AddEditTuDien.js:71-73` | Tab Từ điển, Tab Thông tin chung | từ điển | lưu/hủy |
| 12 | `AddEditNgachSo` | `.../AddEditNgachSo.js:86-88` | Cúng (`Ngạch sớ chính`), Tín chủ (`Ngạch sớ riêng`) | name/qn/nom/nsType | lưu/hủy |
| 13 | `AddEditXungHo` | `.../AddEditXungHo.js:82-84` | Tín chủ/Chính tiến/Gia tiên | xưng hô | lưu/hủy |
| 14 | `AddEditNoiCung` | `.../AddEditNoiCung.js:75-77` | Cúng (`Nơi cúng`) | qn/nom | lưu/hủy |
| 15 | `AddEditTuanCung` | `.../AddEditTuanCung.js:75-77` | Chính tiến (`Tuần cúng`) | tuần cúng | lưu/hủy |
| 16 | `AddEditNguoiDungCung` | `.../AddEditNguoiDungCung.js:83-85` | Chính tiến (`Người đứng cúng`) | người đứng cúng | lưu/hủy |
| 17 | `AddTienMaChung` | `.../AddTienMaChung.js:72` | Tab Thông tin chung | bảng `* Tên tiến mã`, `* Đơn vị mã`, `* Số lượng mã` (`TableAddTienMa.js:80`) | `Thêm`,`Hủy bỏ` |
| 18 | `AddKinhTungChung` | `.../AddKinhTungChung.js:70` | Tab Thông tin chung | bảng kinh trì tụng | `Thêm`,`Hủy bỏ` |
| 19 | `DialogValidateData` | `.../DialogValidateData.js:60` | mọi lưới khi nhập sai | title `Nhập sai thông tin` + message, auto-close 1200ms | `Đóng` |

### 7.2 Thông báo (toast) tiếng Việt đã xác nhận `[V]`

`Không thể thêm mới hộ gia đình` · `Thành công!` · `Thầy có chắc chắn muốn xóa {n} hộ gia đình đã chọn?` · `Thầy có chắc chắn muốn xóa hộ gia đình {tên} ?` · `Đã chuyển lệnh in đến máy in` · `Xuất danh sách dâng sao giải hạn thành công!` · `Xuất danh sách cúng lễ đầu năm thành công!` · `Có lỗi trong quá trình tìm kiếm` (x2) · `Bản quyền sắp hết hạn` · `Thời gian sử dụng phần mềm còn lại {n} ngày` · `Các chỉnh sửa trên lòng sớ {name} chưa được lưu. Thầy có muốn lưu lại các chỉnh sửa?` · `Nhập sai thông tin` · `Có một lỗi không mong muốn đã xảy ra!` · placeholder `Tìm kiếm...`.

---

## 8 Journey người dùng thật

Đếm theo "click chuột trái" (chuột phải tính 2 thao tác: mở menu + chọn item), không tính gõ phím.

### 8.1 Thêm hộ gia đình — **3 click**
1. `/home` → click tab `Thêm mới` (1). (`Home/index.js:285`)
2. Hệ thống **tự tạo hộ rỗng + điều hướng** `/thong-tin-so/{id}`, tab mặc định `Tín chủ - Gia quyến` (`ThongTinSo/index.js:97-111`, `:65`).
3. Nhập `* Họ tên` vào dòng 0 (đã tick sẵn `* Chủ hộ`) — **gõ là tự lưu**, không có nút Lưu (`NewTabTinChu/index.js:87-101`).
4. (tuỳ chọn) click tab trái `Thông tin chung` để nhập địa chỉ/điện thoại.
> Rời màn bằng `Quay lại` ⇒ về `/home`, hộ đã tồn tại kể cả khi chưa nhập gì (`[C]` UX: hộ rỗng rác).

### 8.2 Thêm tín chủ — **1 click + gõ**
1. Vào hộ → tab `Tín chủ - Gia quyến` (mặc định, 0 click).
2. Click ô `* Họ tên` của dòng trống kế tiếp (1) → gõ tên → Enter.
3. Nếu cần dòng mới: **chuột phải** (2) → `Chèn dòng dưới` (3). `Giới tính` tự điền từ tên (`reducer.js:91-94`), `In` tự bật khi có tên (`reducer.js:86-87`).
> Không có dialog "thêm người", không có nút "Thêm".

### 8.3 Sửa tên Hán–Nôm — **2 click + soạn từ**
1. Click ô `Họ tên (nho)` của người đó (1) ⇒ mở `EditHoTen` (`NewTabTinChu/index.js:376-380`).
2. Sửa `Nôm` cho từng từ; thiếu từ ⇒ `Thêm từ` (2) rồi nhập `Quốc ngữ`/`Nôm`/`Loại`.
3. `Đồng ý` ⇒ `saveMutipleHoTen({words})` ⇒ nạp lại bảng. **Không validate**, lưu được từ rỗng `[I]`.
> Chữ chưa có Nôm hiển thị đỏ (`FamilyManager.js:132`) — tín hiệu "còn thiếu".

### 8.4 Soạn + in 1 sớ — **6 click** (từ màn hộ)
1. Tab `In sớ` trên AppBar (1) ⇒ `/print/longso`, danh sách hộ cần in = chính hộ đó (`ThongTinSo/index.js:126-129`).
2. Chọn 1 lòng sớ ở cột trái (2) — hoặc chọn bộ sớ ở cột giữa (2') để nạp nhiều sớ.
3. Tab `Xem trước` (3) ⇒ render HTML + editor (`TabPreview.js:141-198`).
4. Sửa trực tiếp trên sớ nếu cần (click vào ô trong iframe/HTML do backend sinh — số click tuỳ nội dung).
5. (tuỳ chọn) `Tùy chỉnh cúng` (4) → điền → áp dụng.
6. Tab `In ngay` (5) ⇒ `SelectPrinter` mở, chọn máy in (6), `Số bản copy`, bấm `In`.
7. Toast `Đã chuyển lệnh in đến máy in` phát **trước** khi API trả về (`PrintPage/index.js:158`); tiến độ hiện trên `LinearProgress` ở tab Xem trước.

### 8.5 In nhiều hộ — **5 click + chọn dòng**
1. `/home` tab `DS các hộ gia đình` (1).
2. Tick checkbox từng hộ trên bảng (mỗi hộ 1 click) — hoặc lọc rồi tick.
3. Tab `In sớ` (2) ⇒ `PrintDataManager` **đã** chứa đúng các hộ vừa tick, vì mỗi lần đổi selection bảng gọi `setListFamilyIdPrint(value)` (`components/ThongTinSo/TableAllCustomer.js:56-62`) `[V]`. Grep toàn `app/`: chỉ 3 chỗ gọi `setListFamilyIdPrint` — `TableAllCustomer.js:59` (chọn trên bảng), `ThongTinSo/index.js:102` (tạo hộ mới), `:127` (mở 1 hộ rồi bấm In) — không còn nguồn nào khác `[V]`.
4. Chọn bộ sớ (3) ⇒ nạp nhiều lòng sớ.
5. `Xem trước` (4) → FAB phải để duyệt từng sớ; `In ngay` (5) → máy in → `In`.
> Số bản in = `familiesIds × longSoIds` (`PrintPage/index.js:150-157`).

### 8.6 Cài đặt in — **3 click**
1. Tab `Cài đặt` trên AppBar (1).
2. Cột phải khối `CauHinhInSo` — sửa từng mục (mỗi lần sửa **tự lưu** qua `saveSettingsSo`, không có nút Lưu) (`TabTongQuan/index.js:116-122`, `:63-71`).
3. `dpi` do app tự đo, không sửa tay được (`App/index.js:45-53`); `HienThiSo` cùng trang điều khiển hiển thị sớ (2), `ThongTinCung` đặt `thầy cúng`/ngày/nơi mặc định (3).
> Không có hộp thoại in của OS ("Print…") trong luồng sớ — in đi thẳng qua `printingApi` tới máy in đã chọn.

---

## 9 Câu hỏi mở / cần kiểm chứng khi port `[U]`

Đã đóng trong vòng này (ghi lại để khỏi tra lại):

1. **"Liêm luật"** — grep `iem lu` trên toàn `src-renderer/app` (components + containers): **0 hit** `[V]` ⇒ không có màn/dialog nào tên "Liêm luật" trong bản Electron này. Nếu bản port cần "Liêm luật" thì nguồn phải là backend/swagger hoặc một bản build khác. Cần đối chiếu `src-renderer/swagger` (API `liemLuat*`) và `docs/forensics/WAVE-B2-FEATURE-MATRIX.md`.
2. **In nhiều hộ** — đã xác minh: selection bảng → `PrintDataManager` (§8.5) `[V]`.
3. **`TableAllCustomer`** — đã mô tả đầy đủ (§2.1b) `[V]`.
4. **`TabNhomHoGiaDinh`** — đã mô tả (§2.1c) `[V]`.
5. **6 khối Settings** — đã liệt kê control (§4.1, §4.6) `[V]`, trừ `ImportBox` (mới đọc tên/khung, chưa đọc field bên trong) `[U]`.
6. **`SplashScreen` / `NotFoundPage`** — đã đọc (§1.3) `[V]`, phát hiện NotFoundPage **không** redirect `[C]`.

Còn mở thật sự:

7. **`VlsEditor` API** (sửa ô trên sớ ở tab Xem trước) — nằm trong script backend trả về (`lshtml`), không có trong bundle renderer ⇒ phải mô tả từ `PRINT-AUDIT.md`/backend, không port được nếu chỉ đọc renderer `[U]`.
8. **`ImportBox` fields** + `TabTaoLongSo` editor chi tiết (23.6 KB, mới đọc phần form đầu) `[U]`.
9. **`NgayThang.js`** có được render gián tiếp ở đâu không (không thấy trong `TabTongQuan/index.js`) `[U]`.
10. **`ChonInPage` / `SettingPrint` đã chết** — cần soát `analysis/renderer.prod.js` xem bản build production có import 2 container này không (bundle có thể khác sourcemap) `[U]`.
11. **Paper frame CSS** (khung giấy quanh sớ, `setting-print` class) `[U]` — thuộc CSS ngoài `app/`, cần đọc `styles/` hoặc bundle CSS.
