# WAVE-B2 — FEATURE CROSS-CHECK MATRIX (Original VLS247 vs Next)

**Scope:** every user-facing capability of the original Electron app, re-derived from source, each marked with its status in the Next implementation.
**Investigator:** B2 (delegated, read-only). **Date:** 2026-11-26.
**Method:** read original renderer (CP1252-decoded via `scripts\forensics\dump.ps1`), original backend `src\server\**`, unpacked bundles, Next `packages\{engine,api,web,print-agent}`, and read-only Mongo queries. Prior reports were read only to avoid duplication, **not** trusted as inventory (§0.3).

Tag legend: **VERIFIED** = I read the code and cite it; **INFERRED** = reasoned from code I read, not executed; **UNVERIFIED** = could not confirm; **CONFLICT** = sources disagree.

---

## 0. Method, commands, and what this report changes

### 0.1 Commands actually run (outputs quoted inline where used)
| # | Command | Purpose |
|---|---|---|
| 1 | `dump.ps1 -Path ...\src-renderer\app\containers\PrintPage\TabPreview.js -Start 1 -Count 60 -Numbers` | decode CP1252 renderer text |
| 2 | `node scripts\forensics\waveb-b2-db.mjs` | collection list + counts for `vls` / `vls2` |
| 3 | `node scripts\forensics\waveb-b2-db2.mjs` | `checkrestores`, `settingssos` field values, `BaseDict.__t` histogram |
| 4 | `Select-String src\server\**\*.js -Pattern "checkrestore|backupFolder|dumpDB|restore"` | restore/backup code search |
| 5 | `Select-String packages\**\*.js,*.mjs -Pattern "nCopy|copies|dpi|backup|reindex|elastic|undo|LZString|fontChu|soTet|isHien|settingsso"` (excluding `import` lines) | Next-side absence proof |
| 6 | `Select-String packages\engine\...\vendor\server\utils,controllers -Pattern "SettingsSo"` | does the vendored engine still consume settings |

Helper scripts written (allowed): `scripts\forensics\waveb-b2-db.mjs`, `scripts\forensics\waveb-b2-db2.mjs`. No file under the read-only roots was modified.

### 0.2 Headline verdicts
1. **The original's settings surface is effectively unreachable in Next.** Next exposes **no** settings route, no `/v1/settings*` endpoint, and zero JS reads of `settingssos` (command #5: only hit is a *comment* at `packages\api\src\pdf.mjs:17`). The vendored engine still **requires** `settingssos` and throws without it (`packages\engine\vendor\server\utils\renderls.js:148`), so Next prints with whatever the migrated doc happens to contain and cannot change it — 41 flag/field keys frozen. **VERIFIED (absence) / INFERRED (effect)**.
2. **The three largest dictionaries are gone from Next's API** (`NomDict` 29 728, `DiaChi` 7 727, `HoTen` 2 769 docs) while the other 12 kinds are read-only (`packages\api\src\app.mjs:617-618`). **VERIFIED**.
3. **All dictionary/resource write paths are missing** (Từ điển CRUD, Ngạch sớ CRUD, Bộ sớ sets, the visual lòng-sớ designer, per-template layout rules). Next `templates` is list/detail only, with the in-code note `Dữ liệu mẫu sớ chưa được nạp (migration P1)` (`packages\web\js\views\templates.js:86`). **VERIFIED**.
4. **"In danh sách" (list/batch printing) has no Next route and no Next UI.** Next's print model is one job = one template × one household (`packages\api\src\app.mjs:952`), with **no copies field** — the original's `nCopy` is dropped entirely. **VERIFIED**.
5. **"Dâng sao giải hạn" and "Cúng lễ đầu năm" survive as working server code but have no route, no UI and no print path in Next.** `packages\engine\vendor\server\utils\renderds.js` (591 B) still composes `renderDanhSachCungLeDauNam` / `renderDanhSachDangSaoGiaiHan` from `RenderTemplateService` + the `GenCungLeDauNam`/`GenDangSaoGiaiHan` builders, and `printing.js:196,202` still calls them; `engine/src/index.js:139 astro()` exposes the sao/hạn/bát-quái maths, and Next even displays it per person (`views\households.js:156-161`). Nothing in `app.mjs` exposes the list generation or its print. **VERIFIED**.
6. **Import (Excel) and backup/restore are missing in Next**; the original had both — backup via socket `dumpDb` + mongodump, import via socket `import-data` → `import_old_versions.js`. **VERIFIED**.
7. **Two "features" in the brief do not exist in the original at all**: *khóa/mở khóa sổ* and a *restore* code path (only a dead `checkrestores` collection). See §9.10. **VERIFIED (negative)**.
8. Next **adds** things the original never had: multi-tenant `tenants`/`users` + JWT auth, PWA install, a real Windows print agent (`PrintTo`), per-household cell overrides with `rev` conflict handling, print-job history UI, template sets/rules as first-class collections. **VERIFIED**.

