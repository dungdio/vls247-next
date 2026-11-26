# WAVE B3 — FORM/FIELD FORENSICS: 6 tabs "Thông tin sổ"

Author: B3 (read-only investigation). Date: 2026-11-26.
Scope: exact field catalogue of the six editor tabs of the original app, plus a per-field parity verdict against the Next implementation.

Verdict legend: **VERIFIED** (read in source / query run, evidence cited) · **INFERRED** (logical consequence of verified facts) · **UNVERIFIED** (not proven; listed as open) · **CONFLICT** (two sources disagree — both cited).

Parity legend: `EXACT` · `MODIFIED` (same data, different label/widget/shape) · `PARTIAL` (field exists but a rule/validation/derived value is lost) · `MISSING` · `ADDED` (Next only) · `UNVERIFIED`.

## 0. Sources used and honest caveats

| What | Where |
|---|---|
| Original renderer containers | `C:\Users\THHTP\vls247\src-renderer\app\containers\ThongTinSo\{NewTabTinChu,NewDiaChi,NewTabCung,NewTabChinhTien,NewTabGiaTien,TabThongTinChung}\` (config.js / index.js / reducer.js) |
| Address composition helper | `C:\Users\THHTP\vls247\src-renderer\app\core\Utils.js:47-60` |
| Original storage | `C:\Users\THHTP\vls247\src\server\models\{TinChu,DiaChiCung,ChinhTien,GiaTien,ThongTinCung,KhachHang,TenRieng,Date,DCItem}.js` |
| Next UI | `packages/web/js/views/households.js` (53 670 B) |
| Next API | `packages/api/src/{app.mjs,legacy.mjs,dto.mjs}` |
| Live data | `mongodb://127.0.0.1:7102`, DBs `vls` (original) and `vls2` (migrated), read-only aggregations |

Caveats, stated up front:

1. All original renderer files are CP1252-mojibake on disk. Every Vietnamese string quoted below is **post-decode** (`UTF8.GetString(cp1252.GetBytes(...))`). Decoding is lossless for this material but it is a transformation, so character-level accuracy of labels is **VERIFIED-with-decode**; treat an odd glyph as a possible decode artifact.
2. All original-app claims are **static** (source reading). Nothing was executed: the original Electron app was not launched. Autosave timing, dropdown behaviour and right-click menus are `VERIFIED (code)` — not `VERIFIED (runtime)`.
3. The "existing reports to read first" list (`SOURCE-COVERAGE`, `DATA-MODEL`, `RENDER-AUDIT`, … `docs/audit/*`) was enumerated but **not opened** in this pass, so **no cross-check against those reports is claimed** — any overlap is **UNVERIFIED** for consistency.
4. `vls` (original DB) holds **0** `tinchus` rows (`estimatedDocumentCount` = 0, and `hoh`/`gender` aggregations returned `[]`). All live-data findings below therefore come from `vls2`, which is a **migrated copy**, not the pristine original. Numbers describe the migration, not necessarily the source app's DB.

---

## 1. The architectural gap (read this before the tables)

**Original**: each tab is one Handsontable grid, configured declaratively in `config.js`. Columns carry an `id`, a Vietnamese header label, a widget `type`, a width, optional `readOnly`, and a `source` list (dictionary pulled from the server). Rows are edited in place, with **row-level autosave**: `componentWillReceiveProps` compares `JSON.stringify(tableSettings.data)` and, when `rowsModify` is non-empty, converts only the dirty rows and POSTs them (`NewTabTinChu/index.js:87-105`, `:183`). **VERIFIED (code)**

**Next**: each tab is a **list + modal `<dialog>` form**, one record at a time, **explicit Save button** (no autosave), plus an inline dirty guard (`setLeaveGuard('Thay đổi chưa lưu')`, `households.js:286-295`). Tabs: `persons` "Tín chủ" · `addresses` "Địa chỉ" · `ceremony` "Cung" · `chung` "Thông tin chung" · `chinh-tien` "Chính tiến" · `gia-tien` "Gia tiên" · `sos` "Bản sớ" (`households.js:231-239`). The seventh tab "Bản sớ" is **ADDED**. **VERIFIED (code)**

Consequences that colour every table below: (a) no derived read-only columns are displayed anywhere in Next; (b) no dictionary-suggestion dropdown exists except where a Next `select` is fed by `API.dict.list(...)`; (c) nothing in Next enforces per-cell numeric ranges before submit.

**Write path (IMPORTANT).** Next API writes person rows to `tinchus` through the legacy repository, not to the new `persons` collection: `legacy.mjs:200` `const tinchus = db.collection('tinchus')`, and `listPersons`/`createPerson`/`updatePerson` all operate on `tinchus` (`legacy.mjs:263-267`, `309`, `349`). `app.mjs:54` `const repo = createLegacyRepo(db.db)`. **VERIFIED (code)**

---

## 2. TAB 1 — "Tin chủ" (`NewTabTinChu`)

Grid `rowNum=150, colNum=20` (`NewTabTinChu/config.js:9-10`). Column order below is the **rendered** order: `genHeader/genColumns/gencolWidths` sort by `col.id`, and the save path destructures in that same order (`NewTabTinChu/index.js:230`). **VERIFIED (code)**

