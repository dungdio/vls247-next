# Việt Lạc Sớ 24.7 — backend reverse-engineering report

Scope: `C:\Users\THHTP\vls247\src\server\` (recovered ES-module source), plus `src\web-server.js` and
`src\mongo_services.js`. Cross-checked against the shipped bundle `main.prod.js` where source is missing.
Citations are source-relative to `src\server\` unless a full path is given.

Runtime: Express 4 + Mongoose 5 + `ws` (not socket.io, despite the folder name) + puppeteer + a .NET
`printer.dll` via `edge-js`. **106 routes** in `router\router.js:36-141`, 28 controllers, 28 services, 60 model
files — **41 of which are discriminators into one `BaseDict` collection**.

---

## 1. ENDPOINT TABLE

No route has middleware, auth or a validator (`router\router.js:36-141`, `web-server.js:57`). Every controller
handler is the same generated boilerplate (`controllers\swagger\KhachHang.js:15-33`):

```js
try { const result = await Service.fn(...);
      if (!result) { res.json({success:false, message: CONSTANT.X_NOT_FOUND_ERROR}); return true; }
      res.json({success:true, message: CONSTANT.SUCCESS, result}); }
catch (error) { Logger.error(error); res.json({success:false, message: error.message}); }
```

**HTTP status is always 200** — no `res.status`, `res.sendStatus` or `next(err)` exists in
`controllers\swagger\` (grep: zero hits).

### 1a. Domain routes — 63 of the 106

| Route | Controller | Service chain | Documents touched | Purpose |
|---|---|---|---|---|
| `POST /suggestion-data` | SuggestionData.getSuggestionData | → `vlsresources.dataSuggestion` → `Translator.dict4Client` | BaseDict (read) | autocomplete payload for editors |
| `GET /suggestion-data-type` | getSuggestionType | `vlsresources.dataSuggestionTypes` | — | dictionary category list |
| `GET /supported-font-style` | getSupportedFontStyle | `Object.keys(ALL_FONTS_SUPPORTED)` | — | font enum for UI |
| `GET /supported-font-size` | getSupportedFontSize | `FONTSIZES_SUPPORTED` | — | size enum for UI |
| `GET /khach-hang/:cId` | KhachHang.getKhachHangById | `getKhachHangById` → `readCustomerById`+populate, `headOfHouse`, 3 translators | KhachHang, TinChu, BaseDict, **write** at `KhachHangService.js:244` | one household, denormalised for the editor |
| `GET /khach-hang` | getListKhachHang | `getListKhachHang` → `KhachHang.loadCustomersByPage` | KhachHang | paged list `{results,count}` |
| `POST /khach-hang` | addOrUpdateCustomer | `taskAddOrUpdateCustomer` → `addCustomer`\|`shortcutUpdateCustomer`, `clearNhomKH`, `addCustomerIntoGroups`, `getKhachHangById` | KhachHang (+deletes a stale draft, `:304-319`) | create/edit household |
| `DELETE /khach-hang` | deleteCustomer | `deleteCustomer` → `removeCustomer` or soft `updateCustomer(id,false)` | KhachHang | soft/hard delete (`force`) |
| `DELETE /cac-khach-hang` | deleteManyCustomer | `deleteManyCustomer` → `removeManyCustomers` | KhachHang | bulk delete |
| `POST /update-nhieu-khach-hang` | updateCustomers | `Promise.all(body.data.map(taskAddOrUpdateCustomer))` | KhachHang | bulk create/edit |
| `POST /them-khach-hang-vao-nhom` | addCustomerIntoGroup | → `KhachHang.addToGroups` | KhachHang, NhomKhachHang | attach households to group |
| `POST /xoa-khach-hang-khoi-nhom` | deleteCustomerFromGroup | → `removeFromGroups` | same | detach |
| `GET /tin-chu` | TinChu.getListTinChuByFamilyId | `getGiaQuyenByFamilyId` + `getDataById` ×N | TinChu + 11 translator lookups | household members ("gia quyến") |
| `POST /tin-chu` | saveTinChu | `saveTinChu` → `handleTinChu` (sequential `for await`) | TinChu, KhachHang | upsert members; enforces single `hoh` (`TinChuService.js:121-129`) |
| `DELETE /tin-chu` | deleteTinChu | `deleteTinChu(ids[])` | TinChu, KhachHang | soft/hard delete members |
| `POST /suggest-dia-chi` | getSuggestDiaChi | `getSuggestDiaChi` → `SuggestDiaChi.suggest` → `Translator.translateAddress` | DiaChiCung, BaseDict | address autocomplete (Hán–Nôm) |
| `GET /dia-chi` | getListDiaChiByFamilyId | `getListDiaChiByFamilyId` → `getDiaChiById` each | DiaChiCung, KhachHang | ceremony addresses of a household |
| `POST /dia-chi` | saveDiaChi | `saveDiaChi` → `handleDiaChi`/`upsertDiaChi` + `SuggestDiaChi.addNewAddress` | DiaChiCung, KhachHang | upsert addresses line-by-line |
| `DELETE /dia-chi` | deleteDiaChi | `deleteDiaChi` | DiaChiCung, KhachHang | soft/hard delete |
| `POST /preprocess-address` | translateAddress | `DiaChiService.translateAddress` → `Translator.translateAddress` | BaseDict (read) | VN address → Hán–Nôm, nothing persisted |
| `GET/POST/DELETE /cung` | Cung.* | `CungService` → `upsertCung`, `readCungHasPopulation` | ThongTinCung, KhachHang, BaseDict | ceremony info (lunar date, nơi cúng, tuần, giờ) |
| `GET/POST/DELETE /chinh-tien` | ChinhTien.* | → `upsertChinhTien` | ChinhTien, KhachHang | living members offered |
| `GET/POST/DELETE /gia-tien` | GiaTien.* | → `upsertGiaTien` | GiaTien, KhachHang | deceased ancestors ("gia tiên") |
| `GET/POST/DELETE /nhom-khach-hang` | NhomKhachHang.* | `NhomKhachHangService` (paginate) | NhomKhachHang | groups; **name immutable on update** (`:41-43`) |
| `GET /long-so`, `POST /long-so`, `DELETE /long-so`, `GET /long-so/:lsId`, `POST /update-nhieu-long-so` | LongSo.* | `loadLongsoByPage`, `addLongso`, `shortcutUpdate`, `readLongsoHasPopulation` | LongSo (1.5 MB/doc) | the "sổ" templates |
| `GET /bo-so`, `POST /bo-so`, `DELETE /bo-so`, `POST /them-long-so-vao-cac-bo`, `POST /xoa-long-so-khoi-cac-bo`, `GET /cac-bo-so` | BoSo.* | `upsertBoso`, `LongSo.addToCacBoSo`/`removeFromCacBoSo` | BoSo ↔ LongSo (two-way refs) | template bundles |
| `POST /render-preview-mau-so` | RenderTemplate.renderMauSo | `renderMauSo` → `renderWorship` → `renderLongso` → `VlsTplEngine.genLsHTML` | LongSo, LiemLuatSo, KhachHang, TinChu, BaseDict, SettingsSo | render a sample sheet from the oldest household |
| `GET /render-template` | getTemplate | `getTemplate` | — | raw template key/preset |
| `POST /render-template` | renderTemplate | `renderWorship` (cached) → `renderLongso` | as above | render one sổ for one household |
| `POST /measure-template-num` | measureTemplateNum | `Engine.instance.freeMemory()` then `estimateNoWorshipsRendered` | LongSo, TinChu count | how many sheets will print |
| `POST /render-cung-le-dau-nam` | renderCungLeDauNam | `body.map(handleDanhSachCungLe)` (`RenderTemplateService.js:135-143`) | KhachHang, TinChu, GiaTien | preview of New-Year offering list |
| `POST /render-dang-sao-giai-han` | renderDangSaoGiaiHan | `body.map(handleDanhSachDangSao)` | KhachHang, TinChu | preview of "dâng sao giải hạn" |
| `POST /print-cac-long-so` | Printing.printMultipleTemplates | `printMultipleTemplates` → `Printing.printWorshipPaper` → renderls + `HTMLtoPDF` + `PrintersMonitor` | LongSo, SettingsSo, KhachHang…; writes PDFs to tmp | print N sheets grouped by `printingPriority` |
| `POST /print-cung-le-dau-nam` | printCungLeDauNam | `printCungLeDauNam` → `printDanhSachCungLeDauNam` → `renderds` → `GenCungLeDauNam` | KhachHang, TinChu, GiaTien | one A4 PDF list |
| `POST /print-dang-sao-giai-han` | printDangSaoGiaiHan | → `printDanhSachDangSaoGiaiHan` → `GenDangSaoGiaiHan` | same | one A4 PDF list |
| `GET /printing-status` | printingStatus | `PrinterMonitor.getPrintingProgress` + `getPrinter` | in-memory | poll print queue progress |
| `GET /settings-so` | SettingsSo.getSettingsSo | `SettingsSoService.getSettingsSo` → `loadSettings` + `Translator` | SettingsSo, BaseDict | global print/format projection |
| `POST /settings-so` | saveSettingsSo | `saveSettingsSo` → `SettingsSo.update`, `clearCachedExceptKeys('settings')` | SettingsSo | save; paper choice overrides w/h (`:184-193`) |
| `GET /sao` | getListSao | `getListSao` | BaseDict(Sao) | star list with `isXau` |
| `POST /sao` | saveSaoXau | → `updateSao`, `noticeSubDictChanged({sao:true})` | BaseDict(Sao) | toggle "xấu/không xấu" |
| `GET /online-printers`, `GET /all-printers` | SettingsSo.* | `printing.getOnlinePrinters`/`availablePrinters` → `Printers.getPrinters()` (edge-js) | — | printer enumeration |
| `GET /liem-luat-so`, `POST /liem-luat-so`, `DELETE /liem-luat-so`, `GET /chon-liem-luat-so`, `POST /chon-nhieu-liem-luat-so` | LiemLuatSo.* | `loadPage`, `saveMutipleLiemLuatSo`, `loadLLSByLongsoId(s)`, `upsert` | LiemLuatSo (+LongSo) | per-template rendering rules |
| `POST /search` | ElasticSearch.search | `ElasticSearchService.search` → ES `searchDocument` **or** 15-branch Mongo-regex fallback | BaseDict, LongSo, BoSo | dictionary/template search |
| `POST /search-customers` | searchCustomers | → ES `msearch` **or** TinChu→KhachHang lookup | KhachHang, TinChu, ChinhTien, GiaTien | household search |

### 1b. Pure dictionary CRUD — 43 routes, one discriminator each

Identical pattern for all: `GET /x` list (paginate) · `POST /x` upsert · `DELETE /x` soft (`active:false`) or
hard. Services are 20–90-line wrappers over `utils\vlsresources.js:296-931`; all models are `BaseVlsDictionary`
discriminators in collection **`BaseDict`** (`models\BaseVlsDictionary.js:26`).

| Routes | Service | Discriminator | Purpose |
|---|---|---|---|
| `/tu-dien` ×3 | TuDienService | NomDict | Hán–Nôm character lookup |
| `/ngach-so` ×3 | NgachSoService | NgachSo | "ngạch sớ" boilerplate lines |
| `/noi-cung` ×3 | NoiCungService | NoiCung | place of worship |
| `/phap-danh-thay-cung` ×3 | PhapDanhThayCungService | PhapDanhThayCung | masters' dharma names |
| `/don-vi-hanh-chinh` ×3 | DonViHanhChinhService | DonViHanhChinh | administrative unit labels |
| `/dia-diem` ×3 | DiaDiemService | DiaChi | place-name dictionary (≠ `DiaChiCung`) |
| `/ho-ten` ×3 + `POST /save-nhieu-ho-ten` | HoTenService | HoTen | surnames / given names |
| `/xung-ho` ×3 | XungHoService | XungHo | kinship terms |
| `/ten-ma` ×3 | TenMaService | TenMa | "tiền mã" offering items |
| `/nguoi-dung-cung` ×3 | NguoiDungCungService | NguoiDungCung | ritual participants |
| `/tuan-cung` ×3 | TuanCungService | TuanCung | "tuần cúng" weeks |
| `/don-vi-ma` ×3 | DonViMaService | DonViMa | offering units |
| `/ten-kinh` ×3 | TenKinhService | KinhTriTung | sutra names |

---

## 2. DOMAIN MODEL

60 files in `models\`. Collection = Mongoose default plural unless noted. Options copied into most schemas:
`collation {locale:'vi@collation=traditional', strength:1, caseLevel:true, normalization:true,
numericOrdering:true}`, `useNestedStrict:true`, `timestamps {updatedAt:'latestModified'}` → every doc has
`createdAt` + `latestModified` and collation-aware Vietnamese string comparison.

### 2a. Customer / family data

**`KhachHang`** → `khachhangs` (`models\KhachHang.js`, 1006 lines) — head of the ref graph, holds little data:
`cellphone` (String, `libphonenumber-js` validator, `es_indexed`), `address` (String, `es_indexed`, derived copy
of the first address record), `hoCung` (String, clan name), `soTienLe` (`{total:Number ≥0, unit:'VND'}`
default `{total:0,unit:'VND'}`), `notes` (String, `es_indexed`), `ngayDangKiCung` (**free-form String**, e.g.
`'11:30 10/3/2018AL'`), `tienMaChung` [`TienMa` subdoc], `kinhChung` [`BoKinh` subdoc], `loiCau` String,
`groups` [ref NhomKhachHang], `giaQuyen` [ref TinChu], `cacDiaChiCung` [ref DiaChiCung],
`cacThongtinCung` [ref `ThongtinCung` — **casing mismatch with the model name**], `cacChinhTien` [ref ChinhTien],
`cacGiaTien` [ref GiaTien], `active` (default true). Plugins: `paginate` (:183),
`useES({indexName:'vlsKhachHang', typeName:'khachhang', noDiacriticFields:['address']})` (:185-189).
Only index: `{active:-1, latestModified:-1}` (:191-194) — **none on name or phone** (names live in `tinchus`).

**`TinChu`** → `tinchus` (21,160 docs in the shipped DB): `printable` Bool, `hoh` Bool (head flag),
`properName {surname,midname,lastname}`, `nameRaw` (`es_indexed` search key), `xungHo` ref, `gender` ref,
`dob {d,m,y}`, `phapDanh`, `vaiTro` enum `['con','cha','mẹ',null]`, `tuoiChuoc`, `ngachSoRieng` ref,
`hoGiaDinh` ref, `active`. ~20 methods carry the domain maths: `fullname:193`, `translateProperName:235`,
`translatePhapDanh:315`, `translateSao:373`, `translateVanHan:417`, `translateCungMenh:461`,
`canChiYearOfBirth:492`, `translateDoB:555`, `age:655`, `sao:700`, `vanHan:727`, `cungMenh:754`,
`familyRole:797`, `loadTinChuByPage:1374`. Indexes `{hoh,printable,latestModified,active}` + `{nameRaw:1}`.

**`DiaChiCung`** → `diachicungs`: `diachi: [DCItem]` = embedded `{dvhc:String, diaChi:String,
flipFlags:Boolean}` array (`es_indexed`), `hoGiaDinh` ref, `yNghe` **String (not a ref)**, `active`; methods
`buildDC:117`, `getFlip:121`, `translateAddress(lang='nom', isTranslateNumber):130-185`, `translateYNghe:187`.
An address is a *hand-ordered line list* with free-text unit labels — not a normalised tree.

**`ThongTinCung`** (model `ThongtinCung`) → `thongtincungs` (1,135 docs): `noiCung` ref, `tuanCung` ref,
`gioCung` enum `[...LUNAR_HOURS, null]`, `ngayCungAL {d,m,y}` (**strings**), `cacNgachSo` [ref] (`[chinh,phu]`),
`hoGiaDinh` ref, `active`.

**`ChinhTien`** → `chinhtiens` (living, offered): `nguoiDungCung`, `xungHo`, `properName`, `yearOfBirth`,
`gender`, `yearOfDeath`, `monthOfDeath` (enum: `null`, 1–12, `THANG_BAN/KIM/CAT/MUOI/DUONG`), `dayOfDeath`
(enum: `null`, 1–31, `NGAY_*`), `hourOfDeath` enum LUNAR_HOURS, `tuanCung`, `cacTienMa`[TienMa],
`cacKinhTriTung`[BoKinh], `anTang[]`, `anTangText`, `hoGiaDinh`, `active`. ES noDiacritic
`['anTangText','properName']`.

**`GiaTien`** → `giatiens` (1,891 docs): near-identical shape for the deceased (`printable`, `xungHo`,
`properName`, `dateOfDeath`, `cacTienMa`, `cacKinhTriTung`, `anTang`, `anTangText`, `hoGiaDinh`, `active`).
**Field set duplicated with ChinhTien, no shared base schema.**

**`NhomKhachHang`** → `nhomkhachhangs`: `name` (unique by convention, doubles as discriminator), `description`,
`active`, `customers` [ref KhachHang] — a *second* copy of membership that also lives in `KhachHang.groups`,
maintained by two independent code paths.

**Subdocument-only models** (no collection): `TienMa {tenMa ref, donviMa ref, amount}`, `BoKinh {kinhTriTung
ref, amount}` (`models\BoKinh.js`, `_id:false`, factories `createBoKinh`/`makeCacBoKinh`), `Date{day,month,year}`,
`DCItem`, `TenRieng{surname,midname,lastname}`.

### 2b. "Sổ" (register/book) entities

**`LongSo`** → `longsos` — 744 docs, **avg 1.54 MB**. `lang` enum `['qn','nom','songngu']` (default `'qn'`);
`name` required + `es_indexed`; `shortUID` (*`unique` deliberately commented out*, `models\LongSo.js:51-56`);
`description`; `template` (`Mixed`, required, `isPlainObject`; keyed by paper size → `{cells:[{qn:{word,lang,
style}, nom:{…}, style, anchor}]}`); `kind` enum `WORSHIP_KIND = ['tradition','modern']`; `placeholders` (array,
every entry must be in `LONG_SO_PLACEHOLDERS`, compared trimmed/case-insensitively, `:96-118`); `active`;
`verified`; `cacBoSo` [ref BoSo]. Indexes `{active,latestModified}`, `{active,name,lang}`, `{shortUID}`,
`{active,name,latestModified}`. Methods `create:203`, `addNew:236`, `update:259`, `shortcutUpdate:300`,
`updateSpecificTemplate:338` (`$set {'template.'+paper}`, `runValidators:false`), `read/readAll/remove`,
`addToCacBoSo:415`/`removeFromCacBoSo:460` (two-phase, non-transactional), `loadLongsoByPage:494`.

**`BoSo`** → `bosos` (26 docs): `name`, `description`, `active`, `cacLongSo` [ref LongSo], `es_extend.cacLongSo`.

**`LiemLuatSo`** → `liemluatsos` (762 docs): `lang`, `name`, `shortUID`, `longso` ref, `config` (Mixed, required —
**keys are user-facing Vietnamese labels**, e.g. `{"Lòng sớ":{"Chủ hộ":true},"Địa chỉ":{…}}`),
`makeDefaultConfig`, `readByShortUID:231` (`findOne({shortUID}).sort({latestModified:-1})`), `readByLongsoID:242`,
`loadLiemluatSoByPage:266`. Indexes `{shortUID,latestModified}`, `{longso}`, `{name,lang}`.
*Typo bug:* `shortUID: { type: String, require: true }` — `require` for `required` (`models\LiemLuatSo.js:76`),
so presence/uniqueness is unenforced.

**`SettingsSo`** → `settingssos` (exactly 1 doc, by convention): 7 font-size sub-blocks (`:46-106`), ~25 booleans
(`isPrintAllInOne:121` … `isGiuNguyenTuChuaDich:317`), `loaiThayCung` ref, `tenThayCung`, `ngayCungMacDinh
{d,m,y}`, `gioCungMacDinh`, `noiCungMacDinh` ref, `cauHinhIn {paper,width,height,top,bottom,left,right,cpc,
cpcsn,cpcqn,globalPadding,flexDirection,columnDisplay,printingPriority,capitalize}` (`:388`), `fontChuMacDinh`,
`dpi`, `defaultPrinter`. `getPaperTypeConfig(name)` (`:40-100`) hardcodes A4/A2/A3/A3S/LONG/SUPPER_LONG mm boxes;
`loadSettings():634` is the read path used by rendering and printing.

### 2c. Dictionaries

41 discriminators on `BaseVlsDictionary` → one collection `BaseDict` (41,955 docs): `qn` (required, alias
`quocNgu`), `nom` (required), `origin` enum `['seal','customize',null]`, `active`. Indexes
`{active,origin,latestModified}`, `{active,latestModified}`, `{latestModified}`.
Discriminators: `BacDau`, `CungMenh`, `DiaChi`, `DonViHanhChinh`, `DonViMa`, `GioiTinh`, `HanhBinh`,
`HanhKhien`, `HoTen`, `KimDongNgocNu`, `KinhTriTung`, `NamTao`, `NamThuongThanh`, `NgachSo`, `NguoiDungCung`,
`NoiCung`, `NomDict`, `NuThienTao`, `PhapDanhThayCung`, `PhatTru`, `Sao`, `SuGiaCongTao`, `TaoPhanQuan`,
13× `TaoQuan*`, `TenMa`, `TuanCung`, `VanHan`, `XungHo`, `YNghe`. Each subclass adds only a type discriminator
(`chi`, `canchi`, `thang`, `saoType`, `nsType`, `htType`, `xhType`, `hannom`/`quanTrongCoi`…). `NomDict` is the
exception with real fields: `meaning`, `codepoint`, `eng`.

### 2d. Denormalisation map

| data | canonical | duplicated / derived copies |
|---|---|---|
| household members | `tinchus.hoGiaDinh` | `khachhangs.giaQuyen[]` |
| deceased members | `giatiens.hoGiaDinh` | `khachhangs.cacGiaTien[]` |
| offered living members | `chinhtiens.hoGiaDinh` | `khachhangs.cacChinhTien[]` |
| ceremony info | `thongtincungs.hoGiaDinh` | `khachhangs.cacThongtinCung[]` |
| address | `diachicungs.hoGiaDinh` | `khachhangs.cacDiaChiCung[]` **plus** `khachhangs.address` (flattened) |
| group membership | `nhomkhachhangs.customers[]` | `khachhangs.groups[]` |
| template ↔ bundle | `longsos.cacBoSo[]` | `bosos.cacLongSo[]` |
| head-of-household flag | `tinchus.hoh` | maintained by loop, not by a constraint |
| sao/hạn/bát quái | computed from `dob` via Translator | one legacy path writes `_doc.sao` (`vlsresources.js:1069-1145`) |

Five copy-pasted maintenance functions recompute the parent's ref arrays — each a callback-style
read-modify-write with no transaction: `manipulateHoGiaDinh` (`models\TinChu.js:814-838`),
`manipulateChinhTien` (`ChinhTien.js:795-819`), `manipulateGiaTien` (`GiaTien.js:552-576`),
`manipulateDiaChiCung` (`DiaChiCung.js:212-234`), `manipulateThongtinCung` (`ThongTinCung.js:361-385`).

---

## 3. CORE WORKFLOWS

### (a) Create / edit a customer

1. `POST /khach-hang` with `{id?, cellphone, address, notes, hoCung, soTienLe, ngayDangKiCung, tienMaChung,
   kinhChung, loiCau, active, groups[]}` → `KhachHangService.taskAddOrUpdateCustomer` (`:267-296`).
2. If `id` → `shortcutUpdateCustomer` with 9 whitelisted fields; else `addCustomer`. **Before creating** it reads
   `getLatestCustomer()` and, if that doc has empty `giaQuyen/cacDiaChiCung/cacThongtinCung/cacChinhTien/
   cacGiaTien`, **deletes it** as a "clean empty draft" heuristic (`:304-319`).
3. `vlsresources.addCustomer` (`:950-964`) builds the doc with `tienMaChung: makeCacTienMa(...)`,
   `kinhChung: makeCacBoKinh(...)` and `save()`.
4. Group rewrite: `await clearNhomKH(id).exec()` (sets `groups: undefined`) then `addCustomerIntoGroups(...)`
   (`:292-293`) — two writes, no transaction; a crash in between loses all group links.
5. `KhachHang.update` (`models\KhachHang.js:473-554`) re-reads populated `giaQuyen`, sorts
   `{hoh:-1, printable:-1, latestModified:-1}` and rewrites **every member** with `hoh:true` on the first and
   `false` on the rest (`:500-546`) — N+1 writes to maintain one boolean.
6. Response = `getKhachHangById`: populates `tienMaChung.tenMa/donviMa`, `kinhChung.kinhTriTung`, the first
   active address (`cacDiaChiCung` sort `createdAt:1` limit 1) and groups by `latestModified`
   (`KhachHangService.js:165-207`), then translates surname, tiền mã (2 dict lookups per member),
   kinh tụng and `loiCau` through `Translator` (`models\KhachHang.js:267-304`, `:338`, `:391`).
   `ngayDangKiCung` is reformatted `yyyy-mm-dd` → `dd/mm/yyyy` by **string splitting** (`:220-231`).
7. **Address preprocessing is not part of create.** `POST /preprocess-address` →
   `DiaChiService.translateAddress` (`services\swagger\DiaChiService.js:134-153`) builds `[dvhc, diaChi]` pairs,
   calls `Translator.instance.translateAddress(pairs, lang)` (`translator\general.js:1057`, grammar in
   `translator\address_grammar.js`), then `common.convertDiaChi` restores `rowIndex` for the UI. Nothing persists.
   Hán–Nôm **names** translate on the model: `KhachHang.translateHoCung:226-236` →
   `Translator.translateWord(hoCung.toLowerCase(),'hoten.họ',…,'nom')`; `TinChu.translateProperName:235`.
   `DiaChiCung.translateAddress` also converts all-digit tokens via `translateDecimal`
   (`models\DiaChiCung.js:167-179`).
8. What persists: `khachhangs` scalars, rewritten group refs, and — silently — **`address` re-derived from
   `cacDiaChiCung[0].diachi` inside `GET /khach-hang/:cId`** when empty (`KhachHangService.js:236-247`).

### (b) Compose a "sổ" from templates

`POST /render-template` `{longSoId|lsOrderNo, familyId, cellsConfigRuntime, contentLayoutRuntime, fresh}`.

1. `RenderTemplateService.renderTemplate` → `renderWorship` (`:52-58`).
2. Cache lookup with key `${familyId}.${longSoId}.${lsOrderNo}.${hash(contentLayoutRuntime)}`, TTL
   `RENDER_TEMPLATE_CACHED_TTL || 300` (`:23-49`); a hit returns the stored `{lshtml, lsid, lsname, lslang}`.
   The cache is a process-local `node-cache` (`caching\simplecached.js:10`).
3. On miss → `renderLongso(longsoId, familyId, cellsConfigRuntime, groupPrintingConfig, isPreview)`
   (`utils\renderls.js:3320-3458`):
   - `readLongsoById(longsoId).select({template,placeholders,lang,name,kind,shortUID}).lean()` in parallel with
     `loadConfigDefault()` (reads `SettingsSo` → `{printingConfig, contentLayout}`).
   - `readByShortUID(shortUID)` → LiemLuatSo `config`; throws
     `Không tìm thấy dữ liệu liêm luật của sớ ${name}-${lang} (${longsoId})` when missing.
   - `buildDataOfPlaceholders(name, lang, hoGiaDinhId, placeholders, {contentLayout,printingConfig}, llsConfig,
     groupPrintingConfig)` (`renderls.js:2759-3262`) — a 500-line async dispatch table over ~90 `buildXxx`
     functions, fed by `fetchGiaQuyen:189`, `fetchCacDiaChiCung:261`, `fetchCacThongtinCung:299`,
     `fetchCacChinhTien:333`, `fetchCacGiaTien:389` (`buildDanhSachTinChu:903`, `buildNgachSo:1443`,
     `buildHanhBinhNamNay:1679`, `buildTaoQuan:2028`, `buildTienMa:2320`, `buildKinhTung:2339`, plus
     `*Modern` variants 2511-2704). Lunar conversion is pure arithmetic (`utils\amlich-aa98.js`) plus
     `Translator.translateNgay:1138`/`translateThang:1170`/`translateCanChi:1071`/`translateGioAL:1101`.
   - `formatCellsCRT` (`:3295-3305`) normalises per-language style overrides; `printingConfig` mm values become
     pixels via `common.mm2pixels(v,dpi)`.
   - `kind` selects the member tag (`tradition` → `<danh sách tín chủ>`; `modern` → split the member string on
     `,`). An empty member list throws `Không thể sinh lòng sớ … (thiếu placeholder …)`.
   - Per sheet: `VlsTplEngine.genLsHTML({template,longsoId,name,lang,kind,placeholders}, dataOfPlaceholders,
     cellsCfgRT, printingConfigRT, isPreview)`.
4. Engine (`vlstpl_engine\engine.js:234-318`): `new VlsTemplate(flexDirection, fontSz, paper, kind, lang)` →
   `fromJson(template, fontSizeScale)` → `fillup(dataOfPlaceholders)` →
   `validateAndTuningStaticCells(cellsConfigRuntime)`; applies width/height/padding/`cellsPerColumn` (`cpcsn` for
   `songngu`, `cpcqn` for `qn`, else `cpc`); `editMyCells(...).exportToHTMLv2(engine, meta)` returns one HTML
   string of absolutely-positioned cells. Font metrics come from `opentype.loadSync(<fontsDir>/<lang>/<f>.ttf)`
   (`:83-97`); `HeightExcessiveError` triggers one retry with `fontSizeScale = 2 - expected/actual` (`:293-303`).
5. `renderWorship` returns `{lshtml: lshtml.html, lsid, lsname, lslang}` and caches it **under one key for the
   whole multi-sheet array** (`RenderTemplateService.js:40-46`).
6. `/render-preview-mau-so` reuses this with `isPreview:true` and the oldest household (cached under
   `sampleCustomerId`, TTL 0) (`:199-215`); its `flexDirection` input is ignored.
7. `/measure-template-num` → `Engine.instance.freeMemory()` then `estimateNoWorshipsRendered(familyIds,
   shortUIDs)` (`renderls.js:3264-3290`), which counts printable members per household and returns only
   `{total}`; per-template `details` are discarded (`RenderTemplateService.js:217-222`).

### (c) Printing

`POST /print-cac-long-so` `{dataRender[], cellsConfigRuntime, contentLayoutRuntime, printerName, nCopy}`.

1. `PrintingService.printMultipleTemplates` (`:33-54`): `resetCounters(printerName)`, sets the module-global
   `currentPrinterName` (`:14`), loads `SettingsSo.cauHinhIn` (`:16-24`, throws
   `SettingsSo chưa thiết lập cấu hình in mặc định!` if empty).
2. Grouping by `cauHinhIn.printingPriority`: `'worship'` → `groupBy(dataRender,'longSoId')`, `'customer'` →
   `groupBy(...,'familyId')`, else throws `Không hỗ trợ cấu hình in "…"`; groups are flattened and printed
   **sequentially** in a `for` loop with `await` (`:47-50`), finally `Engine.instance.freeMemory()` (`:52`).
3. `Printing.printWorshipPaper` (`utils\printing.js:72-148`): merges `cauHinhIn` with
   `contentLayoutRuntime.cauHinhIn`; rejects `dpi === 0` (`Chưa nhận được thông tin DPI…`); renders via
   `renderWorshipPaper` (= renderls) → `{worships, lsname, lslang}`; per sheet calls
   `HTMLtoPDF.convert(html, name, tenSo, width, height, [1])`.
4. `utils\html2pdf.js:203-230`: puppeteer `connect({browserWSEndpoint})` → `setContent` → `page.pdf` at
   `width×height` mm → `${tmpdir}/VLS/pdfout/<person>.<so>.<DD-MM-YYYY-HH-mm>.<w>x<h>.pdf` (`:170-177`).
   Conversion errors become `null` (`printing.js:113-116`), i.e. the sheet is silently skipped.
5. `if (!isPrinterRealyOnline(printerName))` throws `Máy in … không ONLINE` (`printing.js:120-124`).
6. Each surviving PDF is queued: `PrintersMonitor.instance.addPDF2Printer(name, path,
   mm2pixels(w,dpi), mm2pixels(h,dpi), paper || PAPER_A3S, nCopies)` (paper constants at
   `models\SettingsSo.js:20-25`; default A3S = 470×300 mm).
7. `utils\printer.js` is the OS boundary: `edge-js` / `electron-edge-js` (`:22-27`) loads `printer.dll`
   (`PRINTER_DLL_DIR` or `../lib`) exposing .NET types `Vls.Printer.Printing` / `Vls.Printer.GetPrinterStatus`
   (`:247-252`). `_initialize:309-386` subscribes a `pubsub-js` channel per printer; each task runs
   `printPDFFileSync(...)` — a **synchronous DLL call inside the publish callback** (`:278-287`). Bookkeeping is
   in-memory arrays (`totalTasks`, `pendingTasks`, `failureTasks`, `:455-613`).
8. The client polls `GET /printing-status` → `{total, success, failure, progress, finished}` where
   `success = total - failure - pending` (`PrintingService.js:70-98`). Over HTTP there is no push channel; the
   `ws` server has a separate `printing-status` event (`socket-io\index.js:50-70`).
9. `/print-cung-le-dau-nam` and `/print-dang-sao-giai-han` take a **bare array of family ids**, render an HTML
   table by string concatenation (`GenCungLeDauNam.js`, `GenDangSaoGiaiHan.js`), force **A4**
   (`printing.js:158`) and print one PDF named after `listFamiliesId[0]` (`:195-205`).

### (d) Approve / select "liêm luật sớ"

1. `GET /liem-luat-so?pageSize&pageNum` → `loadPage` (`LiemLuatSoService.js:35`) →
   `loadLiemluatSoByPage` (`models\LiemLuatSo.js:266-296`), populating `longso` and patching
   `item.longso.id = item.longso._id`.
2. `GET /chon-liem-luat-so?longsoId` → `selectLiemLuatSo` → `loadLLSByLongsoId` (`:41-48`); throws
   `Liêm luật tương ứng với lòng sớ … không tồn tại`, and patches `id = _id`.
3. `POST /liem-luat-so` (`saveMutipleLiemLuatSo`, `:68-95`) is the save/approve path: one shared `config`
   applied to N templates (`templateData[]`), each through `upsert(id, config, longsoId, shortUID)` (`:12-26` —
   update by id, else `create`, which falls back to `makeDefaultConfig()`). All in `Promise.all` with **no
   transaction**; failures are collected and one aggregate error is thrown *after* the successful ones commit.
4. There is **no approval state machine** (no draft/approved status, approver or history). The only statuses are
   `LongSo.verified` (boolean, set through the generic `POST /long-so`) and the mere existence of a
   `LiemLuatSo` row for the template's `shortUID` — rendering *requires* it, so "has config" == "usable".
5. `POST /chon-nhieu-liem-luat-so` → `loadLLSByLongsoIds` (`:50-59`), which **returns the error object instead of
   throwing**, so the controller answers `success:true` with the error as `result`.

### (e) Search and the ES skip flags

Two independent switches:

- **`VLS_SKIP_ES=true|1`** — the Mongoose-ES plugin returns early at schema load, so nothing is ever indexed
  (`plugins\es\vlses.js:75-78`).
- **`SEARCH_WITH_ES === 'true'`** — selects the query path in `ElasticSearchService`
  (`:30`, `:78`): true → ES `searchDocument`/`searchCustomers` (`es\services.js:102-180`, `:182-300`);
  false/absent → Mongo fallback.

Mongo fallback:

1. `search({indexName,conditions,…})` turns every condition into `{$regex: new RegExp('.*'+value+'.*','i')}`,
   **mutating the caller's object** (`:33`), then dispatches on a hardcoded 15-entry `if/else` over `indexName`
   (`'vlshoten'`, `'vlsdiachi'`, `'vlsdvhc'`, `'vlstenma'`, `'vlsdonvima'`, `'vlskinhtritung'`, `'vlsnomdict'`,
   `'vlsnoicung'`, `'vlstuancung'`, `'vlsxungho'`, `'vlsnguoidungcung'`, `'vlsthaycung'`, `'vlslongso'`,
   `'vlsboso'`, `'vlsngachso'`) (`:35-65`). Any other index name silently yields `{count:0,data:[]}`.
2. `searchCustomers({searchOptions})` rewrites `phone→cellphone`, `ngayCung→ngayDangKiCung` first (`:82-92`);
   `name` goes through `TinChu.loadTinChuByPage(0,20,{nameRaw})` → distinct `hoGiaDinh` ids →
   `getListKhachHangById(ids)`; the remaining filters then run as `{_id:{$in:ids}}` +
   `getListKhachHang(10, 0, true, null, conditions)` — **page size hardcoded to 10** (`:96-109`).
3. The ES path issues one `msearch`: `name` → three `query_string` blocks over
   `vlstinchu`/`vlschinhtien`/`vlsgiatien` `.properName` (size 100 each); `phone` → `regexp cellphone '.*?x.*?'`;
   `ngayCung`/`address`/`notes` → `query_string` on `vlskhachhang`; manual scoring (name+hoh = 10, else 1)
   (`es\services.js:216-277`). Dictionary/template search buckets hits per `_type` (`:102-180`).
4. Soft deletes leave ES via post-hooks on `findOneAndUpdate`/`findOneAndRemove` when `active===false`
   (`plugins\es\vlses.js:87-104`) — `esClient.delete(...)` is fire-and-forget.

---

## 4. VALIDATION + ERROR HANDLING

**Validated**: Mongoose schema validators only — `cellphone` via `libphonenumber-js isValidNumber(v,'VN')`
(message `'{VALUE} không phải là số điện thoại hợp lệ'`); `soTienLe.total` numeric ≥ 0; `LongSo.template`
`isPlainObject` (`:68-84`); `LongSo.placeholders` ⊆ `LONG_SO_PLACEHOLDERS` after trim/lowercase (`:96-118`);
`lang`/`kind` enums; `LiemLuatSo.config` required; `SettingsSo.ngayCungMacDinh`/`cauHinhIn` custom validators;
`ChinhTien.monthOfDeath`/`dayOfDeath` enums mixing numbers with Vietnamese labels.

**Not validated**: `expressValidator()` is mounted (`web-server.js:48`) but **no route/controller/service calls
`req.check*` or `validationErrors`** (grep: zero). No body-shape validation, no field whitelist (beyond the
implicit one in `shortcutUpdate`), and `bodyParser.json({limit:'50mb'})` accepts anything.
`runValidators:true` appears only in `KhachHang.update` (`:473-554`) and `LongSo.update` (`:259`); it is absent
from every `shortcutUpdate` (`KhachHang.js:573-601`, `LongSo.js:300`), from `LiemLuatSo.update`
(`:207-211`, `.lean()`, no validators) and from `LongSo.updateSpecificTemplate` (`runValidators:false`, `:338`) —
so everything saved through the bulk/shortcut paths bypasses validation.

**Error shapes are inconsistent** (198 `catch` blocks across `models/` + `services/swagger/` +
`controllers/swagger/`):

1. Success `{success:true,message,result}` / failure `{success:false,message}`, **both HTTP 200**
   (`controllers\swagger\*`, e.g. `KhachHang.js:19-33`). A client cannot distinguish not-found, validation
   error, DB outage and offline printer without string matching.
2. A falsy return is treated as "not found": 26 `return false` sites (`KhachHangService.js:333-387`,
   `LongSoService.js:85`, `BoSoService.js:58-71`, `CungService`, …) map to the generic `X_NOT_FOUND_ERROR`; the
   real cause exists only in the log.
3. Some services return an error *object* as data: `loadLLSByLongsoIds` (`LiemLuatSoService.js:50-59`), the
   translate helpers (`KhachHangService.js:37-67` → `undefined` / `{nom:'',qn:''}`), `DiaChiService.getDiaChiById`
   (`.catch(ex=>({error:ex.message}))`), and the per-field `.catch` in TinChu/ChinhTien/GiaTien `getDataById`.
   Rendering then prints an empty field instead of failing.
4. Aggregate errors thrown *after* partial success: `saveMutipleLiemLuatSo`
   (`Lưu được X/Y cấu hình, Z cấu hình có lỗi khi lưu`), `updateCustomers`, `saveTinChu`, `saveDiaChi`,
   `addManyCustomersIntoManyGroups` (`vlsresources.js:1021-1057`, per-customer catch, always resolves).
5. The express error middleware (`web-server.js:71-74`, HTTP 500 `{error}`) is unreachable from these routes
   because controllers never call `next()`.
6. `uncaughtException` / `unhandledRejection` are logged and swallowed (`web-server.js:36-41`).

**Where data can be corrupted**

- **No transactions anywhere** — zero `startSession`/`withTransaction` in `src\server`. Multi-document writes:
  `KhachHang.update` re-flagging `hoh` on N members (`models\KhachHang.js:500-546`); `handleTinChu` clearing
  siblings' `hoh` before writing (`TinChuService.js:121-129`); `clearNhomKH` + `addCustomerIntoGroups`
  (`KhachHangService.js:292-293`); `addToCacBoSo`/`removeFromCacBoSo` (`LongSo.js:415-490`); all five
  `manipulate*` recomputes.
- **Read-modify-write without optimistic locking** in those five functions and in every `shortcutUpdate` path:
  concurrent edits to one household lose one side's child list.
- **Upserts without unique keys**: `upsertBoso`, `upsertDiaChi`, `upsertCung`, `upsertTinChu`,
  `LiemLuatSoService.upsert`. `LongSo.shortUID` lost its `unique` flag on purpose (`LongSo.js:51-56`) and
  `LiemLuatSo.shortUID` is declared with the `require:` typo (`:76`), so duplicate `shortUID` rows are possible;
  `readByShortUID` then takes `sort({latestModified:-1})[0]` — **which rendering rules win becomes
  nondeterministic**.
- **No auto-increment in served code**: sheet order/no (`lsOrderNo`) comes from the client. The shipped DB keeps
  an `autoincrements` collection (`longsoid` seq 657) and small integer `longsos._id`s, i.e. an older build did
  sequence allocation — see §6.
- **The "delete empty latest customer" heuristic** (`KhachHangService.js:304-319`) races with a concurrent
  `POST /khach-hang` and can delete a household another window just created.
- `GET /khach-hang/:cId` writing `address` (`:244`) means a mere refresh can overwrite a user's cleared field.
- `settingssos` is a singleton by convention only; a second document silently changes global print behaviour
  because `read()` takes `findOne`.

---

## 5. WEAKNESSES (ranked)

1. **Reads that write.** `GET /khach-hang/:cId` updates the customer (`KhachHangService.js:236-247`); every
   render with a non-empty `cellsConfigRuntime` rewrites `longsos.template` (`engine.js:340-358` →
   `LongSo.updateSpecificTemplate:338`); `saveDiaChi` mutates the suggestion corpus (`DiaChiService.js:68`).
   These endpoints cannot be cached, replicated or made idempotent without redesign.
2. **Broken render cache.** All sheets of one render are stored under the same key, so only the last survives,
   and the function returns one object instead of an array (`RenderTemplateService.js:40-46`). Nothing
   invalidates it on data change (only `clearCachedExceptKeys('settings')`, `SettingsSoService.js:241`), so a
   corrected name can print stale for `RENDER_TEMPLATE_CACHED_TTL` (default 300 s).
3. **Silently dropped filter.** `loadCustomersByPage` assigns to `conditions` instead of `newConditions`
   (`models\KhachHang.js:895-897`), so `GET /khach-hang?groupId=` returns **all** households — wrong counts in
   the UI, and the filter looks like a no-op.
4. **No transactions, no locking** for any denormalisation write (§4) — the most likely source of field bugs
   where a member disappears or the wrong person becomes head of household.
5. **HTTP 200 for every outcome** (`controllers\swagger\*`, one shape across 28 files). No retry, alerting or
   client-side branching is possible, and a DB outage is indistinguishable from "not found".
6. **Sync I/O and CPU in the request path.** `opentype.loadSync` + `fs.existsSync` per font (`engine.js:83-97`)
   and `freeMemory()` wiping the font cache after each print/measure (`engine.js:181-188`, called from
   `PrintingService.js:52`, `RenderTemplateService.js:218`) → fonts re-parsed from disk constantly;
   `existsSync`/`statSync` per PDF conversion (`html2pdf.js:33,53,61,138`); `readFileSync` at module load
   (`es\client.js:44`). Rendering itself is synchronous over a 1.5 MB template.
7. **Synchronous .NET call inside a pubsub callback** (`printer.js:278-287`, `_initialize:309-386`) plus a
   module-global `currentPrinterName` (`PrintingService.js:14`) and `resetCounters` per request
   (`printer.js:604-613`): concurrent jobs report each other's progress and one job can zero another's counters.
   Queue state is memory-only, so a restart loses it silently.
8. **Duplicated business logic.** Five near-identical `manipulate*` recomputes (§2d); `vlsresources.js:950-1405`
   re-implements what `services/swagger/*` already do; two group-membership truths; ChinhTien/GiaTien duplicate a
   15-field schema; 26 `return false` sites encode a second, undocumented failure convention.
9. **God files.** `utils\renderls.js` 3,460 lines/146 KB with ~120 `buildXxx` and one 500-line dispatch;
   `vlstpl_engine\template.js` 116 KB; `models\TinChu.js` 52 KB; `models\ChinhTien.js` 49 KB;
   `translator\general.js` 58 KB with ~30 `lookup*` variants.
10. **Unbounded / unpaginated reads.** `KhachHang.getListKhachHangById` runs `readCustomerById` + populate per id
    (N+1, no cap) and is the name-search path; ES customer search asks `size:100` per sub-query and returns
    everything; the Mongo `searchCustomers` path hardcodes `pageSize 10, pageNum 0`
    (`ElasticSearchService.js:103-109`) so hits beyond 10 are unreachable; `readAll()`/`read()` have no limit.
11. **Index-hostile search.** The Mongo fallback builds `new RegExp('.*'+value+'.*','i')` — unanchored,
    case-insensitive, regex metacharacters unescaped (`ElasticSearchService.js:33`): a user typing `(` or `[`
    throws, and no index can be used; `vlsKhachHang` has no name/phone index at all.
12. **Mongoose API misuse.** `clearNhomKH` sets `groups: undefined` (`KhachHang.js:846-851`); `_doc` mutated
    directly (`vlsresources.js:1069-1145`); `findByIdAndUpdate` without validators (`LiemLuatSo.js:207-211`);
    deprecated `update()`/`remove()`; `item.longso.id = item.longso._id` crashes on a dangling ref
    (`LiemLuatSo.js:290`); lodash `some([a.length, b.length])` used as "any non-empty" (`KhachHangService.js`).
13. **Silent failures and leaks.** PDF errors dropped (`printing.js:113-116`); `.catch(()=>undefined)` in
    `addCSVToCustomer` (`KhachHang.js:857-893`); translator errors degrade to empty strings
    (`KhachHangService.js:37-67`); unawaited `esClient.delete` (`plugins\es\vlses.js:95-100`);
    **DB credentials written to the log** (`Logger.debug(process.env.MONGODB_USER, process.env.MONGODB_PWD)`,
    `utils\mongo.js:52`); 45 `console.*` calls bypass the logger; `mongoose.connection.on('error')` →
    `process.exit()`.
14. **Date/timezone handling is string-based.** `ngayDangKiCung` is free text (`'11:30 10/3/2018AL'`);
    `ngayCungAL {d,m,y}` are strings; `SettingsSoService.js:178-182` splits a `d-m-y` string; lunar conversion is
    arithmetic on the local clock (`utils\amlich-aa98.js`, `common.getDataNgay:566`) with no timezone concept.
15. **Locale-as-schema.** `LiemLuatSo.config` keys are Vietnamese UI labels; `Sao.saoType` is the literal `'xấu'`
    (`constants\models.js:437`); `vaiTro` enum contains `'mẹ'`. Renaming a label breaks stored data.
16. **Electron/Windows coupling inside the domain.** `printer.dll` via `edge-js` with an Electron-only require
    switch (`printer.js:22-27`), `process.versions.electron` branches (`engine.js:117,183`), `LICENSE_FOLDER`
    used as an app-data path (`socket-io\index.js:114-115`), hardcoded
    `%LOCALAPPDATA%\Chromium\Application\chrome.exe` (`html2pdf.js:19`), `sc.exe`/`mongod.exe` management
    (`src\mongo_services.js`, win32-only at `:19-21`).
17. **Dead code.** ~200 commented lines of printer implementations (ghostscript/node-printer/SumatraPDF,
    `printer.js:29-229`), dead `Html2Pdf` class (`html2pdf.js:1-128`), commented index declarations
    (`GiaTien.js:151`, `TinChu.js:178,191`), 25 settings flags never surfaced (`SettingsSoService.js:63-90`),
    accepted-and-ignored `flexDirection` (`RenderTemplateService.js:199`).
18. **Security posture.** `Access-Control-Allow-Origin: *` (`web-server.js:49-55`), 50 MB JSON bodies, no auth,
    no rate limit, no helmet, and a WebSocket that can trigger a full DB dump or reindex
    (`socket-io\index.js:100-133`) from any local page.

---

## 6. UNKNOWNS

- **Template format semantics.** `longsos.template` is `Mixed` and 1.5 MB of `{cells:[{qn,nom,style,anchor}]}` per
  paper size. The unit system (points/twips/relative), the meaning of `anchor`, `flipFlags` and `SAME_COLUMN`,
  and how `template.js` packs cells cannot be derived from the recovered code alone; `vlstpl_engine\constant.js`
  holds the numbers but not their justification. Treat the payload as byte-compatible opaque data (the shipped
  `longsogoc\*.zip` library, 30.8 MB, is the only other artifact).
- **Printer DLL protocol.** `printer.dll` (IL: `Vls.Printer.Printing`, `Vls.Printer.GetPrinterStatus`) is not in
  the recovered tree. Paper enum values, `copies` semantics, error codes and whether printing blocks per page are
  unknown; only the JS wrapper's expectations are visible.
- **Pre-recovery history.** `autoincrements` (`longsoid` seq 657, `longsotutao` seq 2), `recentusages`,
  `checkrestores`, `duplicateds` exist in the shipped DB but have **no model in this source and no reference in
  `main.prod.js`** (grepped). Sequence allocation, usage counters and restore bookkeeping therefore belonged to an
  older build that was not recovered.
- **Hán–Nôm dictionary quality.** `BaseDict`'s 41,955 entries carry `origin: 'seal' | 'customize'`; which are
  human-verified, how duplicates/typos were curated, and whether `nom` strings are pre-composed glyphs is not
  recorded in code (`translator\dict.js` only loads and shape-checks them, `validateDict:559`).
- **ElasticSearch version/mapping drift.** The client is `elasticsearch@6.3` (`es\client.js`), but index
  creation/mapping migration code is absent; whether existing installs actually have the `*KoDau` fields and the
  `latestModified:date` mapping from `plugins\es\vlses.js:61-68` cannot be verified statically.
- **Licensing.** Only `LICENSE_FOLDER` path usage survives (`socket-io\index.js:114-115`); the licence check
  itself lived outside `src\server` (Electron main), so constraints on a rewrite are unknown.
- **Production scale.** Counts here come from the bundled sample DB (266 households, 21k persons). Behaviour at
  10k+ households (the unbounded loops in §5.10) is extrapolation, not measurement.
- **Front-end contract.** Which error strings the renderer pattern-matches, and whether it depends on
  `success:false`-with-200 and on `pageNum` being 0-based (server does `page: pageNum + 1`), was inferred from
  server-side parameter handling only.

---

*Provenance: `src\server\**` read-only; `docs\db-samples.md` used as ground truth for collection names/counts.
No source file was modified; neither the server nor `mongod` was started.*