### 0.3 Corrections to `FEATURE-INVENTORY-ORIGINAL.md` (do not re-trust its numbers)
- It states "60 route HTTP". Actual is **141 `app.*` lines** at `C:\Users\THHTP\vls247\src\server\router\router.js:36-141`. **VERIFIED**.
- It treats the Từ điển as one feature; it is **12 independently configured dictionary kinds** with distinct columns and ES index/docType (`src-renderer\app\containers\TaiNguyenPage\TabTuDien\config.js`). **VERIFIED**.
- It implies a settings feature exists in Next (listed as gap without evidence). Confirmed gap, now evidenced (§5, §0.1 cmd #5). **VERIFIED**.
- It does not mention that **15 of ~17 display toggles are commented out** in the original UI (they exist only as DB flags) — a fidelity trap for anyone "restoring" them in Next. **VERIFIED**, §5.1.

---

## 1. Inventory derivation (how the table below was produced)

Sources of user-facing surface in the original, all enumerated:
- **Routes** (7): `src-renderer\app\containers\App\index.js:64-71` — `/` splash, `/home`, `/thong-tin-so/:familyId`, `/settings`, `/tai-nguyen`, `/print`, `""` NotFound. **VERIFIED**.
- **Containers** (11 dirs) + **components** (SettingPage\TabTongQuan 8 files, 24 dialogs, Table\*, UI\*). **VERIFIED** by directory listing.
- **Backend routes** (141) `src\server\router\router.js:36-141`; **socket events** (6 families) `src\server\socket-io\index.js`; **models** (60 Mongoose) `src\server\models\*`. **VERIFIED**.
- **Dead-in-original code that nonetheless defines capability intent**: `containers\ChonInPage`, `containers\SettingPrint` (not routed), `SettingPage\TabTongQuan\NgayThang.js` (not rendered), `TaiNguyenPage\index.js:93-115` ES long-sớ search (not wired). Recorded as such rather than as shipped features. **VERIFIED**.

Next surface for comparison: 6 hash routes (`packages\web\js\main.js:18-31`), Fastify route block (`packages\api\src\app.mjs:65-1100`), engine API (`packages\engine\src\index.js:32-161`), print agent (`packages\print-agent\src\agent.mjs`). **VERIFIED**.

---

## 2. MATRIX A — Shell, navigation, app-level behaviour

| ID | Capability | Original (evidence) | Trigger / inputs / outputs | Next status | Next evidence |
|---|---|---|---|---|---|
| A1 | Splash + startup license gate | `containers\SplashScreen`; `App\index.js:64-71` route `/` | App launch → license check → `/home` | **MISSING (by design)** | No license client in Next; replaced by JWT login (`packages\web\js\views\auth.js`, `app.mjs:86-114`). Licensing is a separate audit (LICENSE-SERVICE-AUDIT.md). |
| A2 | DPI autodetection & persistence | `containers\App\index.js:53-59` measures a 1in×1in `#hidden` div, POSTs `settingsSoApi.saveSettingsSo({dpi})` | On mount → `settingssos.dpi` (measured 96 in DB) | **MISSING** | No `dpi` anywhere in `packages` (cmd #5). Browser/PDF path uses CSS mm; INFERRED no equivalent needed, but print scaling parity is unproven. |
| A3 | Route/nav shell (6 sections) | `App\index.js:64-71` | Click nav → route | **MODIFIED** | 6 routes but different set: `#/households, #/households/:id, #/templates, #/jobs, #/account, #/so/:templateId/:householdId?` (`packages\web\js\main.js:18-31`). No `/settings`, `/tai-nguyen`, `/print`. |
| A4 | Global toast/notification | `core\NotificationCenter` + `AlertDialog` | Any API/socket error | **EXACT (equivalent)** | `packages\web\js\ui.js` `toast()`; used in every view. |
| A5 | Unsaved-changes guard | `PrintPage\TabPreview.js:243-256` (`checkSaved`, "Các chỉnh sửa trên lòng sớ … chưa được lưu") | Navigate away with dirty preview | **MODIFIED** | `setLeaveGuard` + `armUnloadGuard` (`packages\web\js\main.js:7`, `views\households.js:5`). Exists for households; editor-side guard UNVERIFIED. |
| A6 | Fullscreen print dialog | `components\UI\Dialog\FullScreen.js` | Toolbar button | **MISSING** | No fullscreen view in `packages\web`; browser F11 only. |
| A7 | PWA / install-to-device | — | — | **ADDED** | `views\account.js:37-70` (install prompt, standalone detection). |
| A8 | Multi-tenant "mã thầy" isolation | — (single local DB) | — | **ADDED** | `tenants`/`users` collections in `vls2`; `views\account.js:32` shows `me.tenantId`; `app.mjs:114` `/v1/me`. |

**Counts:** 8 capabilities — EXACT 1 (A4), MODIFIED 2 (A3, A5), MISSING 3 (A1, A2, A6), ADDED 2 (A7, A8). Note A1 (licensing) is a deliberate product decision, not an oversight; it is tracked here only because it is user-visible (the original blocked use on expiry).

---

## 3. MATRIX B — Households (khách hàng / hộ gia đình)

| ID | Capability | Original (evidence) | Trigger / inputs / outputs | Next status | Next evidence |
|---|---|---|---|---|---|
| B1 | Household list w/ pagination | `Home\index.js:185 getDanhSachKhachHang(pageSize,pageNum,{active,groupId})` | Open `/home`; page size/page num; reads `khachhangs` | **EXACT** | `app.mjs:121` `GET /v1/households?limit&offset&q`; `web\js\api.js:174`. |
| B2 | Filter active vs deleted | `Home\index.js:201 searchOptions.active`; toolbar "Các hộ gia đình đã xóa" (`:389-422`) | Toggle → `active` flag query | **MISSING** | `app.mjs:121-200` has no `active` filter; `DELETE /v1/households/:id` (`:200`) is hard delete. No trash view in `main.js:18-31`. |
| B3 | Search households | `Home\index.js:202` → `ElasticSearchApi` (`/search-customers`, `router.js` ElasticSearch controller) | Type in search box; server-side ES | **PARTIAL / BROKEN promise** | UI says "Tìm hộ theo tên hoặc địa chỉ" (`views\households.js:21`) but API does `regex q` on **name only** (`app.mjs:121`). Address search silently returns nothing. **VERIFIED**. |
| B4 | Create household | `ThongTinSo\index.js:99-103 addOrUpdateCustomer({})` → uses returned id | "+ Thêm mới" (`Home\index.js:389-422`) | **EXACT (modified storage)** | `POST /v1/households` (`app.mjs:144`) + auto-created legacy mirror `ensureLegacyHousehold` (`app.mjs:160`). |
| B5 | Edit household | `ThongTinSo` 6 tabs (§4) | Tab edits, autosave per field | **MODIFIED** | `PATCH /v1/households/:id` (`app.mjs:175`); 7 tabs, see §4. |
| B6 | Delete single household | `Home\index.js:226-231` | Row action | **MODIFIED** | `DELETE /v1/households/:id` (`app.mjs:200`) — hard delete, no soft-delete/trash. |
| B7 | Bulk delete (multi-select) | `Home\index.js:237-242 deleteMany` → `cac-khach-hang` (`router.js`); selection via `changeTableSetting('selection')` | Multi-select rows → Xóa | **MISSING** | No `selectedIds`/bulk code in `views\households.js` (cmd on `selectedIds|bulk|xóa nhiều` → no hits). |
| B8 | Restore deleted households | `Home\index.js:295-301 updateCustomers({data:[{id,active:true}]})` | Toolbar "Khôi phục" | **MISSING** | No restore route (`app.mjs`), no UI. |
| B9 | Customer groups CRUD | `containers\Home\TabNhomHoGiaDinh` (7.3 KB) + `nhomkhachhangs` (2 docs) + routes `nhom-khach-hang` | Dialog "Quản lý nhóm"; create/rename/delete group | **MISSING** | No `nhomKhachHang`/`group` code in `packages\web\js` (cmd #5 area, `nhóm|group` → 0 hits). Collection exists in both DBs but is unread. |
| B10 | Add/remove household ↔ group | `Home\index.js:320 addCustomerIntoGroup`, `:330 deleteCustomerFromGroup`, `DialogAddFamilyToGroup:373-380` | Toolbar "Thêm vào nhóm"/"Xóa khỏi nhóm" | **MISSING** | Same as B9. |
| B11 | Group filter in list | `Home\index.js:162-165` query-string `groupId` | Pick group chip | **MISSING** | `app.mjs:121` supports no group parameter. |
| B12 | License expiry countdown + renew | `Home\index.js:137-143` (`restDate` from electron-store `ACTIVED_TIME`), `:255-274` POST `/renew-license`, "buy" button `:436` | On home load; expiry warning; buy flow | **MISSING** | No `/renew-license` route in `packages\api`; `views\account.js` has no license UI. Out of scope for behavioural parity but user-visible capability loss. |
| B13 | Per-field optimistic save on tab edits | `TabContainer` + Handsontable `TableControlledMode` | Edit cell → API call | **MODIFIED** | Explicit save buttons + `rev`/`CONFLICT` handling (`views\households.js` cells/override; `app.mjs:632-670`). |

**Counts:** 13 capabilities — EXACT 2, MODIFIED 3, PARTIAL/BROKEN 1, MISSING 7.

---

## 4. MATRIX C — Household detail tabs & data entry

Original: 6 tabs `ttc/tc/dc/cung/ct/gt` at `ThongTinSo\index.js:150-183` — Thông tin chung, Tín chủ–Gia quyến, Địa chỉ, Cúng, Chính tiến, Gia tiên. **VERIFIED** (also UI-SCREEN-CATALOG.md §2). Next: 7 tabs (`packages\web\js\views\households.js:232-238`, keys in order): `persons` Tín chủ, `addresses` Địa chỉ, `ceremony` Cung, `chung` Thông tin chung, `chinh-tien` Chính tiến, `gia-tien` Gia tiên, `sos` **Bản sớ**. **VERIFIED**. So all six original tabs exist (with "Cúng" rendered as "Cung" and a reordering that puts Tín chủ first), and **Bản sớ is a Next addition** (per-household browse of sớ/templates).

| ID | Capability | Original (evidence) | Inputs / validation / logic | Next status | Next evidence |
|---|---|---|---|---|---|
| C1 | Tín chủ (host) record | `ThongTinSo\NewTabTinChu` → `tinchus` via `tin-chu` routes | Name QN/Nôm, giới tính, tuổi âm | **MODIFIED** | `GET/POST/PATCH/DELETE` persons at `app.mjs:269-318`; UI `views\households.js:353-400` (tab `persons`, form `:385-392`); `api.js:179-181,200-202`. |
| C2 | Member name = **one "Họ tên" field** | `UI-SCREEN-CATALOG.md §2b`; `components\UI\Dialog\EditHoTen.js:39-42` | Single field `{qn, nom, htType}` | **MODIFIED — semantic risk** | Next stores `properName{surname,midname,lastname}`: form at `views\households.js:385` (`person = { properName: {}, … }`) and `:392` (`name="lastname"`), i.e. three separate inputs. Vietnamese/Nôm name assembly (đệm, tên thánh, họ) is now structural, so any word order the original allowed (4+ tokens, no họ) may be unrepresentable or reordered on render. Needs a render-diff test on e.g. "Nguyễn Thị Thanh Hương". **INFERRED risk, VERIFIED split.** |
| C3 | Quốc ngữ ↔ Nôm name editing dialog | `components\UI\Dialog\EditHoTen.js` per-row `{qn, nom, htType∈tên/họ}`, "Thêm từ", `saveMutipleHoTen` → `/ho-ten/save-nhieu-ho-ten` (router.js) | Multi-row bulk edit of tên/họ in both scripts; **no validation** (`EditHoTen.js:105-121`) | **MISSING** | No Nôm/QN paired editor; `HoTen` dict not even exposed (`app.mjs:617`). Next has only `lang` switch for output (`views\editor.js:11-13`). |
| C4 | Address records + address suggestions | `NewDiaChi`, `DiaChiContainer`, `diachicungs`; routes `dia-chi`, `suggest-dia-chi`, `preprocess-address`; `core\data\DiaChiDataManager` | Province/district/ward cascade; `translateAddress` normalises legacy text | **PARTIAL** | `app.mjs:365-399` addresses CRUD; `DonViHanhChinh` (97 docs) readable via `/v1/dict/DonViHanhChinh` (`:618`). No suggest/preprocess translation endpoint. |
| C5 | Cúng (ceremony) info + "Tùy chỉnh cúng" dialog | `NewTabCung` → `thongtincungs` (`cung` routes); `Dialog\DialogTuyChinhThongTinCung.js` | Ngày/giờ/nơi cúng per family | **PARTIAL** | `GET/PUT /v1/households/:id/ceremony` (`app.mjs:418-424`); no "tùy chỉnh" dialog, defaults come from frozen `settingssos.noiCungMacDinh/gioCungMacDinh/ngayCungMacDinh`. |
| C6 | Chính tiến (offerings) table | `NewTabChinhTien` → `chinhtiens` | Rows of lễ vật + số lượng | **EXACT (CRUD)** | `app.mjs:500-557` (GET/POST/PATCH/DELETE); `api.js:187-189,207-209`. |
| C7 | Gia tiên (ancestors) table with `tenGiaTien` + `noiAnTang` | `NewTabGiaTien` → `giatiens`; used by both bulk generators (`GenCungLeDauNam.js:14-20`) | Name + burial place | **EXACT (CRUD)** | `app.mjs:567-606`; `api.js:190,210-212`. |
| C8 | Dict-backed pickers: xưng hô, người đứng cúng, tuần cúng, tên mã, đơn vị mã, kinh trì tụng, nơi cúng | `components\UI\Input\MultipleSelect`; `suggestion-data` / `suggestion-data-type` routes; `TableAddKinhTung`, `TableAddTienMa` | Pick from dictionary; inline add new value | **PARTIAL** | `GET /v1/dict/:kind` (`app.mjs:618`) covers 12 kinds; **no inline create** from the picker and no `MultipleSelect` equivalent. |
| C9 | Data validation before save/print | `components\UI\Dialog\DialogValidateData.js`, `core\data\ValidateData.js` | Blocks incomplete family from printing (missing tín chủ name/address etc.) | **UNVERIFIED** | No `validate` module in `packages\web`; `app.mjs` validates request shape only (`printer` maxLength 200 at `:952`, paper enum at `:895`). Behaviour on incomplete household is unproven — flagged as a QA item, not a proven loss. |
| C10 | Tables built on Handsontable w/ undo-redo menu | `Table\TableControlledMode.js`, `TableSettings.js`, `core\UndoRedo.js` | Inline grid edit; right-click "Hoàn tác"/"Hủy hoàn tác" | **MISSING** (grid UX), **MODIFIED** (edit model) | Next uses plain forms/cards; no undo stack (cmd #5 → no `undo`/`LZString` hits). |
| C11 | Multi-household printing source (select many families) | `core\data\PrintDataManager.js getListFamilyIdPrint()`; used `PrintPage\index.js:146` | Checkbox families → print | **MISSING** | Print job API is single-household (`app.mjs:952` body `{templateId, householdId}`). |
| C12 | Persons astro view (sao/hạn/bát quái per person) | `Sao`/`VanHan`/`CungMenh` dicts; only surfaced through `Home\GenDangSaoGiaiHan.js` (`sao.qn`, `han.qn`, `batQuai.qn`) — no standalone per-person view | Indirect via generator | **MODIFIED (better)** | `GET /v1/households/:id/persons?astro=1` (`app.mjs:269` + `api.js:179`), `engine/src/index.js:139 astro()` → `{tuoiMu, sao, han, batQuai}`, rendered per person in `views\households.js:156-161` and fetched with `{astro:true}` at `:359`. Next shows astro inline; original showed it only inside the ceremonial list. **VERIFIED**. |

**Counts:** 12 capabilities — EXACT 3 (C6, C7, C12), MODIFIED 3 (C1, C2, C10), PARTIAL 3 (C4, C5, C8), MISSING 2 (C3, C11), UNVERIFIED 1 (C9).

---

## 5. MATRIX D — Tài nguyên (resources): dictionaries, Ngạch sớ, Bộ sớ, Lòng sớ

Original entry: `/tai-nguyen` (`App\index.js:64-71`) → `TaiNguyenPage\index.js:143-174`, six tabs. **VERIFIED**. Next: **no resources page**; nearest is `#/templates` (`views\templates.js`).

| ID | Capability | Original (evidence) | Inputs / validation / logic | Collections | Next status | Next evidence |
|---|---|---|---|---|---|---|
| D1 | 12 dictionary kinds, list + paginated table | `TabTuDien\config.js` (12 types, per-type columns, ES indexName/docType); `TabTuDien\index.js:669-670` | Open tab → per-kind table | `BaseDict` w/ `__t` | **PARTIAL** | `GET /v1/dict/:kind` (`app.mjs:617-618`) for 12 kinds; **no pagination** (returns whole kind, e.g. XungHo 279, TuanCung 18), no per-kind extra columns, no client search. |
| D2 | **Họ tên** dictionary | `TabTuDien` kind `hoten`; `ho-ten` + `save-nhieu-ho-ten`; 2 769 docs | CRUD per word pair QN/Nôm | `BaseDict.__t=HoTen` | **MISSING** | Not in `DICT_KINDS` (`app.mjs:617`). |
| D3 | **Địa chỉ** dictionary | kind `diachi`; `dia-chi`; 7 727 docs | CRUD | `BaseDict.__t=DiaChi` | **MISSING** | Same. |
| D4 | **Từ điển chung (Nôm)** | kind `nomdict`; 29 728 docs — the core Nôm vocabulary | CRUD | `BaseDict.__t=NomDict` | **MISSING** | Same. Biggest single data asset (29 728 entries) with no Next access path. |
| D5 | Dictionary create/update/delete | `AddEditTuDien.js`, `AddTuDien.js`; `tu-dien` POST/DELETE; ES reindex per kind | Dialog form → save → ES update | `BaseDict` | **MISSING** | `app.mjs:618` is GET-only (`dict` route: read). No POST/PATCH/DELETE for `/v1/dict`. |
| D6 | Ngạch sớ list + search | `TabNgachSo\index.js:30,154` (ES index `vlsngachso`), `:197` "Thêm" | Paginated table, filter | `BaseDict.__t=NgachSo` (145) | **PARTIAL (read only)** | `GET /v1/dict/NgachSo` (`app.mjs:617`); no search, no write. |
| D7 | Ngạch sớ create/edit with 4 role flags | `AddEditNgachSo.js:98-123` (chính / riêng / đấu sớ / cố định), fields `Tên ngạch sớ`, `Ngạch sớ quốc ngữ`, `Ngạch sớ nôm` (`:133-153`) | Dialog | `BaseDict` | **MISSING** | No write route; the 4 booleans are render-critical (drive `isHienNgachSoRieng`, `isInDauNghachSoRieng`). |
| D8 | Bộ sớ (template sets) CRUD | `TabTaoBoSo` (16 KB); routes `bo-so`, `cac-bo-so`, `them-long-so-vao-cac-bo`, `xoa-long-so-khoi-cac-bo` | Create set, drag lòng sớ in/out | `bosos` (26), each w/ `longSoTrongBo` | **PARTIAL** | `GET /v1/template-sets` + `GET /:id` (`app.mjs:776-788`); **no create/update/assign**. |
| D9 | Lòng sớ list (incl. filter by bộ sớ) | `TabTaoLongSo\ListLongSo`, `PaginationListLongSo`; `long-so` GET, `long-so/:lsId`, `long-so` DELETE | Browse 744 templates | `longsos` | **EXACT (list)** | `GET /v1/templates?q&limit&offset` (`app.mjs:719-743`), `views\templates.js`, `api.js:224`. |
| D10 | Lòng sớ **designer** (visual template editor) | `TabTaoLongSo` 23.6 KB + `SettingTemplate` 11.4 KB; `render-preview-mau-so`, `render-template`, `measure-template-num`; save gate `notifiSaveTemplate` (`TaiNguyenPage\index.js:138`) | Drag cells, edit Nôm text, preview, save | `longsos.lshtml`, cells config | **MISSING** | `templates.js:86` "Dữ liệu mẫu sớ chưa được nạp (migration P1)" — even *reading* template payload is degraded. No write route. **VERIFIED**. |
| D11 | Per-template layout rules (cài đặt lòng sớ) | `TaiNguyenPage\SettingTemplate` (11.4 KB) | Column widths, margins per template | `longsos` sub-docs | **PARTIAL (read)** | `GET /v1/templates/:id/rules` (`app.mjs:743`) + `/payload` (`:755`); no write. |
| D12 | Deleted lòng sớ view | `TaiNguyenPage\index.js:143-174` tab "Lòng sớ đã xóa" (`isGetLongSoDelete`) | Toggle deleted filter | `longsos` | **MISSING** | No `deleted` filter in `app.mjs:719`. |
| D13 | Long-template full-text search (ES) | `TaiNguyenPage\index.js:93-115` `vlslongso` index | Search box | `longsos` | **MODIFIED** | `q` regex on template name (`app.mjs:719`), not full text; no ES in Next at all (cmd #5). |
| D14 | Liêm luật sớ (762 docs) selection | `liemluatsos` (762) + routes `liem-luat-so`, `chon-liem-luat-so`, `chon-nhieu-liem-luat-so` | Chọn sớ cho hộ (case-by-case) | `liemluatsos` | **MISSING** | No `/v1/liem-luat*` in `app.mjs`; collection migrated but unread. |
| D15 | Global reindex of 19 models | `SettingPage\TabTongQuan\UpdateData.js:57-77` model list; `:123-133` socket `reindex` | Checkbox models → "Đánh chỉ mục" | `Elastic` (external) | **MISSING** | No ES client in `packages` (cmd #5); no reindex route/socket. |
| D16 | "Định nghĩa sao nặng" (star weight editing) | `DinhNghiaSaoNang.js:43`; routes `sao` GET/POST, `saveSaoXau` (`vendor\server\controllers\swagger\SettingsSo.js:56`) | Edit weights for 9 `Sao` + 8 `VanHan` docs | `BaseDict.__t=Sao/VanHan` | **MISSING** | No route; `Sao` docs readable only via generic `/v1/dict/Sao` (Sao is *not* in `DICT_KINDS` — `app.mjs:617`), so not even readable. |

**Counts:** 16 capabilities — EXACT 1 (D9), MODIFIED 1 (D13), PARTIAL 4 (D1, D6, D8, D11), MISSING 10 (D2, D3, D4, D5, D7, D10, D12, D14, D15, D16).

---

## 6. MATRIX E — Print (the app's reason to exist)

Original: `/print` → `PrintPage\index.js:91-113`, six tabs + 2 bulk-generator buttons (`:330-338`). **VERIFIED**.

| ID | Capability | Original (evidence) | Inputs / outputs | Next status | Next evidence |
|---|---|---|---|---|---|
| E1 | Template selection (lòng sớ + bộ sớ) | `PrintPage\index.js` tab 0; `TabSelectTemplate.js:29-31,136-171` (LongSoApi + BoSoApi + ES) | Multi-select templates; optional set | **PARTIAL** | Editor picks **one** template (`#/so/:templateId/:householdId`), `views\editor.js` template picker `:438-463`; no bộ sớ multi-select. |
| E2 | "Tùy chỉnh cúng" tab | `PrintPage\index.js` tab 1 → `DialogTuyChinhThongTinCung` | Per-print ceremony overrides (ngày/giờ/nơi) | **MISSING** | No print-time ceremony override; ceremony is stored per household (`app.mjs:418`). |
| E3 | Preview render | `TabPreview.js:185-198` `renderTemplate({longSoId,familyId,cellsConfigRuntime,contentLayoutRuntime,lsOrderNo,fresh})` | Live HTML preview | **EXACT (approach changed)** | `POST /v1/render/preview` (`app.mjs:801`), `views\editor.js` preview pane. |
| E4 | Preview zoom 0.1–2.0 | `TabPreview.js:205-217` (±0.05 steps) | Zoom buttons | **MODIFIED** | `views\editor.js:50,92-126` zoom 0.5–1.6, ±0.15. **Earlier note in my own draft ("no zoom") was wrong — corrected here.** |
| E5 | **Edit text in preview and save back to template** | `TabPreview.js:243-250` `checkSaved()/forceSave()`; guard text `:253-256`; template mutation | Typed corrections saved into the shared lòng sớ | **MODIFIED (replaced by overrides)** | Next replaced it with per-household overrides `PUT /v1/households/:id/overrides/:templateId` (`app.mjs:640-670`) w/ `rev` conflict — safer, but **not the same affordance**: no "fix the template itself from the preview". Capability delta is real. |
| E6 | Printer selection + refresh | `components\UI\Dialog\SelectPrinter.js:23-47`; `getListOnlinePrinters(refresh)`/`getAllPrinters` routes; `PrintersMonitor` | Dialog lists Windows printers, refresh button | **MISSING** | `printer` is a **free-text string** (`app.mjs:952`, maxLength 200). No enumeration; typo = silent failure at the agent. **VERIFIED**. |
| E7 | Copies (`nCopy`) | `PrintPage\index.js:159 nCopy: parseInt(nCopy,10)`; `SelectPrinter` default 1; `printing.js:72 printWorshipPaper(..., nCopies=1)` | Number input 1..N | **MISSING** | No copies field in `POST /v1/print/jobs` (`app.mjs:952`) nor in the agent (`print-agent\src\agent.mjs:57-95`). To print 3 copies the user must create 3 jobs. **VERIFIED**. |
| E8 | Multi-household × multi-template batch (Cartesian) | `PrintPage\index.js:130-167` (families × longSoIds → `printMultipleTemplates`) | Select N families and M templates → N×M jobs | **MISSING** | 1 job = 1 template × 1 household (`app.mjs:952`). |
| E9 | **"In danh sách"** (list print w/ pagination) | `PrintPage\index.js` tab 4; `SettingPrint\index.js:120 measureTemplateNum({shortUIDlongSos, familyIds})`; route `measure-template-num`; `renderds.js` | Prints a *table* of all selected households (not separate sớ), paginated | **MISSING** | No `/measure-template-num`, no list render route, no UI tab. Engine vendor still has `renderds.js` (`printing.js:13`) → re-addable but currently unreachable. **VERIFIED**. |
| E10 | "Sửa thông tin hộ gia đình" tab | `PrintPage\index.js` tab 5; `TabPreview.js:265 editFamilyInfo()` | Jump from print to household edit | **MODIFIED** | Managed by routing: `#/households/:id` + `setLeaveGuard`. Acceptable substitute. |
| E11 | Print progress (socket) | `socket-io\index.js:77 printing-progress`; `TabPreview.js:55-59` | Progress bar during print | **MODIFIED** | Job status polling: `GET /v1/print/jobs` (`app.mjs:1018`), `views\jobs.js`, `jobChip` in `ui.js`. |
| E12 | Print job history / retry | — (only in-memory `printingStatus`) | — | **ADDED** | `printJobs` collection, `views\jobs.js`, `POST /v1/print/jobs/:id/result` (`app.mjs:1079`). |
| E13 | Paper size selection (A3/A3s/long/super_long/A2/custom) | `CauHinhInSo.js:56-61,149-470` (global cấu hình in) | Radio + width/height per paper | **MODIFIED** | `render/pdf` accepts `paper∈A4|A3|A3s|long|super_long|A2` (`app.mjs:895`), default A3s; **no custom w/h**, and it's per-request, not persisted. |
| E14 | Margins / columns / globalPadding / flexDirection | `CauHinhInSo.js:104,121,139,496`; `cauHinhIn` in DB | Numeric margins (top 20, bottom 2, left 10, right 18 in DB), column display | **MISSING (no UI, no API)** | Frozen `cauHinhIn` in `settingssos` (value quoted §0/DB facts); `pdf.mjs:17` only copies paper *sizes*. Any adjustment requires editing Mongo by hand. **VERIFIED**. |
| E15 | DPI-aware print scaling | `App\index.js:53-59` + `settingssos.dpi` | — | **MISSING / N-A** | PDF path (`pdf.mjs`, Playwright) uses CSS mm; no `dpi` consumer. Parity of physical size UNVERIFIED. |
| E16 | Print-to-LAN printer (Windows driver) | `utils\printer.js` + `PrintersMonitor` (electron main) | Electron uses node printer lib | **MODIFIED (better)** | `packages\print-agent\src\agent.mjs:45-53` `Start-Process -Verb PrintTo`, claim/poll against `/v1/print/agent/claim` (`app.mjs:1039`). Explicitly avoids the untranslated `printer.dll` (`agent.mjs:44` comment). **VERIFIED**. |
| E17 | PDF export | — (print only) | — | **ADDED** | `POST /v1/render/pdf` (`app.mjs:895`), `views\editor.js:390-403` download. |

**Counts:** 17 capabilities — EXACT 1 (E3), MODIFIED 6 (E4, E5, E10, E11, E13, E16), PARTIAL 1 (E1), MISSING 7 (E2, E6, E7, E8, E9, E14, E15), ADDED 2 (E12, E17).

---

## 7. MATRIX F — Bulk ceremonial lists ("in cúng lễ đầu năm", "dâng sao giải hạn")

| ID | Capability | Original (evidence) | Logic / outputs | Next status | Next evidence |
|---|---|---|---|---|---|
| F1 | Generate "Cúng lễ đầu năm" list | `PrintPage\GenCungLeDauNam.js` + `render-cung-le-dau-nam` route; `Home\GenCungLeDauNam.js:3-…` builds per-family HTML card ("Gia đình tín chủ", "STT", "Địa chỉ", 2-col table Thành viên/Gia tiên from `giaQuyen[].ten`, `giaTien[].tenGiaTien`+`noiAnTang`) | Select families → server builds data → client builds HTML → dialog `openDialogInDanhSach` | **MISSING (server code present, unreachable)** | `packages\engine\vendor\server\utils\renderds.js` (591 B) survives intact: `renderDanhSachCungLeDauNam = renderCungLeDauNam(...) → genCungLeDauNam(...)`; imported by `printing.js:13`. No API route, no UI. **VERIFIED**. |
| F2 | Print that list | `PrintPage\index.js:198-213 printCungLeDauNam({familyIds, printerName, nCopy})`; route `print-cung-le-dau-nam` | Direct print of the list document | **MISSING (server code present)** | `printing.js:196` still calls `renderDanhSachCungLeDauNam(listFamiliesId)` inside the print path; no route exposes it. **VERIFIED**. |
| F3 | Generate "Dâng sao giải hạn" list | `PrintPage\GenDangSaoGiaiHan.js`; `Home\GenDangSaoGiaiHan.js:3-…` 7 columns: STT, Họ tên, Năm sinh (`namAm`), Tuổi (`tuoiAm`), Sao (`sao.qn`), Hạn (`han.qn`), Bát quái (`batQuai.qn`) | Requires per-person astro computation | **MISSING as a list; per-person data IS shown** | `renderds.js` `renderDanhSachDangSaoGiaiHan` + `printing.js:202`; astro maths at `engine/src/index.js:139`; per-person sao/hạn/bát quái displayed in `views\households.js:156-161` (§C12). **VERIFIED**. |
| F4 | Print that list | `PrintPage\index.js:214-227 printDangSaoGiaiHan`; route `print-dang-sao-giai-han` | — | **MISSING** | Same. |
| F5 | Config lists that drive the above | `settingssos.soTetNamCuNamMoi=[513,512,511,271,270,269,23,22,21]`, `soSaoLuonInSao=[507,265,17]`, `soDangSaoMoiNguoiMotLa=[496,254,7]` (long-sớ IDs by scenario) | Long-sớ IDs chosen automatically | **MISSING (frozen)** | No consumer of these keys in `packages` (cmd #5). If/when F1–F4 are rebuilt, these three arrays must be honoured or output silently changes. **VERIFIED**. |

**Counts:** 5 capabilities — all MISSING on the Next side; F3's *data* prerequisite exists.

---

## 8. MATRIX G — Settings (`/settings`) — the largest single gap

Original surface: `SettingPage\index.js:60-61` renders `TabTongQuan` only; layout `TabTongQuan\index.js:89-122`: col1 UpdateData + ImportBox + ThongTinCung, col2 HienThiSo + DinhNghiaSaoNang, col3 CauHinhInSo. `SettingFont` is **commented out** (`:101-104`). **VERIFIED**.

| ID | Capability | Original (evidence) | Persisted field(s) | Next status | Next evidence |
|---|---|---|---|---|---|
| G1 | Settings read/write API | `settings-so` GET/POST (`router.js`), `saveSettingsSo(prop,value)` single-field (`TabTongQuan\index.js:63-71`) | whole `settingssos` doc | **MISSING** | No `/v1/settings`; cmd #5 → 0 JS hits for `settingsso`/`isHien`/`fontChu`. |
| G2 | ~40 print-behaviour flags | DB keys enumerated (see below) | `isPrintAllInOne, isHienBanMenhSinh, isHienHanhCanh, isHienTinhQuan, isHienBatQuai, isHienVanHan, isNgatDongTinChu, isTinChuShortForm, isNgatDongDiaChi, isInSoTrong, isInDauNghachSoRieng, isHienXungHo, isDiaChiNuocNgoai, isHienTenGiaChu, isHienTenSo, isInNamCung, isInThangCung, isInNgayCung, isRutGonDiaChi, isRutGonSaoTuoi, isHienTenRutGon, isHienHuongDanSuDung, isGiuNguyenTuChuaDich, isNgatDongGiaTien, isHienNgachSoRieng, isTranslateNumber, isHienTenRutGon…` | **MISSING UI** (frozen values) | Engine still honours them: `renderls.js:137 isHienBanMenhSinh: true` defaults, `:148` throws if no settings doc. So the values matter for output, but Next can neither show nor change them. **VERIFIED (code) / INFERRED (effect on print)**. |
| G3 | Which flags the original UI actually exposed | `HienThiSo.js`: only `isHienNgachSoRieng` (:33-34) + "Dịch địa chỉ số thành chữ nho" (:37); **15 toggles commented out** (:41-105) | — | **MISSING (all)** | Important nuance: restoring "all toggles" would **not** be parity — original hid them. Parity = 2 toggles; the other ~38 are DB-only. **VERIFIED**. |
| G4 | Cấu hình in (paper, margins, columns, padding, direction) | `CauHinhInSo.js:104,121,139,496`; DB `cauHinhIn={paper:A3s,width:470,height:300,top:20,bottom:2,left:10,right:18,cpc:20,cpcqn:20,cpcsn:20,columnDisplay:flex,flexDirection:row,globalPadding:false,capitalize:capitalizeFirst,printingPriority:customer}` | `cauHinhIn` | **MISSING** | See E13/E14. `pdf.mjs:17` copies paper sizes only. |
| G5 | DPI measure/display | `App\index.js:53-59`, `CauHinhInSo.js:131` | `dpi` | **MISSING** | — |
| G6 | Default font (family + size) | `SettingFont.js:111`; UI commented out; DB `fontChuMacDinh` | `fontChuMacDinh` | **MISSING (also dead in original UI)** | No consumer in Next. |
| G7 | Thầy cúng identity (tên qn/nôm, pháp danh, loại) | `ThongTinCung.js:185,204`; `PhapDanhThayCung` dict (4 docs); `loaiThayCung` | `tenThayCung, loaiThayCung` | **PARTIAL (dict read only)** | `PhapDanhThayCung` is in `DICT_KINDS` (`app.mjs:617`) so readable; `tenThayCung`/`loaiThayCung` unreachable. |
| G8 | Default ceremony (ngày/giờ/nơi cúng) | `NgayThang.js:42-44`; **component not rendered by TabTongQuan** → CONFLICT: fields exist in DB and are consumed by render, but had no UI in the shipped page | `ngayCungMacDinh, gioCungMacDinh, noiCungMacDinh` | **MISSING** | `app.mjs:418-424` ceremony is per-household; global default frozen. **CONFLICT resolved as "DB-only in original too"**. |
| G9 | Printing priority (customer vs template) | DB `printingPriority:"customer"`, also duplicated inside `cauHinhIn.printingPriority` | `printingPriority` | **MISSING** | — |
| G10 | Backup folder path | DB `backupFolder:"D:\\"` | `backupFolder` | **MISSING** | No backup feature at all (§9). |
| G11 | Star-weight editing ("sao nặng") | `DinhNghiaSaoNang.js:43` + `sao`/`saveSaoXau` routes | `BaseDict.__t=Sao`(9)/`VanHan`(8) | **MISSING** | — |

**Counts:** 11 capabilities — PARTIAL 1, MISSING 10 (2 of which were already half-dead in the original: G6, G8).

---

## 9. MATRIX H — Data operations, search, import/export, backup, undo

| ID | Capability | Original (evidence) | Mechanism / output | Next status | Next evidence |
|---|---|---|---|---|---|
| H1 | Local DB backup | `UpdateData.js:135-147` → socket `dumpDb`; `socket-io\index.js:110-127` → `mongoService.dumpDB(path.join(LICENSE_FOLDER,'backup','vlsdb.gz'), VLS_DBNAME||'vls', MONGODB_PORT||7101)`; button "Sao lưu dữ liệu" (`:231`); result toast `:269-271` | Writes `vlsdb.gz` inside the licence folder | **MISSING** | No backup route/script in `packages`; no `mongodump` invocation (cmd #5 `backup` → 0 hits). Note: backup target is inside `LICENSE_FOLDER/backup`, i.e. **not** `backupFolder="D:\\"` — the DB field is decorative. **VERIFIED**. |
| H2 | Restore from backup | **No code path found.** `checkrestores` collection (11 docs, 2018) is `{_id,isRestored:true,createdAt,latestModified}`; command #4 grep for `restore|checkrestore` over `src\server\**` returned only `dumpDb` lines | — | **MISSING in both** | Restore is **not an original feature**; the `checkrestores` docs are leftovers from an older build (pre-2018) whose writer is no longer in source. Treat "local backup/restore" in the brief as *backup only* (H1) + external manual mongorestore. **VERIFIED (negative)**. |
| H3 | Import legacy data from Excel | `ImportBox.js:83` title "Nhập khẩu dữ liệu cũ"; hidden input accept `.xlsx,.xls` `:105-113`; `selectFile()` `:61-76` emits `import-data` w/ `file.path`; progress "Đang xử lý hộ thứ X trên tổng số Y hộ" `:100` | `src\server\utils\import_old_versions.js` (38.6 KB): `importData(filepath, progress)` `:869`, `class ImportData._importData` `:899`; payload from `socket-io\index.js:93` | **MISSING** | No xlsx parsing, no upload route in `packages\api`; `POST /v1/households` is one-at-a-time. **VERIFIED**. |
| H4 | Import progress channel | socket `import-data-progress` `{total, aggresiveCount}` (`socket-io\index.js:94-107`) | Live counter in ImportBox | **MISSING** | No websocket in Next; jobs use polling. |
| H5 | Reindex for search | `UpdateData.js:57-77,123-133`; disabled when `isElectron() && SEARCH_WITH_ES==='false'` (`:151`) | socket `reindex` → ES | **MISSING** | `reindex`/`elastic` 0 hits. |
| H6 | ElasticSearch endpoints | `search` + `search-customers` (`router.js:33` import `ElasticSearch`); `plugins\es`, `es\services.js` | `/search`, `/search-customers` | **MISSING** | No ES dependency in `packages`; search is Mongo regex (`app.mjs:121`). |
| H7 | Undo / redo in edit grids | `core\UndoRedo.js` (10 steps, JSON dedupe, `undo/redo/reset`); grids via Handsontable menu | Ctrl+Z / menu | **MISSING** | No undo stack (cmd #5 `undo` → 0 hits). Next mitigates with `rev` conflict detection (`app.mjs:632-670`), which prevents clobbering but is not undo. |
| H8 | Local UI state persistence (LZString/localStorage) | `core\data\LocalDataManager.js` (`compressToUTF16`/`decompressToUTF16`), per-machine UI state | Remembers filters/selection | **MODIFIED** | `session.save()` in `packages\web\js\api.js` (token+user) + `nav.js` leave guard; no LZString. PASS/FAIL unclear; cosmetic. |
| H9 | Restore-guard on first run (`isRestored`) | `checkrestores` writer absent → see H2 | — | **N-A** | Dead in original. |

### 9.10 Not-a-feature ledger (brief items the sources contradict)

| Brief item | Finding | Evidence | Tag |
|---|---|---|---|
| **Khóa / mở khóa sổ** ("lock/unlock the register") | **Does not exist in the original.** A decoded grep for `khoá|Khóa|lock|chốt` across `src-renderer\app` returns only CSS/`zIndex` hits; the 21 MB `main.prod.js` has **0** matches for "Khóa sổ" or "Mở khóa". The only "Khóa" string in the bundle is the dictionary column label `key:"Khóa tra cứu"` (`analysis\main.prod.js` line 163). No route, no socket event, no DB field. | commands in §0.1; route list `router.js:36-141` | VERIFIED (negative) |
| **Restore from backup** | No restore code path; see H2. The 11 `checkrestores` docs are 2018-era leftovers. | `waveb-b2-db2.mjs` output; grep in §0.1 cmd #4 | VERIFIED (negative) |
| **Ngày/giờ/nơi cúng defaults UI** | Component `NgayThang.js` exists (`:42-44`) but `TabTongQuan` never renders it; the fields are still in the DB and consumed by render → setting existed *without* a UI even in the original. | `TabTongQuan\index.js:89-122` vs `NgayThang.js` | CONFLICT → resolved as "DB-only in original too" |
| **Font default UI** | `SettingFont.js` is imported-path dead: parent has it commented out (`TabTongQuan\index.js:101-104`). | same | VERIFIED |
| **DPI-based layout** | `dpi` is measured and stored but the PDF path in Next is CSS-mm based; in the original it fed Electron window/print scaling. | `App\index.js:53-59`; `packages\api\src\pdf.mjs:17` | INFERRED |
| **ES long-sớ search on the resource page** | `TaiNguyenPage\index.js:93-115` defines `elasticSearchApi.search({indexName:'vlslongso'…})` but never wires it to the render output → dead in the original. Do not treat as a lost feature. | same | VERIFIED |

**Counts:** 9 capabilities — MODIFIED 1, MISSING 6, N-A/not-a-feature 2.

---

## 10. Matrix summary & scorecard

| Matrix | Capabilities | EXACT | MODIFIED | PARTIAL | MISSING | ADDED | UNVERIFIED | N/A |
|---|---|---|---|---|---|---|---|---|
| A Shell | 8 | 1 | 2 | 0 | 3 | 2 | 0 | 0 |
| B Households | 13 | 2 | 3 | 1 | 7 | 0 | 0 | 0 |
| C Detail tabs | 12 | 3 | 3 | 3 | 2 | 0 | 1 | 0 |
| D Resources/dict | 16 | 1 | 1 | 4 | 10 | 0 | 0 | 0 |
| E Print | 17 | 1 | 6 | 1 | 7 | 2 | 0 | 0 |
| F Ceremonial lists | 5 | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| G Settings | 11 | 0 | 0 | 1 | 10 | 0 | 0 | 0 |
| H Data ops | 9 | 0 | 1 | 0 | 6 | 0 | 0 | 2 |
| **Total** | **91** | **8 (9 %)** | **16 (18 %)** | **10 (11 %)** | **50 (55 %)** | **4 (4 %)** | **1 (1 %)** | **2** |

Reading: **55 % of original user-facing capabilities have no Next implementation**, concentrated in resourcing/settings/data-ops — i.e. everything the *thầy* uses to shape the output, as opposed to entering household data (which is largely covered). Next is better than the original in 4 places (JWT/multi-tenant, PWA, print agent + job history, PDF export) and equal in 8.

---

## 11. Defects found *within* the Next side (not coverage gaps)

| # | Defect | Evidence | Impact | Tag |
|---|---|---|---|---|
| N1 | Household search advertises address search but only matches name | UI `views\households.js:21`; API `app.mjs:121` (regex on name) | Users searching by address get false "no results" | VERIFIED |
| N2 | Template payload not migrated → editor/preview degraded | `views\templates.js:86` "Dữ liệu mẫu sớ chưa được nạp (migration P1)" | Core printing may be blocked depending on P1 state | VERIFIED (text) |
| N3 | Printer is a free-text string; no enumeration, no validation against existing queues | `app.mjs:952` (`printer` maxLength 200); agent fails at `printTo` if name unmatched (`agent.mjs:46`) | Silent print failure after a typo; error only surfaces in job result | VERIFIED |
| N4 | No copies count in job model | `app.mjs:952`; `print-agent\src\agent.mjs:57-95` | Printing 3 copies = 3 jobs (3× PDF render, 3× spool) | VERIFIED |
| N5 | `settingssos` is required by the engine but unreachable from API | `engine\vendor\server\utils\renderls.js:148` throws `SettingsSo chưa thiết lập cấu hình in mặc định!`; no `/v1/settings` | If the migrated doc is missing/corrupt, render fails with no UI remedy | VERIFIED (code) / INFERRED (runtime) |
| N6 | Dictionary endpoint returns whole kind, unpaginated | `app.mjs:618`; `NomDict`/`DiaChi` would be 29 728/7 727 rows if added naively | Adding the missing kinds without pagination would hang the browser | INFERRED (from counts) |
| N7 | Person name is structurally split (`surname/midname/lastname`) where original had one "Họ tên" | `views\households.js:392` (`name="lastname"`, `p.properName`), `:385` default `properName:{}` vs `EditHoTen.js:39-42` | Render-diff risk for multi-token / no-họ names — untested | INFERRED (needs a name render test) |

---

## 12. Prioritised remediation (smallest complete change first)

1. **Unblock printing parity (P0).** `GET/POST /v1/settings` reading/writing the existing `settingssos` doc (field-whitelist, no schema change), plus a `#/settings` view exposing exactly the 2 toggles the original showed (`isHienNgachSoRieng`, `isTranslateNumber`) and the `cauHinhIn` numbers. Reuses the migrated doc; ~1 route file + 1 view. Evidence basis: §8, N5.
2. **Copies + printer enumeration (P0).** Add `copies` (int 1–99) to `printJobs` and to the agent's `printTo` loop; add `GET /v1/printers` backed by `Get-Printer` on the agent host. Evidence: E6, E7, N3, N4.
3. **Restore write access to the 3 big dictionaries + CRUD (P1).** Extend `DICT_KINDS` (`app.mjs:617`) with `HoTen`, `DiaChi`, `NomDict`, add paginated list + POST/PATCH/DELETE for `/v1/dict/:kind` (**paginated from day one** — N6), then one generic dictionary screen. This unlocks C3 (QN↔Nôm editing) and D5/D7.
4. **"In danh sách" + the two ceremonial lists (P1).** `renderds.js` + `printing.js:196,202` already do the work server-side; add 3 thin routes (`/v1/render/list`, `/v1/render/list/cung-le-dau-nam`, `/v1/render/list/dang-sao-giai-han`) that loop households, honour `soTetNamCuNamMoi`/`soSaoLuonInSao`/`soDangSaoMoiNguoiMotLa`, and return one multi-page PDF; then a bulk-print UI reusing the job model with a `batchId`. Evidence: E8/E9, F1–F5. Also restore the `measure-template-num` pagination primitive (`SettingPrint\index.js:120`) for the list layout.
5. **Bulk select + soft delete + groups (P2).** `active` flag + `nhomKhachHangId` on `households`; `?active=` filter; `PATCH /v1/households/bulk`; trash view. Evidence: B2, B7, B8, B9–B11.
6. **Backup + import (P2).** `POST /v1/admin/backup` shelling `mongodump --gzip` into a configured folder (replace the hardcoded licence-folder path), and an xlsx import job reusing `import_old_versions.js` as a CLI (it is already a module with a `progress` callback, `import_old_versions.js:869`). Evidence: H1, H3.
7. **Fix N1 (and keep N2 visible) while in there.** Match the household `q` against address text too (or add a compound text index), and re-check that template payloads are actually loaded before promising the editor.

Explicitly **do not** rebuild: `checkrestores` (dead, H2), LZString local state (H8, cosmetic), DPI detection (A2, N/A for PDF path), classic Handsontable undo (H7 — replace with explicit `rev` conflict UI, already present).

---

## 13. Unverified / residual uncertainty (stated, not papered over)

- **Runtime parity of `settingssos` flags** is INFERRED from engine source (`renderls.js:137,148`) — I did not start the API or render a sớ, so "Next output matches original output given the same flags" is unproven.
- **C9 (validation before print)** — I found no `validate` module in Next but did not exercise an incomplete household through `render/preview`, so I cannot say whether bad data produces a wrong sớ or a blocked render.
- **Migration completeness (N2)** — `templates.js:86` claims template payloads are not loaded; whether `templates`/`templateRules` in `vls2` are actually empty was not queried (only counts of defined collections were taken, and `templates` was not printed). Flag for the data audit.
- **`hienThiSo` mapping CONFLICT**: `HienThiSo.js` consumes `settings.hienThiSo`, which does not exist in the doc (top-level `is*` keys do). Either a reducer composes it (not traced) or the component reads `undefined` and falls back — cosmetic, but it means the *original* toggle state may already have been unreliable.
- **`khachhangs` 266 (vls) vs 411 (vls2)**: consistent with Next creating a legacy mirror per new household (`app.mjs:160 ensureLegacyHousehold`), but I did not diff the extra 145 docs.