| # | Header (as written) | Widget | Req | Validation rule → message | Writes to (`tinchus`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| 0 | `Id` | — (width 0, hidden) | — | — | `_id` | `p.id` | EXACT (still internal) |
| 1 | `In` | checkbox | — | — | `printable` (Boolean, model default `true`) | checkbox **"Đưa vào sớ"** | MODIFIED (label) |
| 2 | `* Chủ hộ` | checkbox | yes (one per household) | after a delete, if no remaining row has `hoh`, row 0 is re-forced `hoh=true` (`index.js:216-220`) | `hoh` (Boolean, **required** in model, alias `chuHo`) | checkbox **"Là chủ hộ (chỉ một người)"** → `isHead` | MODIFIED + ADDED (server also auto-heads the first person: `legacy.mjs:282` `hoh: count === 0 ? true : !!body.isHead`) |
| 3 | `Xưng hô` | auto-complete dropdown, source = server `XungHo` dict labels (`qn`), `strict`, `allowInvalid:false`; first two entries `''`, `'+ Thêm xưng hô'` (`config.js:149-211`) | no | must be an existing dict value (or created from the `+ Thêm` entry) | `xungHo` (ObjectId → `XungHo`) | **absent from form** | MISSING in UI (API accepts `xungHoId`, `app.mjs:263`; 91% of live rows have it) |
| 4 | `* Họ tên` | plain text cell, whole name in ONE cell | yes (save aborts the row when empty: `convertRowData` returns `null`) | — | `properName` `{surname,midname,lastname}` split server-side by the `TenRieng` virtual `fullname`; `nameRaw` also stored | three inputs "Họ" / "Đệm" / "Tên" (`surname`/`midname`/`lastname`), only Tên required with message `'Nhập tên.'` | MODIFIED (1 cell → 3 inputs) — see §3.1 |
| 5 | `Giới tính` | auto-complete dropdown, source = `suggestData.gioiTinh.map(g=>g.qn)`, `strict`, `allowInvalid:false` | no `*`, but `ChinhTien.gender` **is** required; `TinChu.gender` is not | must be a `BaseDict __t=GioiTinh` value | `gender` (ObjectId → `GioiTinh`; labels live in `qn`/`nom`) | **absent from form** | MISSING in UI (API accepts `gioiTinhId`) — see §3.2 |
| 6 | `Năm sinh (Tuổi âm)` | numeric | — | `'Giá trị phải là một số'`; `Năm sinh phải từ 1900 đến ${currentYear}` (`NewTabTinChu/reducer.js:120`) | `dob.year` (String) | "Năm" text, `maxlength=4`, `inputmode=numeric` | PARTIAL (range check lost; header drops "(Tuổi âm)") |
| 7 | `Ngày sinh` | numeric | — | `'Giá trị phải là một số'`; `'Ngày sinh phải từ 1 đến 30'` (`:150`) | `dob.day` (String) | "Ngày sinh" text `maxlength=2` | PARTIAL (no 1..30, no numeric-only) |
| 8 | `Tháng sinh` | numeric | — | `'Giá trị phải là một số'`; `'Tháng sinh phải từ 1 đến 12'` (`:136`) | `dob.month` (String) | "Tháng" text `maxlength=2` | PARTIAL (no 1..12) |
| 9 | `Vai trò` | auto-complete, fixed source `['', 'cha', 'mẹ', 'con']`, `strict` | no | one of those three | `vaiTro` (String; model declares `enum ['con','cha','mẹ',null]`) | **free-text input**, `placeholder="VD: cha, mẹ, con"` | MODIFIED (enum → free text) — data shows the enum was already violated, see §5 D5 |
| 10 | `Tuổi chuộc (AL)` | numeric | — | `'Giá trị phải là một số'` | `tuoiChuoc` (Number, min 0) | "Tuổi cước" text, clamped `Math.max(0, Math.min(200, Number(v)||0))` | MODIFIED (upper bound 200 ADDED, no message) |
| 11 | `Pháp danh` | plain text (nôm value rendered as quốc ngữ in this column while the cell comment keeps the `qn`) | no | — | `phapDanh` — **model says String** (`TinChu.js:104`) | **absent from form** | MISSING in UI; API accepts `phapDanhId` but writes `oid(...)` → CONFLICT, §5 D3 |
| 12 | `Ngạch sớ riêng` | auto-complete, source `['','+ Thêm ngạch sớ', ...ngachSoRieng.map(ns=>ns.name)]`, `strict`; cell comment = `qn` | no | must be an existing `NgachSo` | `ngachSoRieng` (ObjectId → `NgachSo`) | **absent from form** | MISSING in UI (API accepts `ngachSoRiengId`, `legacy.mjs:299`; only 7 live rows use it) |
| 13 | `Họ tên \n(nho)` | read-only; click opens the nôm edit dialog (`afterOnCellMouseDown`, `index.js:376-380`) | — | — | derived from `properName` nôm | — | MISSING |
| 14 | `Pháp danh (nho)` | read-only, same nôm dialog | — | — | derived | — | MISSING |
| 15 | `Năm âm` | read-only | — | — | derived (server computes on save, echoed back at `index.js:265-290`) | — | MISSING |
| 16 | `Tuổi âm` | read-only | — | — | derived | — | MISSING |
| 17 | `Sao` | read-only HTML cell, className `cell-disabled`; value wrapped `<p style="font-weight: bold; color: red;">…</p>` when `sao.saoType === 'xấu'`, plain otherwise (`config.js:214-251`) | — | — | derived | — | MISSING in form; API can supply it via `GET /v1/households/:id/persons?astro=1` (`app.mjs:273-279`) → **ADDED at API, unused by UI** |
| 18 | `Hạn` | read-only | — | — | derived | — | MISSING |
| 19 | `Bát quái` | read-only | — | — | derived | — | MISSING |

Interactions **VERIFIED (code)**: right-click context menu keys → labels `addRow:'Chèn dòng dưới'`, `delete:'Xóa dòng này'`, `undo1:'Hoàn tác'`, `redo1:'Hủy hoàn tác'`, `save:'Lưu dữ liệu'` (`index.js:383-426`). Deleting a row that has no `_id` removes it locally; a persisted row triggers `deleteTinChu` with `{deleteTinChuBody:{ids}}`. Validation errors are raised through `cellError{col, message}` (column-keyed, so one error highlights the column, not the row) and surfaced by `DialogValidateData (index.js:305-311)`. Autosave failure path: `notification.error(response.body.message)`.

Defaults: server-side model defaults are `printable:true`, `active:true`; `hoh` is required with no default. **Insert-row cell defaults** (what a brand-new local row shows before typing) are **UNVERIFIED** — `NewTabTinChu/reducer.js` INSERT branch not read in this pass.

---

## 3. TAB 2 — "Địa chỉ" (`NewDiaChi`)

This grid is **transposed**: rows are hierarchy levels, and every address occupies **three consecutive columns** (`colIndex % 3`), so a 9-column grid holds 3 addresses side by side. **VERIFIED (code)**

Level labels (`genValue`, `NewDiaChi/config.js:8-25`), written into column 0 of each row block when a row is created: row 1 = `'Y vu nghệ vu'`; from the bottom: `'Quốc gia'`, `'Tỉnh'`, `'Thành phố'`, `'Quận'`, `'Xã'`, and all remaining rows `'Địa chỉ nhỏ'`. Ten extra blank rows are appended. `createDefaultData(rowNum=10, colNum=9)`.

