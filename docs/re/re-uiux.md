# Việt Lạc Sớ 24.7 — UI/UX reverse-engineering report

Static analysis only. No source modified, app never run.

## 0. How to read the citations

The recovered tree `src\` is **partial**: `src\containers` contains App/{actions,constants,index,reducer,RouteRequireSuggestionData,selectors}.js,
Home/{constants,Loadable,reducer,selectors}.js, NotFoundPage/index.js and **only `Loadable.js`** for PrintPage, SettingPage, SplashScreen,
TaiNguyenPage, ThongTinSo. `src\components` contains only `UI\Progress\Loading.js`. Every page, dialog, table and editor bridge therefore
exists **only in the sourcemaps**, which carry full `sourcesContent`.

Citation legend:

- `src/...:LINE` — file really exists on disk.
- `app/...:LINE [M5]` — source recovered from `dist/5.renderer.prod.js.map` (chunk 5). Chunk sizes: M5=21 app sources,
  M6=73, M7=30, M9=45, M11=32, M12=26, M13=5, M14=13, main map=353.
- Chunks contain **different builds** of the same files (e.g. `app/components/UI/VlsToolBar.js` is 73 lines in M5 and 303 lines in
  M6/7/9/11/12/14; `app/containers/Home/index.js` is 504 lines in M12 and 567 in M5). Where builds disagree the newest/largest is used and
  noted.

Stack: React 16 + Redux + immutable + reselect, `react-router-redux` `createHashHistory()` (`src/index.js:70`), Material-UI **v1-beta**
(`material-ui/*`) mixed with **v3-core** (`@material-ui/core/*`) in the same files (e.g. `app/containers/PrintPage/index.js:20-21 [M7]`),
`@devexpress/dx-react-grid` for tables, Handsontable still imported by `src/css/custom.css`, and a jQuery WYSIWYG ("VlsEditor") for Hán-Nôm text.

---

## 1. SCREEN MAP

### 1.1 Routing table (authoritative)

`src/containers/App/index.js:63-71` = `app/containers/App/index.js:63-71` (main map):

| hash | container | guard |
|---|---|---|
| `/` (exact) | SplashScreen | — (App.componentDidMount redirects to `/home`, `App/index.js:41-54`) |
| `/home` | Home | — |
| `/thong-tin-so/:familyId` | ThongTinSo | `RouteRequireSuggestionData` |
| `/print` | PrintPage | `RouteRequireSuggestionData` |
| `/tai-nguyen` | TaiNguyenPage | — |
| `/settings` | SettingPage | `RouteRequireSuggestionData` |
| `""` | NotFoundPage | catch-all |

`RouteRequireSuggestionData` (`src/containers/App/RouteRequireSuggestionData.js:19-37`) calls
`suggestionDataApi.getSuggestionData({getSuggestionDataBody: []})` **in its constructor** and renders nothing but `<Loading />` until the
payload arrives; on error it only fires `notification.error` and keeps the blank loading screen forever. Every guarded route pays this cost
on a cold start.

`SettingPrint` (471 lines, M14) and the whole `containers/ChonInPage/` screen are **not reachable**: no route references them and
`ChonInPage/index.js` exists in no map (only `actions.js`, `constants.js` in M5 and `selectors.js` in M14). Both `Home.print()`
(`app/containers/Home/index.js:317 [M5]`) and `SettingPrint.renderTemplate()`
(`app/containers/SettingPrint/index.js:163 [M14]`) push `/chon-in`, which matches no route → the user lands on NotFoundPage.

Screen count: **8 containers** (7 routed + 1 orphan `SettingPrint`), **15 tab views**, **~20 dialogs**.

### 1.2 App shell + toolbar (present on every route)

`app/components/UI/VlsToolBar.js` (303 lines, M6/7/9/11/12/14) — the only global chrome. Fixed `height:50` AppBar, `position:sticky; top:0`
(153-159), background `#cc9933`, hover `#cc3333` (24-94). Layout `<Grid>`: logo `xs={2}`, 4 parent tabs `xs={5}`, "Quay lại" `xs={5}`
right-aligned (163-225):

| # | tab | icon | action |
|---|---|---|---|
| 0 | "Danh sách" | FormatListNumbered | push `/home` |
| 1 | "In sớ" | — | push `/print/longso`; `disabled` when `!familySelect.length && !pathname.includes('thong-tin-so')` (187) |
| 2 | "Tài nguyên" | — | push `/tai-nguyen` |
| 3 | "Cài đặt" | — | push `/settings` |

`tabActive` is derived from `pathname` on mount only (107-122); `handleBackBtn` = `history.goBack()` (124-126); re-clicking the active tab
toggles the child toolbar (`changeTab`, 128-147). Undo/Redo buttons are commented out (215-224). The toolbar itself subscribes to Home's
selection via `mapStateToProps = createStructuredSelector({familySelect: makeSelectFamilySelect()})` (295-297).

Child toolbar = second sticky strip at `top:50`, `height:50`, bg `rgb(248,243,209)`, rendered only when `openChildMenu && childToolBar`
(229-278). Items carry **no per-item onClick** — the parent `<Tabs onChange={handleClickChildToolBar}>` dispatches by index (245-275), so
every child-tab handler in the app is positional.

### 1.3 Home — customer list (`app/containers/Home/index.js:1-567 [M5]`)

Purpose: browse/search/select households, start a customer, bulk-export, bulk-print, delete, license reminder.
Owns (component state 93-107): `familyIdsDelete, openPreviewCungLeDauNamDangSaoGiaHan, loading, cungLeDauNamDangSaoGiaiHanData, isExportDSGH,
openSelectPrinter, printersOnline, openDialogConfirm, openFamilySelectContainer, confirmMessage, showNotifyBuy, restDate, customerId`.
Redux: `home` slice (`src/containers/Home/reducer.js:12-42`).

Controls (`app/components/UI/ToolBarItem/HomePageToolbar.js:1-136 [M5]`): "Tạo mới" → `history.push('/thong-tin-so/new')` (42-44);
"Xóa"; "Xuất dữ liệu" → Popover (Paper `width:290px`, background image, 17-22) with "Xuất danh sách dâng sao giải hạn" / "Xuất danh sách
cúng lễ đầu năm" (107-117); "In". Right side: contact icon opening a `380×500` fixed popover hosting `FamilySelectContainer` (the selected
households, each with a delete icon), a **disabled** "Quản lý" button, "Tài nguyên", "Cài đặt" (429-506, popover 78-83).
Data grid: `app/components/ThongTinSo/TableAllCustomer.js:1-197 [M5]` — columns chuHo/cellphone/ngayDangKiCung/address/notes (27-33),
row-detail panel with household members (`ChildTable.js:87-105`: Họ tên, Năm sinh, Sao, Hạn, Bát quái), group-by, drag-drop, column
reorder/resize (78-169).
API: `khachHangApi.getListKhachHang(pageSize, pageNum)` (209-219); `elasticSearchApi.searchCustomers({searchOptions})` with a **hardcoded
count of 10** (221-229); `khachHangApi.deleteCustomer` / `deleteManyCustomer` (338-364); `renderTemplateApi.renderDangSaoGiaiHan` /
`renderCungLeDauNam` → `FullScreenDialog` preview (405-413); `printingApi.printDangSaoGiaiHan` / `printCungLeDauNam` (279-313);
`settingsSoApi.getListOnlinePrinters`.
Dialogs: `SelectPrinter`, `FullScreen`, `DialogConfirmAction`, `Loading`.
License banner: when `restDate <= 20` a Paper "Bản quyền sắp hết hạn … còn N ngày" + "Gia hạn" posts
`http://150.95.109.81:4567/renew-license` with `timeout: 10000000` (135-146, 370-385, 508-522).

### 1.4 ThongTinSo — the sớ authoring workspace (`app/containers/ThongTinSo/index.js:1-222 [M6]`)

Purpose: edit one household ("hộ gia đình") split over 6 tabs; the entry point to writing/printing.
Left `@trendmicro/react-sidenav` (`app/components/ThongTinSo/TabContainer.js:47-108`, bg `#ca9d43`, fixed `top:80; bottom:30`) with
"Thông tin chung" (ttc), "Tín chủ - Gia quyến" (tc, default), "Địa chỉ" (dc), "Cúng" (cung), "Chính tiến" (ct), "Gia tiên" (gt).
Content offset `margin-left: expanded ? 240 : 64` (`index.js:34-40`). State `{isLoading, familyId:'new', pageReady, tabActive:'tc', expanded}` (61-67).
On mount with `familyId==='new'` it **creates an empty customer** via `khachHangApi.addOrUpdateCustomer({addOrUpdateCustomerBody:{}})`,
stores the id in `PrintDataManager.setListFamilyIdPrint([id])` and replaces the URL with `/thong-tin-so/<realId>` (97-111); on failure a toast
plus back to `/home`. A note reads "Các trường có dấu * là các trường bắt buộc phải nhập để có thể lưu thông tin" (147).
Leaving via the toolbar parent click → `/home`; the "In sớ" path sets print selection and pushes `/print/longso` (121-136).

Tabs (each = own reducer/actions/constants/config):

| tab | file | APIs |
|---|---|---|
| Thông tin chung | `app/containers/ThongTinSo/TabThongTinChung/index.js` 486L | `khachHangApi.addOrUpdateCustomer`, suggestion dictionaries |
| Tín chủ - Gia quyến | `NewTabTinChu/index.js` 461L + `config.js` 252L | `tinChuApi.*`, `hoTenApi.saveMutipleHoTen` |
| Địa chỉ | `NewDiaChi/index.js` 541L + `config.js` 260L | `diaChiApi.getSuggestDiaChi / getListDiaChiByFamilyId / saveDiaChi / deleteDiaChi / translateAddress` (`/preprocess-address`) |
| Cúng | `NewTabCung/index.js` 388L (+`components/Table/TableAddKinhTung.js` 138L, `TableAddTienMa.js` 171L) | `cungApi.getListCungByFamilyId / saveCung / deleteCung` |
| Chính tiến | `NewTabChinhTien/index.js` 477L | `chinhTienApi.getListChinhTienByFamilyId / saveChinhTien / deleteChinhTien` |
| Gia tiên | `NewTabGiaTien/index.js` 412L | `giaTienApi.getListGiaTienByFamilyId / saveGiaTien / deleteGiaTien` |

Redux slice `thongTinSo` holds `thongTinChung{}, tinChu[], diaChi[{}], cung[], chinhTien[], giaTien[], openDialogValidateData,
messageValidateData, isSaveAddressProcess`. Dialogs in use: `EditHoTen` (Quốc ngữ ↔ Nôm pair), `AddDiaChi`, `AddTienMaChung`,
`AddKinhTungChung`, `AddEditXungHo`, `DialogValidateData` ("Nhập sai thông tin").

### 1.5 PrintPage — template picker + preview (`app/containers/PrintPage/index.js:1-422 [M7]`)

Purpose: choose which "lòng sớ" to print for which households, preview, print, export a list.
Owns (52-62): `tabActive, openDialogEditTTC, openDialogSelectPrinter, openDialogInDanhSach, openPopoverExport, isExportDSGH, isInDanhSach,
disableSettingCung, printersOnline` (plus `cungLeDauNamDangSaoGiaiHanData`, declared only through `setState`, never in the constructor).
Child toolbar (245-283): "Chọn lòng sớ" (0), "Tùy chỉnh cúng" (1, opens dialog), "Xem trước" (2, disabled if nothing selected),
"In ngay" (3), "In danh sách" (4, opens an absolutely positioned `<Paper top:105 left:550>` menu, 327-341), "Sửa thông tin hộ gia đình"
(5, preview only). `componentWillUnmount` wipes the "cúng" settings (`setThongTinCung({})`, 87-89).

- Tab 0 `app/containers/PrintPage/TabSelectTemplate.js:1-288 [M7]` — three `<Grid item xs={12} sm={4}>` tables (184-241): long sớ / bộ sớ /
  "đã chọn". `longSoApi.getLongSo`, `boSoApi.getBoSo` (52-55); filter rows call ElasticSearch directly (`indexName:'vlslongso'` 163-169,
  `'vlsboso'` 128-133) with a **1000 ms** debounce (47-49). Removing an item from the basket = the row's delete button (`handleDelete={this.unSelectLongSo}`, 242-257).
- Tab 2 `app/containers/PrintPage/TabPreview.js:1-367 [M7]` — socket progress, `renderTemplateApi.measureTemplateNum` /
  `renderTemplate`, jQuery zoom (205-239), FAB page arrows `position:fixed; bottom:350px` (285-328), counter `Sớ: n/total` (334).
- Dialogs: `DialogTuyChinhThongTinCung` (130L), `SelectPrinter` (126L), `FullScreen` (86L), `AlertDialog` (75L),
  `EditHoTen`/`AddFamilyToGroup` for "Sửa thông tin".

### 1.6 TaiNguyenPage — resources/template library (`app/containers/TaiNguyenPage/index.js:1-232 [M9]`)

Six child-tab views, all enabled (143-174):

| # | label | component | APIs |
|---|---|---|---|
| 0 | "Lòng sớ" | `TabTaoLongSo/index.js` 585L | `longSoApi.getLongSo({active:true})`, `saveLongSo`, `updateLongSo`, `renderTemplateApi.renderMauSo` |
| 1 | "Cài đặt lòng sớ" | `SettingTemplate/index.js` 322L | `liemLuatSoApi.getLiemLuatSo / saveMutipleLiemLuatSo / deleteLiemLuatSo / selectMutipleLiemLuatSo` |
| 2 | "Bộ sớ" | `TabTaoBoSo/index.js` 423L | `boSoApi.getBoSo / getListBoSoByIds / saveBoSo / deleteBoSo`, `longSoApi.getLongSo` |
| 3 | "Từ điển" | `TabTuDien/index.js` 751L + `config.js` 142L | 13 dictionaries: `hoTenApi, diaDiemApi, donViHanhChinhApi, tenMaApi, donViMaApi, tenKinhApi, tuDienApi, noiCungApi, tuanCungApi, xungHoApi, nguoiDungCungApi, phapDanhThayCungApi` (143-275) |
| 4 | "Ngạch sớ" | `TabNgachSo/index.js` 242L | `ngachSoApi.getNgachSo / deleteNgachSo / saveNgachSo` |
| 5 | "Lòng sớ đã xóa" | reuses `TabTaoLongSo` (`index.js:177-185`) | `longSoApi.getLongSo({active:false})` |

Tab 0/5 layout: left `xs={12} sm={2}` Paper with a list **and two paginations** (one pinned `position:absolute; bottom:0`, 314-331); right
`xs={12} sm={10}` sticky toolbar (`height:90`, `top: fullScreen ? 0 : 60`, 345-356) with ID (disabled), "Tên lòng sớ" (saves on **blur**),
"Khổ giấy" (disabled, derived from settings), language radio Quốc ngữ/Nôm/Song ngữ, zoom/fullscreen, "Verified" checkbox (saves instantly),
Delete → Restore. Tab 3 "Từ điển" is one table with a dictionary-type selector (13 kinds, `TabTuDien/config.js:1-142`).

### 1.7 SettingPage — print/global settings (`app/containers/SettingPage/index.js:1-94 [M11]`)

Single tab "Tổng quan" (`TabTongQuan/index.js:153L`) in a 3-column grid (87-123): UpdateData + ImportBox + ThongTinCung (`sm={4}`),
HienThiSo + DinhNghiaSaoNang (`sm={3}`), CauHinhInSo (`sm={5}`).
APIs: `settingsSoApi.getSettingsSo`, `settingsSoApi.getListSao`, `settingsSoApi.saveSettingsSo(<single key patch>)`, `saveSaoXau`,
`hoTenApi.saveMutipleHoTen`, `phapDanhThayCungApi.savePhapDanhThayCung`, reindex/backup through UpdateData.
Paper sizes: `A3`, `A3s`, `long` (30×55), `super_long` (30×79), `A2` (42×60), custom (`CauHinhInSo.js:56-61, 164-428`); margins
top/bottom/left/right, `globalPadding`, `flexDirection`, `columnDisplay`, and a read-only `DPI: {dpi}` (131).

### 1.8 SplashScreen / NotFoundPage

`app/containers/SplashScreen/index.js:1-66 [M13]`: full-bleed `splash.png`, and a **duplicate DPI measurement** of `#hidden` +
`settingsSoApi.saveSettingsSo({dpi})` (18-27) already done in `App.componentDidMount` — two writes per launch. It never navigates; the
redirect lives in App.
`src/containers/NotFoundPage/index.js:9-19`: renders "Trang không tồn tại." and calls `setTimeout(() => (<Redirect to="/home"/>), 1000)` —
the JSX element is returned **into the timer**, never rendered, so the app is stuck on the error page (see §5).

### 1.9 Dialog inventory

`SelectPrinter` (126L: printer radio list, "Số bản copy", "Hủy"/"In"), `FullScreen` (86L: full-page export preview with a single "In"),
`AlertDialog` (75L: imperative `open(message)`, "Xác nhận", "Hủy bỏ"/"Đồng ý"), `DialogConfirmAction` (64L), `DialogValidateData` (86L:
"Nhập sai thông tin"), `DialogTuyChinhThongTinCung` (130L: "Thông tin cúng" → `settingsSoApi.saveSettingsSo({thongTinCung})`),
`EditHoTen` (147L: Quốc ngữ/Nôm + convert button), `MultipleSelect` (131L), `AddFamilyToGroup` (113L), `AddDiaChi` ("Thêm địa chỉ an táng"),
`AddTienMaChung` ("Thêm tiến mã"), `AddKinhTungChung` ("Thêm kinh trì tụng"), `AddEditNgachSo`, `AddEditXungHo`, `AddEditNoiCung`,
`AddEditTuanCung`, `AddEditNguoiDungCung`, `AddEditTuDien`, `AddEditNhomKhachHang`, plus the embedded backup/reindex dialog in `UpdateData`.

---

## 2. NAVIGATION + IA

Implemented hierarchy is **two levels only**: global toolbar (4 parent tabs) → optional child toolbar (up to 6 items) → screen. There are no
breadcrumbs, no page titles, no URL-visible hierarchy beyond the hash.

```
/danhsach (/home)            → Tạo mới · Xóa · Xuất dữ liệu · In | (popover: hộ đã chọn) · Tài nguyên · Cài đặt
/thong-tin-so/:id            → sidenav: Thông tin chung · Tín chủ-Gia quyến · Địa chỉ · Cúng · Chính tiến · Gia tiên
/print/longso | /print/preview → Chọn lòng sớ · Tùy chỉnh cúng · Xem trước · In ngay · In danh sách · Sửa thông tin hộ
/tai-nguyen                  → Lòng sớ · Cài đặt lòng sớ · Bộ sớ · Từ điển · Ngạch sớ · Lòng sớ đã xóa
/settings                    → (one tab) Tổng quan
```

Paths to the four key jobs:

- **Write a sớ**: `/home` → select a household → toolbar "In sớ" → `/print/longso` → pick a template → "Xem trước" → edit inline on the
  preview. There is no "soạn sớ" entry point; authoring is a side effect of the print screen.
- **Customer management**: `/home` "Tạo mới" → `/thong-tin-so/new` (an empty record is created server-side before any field is typed).
  Editing an existing household requires going through Home row → (row detail / In sớ) → "Sửa thông tin hộ gia đình" on the print screen
  (`PrintPage/index.js:286-296`) or `TabPreview.editFamilyInfo()` (`TabPreview.js:265-268`). **Home has no "edit" affordance of its own.**
- **Template library**: toolbar "Tài nguyên" → 6 child tabs; tab 0 and tab 5 are the same component with a different `active` flag.
- **Settings**: toolbar "Cài đặt" → one tab; print configuration lives here, but the *paper size actually used* is only shown as a disabled
  field in the template editor (`TabTaoLongSo/index.js:374-396`) and in `CauHinhInSo`.

Dead ends / duplications found:

1. `/chon-in` — pushed from Home "In" (`Home/index.js:317 [M5]`) and from `SettingPrint` (`SettingPrint/index.js:163 [M14]`); no route, no
   component. Ends on NotFoundPage, whose redirect is broken (§1.8). **Bulk printing from Home is therefore unreachable.**
2. `/search?q=` — pushed by `Home.handleSearch` (`Home/index.js:367 [M5]`), unrouted, and the search field itself is commented out
   (446-448). Search only survives through the grid's filter row.
3. Two print entries: Home "In" (broken) vs toolbar "In sớ" → `/print/longso` (`VlsToolBar.js:187`, `ThongTinSo/index.js:121-136`).
4. `SettingPrint` (471 lines) is a complete, unrouted predecessor of PrintPage; its `PreviewTemplate`/`SelectPrinter` children are what
   PrintPage actually reuses.
5. Hidden/legacy features only reachable by accident: `SettingFont` (font size/style) and `NgayThang` (lunar date picker) are fully
   implemented but their render blocks are commented out or never imported (`SettingPage/TabTongQuan/index.js:101-104`); ~18 display
   options in `HienThiSo.js:41-105` are commented out; Undo/Redo toolbar buttons commented out (`VlsToolBar.js:215-224`).
6. Context menus exist only inside the jQuery editor (`editor.min.js` references `contextMenu` 3×) — all editor operations (colour, box
   property, delete box) are right-click-only, invisible to a new user.
7. "Quản lý" button in the Home popover is permanently `disabled` (`Home/index.js:429-506`).

---

## 3. CORE USER JOURNEYS

### (a) Tạo / sửa khách hàng

1. `/home` → "Tạo mới" (1 click) → `history.push('/thong-tin-so/new')` (`HomePageToolbar.js:42-44`).
2. ThongTinSo mount sees `familyId==='new'`, `POST /khach-hang` with an empty body, gets an id, `history.replace('/thong-tin-so/<id>')`
   (`ThongTinSo/index.js:97-111`). **The record exists before the user types anything.** Abandoning the screen leaves an empty household in
   the list.
3. Default tab "Tín chủ - Gia quyến": table → "Thêm mới" → `EditHoTen` dialog → 2 text fields (Quốc ngữ, Nôm) + convert button →
   "Lưu" (`EditHoTen.js:86-133`) → `hoTenApi.saveMutipleHoTen`.
4. Tab "Địa chỉ" → "Thêm mới" → `AddDiaChi` ("Thêm địa chỉ an táng") → address fields → `diaChiApi.translateAddress` for the Hán-Nôm
   rendering → `diaChiApi.saveDiaChi`. Spinner gated by `isSaveAddressProcess`.
5. Tab "Chính tiến"/"Gia tiên": name + death date where **day and month are free-text vocabulary** — day ∈ {kim, cát, muội, đương},
   month ∈ {bản, kim, cát, muội, đương} (`core/data/ValidateData.js:13-14`, parsed by `core/data/ParseNgayMat.js`).

Fields to create a minimally valid household: household name, member name (×2 scripts), gender, birth year, one address, one deceased.
~14 typed fields across 3 tabs, ~10 clicks, 5 API writes. **Redundancy**: (i) the empty-customer POST; (ii) every proper noun must be typed
twice (Quốc ngữ + Nôm) unless the user remembers the convert button; (iii) validation returns bare booleans
(`ValidateData.js`, no messages), so the only feedback is a modal "Nhập sai thông tin" listing whatever string the page assembled.

### (b) Viết một sớ mới từ mẫu

1. `/home`: tick one or more households in the grid (1 click per row).
2. Toolbar "In sớ" → `/print/longso` (`VlsToolBar.js:128-147`; also reachable from `ThongTinSo/index.js:121-136`).
3. "Chọn lòng sớ" table: pick a lòng sớ directly, and/or pick a bộ sớ whose templates are expanded server-side
   (`boSoApi.getListBoSoByIds`, `TabSelectTemplate.js:99-109`). Selection is deduped in render by an id comparison (181).
4. "Xem trước" → `TabPreview` builds `families × longSo` (`TabPreview.js:86-120`), calls `measureTemplateNum` then `renderTemplate`, and
   pushes `/print/preview?longSoId=..&familyId=..` **on every page turn** (148-151).
5. Preview HTML is injected raw (`PreviewTemplate.js:55-65`) and the template's own `<script id="vlsscript">` is `window.eval`ed, then
   `new VlsEditor().inject(...)` (`PreviewTemplate.js:27-35`). Editing = double-click a text box, drag to move, resize, right-click for the
   colour/property menu, with canvas rulers.
6. Save: there is **no Save button**. `VlsEditor.instance.saveTheOne()` is only called from `forceSave()`
   (`PreviewTemplate.js:41-53`) which is only reached through the unsaved-changes prompt when the user tries to leave/print
   (`PrintPage/index.js:230-241`). Cancel on that prompt still runs the pending task (`286-296`).
7. Print/leave → §3(c).

Clicks: 1 select + 1 tab + 2 selections + 1 preview + N edits + 1 print + 1 printer choice ≈ **7 clicks + N editor gestures**; zero explicit
save.

### (c) In một / nhiều sổ

Two pipelines coexist:

- **Per-template printing** (the one that works): `PrintPage.startPrint(printerName, nCopy)` builds the cartesian product
  `familiesIds × longSoIds` into `dataRender = [{longSoId, familyId, contentLayoutRuntime:{}}]` and posts
  `printingApi.printMultipleTemplates` (`PrintPage/index.js:130-168`). It dispatches `changeGetPrintingProgress(true)` and shows the success
  toast "Đã chuyển lệnh in đến máy in" **before the request resolves** (158).
- **List printing**: child tab 4 → export menu (Paper at `top:105, left:550`, 327-341) → `renderTemplateApi.renderDangSaoGiaiHan` /
  `renderCungLeDauNam` → `FullScreen` dialog with `dangerouslySetInnerHTML` (361-372) → "In" → `getPrintersOnline` → `SelectPrinter` →
  `printingApi.printDangSaoGiaiHan` / `printCungLeDauNam` (`Home/index.js:279-313 [M5]`).

Printer selection: `SelectPrinter.js:44-108` — modal with `disableBackdropClick disableEscapeKeyDown`, a refresh button, a checkbox list used
as radio, and "Số bản copy" (default 1). No remembered default; `getListOnlinePrinters` is re-fetched for every print.
Progress: `TabPreview` opens a socket in its constructor for `printing-progress` and renders counters in `printingProgress`
(`PrintPage/reducer.js:63-72`); the in-progress state is therefore lost if the user navigates away, and the old `SettingPrint` listened to the
wrong event name (`'reindex-progress'`, `SettingPrint/index.js:89-97`).

### (d) Quản lý kho mẫu (lòng sớ / bộ sớ / từ điển / ngạch sớ)

`/tai-nguyen` → child tab. Working set: paged list at `pageSize 10` (`TabTaoLongSo/index.js:77-89`) with search debounce 500 ms;
the deleted-tab is the same component with `active:false`. Every edit is an immediate PATCH on blur (`saveLongSo`, 204-214), on checkbox
(`Verified`, 524-542) or on checkbox toggle inside the "Cài đặt lòng sớ" ExpansionPanels (`SettingTemplate/index.js:256-285` — one request per
toggle). Deleting asks "Thầy có chắc chắn muốn xóa lòng sớ \"<name>\"?" through the shared `AlertDialog` (`TabTaoLongSo/index.js:176, 295-313`).
A 763-template library at 10 rows/page is ~77 pages with no density switch and no "jump to page" input, while the visible pagination exists
**twice** on the same screen (top of list + pinned bottom, 314-331).

### (e) Cài đặt máy in / thông tin sổ

`/settings` → "Tổng quan". Each control saves on change as a single-key PATCH (`saveSettingsSo(prop, value)` then re-seed from the response,
`TabTongQuan/index.js:63-71`), so adjusting four margins = four sequential round-trips and four full settings reloads. DPI is measured twice at
startup (`App/index.js:41-54` and `SplashScreen/index.js:18-27`) and shown read-only. Paper size is chosen by radio from five Vietnamese-labelled
presets plus "Tùy chọn" whose width/height inputs stay disabled unless that preset is selected (`CauHinhInSo.js:104-428`).
"Đánh chỉ mục" (ElasticSearch reindex) is a plain button inside the same panel, disabled only when
`isElectron() && process.env.SEARCH_WITH_ES === 'false'` (`UpdateData.js:151`) — no confirmation, no progress.

---

## 4. STATE MANAGEMENT

Slices: `global` (suggestion dictionaries, `src/containers/App/reducer.js:40L`), `home` (`src/containers/Home/reducer.js:12-42`),
`thongTinSo`, `printPage` (`PrintPage/reducer.js:1-112`), `taiNguyenPage` + `tabTaoLongSo`/`tabTaoBoSo`/`tabTuDien`/`tabNgachSo`/`settingTemplate`,
`settingPage` + `tabTongQuan`, `splashScreen` (empty, `M13 reducer.js`), and `chonInPage` whose actions/constants/selectors ship without a
component. Each container calls `injectReducer`/`injectSaga` at import time, so slices appear and stay for the session.

Redux vs component state: server collections live in redux (`family`, `tableLongSo`, `tinChu`, …), while every modal flag, loading flag,
printer list and "current template index" lives in component state. `PrintPage` even has a state key used before declaration
(`cungLeDauNamDangSaoGiaiHanData`, only via `setState` at 177/191).

Duplicated server state:

- `home.family.rows` is the server page, and **selection** duplicates the same households by reference in `tableSettings.selection`
  (full objects, not ids) — `FamilySelectContainer` renders them from that array (`FamilySelectContainer.js:41-44`).
- Print selection lives in **localStorage**, not redux: `core/data/PrintDataManager.js:26L` wraps `LocalDataManager`
  (`core/data/LocalDataManager.js:13-21`, LZString `compressToUTF16`) and is never cleared, so a stale `listFamilyIdPrint` survives restart and
  can be replayed into a print run.
- Two paging fields (`pageNum` for dx-grid, `currentPage` for the home-grown pager) are hand-synchronised
  (`src/containers/Home/reducer.js:12-42`, `TableAllCustomer.js:107-110`).
- `TableControlledMode` keeps a `data.all` accumulator (`PrintPage/reducer.js:84-92`, `unionWith`) that grows for the life of the slice.

Recomputation / re-fetch problems:

| finding | evidence |
|---|---|
| Every selector does `toJS()` per call, so each read allocates a new object and defeats reselect | `src/containers/Home/selectors.js:18-34`, `ThongTinSo/selectors.js:17-50`, `App/selectors.js:9-12`, `PrintPage/selectors.js:13-17` |
| `makeSelectFamilySelect` deserialises the whole home subtree (rows + widths + filters) to return an id array | `src/containers/Home/selectors.js:23-26` |
| `shouldComponentUpdate` implemented by `JSON.stringify` of the full grid | `TableControlledMode.js:119-124`, `TableAllCustomer.js:41-47`, `TaiNguyenPage/index.js:76-83` |
| Selection dedupe computed inside `render` on every render | `PrintPage/index.js:244`, `TabSelectTemplate.js:181` |
| Route guard refetches suggestion data on every guard mount (constructor of each instance) | `RouteRequireSuggestionData.js:19-37` |
| Settings save re-seeds the whole `settingsSo` after every single-key change | `TabTongQuan/index.js:63-71` |
| Debounces present: home search 700 ms, home paging `setTimeout` 700 ms, template lists 1000 ms, long-sớ search 500/700/1000 ms depending on screen | `Home/index.js:126,170-173`; `TabSelectTemplate.js:47-49`; `TabTaoLongSo/index.js:74`; `SettingTemplate/index.js:77` |
| Debounce **absent** on: text fields saving on change (settings, template name is blur-only), `Verified` checkbox, liêm luật checkboxes — one request per keystroke/toggle where `onChange` is used | `TabTongQuan/index.js:63-71`, `SettingTemplate/index.js:264-276` |
| `CHANGE_TABLE_DATA` ignores a falsy `count`, so a search that returns 0 rows keeps the previous total | `PrintPage/reducer.js:84-96` |
| `DELETE_FAMILY` reducer returns state unchanged — row removal relies on the refetch | `src/containers/Home/reducer.js:70-76` |

`core/UndoRedo.js:12-20`: an in-memory ring capped at 10 with `undo()` guarded by `index < 9`, so the 11th snapshot can never be reached; only
table edits use it, **not** the WYSIWYG editor.

---

## 5. UX WEAKNESSES (ranked)

1. **Bulk print from the customer list is a dead end.** `Home.print()` pushes `/chon-in` (`Home/index.js:317 [M5]`), no such route exists
   (`App/index.js:63-71`), `ChonInPage/index.js` is absent from every bundle, and NotFoundPage's redirect is a no-op because the `<Redirect>`
   is returned inside `setTimeout` (`src/containers/NotFoundPage/index.js:9-19`). The user sees "Trang không tồn tại." permanently.
2. **Success feedback is emitted before the operation succeeds.** "Đã chuyển lệnh in đến máy in" is fired before
   `printMultipleTemplates` resolves (`PrintPage/index.js:158`; same in `SettingPrint/index.js:272`). Print failures look like successes.
3. **Unsaved sớ edits are silently discarded.** `notifiSaveTemplate` asks, but its cancel branch still executes the pending task and the editor
   is unmounted without saving (`PrintPage/index.js:286-296`, `TabTaoLongSo/index.js:306-312`). There is no save button, no `beforeunload`
   handler and no autosave in `editor.min.js` (0 occurrences of beforeunload/localStorage).
4. **No undo in the editor.** `editor.min.js` has zero `undo`/`redo` tokens; `core/UndoRedo.js` is wired to tables only. Text boxes are
   absolutely positioned; an accidental drag or delete is unrecoverable.
5. **Confirmation dialogs can show stale text.** `AlertDialog.shouldComponentUpdate` compares only `open` (`AlertDialog.js:27-29`), and one
   instance is reused for delete + unsaved-changes (`TabTaoLongSo/index.js:295-313`). `FullScreen` has the same defect for `isOpen`
   (`FullScreen.js:30-35`), so export previews cannot refresh while open.
6. **Table row deletion only honours the first row.** `commitChanges = (event) => handleDelete(event.deleted[0])`
   (`TableControlledMode.js:117`); multi-row delete via the grid is impossible. `Home`'s own "Xóa" works around it with a separate path.
7. **Filters are half-wired.** `FilteringState` receives `defaultFilters={[]}` and the `filters` prop is commented out
   (`TableControlledMode.js:167`), so server-side filtering and the grid's filter row disagree on some screens.
8. **Cold-start blank screens.** Guarded routes render only `<Loading />` until suggestion data returns
   (`RouteRequireSuggestionData.js:19-37`); there is no error or retry state — a failed fetch is an infinite spinner.
9. **No empty/loading states in lists.** The only empty-state strings in the app: "Không có hộ gia đình nào được chọn!"
   (`FamilySelectContainer.js:41-44`), "Không có lòng sớ nào đã xóa" (`TabTaoLongSo/index.js:166`). Failed list loads render an empty grid.
10. **Validation via modal, not inline.** `DialogValidateData` ("Nhập sai thông tin", `DialogValidateData.js:60-73`) shows one concatenated
    string; validators return booleans only (`core/data/ValidateData.js:39-92`), so the field at fault is not identified. `validateName` is
    just `name.split(' ').length >= 2` (90-92).
11. **Fixed desktop geometry in code and CSS.** Editor popovers at `top:105; left:550` (`PrintPage/index.js:328`), FAB arrows at
    `bottom:350px` (`TabPreview.js:285-328`), toolbar `height:50` + child bar `top:50`, home popover `380×500` (`Home/index.js:78-83`),
    `.grid-search-family{height:600px !important}` and `#long-so #vlscontainer{position:absolute}` (`src/css/custom.css`), list height from
    jQuery `$('#tollbar').height()` (`core/Utils/CaculatorTableHeight.js:1-9`). No `@media` rule anywhere in `custom.css`.
12. **Tiny / ambiguous hit targets.** Row delete button `width:50, padding:0, margin:0` (`TableControlledMode.js:68`); remove-from-basket is
    the table's delete icon (`TabSelectTemplate.js:242-257`); "Quản lý" is disabled but still visible (`Home/index.js:429-506`).
13. **Printer picker is modal and unavoidable.** `disableBackdropClick disableEscapeKeyDown` (`SelectPrinter.js:44-53`), no default printer, no
    "print to PDF", refresh required every time.
14. **Editor is a second UI with its own affordances.** Handlebars: double-click to edit, right-click context menu, canvas rulers, Spectrum
    colour picker, drag/resize (`editor.min.js`); nothing is discoverable from the surrounding Material-UI chrome, and the inline hint
    (success/failure line) is commented out (`TabPreview.js:337`).
15. **Preview latency and thrash.** Each page turn re-posts `renderTemplate` and pushes a new hash (`TabPreview.js:141-183`), followed by
    `setZoom(); zoomOut(); zoomIn();` to force relayout (156-160); errors are injected with jQuery into `#preview-content` and the whole
    container is dimmed to `opacity:0.1` (162-179).
16. **Vietnamese-only, honorific-baked strings.** No i18n provider (imports commented out, `src/index.js:23,31,84,92`); confirmations address
    the user as "Thầy" (`"Thầy có chắc chắn muốn xóa …"`, `Home/index.js:321-328`, `TabTaoLongSo/index.js:176`).
17. **Inconsistent terminology.** "In sớ" vs "In danh sách" vs `mobilenav` labels; screen called "sổ" in user language but "sớ"/"lòng sớ" in
    UI; "Bộ sớ" vs "danh sách"; route `/print/longso` vs `/print/preview` vs the dead `/chon-in`.
18. **Hardcoded remote host + 2.7 h timeout.** `http://150.95.109.81:4567/renew-license` with `timeout: 10000000`
    (`Home/index.js:370-385`).
19. **Ad slot inside the desktop shell.** `#advert-container` fixed at `top:0; left:60%`, injected by `document.write` from
    `myad.vietlac.app` (`app.electron.html`).
20. **Dead code shipped to users.** `SettingPrint` (471 lines), `SettingFont`, `NgayThang`, 18 commented display options,
    commented search field, commented undo buttons, Handsontable CSS for a library the React screens no longer use.

---

## 6. ANDROID / MOBILE READINESS

Evidence:

- **No viewport meta** in the original shell `app.electron.html` (only the Lead's new `web/index.html` has one).
- `body{overflow-x:hidden}` (`src/css/custom.css`) — horizontal overflow is hidden rather than solved, so on a phone the right-hand columns
  simply disappear.
- Zero `@media` queries in `custom.css`; layout is Material-UI `Grid` with `xs/sm` breakpoints but content is pre-composed for ~1366 px
  (three side-by-side `sm={4}` tables in `TabSelectTemplate.js:184-241`; `sm={2}`/`sm={10}` split in `TabTaoLongSo.js:314-356`).
- Pixel-fixed chrome: toolbar 50 px, sticky offsets `top:50`, editor menu `left:550`, FABs `bottom:350`, popover `380×500`,
  `.grid-search-family{height:600px !important}`, `#tts .handsontable col.rowHeader{width:180px}`, `.td-fix{width:50px}`, `.btn-zoom{right:30px;bottom:50px}`.
- Hover-only / mouse-only affordances: `.tab-item_*:hover` and `.hover-pointer:hover` (`custom.css`), right-click context menu in the editor
  (`contextMenu` ×3 in `editor.min.js`), double-click to edit (`dblclick` ×2), drag-resize boxes (`draggable`/`resizable`), canvas ruler with
  `enableMouseTracking`, Spectrums color picker.
- Tables: dx-grid with `DragDropProvider`, `TableColumnReordering`, `TableColumnResizing` (`TableAllCustomer.js:78-169`,
  `TableControlledMode.js:236-263`) — column drag/resize fights vertical scroll on touch; row selection is a checkbox column the size of a
  finger.
- Typography/rendering: header font `UTM Davida` (`ChildTable.js:58-70`), body `16px`, table override `.dx-datagrid{font:20px verdana}`,
  theme `fontSize:14` (`src/index.js:38-65`) — 14-16 px inputs trigger iOS zoom-on-focus; Nôm/Hán glyph coverage depends on system fonts
  bundled with Electron, and `person__name-red` (`custom.css`, `FamilyManager.js:120-137`) is used to flag untranslated characters.
- Printing assumes a LAN print agent (`settingsSoApi.getListOnlinePrinters`, server-side `printMultipleTemplates`). Ironically this is the one
  mobile-friendly part: a phone could drive the same server-side print, since rendering happens server-side
  (`renderTemplateApi.renderTemplate`) and only the editor is desktop-bound.

What a phone port must redesign:

1. Authored sớ editing: replace the absolutely-positioned jQuery boxes + rulers with a flow/reflow document model and a touch text editor, or
   declare editing desktop-only and make mobile preview + print + customer CRUD.
2. The three-column template picker → one column with a modal/step picker ("chọn lòng sớ" → "đã chọn" as a bottom sheet).
3. Toolbar: 4 tabs + 6 child tabs + a "Quay lại" and a logo do not fit at 360 dp — needs a bottom nav + overflow menu.
4. All fixed `left/top/bottom` popovers → sheet/dialog; `SelectPrinter` → native print or server queue picker.
5. Tables → card lists (dx-grid drag/resize/reorder must go); keep server paging.
6. Unsaved-changes handling must become explicit (save button + autosave draft) because mobile users are killed by the OS at random.
7. Vietnamese-only strings stay acceptable, but the "Thầy" honorific and 14 px body text need a responsive type scale.

---

## 7. UNKNOWNS

Not derivable from static analysis:

- Real visual design: only class names, `#cc9933`/`#cc3333`/`#ca9d43`/`#faf6df` and two background images are recoverable; spacing, shadows and
  actual rendered typography depend on MUI v1-beta defaults plus `custom.css`.
- Interaction timings: template render latency, socket progress cadence, how long `measureTemplateNum` takes for N households — none of the
  timing constants are in the code (only debounce values 500/700/1000 ms and the 1000 ms socket-ish values).
- Printer behaviour: `printingApi.printMultipleTemplates` is a server call; whether it blocks on the OS spooler, supports cancellation, or
  reports per-page failures is server-side (`src/server/router/router.js` only lists the routes).
- The number of templates (the brief's "763") and the content of the `longsogoc` seed data are not present in the renderer bundle — must be
  read from the server DB/migration.
- The editor's runtime behaviour inside `<script id="vlsscript">` blocks: each template ships its own JS which is `window.eval`ed
  (`PreviewTemplate.js:27-35`) and calls back through the global `window.reRenderTemplate`; the actual commands, undo semantics (none) and
  failure modes live in server-rendered template code, not in `editor.min.js`.
- `contentLayoutRuntime` / `cellsConfigRuntime` effect on output: passed through to the render API
  (`PrintPage/index.js:130-168`, `TabPreview.js:141-183`) but computed nowhere in the renderer.
- Whether `react-router-redux` hash history plus `history.goBack()` ever desynchronises after the `/thong-tin-so/new` → `/thong-tin-so/<id>`
  replace (the back button's target after a redirect chain is not statically knowable).
- Accessibility state: no `aria-*` outside dialog ids and two `aria-label`s; keyboard reachability of the jQuery editor is not testable without
  running it.