| Column of the block | Header/role | Widget | Req | Validation | Writes to (`diachicungs.diachi[]`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| `%3==0` | "Đơn vị hành chính" (dvhc) | dropdown over server `dvhc` dict, `strict:true, allowInvalid:true`, source `['+ Thêm đvhc', ...dvhc.qn]`; row 1 is `readOnly` | effectively yes (a row with empty `diaChi` is dropped, `NewDiaChi/index.js:102-132`) | dictionary value, but invalid entries are **accepted** (`allowInvalid:true`) | `dvhc` (String, trimmed) | "Đơn vị HC" free text, `maxlength=60`, placeholder "Xã/phường" | PARTIAL (dictionary suggestion + `+ Thêm đvhc` lost) |
| `%3==1` | place name; row 1 = "nghề" (`['Y vu','Nghệ vu','Đầu vu']`); other rows pick the list from the level label: `'quốc gia'→['Việt Nam']`, `'tỉnh'/'thành phố'/'quận'/'huyện đảo'/'huyện'/'phường'/'xã'/'thị xã'/'thị trấn'` → that dict list, else the union of all 9 lists | dropdown, `strict`, `allowInvalid:true` | yes | as above | `diaChi` (String, trimmed); for rows>1 a literal `'địa chỉ nhỏ'` is normalised to `''` before save | "Địa chỉ" free text, `maxlength=200`, placeholder "Thôn/số nhà" | PARTIAL / red **8 fixed levels → free rows** |
| `%3==2` | names in nôm | read-only, `className:'cell-disabled'` | — | — | derived | — | MISSING |

Hard caps **VERIFIED**: 3 addresses per screen in the original; **Next caps at 5 rows** with `toast('Tối đa 5 dòng','err')` (`households.js:551-630`). Next requires ≥1 non-empty `diaChi` (`'Nhập ít nhất một địa chỉ.'`); the original silently dropped empty rows instead of blocking.

Right-click: same five labels as Tin chủ (`NewDiaChi/index.js:449-492`), but `delete` removes **one whole address column**, POSTing `deleteDiaChi({id})` with `id = data[0][diaChiIndex*3+1]`.

Autosave: gated on `nextProps.page.tableModify && this.sessionsModify.length` (`:85-100`); `sessionsModify = uniq(changes.map(([,col]) => Math.floor(col/3)))`; typing that extends an address past `ITEMS_FOR_SUGGESTION` triggers `getAddressSuggestion` (server-side address completion). **VERIFIED (code)**

**Composition** (`core/Utils.js:47-60`): quốc ngữ joins items with `', '` in the order stored (`${dvhc||''} ${captalizeString(diaChi)}`), nôm concatenates `dvhcNom + diaChiNom` with **no separator**. Live sample (`vls2.diachicungs`, first doc) stores the ladder **top-down from the smallest unit**: `Gia số 84` → `Tổ Kiên Thành` → `Thị trấn Trâu Quỳ` → `Huyện Gia Lâm` → `Thành phố Hà Nội`, `yNghe:"Y Vu"`, `printable:false`. Note `Gia số` and `Tổ` are **not** in the 6-level ladder the code implies — the `dvhc` dictionary is open-ended, which is exactly why `allowInvalid:true`. **VERIFIED (DB)**

---

## 4. TAB 3 — "Cung" (`NewTabCung`)

Transposed again: `rowNum=9, colNum=2`; column 0 is the input, column 1 the read-only nôm. **VERIFIED (code)**

| # | Header | Widget | Req | Allowed values | Writes to (`thongtincungs`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| 0 | `id` | dropdown (row id) | — | — | `_id` | hidden | EXACT |
| 1 | `* Tính theo lịch` | dropdown | yes | `['Âm lịch','Dương lịch']` | always rendered as `'Âm lịch'` (`convertCungData`, `:195-232`) | **absent**; Next hard-codes a Gregorian `input type=date` | MISSING (and the semantics invert, §5 D6) |
| 2 | `Nơi cúng` | auto-complete, `['', '+ Thêm nơi cúng', ...noiCung.qn]`, `strict`, no-invalid | no | `NoiCung` dict | `noiCung` (ObjectId) | `<select>` ← `API.dict.list('NoiCung')` | **EXACT** (widget changed from auto-complete to plain select; `+ Thêm` creation lost) |
| 3 | `* Ngày cúng` | dropdown | yes | `'1'..'30'` + `'kim','cát','muội','đương'` | `ngayCungAL.d` | single date input | PARTIAL (§5 D6) |
| 4 | `* Tháng cúng` | dropdown | yes | `'1'..'12'` + `'bản','kim','cát','muội','đương'` | `ngayCungAL.m` | (inside the same date input) | PARTIAL |
| 5 | `* Năm cúng` | numeric | yes | — | `ngayCungAL.y` | (inside the same date input) | PARTIAL |
| 6 | `Giờ tốt - xấu` | read-only HTML | — | computed: `<b>Giờ hoàng đạo</b>: … <br /> <b>Giờ hắc đạo</b>: …` from `amLichSangDuongLich` → `getJdn` → `getGioTot(jd)`; the complement is the hắc-đạo set | derived | **absent** | MISSING (Next shows no astrological hour readout on this tab) |
| 7 | `Giờ cúng` | dropdown of 12 can-chi hours with ranges: `Tý (23-1), Sửu (1-3), Dần (3-5), Mão (5-7), Thìn (7-9), Tỵ (9-11), Ngọ (11-13), Mùi (13-15), Thân (15-17), Dậu (17-19), Tuất (19-21), Hợi (21-23)` (`config.js:10-23`) | no | that list | `gioCung` (String) | free text, `placeholder="VD: 9 giờ sáng"` | MODIFIED (canonical 12-value list lost) |
| 8 | `Ngạch sớ chính` | auto-complete, `['', '+ Thêm ngạch sớ', \`${name} ----- ${qn}\`]`, `strict`; cell comment = `cacNgachSoNom[0].name` | no | `NgachSo` | `cacNgachSo[0]` (**index 0 = chính, index 1 = phụ** — model comment `ThongTinCung.js`) | select "Ngạch sớ 1" (`ngachSoIds[0]`) + "Ngạch sớ 2" (`ngachSoIds[1]`) | **EXACT** for index 0; the phụ slot is ADDED in the UI (`NGACHSOPHU` row is commented out in the original config, `config.js:71-75`) |

Validation (`NewTabCung/reducer.js`, `cellError{row,message}`, row-keyed): `'Ngày cúng từ 1 đến 30'` (116) · `'Ngày cúng từ 1 đến 30 hoặc "kim, cát, muội, đương"'` (137) · `'Tháng cúng phải từ 1 đến 12'` (152) · `'Tháng cúng từ 1 đến 12 hoặc "bản, kim, cát, muội, đương"'` (172). Commented-out and therefore **not enforced**: `'Thời gian cúng phải lớn hơn thời gian hiện tại'` (126/161) and `` `Năm cúng phải từ ${yearNow} trở đi` `` (191).

Storage: `thongtincungs` = `{noiCung, tuanCung, hoGiaDinh, ngayCungAL:{d,m,y}, gioCung, cacNgachSo:[ObjectId], active}`; index `{latestModified:-1, active:-1}`; collation `vi@collation=traditional, strength:1, caseLevel, normalization, numericOrdering`. Next's `renderCeremony` also edits **Tuần cúng** (`tuanCungId`), which the original exposes on the *Chính tiến* tab, not here → cross-tab relocation, see §5 D7.

---

## 5. TAB 4 — "Chính tiến" (`NewTabChinhTien`)

`colNum=2`, 13 rows. Column 1 of every row is the read-only nôm/HTML twin.

| # | Header | Widget | Req | Validation → message | Writes to (`chinhtiens`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| 0 | `id` | dropdown | — | — | `_id` | hidden | EXACT |
| 1 | `Người đứng cúng` | auto-complete, `['+ Thêm người đứng cúng', ...nguoiDungCung.qn]`, **`allowInvalid:true`** | no | free text allowed | `nguoiDungCung` (ObjectId) | select "Người dùng cúng" ← `NguoiDungCung` | PARTIAL (`+ Thêm` creation lost) |
| 2 | `* Xưng hô` | auto-complete, `['+ Thêm xưng hô', ...xungHo.qn]`, **`allowInvalid:true`** | yes | free text allowed | `xungHo` (ObjectId, **required** in model) | select "Xưng hô" ← `XungHo` | PARTIAL (model requires it; Next lets `null` through as `xungHoId: null`) |
| 3 | `* Tên chính tiến` | plain text | yes | — | `properName` (+ `anTangText`-style derived) | 3 inputs Họ/Đệm/Tên, Tên required `'Nhập tên.'` | MODIFIED (same 1→3 split as §2 #4) |
| 4 | `* Giới tính` | auto-complete over `GioiTinh` (`allowInvalid:false`) | yes | must be a `GioiTinh` value | `gender` (ObjectId, **required** in model) | **absent from form** | **MISSING — blocks the required field**: `ChinhTien.js` marks `gender` required, but Next never sends it → either every Next-created row violates the model or the model is bypassed. |
| 5 | `* Năm sinh` | numeric | yes | `` `Năm sinh phải từ 1900 đến ${isNumber(namMat)?namMat:currentYear}` `` (`reducer.js:65`) | `yearOfBirth` (Number, required, min 1900, validator ≤ current year, msg `'Năm sinh không thể vượt quá năm hiện tại ({VALUE})'`) | text `maxlength=4` → `Number(v)||0` | PARTIAL (1900..current-year and the "≤ năm mất" cross-check lost; `0` is accepted) |
| 6 | `* Năm mất` | numeric | yes | `` `Năm mất phải từ ${isNumber(namSinh)?namSinh:1900} đến ${currentYear}` `` (`:81`) | `yearOfDeath` (Number, required, min 1900, ≤ current, msg `'Năm mất không thể vượt quá năm hiện tại ({VALUE})'`) | text `maxlength=4` → `Number(v)||0` | PARTIAL (same losses) |
| 7 | `Tháng mất` | dropdown `'1'..'12'` + `'bản','kim','cát','muội','đương'` | no | `'Tháng mất từ 1 đến 12 hoặc "bản, kim, cát, muội, đương"'` (`:75`) | `monthOfDeath` — **String** enum `[null,1..12,THANG_BAN,THANG_KIM,THANG_CAT,THANG_MUOI,THANG_DUONG]` | text `maxlength=2` → `Number(...)` or `null` | **CONFLICT** (type + enum + special-day values; §6 D4) |
| 8 | `Ngày mất` | dropdown `'1'..'30'` + `'kim','cát','muội','đương'` | no | `'Ngày mất từ 1 đến 30 hoặc "kim, cát, muội, đương"'` (`:70`) | `dayOfDeath` (**String** enum) | text `maxlength=2` → Number/null | **CONFLICT** (same) |
| 9 | `Giờ mất` | dropdown of the 12 can-chi hours | no | must be in the list | `hourOfDeath` (**String** enum `[null, ...constants.LUNAR_HOURS]`) | free text `placeholder="VD: mão"` | MODIFIED (enum lost; a typo becomes an invalid enum value) |
| 10 | `* Tuần cúng` | auto-complete, `['+ Thêm tuần cúng', ...tuanCung.qn]`, `strict:true` | yes | must be an existing `TuanCung` | `tuanCung` (ObjectId, **required**) | select ← `TuanCung` | PARTIAL (`+ Thêm` creation lost) |
| 11 | `* Địa chỉ an táng` | plain text, rendered from the composed address; nôm twin in col+1 | yes (marker) | — | composed quốc ngữ string | three free rows `{dvhc, diaChi}` → `anTang[]` | MODIFIED (text → structured rows; only ≤20 rows allowed by API, `app.mjs:469`) |
| 12 | `''` (empty header) | hidden read-only carrier | — | — | raw `anTang` array (DATADIACHIANTANG) | `anTang[]` sent directly | EXACT (mechanism differs, payload equals) |

Storage: `chinhtiens` = `{nguoiDungCung, xungHo*, properName*, yearOfBirth*, gender*, yearOfDeath*, monthOfDeath, dayOfDeath, hourOfDeath, tuanCung*, cacTienMa, cacKinhTriTung, anTang:[DCItem], anTangText, hoGiaDinh, active}`. Next's rite form sends exactly these names (`households.js:903-920`) minus `gender`, plus `tienMa`/`kinh` (ADDED mapping to `cacTienMa`/`cacKinhTriTung`).

---

## 6. TAB 5 — "Gia tiên" (`NewTabGiaTien`)

`rowNum=50, colNum=9` — a flat table, one ancestor per row.

| # | Header | Widget | Req | Validation → message | Writes to (`giatiens`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| 0 | `In` | checkbox | — | — | `printable` | (same dialog checkbox) | **MODIFIED (bug preserved?)** — the original config names BOTH column 0 and column 1 "In" (`config.js` id 0 has `name:'In'`), a copy-paste defect. Next has a single "Đưa vào sớ" checkbox, i.e. the duplicate disappears. |
| 1 | `In` | checkbox | — | — | `printable` (Boolean, default true) | checkbox "Đưa vào sớ" | MODIFIED (label), EXACT (field) |
| 2 | `Xưng hô` | auto-complete, `['', '+ Thêm xưng hô', ...xungHo.qn]`, `strict`, no-invalid | no | dict value | `xungHo` (ObjectId) | select ← `XungHo` | PARTIAL (`+ Thêm` creation lost) |
| 3 | `* Tên gia tiên` | plain text | yes | — | `properName` (required) | 3 inputs Họ/Đệm/Tên | MODIFIED (1→3 split) |
| 4 | `Ngày mất (AL)` | **plain text, deliberately free-form** (no dropdown, unlike Chính tiến) | no | `'Ngày mất phải theo quy cách ngày/tháng/năm'` (`reducer.js:79`, `validateNgayThangNamMatGiaTien`) and `'Ngày tháng năm mất phải nhỏ hơn hoặc bằng thời gian hiện tại'` (`:82`) | `dateOfDeath` (**String**, free-style lunar, comment `GiaTien.js:67-70`) | text `placeholder="20-08-2012"`, `maxlength=10` | PARTIAL (format + not-in-future checks lost; free text kept) |
| 5 | `Địa chỉ an táng` | plain text | no | — | composed string; structured twin in `anTang[]`/`anTangText` | free rows "Đơn vị HC"/"Nơi an táng" | MODIFIED |
| 6 | `Tên gia tiên (nho)` | read-only | — | — | derived | — | MISSING |
| 7 | `Địa chỉ an táng (nho)` | read-only | — | — | derived | — | MISSING |
| 8 | `''` | hidden read-only carrier | — | — | raw `anTang` array | `anTang[]` | EXACT |

Context menu on this tab adds an INSERT action (`index.js:347`, `insertRow(option.start.row+1)`) next to delete/save/undo/redo.

---

## 7. TAB 6 — "Thông tin chung" (`TabThongTinChung`)

No `config.js`; it is a MUI form (`TabThongTinChung/index.js:239-452`), each field saved **independently on blur** through `saveData(prop, value)` → PATCH customer (`:121-131`), i.e. field-granular persistence, unlike the grid tabs. Storage is `khachhangs` (the household record).

| # | Label | Widget | Req | Validation → message | Writes to (`khachhangs`) | Next | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | `Họ tên chủ hộ` | TextField `disabled`, red, derived from the household head | display only | — | `hostName` (derived) | household header "Tên hộ" | MODIFIED (Next's `name` is a **different field**, see #2) |
| 2 | `Họ cúng` | TextField, save on blur if non-empty | no | — | `hoCung` | household header field **"Tên hộ"** → `households.name`, mirrored to `khachhangs.hoCung` (`app.mjs:190-193` `legacySet.hoCung = set.name`) | MODIFIED (hoisted to the household entity; label lost) |
| 3 | `Số điện thoại` | TextField `type="number"` | no | model: `isValidNumber(phone,'VN')` → `'{VALUE} không phải là số điện thoại hợp lệ'` | `cellphone` | **absent** | MISSING |
| 4 | `Số tiền lễ` | `FormatMoney` display + parser | no | renderer: `isValidMoney` else dialog `'Định dạng tiền nhập không đúng'`; model: `isNumber(total) && total>=0` → `'Số tiền lễ không đúng quy cách, mẫu chuẩn {total: 10000, unit: "VND"}, thực tế nhận {VALUE}'` | `soTienLe` `{total, unit:'VND'}` | **absent** | MISSING |
| 5 | `Địa chỉ` | TextField, save on blur | no | — | `address` | household header "Địa chỉ" → `households.address`, mirrored to `khachhangs.address` (`app.mjs:193`) | MODIFIED (hoisted; both household + customer copies now exist) |
| 6 | `Lời cầu` | TextField, save on blur | no | — | `loiCau` | **absent** | MISSING |
| 7 | `Lời cầu (nôm)` | read-only display, click opens the dictionary modal (`modalTuDien`); `saveTuDien` writes `loiCau` from `tuDien.qn` | no | — | derived nôm | **absent** | MISSING |
| 8 | nhóm khách hàng | `MultipleSelect` (disabled until `getnhomKhachHangFetched`) | no | — | `groups` | **absent** (household has `groupIds` but no editor here) | MISSING |
| 9 | `Ngày đăng ký cúng` | TextField, free-form lunar date | no | `parseNgayMatGiaTien` + `validateNgayThangNamMatGiaTien` → `'Thời gian đăng ký cúng phải theo quy cách ngày/tháng/năm'` | `ngayDangKiCung` (String, AL) | **absent** | MISSING |
| 10 | `Tiến mã chung (quốc ngữ)` + "(nôm)" | focus opens `AddTienMaChung` modal; nôm is display-only | no | — | `tienMaChung:[TienMa]` | rows `{amount, tenMaId, donviMaId}` | **EXACT** (data shape identical; the nôm mirror is MISSING) |
| 11 | `Kinh trì tụng chung (quốc ngữ)` + "(nôm)" | focus opens `AddKinhTungChung`; nôm display-only | no | — | `kinhChung:[BoKinh]` | rows `{amount, kinhTriTungId}` | **EXACT** (nôm mirror MISSING) |
| 12 | `Ghi chú` | `multiline rows="6"` | no | — | `notes` | **absent** | MISSING |

Next's `renderCommon` therefore implements only rows #10–#11 of a 12-field tab (`households.js:695-752`).

---

## 8. The six special-attention items, settled

### 8.1 Họ tên — one cell vs three
Original: **one** cell `* Họ tên`, a single free-text string (`properName` is split only server-side via the `TenRieng.fullname` virtual, `TenRieng.js` → `common.parseProperNoun`). Next: **three** inputs (`surname`/`midname`/`lastname`) with only Tên required, and it additionally lets `nameRaw` be supplied directly (`app.mjs:256`, `legacy.mjs:330-331` derives `nameRaw` from `properName` when absent).
Verdict: **MODIFIED**, and it is a real UX/behaviour change — the split is lossy in the other direction: with three fields the user cannot paste a full name and let the app split it, and empty Họ/Đệm are accepted where the original always produced a full-name string. Live data shows `nameRaw` only present on 3 367 / 21 208 rows (`vls2.tinchus` aggregation) and empty on migrated persons (`nameRaw:""` in the sample), so `nameRaw` is not a reliable fallback in Next's `personDto` chain (`legacy.mjs:38` `str(doc.nameRaw) || fullName(doc.properName)`).

### 8.2 Giới tính — the ObjectId/BaseDict detail
Original writes `gender` as an **ObjectId** into `tinchus.gender`, resolved against `BaseDict` documents whose discriminator is `__t:"GioiTinh"`; the display labels are the `qn` (quốc ngữ) and `nom` (chữ Nho) fields. The complete dictionary **VERIFIED** (query on `vls.BaseDict`): `nam / 男`, `nữ / 女`, `tăng / 僧`, `ni / 尼` — four values, the last two monastic, no "khác".
Live usage (`vls2.tinchus`, 21 208 rows): `gender` non-null **18 746** — `nam` 8 241, `nữ` 8 214, `null` 2 462, **and 2 242 rows pointing at three ObjectIds that do not exist in `BaseDict` at all** (`5bae18ae9ab5a5107c665539`/`…53a`/`…53b`, counts 1 013/938/291; a `BaseDict` lookup by those `_id`s returned `[]`). These are **dangling references** — see §10 D2.
Verdict for Next: **MISSING**. The API contract is ready (`personBody.gioiTinhId`, `app.mjs:262`; `gioiTinhId: oid(...)` on create/update, `legacy.mjs:283`/`342`; `personDto.gioiTinhId`, `legacy.mjs:54`), only the form input is absent. Also **CONFLICT inside Next**: `dto.mjs` declares a *second* person shape `gender:{qn,nom}` and `birth:{y,m,d}`, but the live `persons` documents store `birth:{day,month,year}` → `dto.mjs personDto` would emit empty strings. That DTO is not even imported by `app.mjs:16` (only user/household/template/templateSet/templateRule/printJob DTOs are), so it is currently dead code that documents a contract nobody honours.

### 8.3 Năm / Ngày / Tháng sinh
Original: three numeric cells with independent range rules and the specific messages listed in §2 (`Năm sinh phải từ 1900 đến ${currentYear}`, `Tháng sinh phải từ 1 đến 12`, `Ngày sinh phải từ 1 đến 30`), serialised as a **single string** `dob = "yyyy-mm-dd"` with missing parts becoming `"00"` (`convertRowData`, `NewTabTinChu/index.js:229-261`), then stored as three **String** parts (`Date.js`: `{day:String, month:String, year:String required}`).
Next: three plain text inputs (`maxlength` 2/2/4) with no numeric mask and no range check; the API fills gaps with `'00'`/`'0000'` (`legacy.mjs:284-287`) and pads on update (`:332-338`).
Verdict: **PARTIAL** — storage contract identical, all five validation rules lost. Note the original column header is `Năm sinh (Tuổi âm)` and the app also derived `Năm âm`/`Tuổi âm`; Next drops the lunar qualifier, so a Gregorian year entered in Next is indistinguishable from a lunar one. Live data confirms the fields are barely used: `dob` entirely absent on 18 308 / 21 208 rows; day+month = `"00"` on 2 630; year missing/`0000` on 2 341.

### 8.4 Chủ hộ checkbox
Original: `* Chủ hộ` checkbox, required in the model (`hoh: {type:Boolean, required:true, alias:'chuHo'}`), and the UI actively repairs the invariant — deleting the head row forces `hoh=true` back onto row 0 (`index.js:216-220`). Next: checkbox `isHead` → `hoh`, plus **server-side** enforcement in `legacy.mjs`: the first person created becomes head automatically (`282`), and setting `hoh:true` clears every other row of the household (`306-307` create-side guard, `359-362` update-side `updateMany`). Verdict: **MODIFIED (label) + ADDED (server-side single-head invariant)** — an improvement over the original, whose invariant lived in the renderer.
Live data: `hoh:true` on 4 131 / 21 208 rows — i.e. multiple households, roughly one head per household (4 030 `diachicungs` rows), consistent.

### 8.5 Xưng hô dropdown
Original: auto-complete over the `XungHo` dictionary with a `+ Thêm xưng hô` entry that creates a new dictionary document inline; `strict`, `allowInvalid:false` for Tin chủ / Gia tiên, **`allowInvalid:true`** for Chính tiến (a free-typed xưng hô is allowed there).
Next: **no input at all on the person form**; `<select>` ← `XungHo` on both rite forms (no inline creation).
Verdict: person form **MISSING**; rites **PARTIAL**. Live data: `xungHo` non-null on 19 170 / 21 208 person rows — this is the **second most populated field after the name**, so the person-form gap is the highest-impact UI omission on the Tín chủ tab.

### 8.6 How Địa chỉ cung is composed
Original model (quốc ngữ): order-of-entry list of `{dvhc, diaChi}`, joined with `', '` per item in the stored order (`convertAddress`, `Utils.js:47-60`), while the nôm variant concatenates `dvhcNom + diaChiNom` **without any separator**. The grid orders rows from the smallest unit at the top to the province at the bottom (live sample: `Gia số 84` → `Tổ Kiên Thành` → `Thị trấn Trâu Quỳ` → `Huyện Gia Lâm` → `Thành phố Hà Nội`). `yNghe` is a separate row-1 value (`Y vu / Nghệ vu / Đầu vu`).
Next: `rows[]` of `{dvhc, diaChi}` free text, joined the same way by the engine (row order = array order), `yNghe` kept as its own field, no nôm, no dictionary, cap 5 vs 3 addresses. Verdict: **PARTIAL** — the persisted shape (`DCItem[]`) is preserved end-to-end, the hierarchical dictionary guidance and the nôm twin are not.

### 8.7 Cross-tab relocation found while reading (added for completeness)
`Tuần cúng` (`tuanCung`) is edited on the original **Chính tiến** tab, but `thongtincungs.tuanCung` exists on the ceremony document and Next edits it on the **Cung** tab (`households.js:661-662`, `ngachSoIds`/`tuanCungId` in `PUT /ceremony`). Whether the original also wrote `thongtincungs.tuanCung` from somewhere else is **UNVERIFIED** (I did not read the original's ceremony save action). Flagged as D7. **UNVERIFIED / suspected CONFLICT**

---

## 9. Live-data reality check (what the original app's users actually filled)

Read-only aggregations on `vls2.tinchus` (21 208 rows — migrated copy). Command: a throwaway `.mjs` in `C:\Users\THHTP\vls247-next` using `mongodb` from the repo's `node_modules`, connecting to `mongodb://127.0.0.1:7102`. **VERIFIED (query output)**

| Field | Population | Reading |
|---|---|---|
| `xungHo` | 19 170 non-null (90.4 %) | core field — its absence from the Next person form is the biggest gap |
| `gender` | 18 746 non-null (88.4 %) | core field, also absent from the Next form; 2 242 of them dangling |
| `phapDanh` | 17 346 non-null, all `string` | "pháp danh" is a real, heavily-used field — missing from Next |
| `vaiTro` | `null` 20 710; `cha` 291, `con` 91, `mẹ` 79, `""` 19, plus junk `hoh` 11, `chuHo` 5, `chủ hộ` 1, and one free sentence `cha đẻ, mất ngày 12 tháng 3 âm lịch, mộ` 1 | the 3-value enum is *nominal* — real data violates it |
| `hoh` | true 4 131 / false 17 077 | one head per household |
| `tuoiChuoc` | > 0 on 255 rows only | niche field (Next clamps it anyway) |
| `ngachSoRieng` | 7 non-null | effectively unused — low priority despite being missing |
| `nameRaw` | 3 367 present | search helper, mostly unpopulated |
| `dob` | absent 18 308; day/month `"00"` 2 630; year missing 2 341 | date of birth is mostly unknown or year-only → Next's three free text boxes are adequate for real usage, the missing validators are low-risk |

Priority conclusion: the fields most worth restoring in Next, by live usage, are **xưng hô, giới tính, pháp danh** on the person form; `ngachSoRieng` and the astro columns are lowest value.

Migrated person mirror `vls2.persons` (21 160 rows) — **not read by the API** (see §1 write path), yet present and corrupted:

| Aspect | Value | Note |
|---|---|---|
| `gender` | `objectId` 18 733 + `object` 2 427, all the object ones with **0 keys** | 2 427 gender values destroyed |
| `birth` | `object` 20 919 + **`date` 241** | 241 docs hold a BSON Date where a `{day,month,year}` object belongs |
| `phapDanh` | `object` on **21 160 / 21 160**, every one with **0 keys** | **all 17 346 pháp danh values lost in this copy** |
| `role` | `""` 20 699, `cha` 291, `con` 91, `mẹ` 79 | renamed from `vaiTro` |
| `name` | `{surname,midname,lastname}` | renamed from `properName` |

---

## 10. Data-integrity findings (ranked)

**D1 — `vls2.persons` is a corrupted, apparently-unread mirror of `tinchus`. VERIFIED (query) + INFERRED (no reader).**
21 160 docs, every `phapDanh` an empty object, 2 427 empty `gender`, 241 `birth` stored as BSON `Date`. The API's person endpoints read `tinchus` (`legacy.mjs:200,263-267`), and `app.mjs:51` does not even destructure a `persons` collection. Anyone who "fixes" the Next person form against `persons` will ship against dead, lossy data.

**D2 — Dangling `gender` references. VERIFIED (query).**
2 242 `tinchus` rows point at `5bae18ae9ab5a5107c665539`/`…53a`/`…53b`; none of these `_id`s exists in `BaseDict` (lookup `{$in:[...]}` → `[]`). The original app's `suggestData.gioiTinh` list would not have contained them, so these were written by an older dictionary generation or by a migration. Any gender dropdown built only from today's 4 `GioiTinh` docs will silently blank those rows.

**D3 — `phapDanh` type CONFLICT. VERIFIED (source).**
`TinChu.js:104` declares `phapDanh: {type: String}`, live data confirms String (17 346 string values), but Next writes `phapDanh: oid(body.phapDanhId)` (`legacy.mjs:296`, `:344`) and reads it back as `String(doc.phapDanh)`. Writing an ObjectId into a String path either fails or stringifies the id — and `dto`'s `phapDanhId` then hands the UI a hex string it cannot resolve. If pháp danh is meant to be an id, the model must change; if it is a name, the API must stop sending/accepting `phapDanhId`.

**D4 — `dayOfDeath` / `monthOfDeath` type + enum mismatch. VERIFIED (source).**
Model: **String** with enums that include `'1'..'30'` and the special days `kim/cát/muội/đương`. Next: sends `Number` or `null` (`households.js:915-916`). `'kim'` (a legitimate value in the original, and the field the original UI exists to capture) is not representable in the Next form at all. Converting a Number into a String enum of `'1'..'30'` will reject plain digits unless the legacy layer stringifies — `legacy.mjs` rite mappers were not read in this pass, so the exact failure mode is **UNVERIFIED**, the mismatch itself is not.

**D5 — Declared enums are not enforced by real data. VERIFIED (query).**
`TinChu.vaiTro` enum `['con','cha','mẹ',null]` yet the DB contains `'hoh'`, `'chuHo'`, `'chủ hộ'` and one full sentence. Something wrote those rows while bypassing Mongoose validation (bulk import or `updateOne` without runValidators). Any Next migration that trusts the enum will drop or reject 19 rows.

**D6 — Ceremony date semantics invert. VERIFIED (source).**
Original: user picks **âm lịch** day/month/year (dropdowns including `kim/cát/muội/đương`), the renderer converts to solar for the hoàng/hắc-đạo display, and `ngayCungAL` stores the **lunar** triple. Next: `input type=date` (a Gregorian picker) → `ngayCung` `"yyyy-mm-dd"` → `legacy.mjs:469-472` regex-accepts it and assigns it **verbatim** into `ngayCungAL: {y,m,d}`. A solar date is being written into the lunar field with no conversion, and no validator catches it (the only message is `'ngayCung phải có dạng yyyy-mm-dd'`, which any solar date satisfies).

**D7 — `tuanCung` lives on two documents. suspected CONFLICT / UNVERIFIED.**
Editable on the original Chính tiến tab (`chinhtiens.tuanCung`), but the Next ceremony API writes `thongtincungs.tuanCung` (`app.mjs:434-435`). Both fields exist in the models. Which one the print engine reads is **UNVERIFIED** here; if it reads the per-rite one, the Next Cung-tab edit has no effect on printed output.

**D8 — Next "Tên hộ" silently overwrites `hoCung`. VERIFIED (source).**
`app.mjs:190-193`: patching household `name` writes `khachhangs.hoCung`, and patching `address` writes `khachhangs.address`. So the original's "Họ cúng" field is now the household title — a rename that is defensible, but it means two UI concepts ("Tên hộ" and "Họ cúng") that used to be independent are now one, and a user who edits the household name changes the text printed as "họ cúng" on every sớ.

---

## 11. Parity scorecard

Counted over the **editable** originals only (hidden id columns, hidden payload carriers and read-only derived columns excluded) = **51 fields**. The 7 derived person columns (Họ tên nho, Pháp danh nho, Năm âm, Tuổi âm, Sao, Hạn, Bát quái) and the 2 nôm address/rite columns are scored separately: all **MISSING from the UI**, with `Sao/Hạn/Bát quái` available at API level via `GET …/persons?astro=1`.

| Tab | editable | EXACT | MODIFIED | PARTIAL | MISSING |
|---|---|---|---|---|---|
| Tin chủ | 12 | 0 | 5 (In, chủ hộ, họ tên, vai trò, tuổi chuộc) | 3 (năm/ngày/tháng sinh) | 4 (xưng hô, giới tính, pháp danh, ngạch sớ riêng) |
| Địa chỉ | 3 | 1 (`yNghe`) | 0 | 2 (dvhc, diaChi) | 0 |
| Cung | 7 | 2 (`Nơi cúng`, `Ngạch sớ chính`) | 1 (`Giờ cúng`) | 3 (ngày/tháng/năm cúng) | 1 (`Tính theo lịch`) |
| Chính tiến | 11 | 0 | 3 (tên 1→3, địa chỉ an táng, giờ mất) | 6 (người đứng cúng, xưng hô, năm sinh, năm mất, tháng mất, ngày mất) | 1 (giới tính) |
| Gia tiên | 6 | 1 (`printable`) | 3 (In→Đưa vào sớ, tên 1→3, địa chỉ an táng) | 2 (xưng hô, ngày mất) | 0 |
| Thông tin chung | 12 | 2 (tiền mã chung, kinh chung) | 3 (họ cúng→Tên hộ, địa chỉ→household, họ tên chủ hộ) | 0 | 7 (điện thoại, tiền lễ, lời cầu, nôm, nhóm KH, ngày ĐK cúng, ghi chú) |
| **total** | **51** | **6** | **15** | **16** | **13** (+9 derived/nôm displays) |

ADDED in Next, beyond the original field set: the "Bản sớ" tab; `Tuần cúng` + `Ngạch sớ 2` on the Cung tab; `tiền mã` / `kinh trì tụng` child rows on both rite forms; `rev`-based optimistic concurrency (`CONFLICT` messages) on every mutating route; server-side single-head enforcement; the `?astro=1` person astro payload; the 5-row address cap.

Ranked gap list (impact = live-data population × risk of silent data damage):

1. **Giới tính on the person form** — 88 % of rows use it; the field is required on Chính tiến and simply cannot be entered. API already accepts it.
2. **Xưng hô on the person form** — 90 % of rows use it; API already accepts it.
3. **Pháp danh on the person form** — 82 % of rows use it; needs D3 resolved first (name vs id).
4. **Ceremony lunar-date semantics (D6)** — silent corruption of every new/edited cung.
5. **`dayOfDeath`/`monthOfDeath` type + enum (D4)** — cannot express `kim/cát/muội/đương`, which is why the dropdown existed.
6. **Astro columns (Sao/Hạn/Bát quái/Tuổi âm/Năm âm)** — data exists via `?astro=1`; users of the original tab will notice their absence but printing is unaffected.
7. **Số điện thoại / Số tiền lễ / Lời cầu / Ghi chú / Ngày đăng ký cúng** — customer fields with no Next editor at all (stored on `khachhangs`, untouched by Next).
8. **Địa chỉ dictionary suggestions** — ergonomics, and the `dvhc` vocabulary drifts over time.
9. **`ngachSoRieng`** — 7 rows; lowest priority despite being MISSING.

---

## 12. UNVERIFIED / open items

- Insert-row default values for a new Tin chủ / Gia tiên row (`reducer.js` INSERT branch not read).
- Exact keybindings inside the original grid (Enter/Tab/F2 semantics) — Handsontable behaviour was not exercised at runtime.
- `ThongTinSo/index.js` (the tab container, 6 748 B) was not read: tab ordering, tab labels and any cross-tab refresh contract are unconfirmed. The tab names used above come from the six directory names.
- Whether the print engine reads `thongtincungs.tuanCung` or `chinhtiens.tuanCung` (D7).
- `legacy.mjs` rite mappers (`chinhTien`/`giaTien` create/update) were not read, so the precise failure mode of D4 (rejection vs silent cast) is unknown.
- Cross-check against the existing forensics reports (`DATA-MODEL`, `RENDER-AUDIT`, `UI-SCREEN-CATALOG`, …) — deliberately not performed here to avoid duplicating their findings.
- `vls` (original DB) has no `tinchus` rows, so "what the original app's own users entered" is inferred from the `vls2` migration, not from the source DB.
