# NEXT-UI-INVENTORY — kiểm kê UI bản port `vls247-next` (vanilla JS SPA) + API không có UI

Ngày lập: 2026-11-26. Phạm vi đọc: `packages/web/**`, `packages/api/src/{app,server,legacy,pdf}.mjs`, `packages/print-agent/**`,
`docs/forensics/ORIGINAL-VS-NEXT.md`, `docs/forensics/PHUC-THO-ACCEPTANCE.md`.

Nhãn bằng chứng dùng trong file:
- **VERIFIED** = đọc thấy trong file tại `file:line` (hoặc đếm bằng lệnh, output ghi kèm).
- **INFERRED** = suy ra từ code nhưng chưa chạy thử trong trình duyệt.
- **UNVERIFIED** = chưa kiểm được trong phạm vi read-only.

Đếm tự động (VERIFIED, `pwsh` + regex trên từng file, không sửa gì):

```
account.js     btn=2   a=0   select=0  input=0  dialog=0  table=0
auth.js        btn=2   a=0   select=0  input=3  dialog=0  table=0
editor.js      btn=13  a=4   select=3  input=4  dialog=1  table=0
households.js  btn=32  a=4   select=8  input=30 dialog=4  table=0
jobs.js        btn=4   a=1   select=0  input=0  dialog=1  table=0
templates.js   btn=4   a=1   select=1  input=2  dialog=1  table=0
ui.js (helper) dialog=2
```

Không có `<table>` nào trong toàn bộ web ⇒ mọi danh sách là `.list > .item` (div/button/a), **không có cột/sort theo cột**.

---

## 1. Bảng route của Next (hash router)

Nguồn: `packages/web/js/main.js:18-31` (mảng `ROUTES`), `main.js:68-126` (`route()`), `packages/web/js/nav.js:36-41` (`NAV_ITEMS`).

| # | hash (regex) | mount() | file:line | Tiêu đề hiển thị | Nút topbar (`#topbar-actions`) | Hành động chính |
|---|---|---|---|---|---|---|
| 1 | `#/households` | `mountHouseholds` | `packages/web/js/views/households.js:18` | "Hộ gia đình" (`main.js:19`; `index.html:30` là mặc định) | **không có** (`setActions('')` ở `main.js:108`) | tìm hộ (`#hh-search`), `+ Hộ mới`, mở hộ, `Tải thêm` |
| 2 | `#/households/([0-9a-f]{24})` | `mountHousehold` | `households.js:241` | tên hộ (`households.js:254`) | **1 link**: `.btn.btn-primary.btn-sm[data-pick-template]` "Soạn sớ" (`households.js:255`) | sửa tên/địa chỉ hộ, 7 tab con, xoá hộ. `depth:2` (`main.js:20`) ⇒ có nút ← (`#btn-back`, `main.js:47-51`) |
| 3 | `#/templates` | `mountTemplates` | `templates.js:9` | "Lòng sớ" (`main.js:21`) | không có (`templates.js:10`) | tìm lòng sớ, lọc theo bộ sớ, `Tải thêm`, chọn hộ để soạn |
| 4 | `#/jobs` | `mountJobs` | `jobs.js:29` | "Việc in" (`jobs.js:30`) | không có (`jobs.js:31`) | lọc theo trạng thái (chip), mở chi tiết job, tải PDF |
| 5 | `#/account` | `mountAccount` | `account.js:10` | "Tài khoản" (`account.js:11`) | không có (`account.js:13`) | cài PWA, đăng xuất |
| 6 | `#/so/([0-9a-f]{24})` (không có tid) | `mountEditor` → `picker()` | `editor.js:16`, `editor.js:449` | "Chọn lòng sớ" (`editor.js:450`) | không có (nhánh picker không gọi `setActions`) | tìm lòng sớ, chọn → `go('#/so/:hid/:tid')` |
| 7 | `#/so/([0-9a-f]{24})/(\d+)` | `mountEditor` | `editor.js:16` | `tpl.name` (`editor.js:41`) | **2 link**: "Hộ" + "Việc in" (`editor.js:43-44`) | 4 tab: Xem sớ / Ô chữ / Dữ liệu / In–PDF. `depth:3` ⇒ có ← |
| — | *không phải hash route*: đăng nhập | `mountAuth` | `auth.js:7` (draw `auth.js:14`) | "Đăng nhập · VLS247" (`main.js:64`) | — | login / register (chuyển mode bằng `#auth-switch` `auth.js:57`) |

Ghi chú router (VERIFIED):
- Không khớp route nào ⇒ `location.replace('#/households')` (`main.js:72-76`).
- Hash lạ/khoá route ⇒ `history.replaceState` để trả URL (`main.js:87-91`).
- View có thể trả `cleanup` (`main.js:96`, `:119`).
- Nav hiển thị 4 mục cố định `NAV_ITEMS` (`nav.js:36-41`), render đồng thời sidebar desktop `#nav-desktop` và bottomnav mobile `#nav-mobile` (`nav.js:47-53`).
- Shell: `#shell` (index.html:18), topbar sticky (`index.html:28-32`), `#main` tabindex=-1 (`index.html:33`), `#toasts` aria-live (`index.html:41`), `#offline-bar` (`index.html:16`), skip-link (`index.html:15`).

---

## 2. Thành phần theo từng view

### 2.1 Đăng nhập / đăng ký — `auth.js`
| Thành phần | Selector / DOM | Hành động | API |
|---|---|---|---|
| khung | `#view-login` (index.html:17), `.auth-wrap > .auth-card` (`auth.js:16-17`) | ẩn `#shell` (`auth.js:11-12`) | — |
| email | `#email[name=email][type=email][required]` (`auth.js:29`) | validate rỗng (`auth.js:64-68`) | — |
| mật khẩu | `#password[name=password][required][minlength=8]` (`auth.js:34`) | idem | — |
| nhập lại MK | `#password2` trong `#confirm-field` (`auth.js:38-41`), chỉ hiện ở mode register | so khớp (`auth.js:69-74`) | — |
| lỗi inline | `#auth-err[role=alert]` (`auth.js:42`) | hiện lỗi server/mất mạng (`auth.js:84-88`) | — |
| nút submit | `#auth-submit.btn.btn-primary.btn-block` (`auth.js:43`) | `busy()` khoá nút (`auth.js:75`) | `POST /v1/auth/login` (`auth.js:77`), `POST /v1/auth/register` (`auth.js:78`) |
| nút đổi mode | `#auth-switch` (`auth.js:46`) | vẽ lại form (`auth.js:57`) | — |
| autofocus | `#email` sau 30ms (`auth.js:92`) | — | — |

### 2.2 Danh sách hộ — `households.js:18-142`
| Thành phần | Selector / DOM | Hành động | API |
|---|---|---|---|
| ô tìm | `#hh-search[type=search]` (`households.js:21`), debounce 300ms (`:121-127`) | `query` → tải lại từ đầu | `GET /v1/households?limit&offset&q` (`:44`) |
| đếm | `#hh-count.small.muted` (`households.js:24`) | `"{n} hộ"` / `"{n} hộ khớp \"q\""` (`:59`) | — |
| nút tạo | `.btn.btn-primary.btn-sm[data-new-household]` (`households.js:25`), cũng xuất hiện trong empty state (`:56`) | mở modal `#new-hh-form` (`:73-119`) | `POST /v1/households` (`:107`) |
| danh sách | `#hh-list` → `.list > a.item[data-household-item][data-id]` (`:10`, `:51-52`) | đi `#/households/:id` | — |
| tải thêm | `#hh-more` (`households.js:28`, ẩn/hiện `:60`) | `load(true)` (`:128`) | `GET /v1/households` offset+40 |
| thử lại | `[data-retry]` (`ui.js:105`) | `load(false)` (`:129-131`) | — |
| loading | `.skel` 5 dòng (`:27`, `ui.js:90`) | — | — |
| empty | `emptyState()` (`ui.js:93`) | — | — |

### 2.3 Chi tiết hộ — `households.js:241-1028`
| Thành phần | Selector / DOM | Hành động | API |
|---|---|---|---|
| form hộ | `#hh-form` (`:260`) gồm `#hh-name` (`:263`), `#hh-address` (`:267`) | submit → lưu; `input` → `markDirty(true)` (`:313`) | `PATCH /v1/households/:id` (`:304`) |
| lưu hộ | `button[data-save-household][type=submit]` (`:273`) | `busy()`; validate tên rỗng → toast (`:300-301`) | idem |
| meta | `.tiny.muted` số tín chủ + `relTime(updatedAt)` (`:270`) | — | — |
| xoá hộ | `button[data-del-household]` (`:272`) | `confirmDanger()` (`:316`) → về danh sách | `DELETE /v1/households/:id` (`:323`) |
| topbar | `a[data-pick-template]` (`:255`) | đi `#/so/:id` | — |
| tabs | `.tabs > button.tab[role=tab][data-tab]` (`:279-281`, 7 tab ở `TABS` `:231-239`) | `renderTab()` (`:342-351`) | — |
| guard dirty | `setLeaveGuard` + `window.onbeforeunload` (`:291-294`) | dialog "Còn thay đổi chưa lưu" (`main.js:79-92`) | — |

Tab **Tín chủ** (`renderPersons` `:354-380`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| thêm | `.btn.btn-primary.btn-sm[data-add-person]` (`:357`, `:364`) | mở modal `#pf` | `POST /v1/households/:id/persons` (`:472`) |
| dòng | `div.item[data-person-item][data-id][data-rev]` (`:147`) | — | `GET /v1/households/:id/persons?astro=1` (`:359`) |
| sửa | `button[data-edit-person]` (`:164`) | modal `#pf` prefill | `PATCH /v1/persons/:id` (`:473`) |
| xoá | `button[data-del-person].btn-danger` (`:165`) | `confirmDanger` (`:491`) | `DELETE /v1/persons/:id?rev=` (`:498`), fallback `?force=true` (`:510`) |
| nhãn | `.chip.chip-seal` chủ hộ (`:150`), `.chip` "không in" (`:151`), `.item-sub` sao/hạn/bát quái (`:156-162`) | — | — |

Tab **Địa chỉ** (`:524-561`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| thêm | `[data-add-address]` (`:527`, `:537`) | mở `#af` | `POST /v1/households/:id/addresses` (`:630`) |
| dòng | `div.item[data-address-item][data-id][data-rev]` (`:169`) | — | `GET /v1/households/:id/addresses` (`:530`) |
| sửa / xoá | `[data-edit-address]` (`:176`), `[data-del-address]` (`:177`) | modal / confirm | `PATCH /v1/addresses/:id` (`:631`), `DELETE /v1/addresses/:id?rev=` (`:549`) |

Tab **Cung** (`:645-704`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| ngày cúng | `#cf-ngay[name=ngayCung][type=date]` (`:668`) | — | — |
| giờ cúng | `#cf-gio[name=gioCung]` (`:670`) | text tự do, `maxlength=40` | — |
| nơi cúng | `#cf-noi[name=noiCungId]` select từ dict `NoiCung` (`:672`, `:652`) | — | `GET /v1/dict/NoiCung` |
| tuần cúng | `#cf-tuan[name=tuanCungId]` dict `TuanCung` (`:674`) | — | `GET /v1/dict/TuanCung` |
| ngạch sớ 1/2 | `#cf-ngach1`, `#cf-ngach2` dict `NgachSo` (`:676-678`) | — | `GET /v1/dict/NgachSo` |
| lưu | `button[data-save-ceremony][type=submit]` (`:680`) | `busy`; CONFLICT → toast (`:698-700`) | `GET /v1/households/:id/ceremony` (`:650`), `PUT .../ceremony` (`:695`) |

Tab **Thông tin chung** (`:707-764`): `#cmf` chứa bảng dòng động `makeRows()` cho tiền mã (`tienMaChung`) và kinh (`kinhChung`) —
input `input[data-f][data-i]`, select `select[data-f][data-i]`, thêm `button[data-add]` (max 6 dòng mặc định `makeRows:184`), xoá `button[data-rm]`.
Lưu: `button[data-save-common][type=submit]` (`:746`) → `PUT /v1/households/:id/common` (`:755`); nạp `GET .../common` (`:713`) + `GET /v1/dict/{TenMa,DonViMa,KinhTriTung}` (`:714-716`).

Tab **Chính tiến** / **Gia tiên** (`renderRites` `:769-799`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| thêm | `[data-add-rite]` (`:776`, `:787`) | modal `#rf` | `POST .../chinh-tien` (`:945`) / `POST .../gia-tien` (`:946`) |
| dòng | `div.item[data-rite-item][data-id][data-rev]` (`:802`) | — | `GET .../chinh-tien` hoặc `GET .../gia-tien` (`:770`, `:779`) |
| sửa | `[data-edit-rite]` (`:812`) | modal `#rf` | `PATCH .../chinh-tien/:rid` (`:947`) / `PATCH .../gia-tien/:rid` (`:948`) |
| xoá | `[data-del-rite]` (`:813`) | confirm + CONFLICT→force (`:975-988`) | `DELETE .../chinh-tien/:rid` (`:970`,`:979`), `.../gia-tien/:rid` (`:971`,`:980`) |

Tab **Bản sớ** (`renderSos` `:994-1021`): `a.btn[href=#/so/:id]` ("+ Soạn sớ", `:1004`); 4 mẫu đầu tiên dạng
`a.item[href=#/so/:id/:tid]` (`:1009`); **dữ liệu lấy từ `GET /v1/templates?limit=8`** (`:997`) — không phải danh sách bản sớ đã lưu của hộ (xem §8, sai ngữ nghĩa nhãn "Mẫu sớ đang dùng").

### 2.4 Danh sách lòng sớ — `templates.js:9-181`
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| tìm | `#tpl-search` (`:13`), debounce 300 (`:99-106`) | lọc server-side | `GET /v1/templates?limit=40&offset&q` (`:73`) |
| chọn bộ sớ | `#tpl-set` (`:15`) nạp `option` từ `API.templates.sets` (`:38-48`) | `change` → nạp bộ (`:107-116`) | `GET /v1/template-sets?limit=60` (`:39`), `GET /v1/template-sets/:id` (`:67`) |
| ghi chú bộ | `#tpl-set-note > .notice.small` (`:114`) | — | — |
| đếm | `#tpl-count` (`:18`, `:89`) | — | — |
| danh sách | `#tpl-list` → `button.item[data-template-item][data-id]` (`:51`) | mở modal chọn hộ (`:125`) | — |
| tải thêm | `#tpl-more` (`:22`, ẩn khi đang lọc bộ sớ `:90`) | `load(true)` (`:117`) | — |
| modal chọn hộ | `dialog` tự tạo (`:126-138`): `#pk-q` (`:130`), `#pk-list` (`:131`), `#pk-cancel` (`:134`), `#pk-new` link `#/households` (`:175`) | chọn hộ → `go('#/so/:hid/:tid')` (`:160`) | `GET /v1/households?limit=20&q` (`:145`) |

### 2.5 Soạn sớ — `editor.js`
Header/tabs: `.tabs > button.tab[role=tab][data-tab]` 4 tab (`editor.js:65-70`); banner `.notice.small` tên hộ + tên sớ (`:62-64`).

Tab **Xem sớ** (`renderPreview` `:85-174`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| ngôn ngữ | `#ed-lang` 3 lựa chọn `LANGS` (`:10-14`, `:89`) | đổi → force render (`:146-150`) | `POST /v1/render/preview` (`:157`) |
| zoom | `button[data-zoom=out|in]` (`:92`,`:94`) + `#ed-zoom` (`:93`) | ±0.15, clamp 0.5–1.6 (`:141`) | — |
| cập nhật | `#ed-refresh` (`:95`) | `renderPreview({force:true})` (`:145`) | idem |
| iframe | `#ed-iframe.preview-frame[sandbox="allow-same-origin allow-scripts"]` (`:107`) | `srcdoc` + `applyPaperBackground()` (`:111-127`), `applyZoom()` (`:128-137`) | — |
| lỗi rỗng | `errorBox` với `HOUSEHOLD_EMPTY` (`:166-171`) | — | — |

Tab **Ô chữ** (`renderCells` `:176-268`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| chọn tờ | `#cel-w` (`:180`), option "(chỉ đọc) — N ô" (`:206-212`) | đổi tờ → `paintCells` (`:256-259`) | — |
| tìm ô | `#cel-q` (`:181`), debounce 200 (`:260-266`) | lọc client theo `qn`/`nom` (`:233-235`) | — |
| ghi chú | `#cel-note` (`:183`, nội dung `:236-238`) | cảnh báo ô cố định | — |
| danh sách ô | `.cell-list > button.cell-row[data-cell][data-static]` (`:240-249`) | mở modal `#cef` (`:270`) | `GET /v1/households/:id/templates/:tid/cells` (`:199`), `GET .../overrides/:tid` (`:200`) |
| cờ riêng | `.cell-flag` "riêng" (`:246`) | — | — |
| lưu ô | `#ce-save` (modal) (`:302`) | rỗng cả 2 → xoá override (`:314`) | `PUT .../overrides/:tid` (`:318`) |

Tab **Dữ liệu** (`renderData` `:352-384`): **chỉ đọc** — danh sách `.item` tín chủ (`:366`), `dl.kv` ngày/giờ cúng (`:374-377`);
nút duy nhất là link `a.btn.btn-sm[href=#/households/:id]` "Sửa dữ liệu hộ" (`:363`).
API: `GET /v1/households/:id/persons` + `GET /v1/households/:id/ceremony` (`:355`).

Tab **In / PDF** (`renderOutput` `:386-433`):
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| khổ giấy | `#ed-paper` từ `API.PAPERS` (`api.js:275-281`, `editor.js:392-394`) | gán `state.paper` (`:403-405`) | — |
| tải PDF | `#ed-pdf` (`:396`) | `busy` → `downloadBlob` (`:415`) | `POST /v1/render/pdf` (`:409`) |
| tạo lệnh in | `#ed-print.btn-primary` (`:397`) | toast + `go('#/jobs')` (`:426-427`) | `POST /v1/print/jobs` (`:425`) |

Màn **picker** khi vào từ hộ (`editor.js:449-488`): `#pk-search` (`:454`, debounce 250 `:479-485`), `#pk-list > a.item[href=#/so/:hid/:tid]` (`:467`);
API `GET /v1/templates?limit=30&q` (`:462`). Không có nút tạo hộ mới tại đây.

### 2.6 Việc in — `jobs.js:29-149`
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| lọc trạng thái | `.chips > button.chip-btn[data-status][aria-pressed]` 6 mục `FILTERS` (`:12-19`, `:39-41`) | đổi `status` → `load()` (`:97-103`) | `GET /v1/print/jobs?status=` (`:75`) |
| gợi ý | `.notice.small` link `#/templates` (`:42`) | — | — |
| dòng job | `button.item[data-job]` (`:58`) | mở modal chi tiết (`:68`) | — |
| chip trạng thái | `.chip.chip-{queued,claimed,printed,simulated,failed}` (`ui.js:84-88`, nhãn `ui.js:76-82`) | — | — |
| tự làm mới | `setTimeout(5000)` chỉ khi có job queued/claimed (`:90-95`) | — | `GET /v1/print/jobs` |
| modal job | `dialog` (`:107-141`): `dl.kv` (`:111-119`), `pre.mono.err` (`:121`), `#jb-pdf` (`:125`) | tải PDF (`:134`) | `GET /v1/print/jobs/:id/pdf` |
| empty | `emptyState` (`:50-53`) | — | — |

### 2.7 Tài khoản — `account.js:10-87`
| Thành phần | Selector | Hành động | API |
|---|---|---|---|
| thẻ danh tính | `.card` + `dl.kv` email/role/tenantId (`:28-35`) | — | `GET /v1/me` (`:17`) |
| cài PWA | `#ac-install` (`:37`), `#ac-install-btn` (`:40`), `#ac-install-hint` (`:40`) | `prompt()` (`:59-70`) | — (dùng `window.__vlsInstall` `main.js:204-216`) |
| đăng xuất | `#ac-logout.btn.btn-danger` (`:46`) | dialog xác nhận (`:73-79`) → `session.clear()` + reload (`:80-83`) | — (không có API logout) |

---

## 3. Toàn bộ route API trong `packages/api/src/app.mjs` (48) + tĩnh trong `server.mjs` (3)

Đếm: `grep -nE "^\s*(app|r|router)\.(get|post|put|patch|delete)\("` → **48 match** trong `app.mjs`.
Cột "UI" = có lời gọi từ `packages/web` (ghi `file:line` phía web); "HIDDEN" = không có UI nào gọi.

| # | Method + path | app.mjs:line | Auth | UI gọi (file:line web) | Trạng thái |
|---|---|---|---|---|---|
| 1 | GET `/health` | 65 | public | `js/main.js:170` (probe mạng) | CÓ UI |
| 2 | POST `/v1/auth/register` | 86 | public | `js/views/auth.js:78` | CÓ UI |
| 3 | POST `/v1/auth/login` | 104 | public | `js/views/auth.js:77` | CÓ UI |
| 4 | GET `/v1/me` | 114 | user | `js/views/account.js:17`, `js/main.js:243` | CÓ UI |
| 5 | GET `/v1/households` | 121 | user | `households.js:44`, `templates.js:145` | CÓ UI |
| 6 | POST `/v1/households` | 144 | user | `households.js:107` | CÓ UI |
| 7 | GET `/v1/households/:id` | 166 | user | `households.js:248`, `editor.js:23` | CÓ UI |
| 8 | PATCH `/v1/households/:id` | 175 | user | `households.js:304` | CÓ UI (field `active` không có UI — xem §9) |
| 9 | DELETE `/v1/households/:id` | 200 | user | `households.js:323` | CÓ UI |
| 10 | GET `/v1/households/:id/persons` | 287 | user | `households.js:359`, `editor.js:355` | CÓ UI |
| 11 | POST `/v1/households/:id/persons` | 301 | user | `households.js:472` | CÓ UI |
| 12 | PATCH `/v1/persons/:id` | 317 | user | `households.js:473` | CÓ UI |
| 13 | DELETE `/v1/persons/:id` | 337 | user | `households.js:498`, `:510` | CÓ UI |
| 14 | GET `/v1/households/:id/addresses` | 384 | user | `households.js:530` | CÓ UI |
| 15 | POST `/v1/households/:id/addresses` | 391 | user | `households.js:630` | CÓ UI |
| 16 | PATCH `/v1/addresses/:id` | 400 | user | `households.js:631` | CÓ UI |
| 17 | DELETE `/v1/addresses/:id` | 418 | user | `households.js:549` | CÓ UI |
| 18 | GET `/v1/households/:id/ceremony` | 437 | user | `households.js:650`, `editor.js:355` | CÓ UI |
| 19 | PUT `/v1/households/:id/ceremony` | 443 | user | `households.js:695` | CÓ UI |
| 20 | GET `/v1/households/:id/common` | 495 | user | `households.js:713` | CÓ UI |
| 21 | PUT `/v1/households/:id/common` | 501 | user | `households.js:755` | CÓ UI |
| 22 | GET `/v1/households/:id/chinh-tien` | 519 | user | `households.js:770`→`779` | CÓ UI |
| 23 | POST `/v1/households/:id/chinh-tien` | 526 | user | `households.js:945` | CÓ UI |
| 24 | PATCH `/v1/households/:id/chinh-tien/:rid` | 551 | user | `households.js:947` | CÓ UI |
| 25 | DELETE `/v1/households/:id/chinh-tien/:rid` | 576 | user | `households.js:970`, `:979` | CÓ UI |
| 26 | GET `/v1/households/:id/gia-tien` | 586 | user | `households.js:770`→`779` | CÓ UI |
| 27 | POST `/v1/households/:id/gia-tien` | 593 | user | `households.js:946` | CÓ UI |
| 28 | PATCH `/v1/households/:id/gia-tien/:rid` | 609 | user | `households.js:948` | CÓ UI |
| 29 | DELETE `/v1/households/:id/gia-tien/:rid` | 625 | user | `households.js:971`, `:980` | CÓ UI |
| 30 | GET `/v1/dict/:kind` | 637 | user | `households.js:391,392,652,653,654,714,715,716,828-834` | CÓ UI |
| 31 | GET `/v1/households/:id/overrides/:templateId` | 651 | user | `editor.js:200`, `:336` | CÓ UI |
| 32 | PUT `/v1/households/:id/overrides/:templateId` | 659 | user | `editor.js:318` | CÓ UI |
| 33 | DELETE `/v1/households/:id/overrides/:templateId` | 689 | user | — (khai báo `api.js:195` `dropOverride` **không nơi nào gọi**) | **HIDDEN** |
| 34 | GET `/v1/households/:id/templates/:templateId/cells` | 699 | user | `editor.js:199` | CÓ UI |
| 35 | GET `/v1/templates` | 738 | user | `templates.js:73`, `editor.js:462`, `households.js:997` | CÓ UI |
| 36 | GET `/v1/templates/:id` | 752 | user | `editor.js:34` | CÓ UI |
| 37 | GET `/v1/templates/:id/rules` | 762 | user | — (khai báo `api.js:229`; chỉ `tests/api/api.test.mjs:525,532`, `scripts/dev/smoke-p21.mjs:20`) | **HIDDEN** (chỉ test/script) |
| 38 | GET `/v1/templates/:id/payload` | 774 | user | — (`api.js:230`; chỉ `tests/api/api.test.mjs:537,546`, `scripts/dev/smoke-p21.mjs:21-22`) | **HIDDEN** (chỉ test/script) |
| 39 | GET `/v1/template-sets` | 795 | user | `templates.js:39` | CÓ UI |
| 40 | GET `/v1/template-sets/:id` | 807 | user | `templates.js:67` | CÓ UI |
| 41 | POST `/v1/render/preview` | 820 | user | `editor.js:157` | CÓ UI |
| 42 | POST `/v1/render/pdf` | 914 | user | `editor.js:409` | CÓ UI |
| 43 | POST `/v1/print/jobs` | 971 | user | `editor.js:425` | CÓ UI |
| 44 | GET `/v1/print/jobs` | 1037 | user | `jobs.js:75` | CÓ UI |
| 45 | GET `/v1/print/jobs/:id` | 1049 | user | — (`api.js:270` `print.job()` không nơi nào gọi) | **HIDDEN** |
| 46 | POST `/v1/print/agent/claim` | 1058 | agent token | — (`packages/print-agent/src/agent.mjs:58`; `tests/print/agent.test.mjs:120,123,126,167`; `tests/web/journeys.test.mjs:231`) | **HIDDEN** (agent CLI) |
| 47 | GET `/v1/print/jobs/:id/pdf` | 1069 | agent hoặc user | `jobs.js:134` (+ agent `agent.mjs:64`, `tests/e2e/edit-flow.test.mjs:229,240`) | CÓ UI |
| 48 | POST `/v1/print/jobs/:id/result` | 1098 | agent token | — (`agent.mjs:90,97`; `tests/e2e/edit-flow.test.mjs:249`) | **HIDDEN** (agent CLI) |

Route tĩnh (không phải API dữ liệu) — `packages/api/src/server.mjs`:
| Method + path | server.mjs:line | Ai dùng |
|---|---|---|
| GET `/` | 94 | `index.html` khi mở app; SW cache `'/'` (`sw.js:11,66`) |
| GET `/sw.js` | 95 | `navigator.serviceWorker.register('/sw.js')` (`main.js:221`) |
| GET `/w/*` | 96 | `<link rel=stylesheet href=/w/app.css>` (`index.html:12`), `<script src=/w/js/main.js>` (`index.html:42`), icon (`index.html:10-11`) |

Ghi chú §3 (VERIFIED):
- `print-agent` **không** có UI: chỉ CLI (`agent.mjs:106-127`, tham số `--api --token --tenant --out --printer --dry-run --once --interval`).
- `api.js` khai báo 4 hàm không được dùng: `households.dropOverride` (`api.js:195`), `templates.rules` (`:229`), `templates.payload` (`:230`), `print.job` (`:270`); `dict.kinds` (`api.js:237-248`) cũng không nơi nào đọc và **thiếu 2 kind** so với server (`DonViMa`, `NguoiDungCung` — `app.mjs:636`) dù views gọi trực tiếp 2 kind này.

---

## 4. Modal / dialog hiện có

Cơ chế chung: **`<dialog>` native** (`ui.js:20-47` `dialog()`, `:50-58` `openSheet()`); CSS `dialog` + `::backdrop` (`app.css:350-366`); mobile ≤719px biến thành bottom-sheet (`app.css:359-366`).
`openSheet()` **không được dùng ở đâu** (chỉ có khai báo) — dead code.

| # | Tên | Selector / nơi tạo | Field | Validate | Cách lưu |
|---|---|---|---|---|---|
| M1 | Dialog xác nhận chung | `ui.js:20-47` (`.dialog-body`, `.dialog-actions`), dùng ở `main.js:80` (rời trang), `account.js:73` (đăng xuất), `households.js:316,491,964` (xoá), `editor.js:279` (thông báo ô cố định) | không | không | resolve `true/false`, **không autosave** |
| M2 | "Hộ mới" | `households.js:74-119`, `form#new-hh-form[method=dialog]`, nút `#nh-submit[value=ok]` | `#nh-name[name=name][maxlength=200][required]`, `#nh-address[name=address][maxlength=500]` | JS: tên rỗng → `#nh-err` (`:100-104`) | nút **`#nh-submit` "Tạo hộ"** → `POST /v1/households` (`:107`) |
| M3 | "Thêm/Sửa tín chủ" | `households.js:400-488`, `form#pf[novalidate]`, nút `#pf-save` "Lưu" | `#pf-name[name=fullName][maxlength=200]`, `#pf-gender[name=gioiTinhId]`, `#pf-xungho[name=xungHoId]`, `#pf-year`, `#pf-day`, `#pf-month`, `#pf-role[name=vaiTro]`, `#pf-tuoi[name=tuoiChuoc]`, `input[name=isHead]`, `input[name=printable]` | JS: `fullName` rỗng → `[data-err=fullName]` + `aria-invalid` (`:463-469`); `tuoiChuoc` clamp 0–200 (`:459`); server CONFLICT → `[data-err=form]` (`:477-484`) | nút **`#pf-save`** → `POST /v1/households/:id/persons` hoặc `PATCH /v1/persons/:id` (`:472-473`) |
| M4 | "Thêm/Sửa địa chỉ" | `households.js:563-642`, `form#af`, nút `#af-save` "Lưu" | `#af-rows` (dòng động `input[data-f=dvhc]`/`[data-f=diaChi]`, tối đa 5 — `:613`), `#af-nghe[name=yNghe][maxlength=80]` | JS: ≥1 dòng có `diaChi` (`:620-626`) | nút **`#af-save`** → `POST .../addresses` / `PATCH /v1/addresses/:id` (`:630-631`) |
| M5 | "Thêm/Sửa chính tiến · gia tiên" | `households.js:867-962`, `form#rf[novalidate]`, nút `#rf-save` | `#rf-sur`, `#rf-mid`, `#rf-last` (**3 ô tên**), `#rf-xungHo`, `#rf-yearBirth`, `#rf-yearDeath`, `#rf-dayDeath`, `#rf-monthDeath`, `#rf-hourDeath`, `#rf-tuan`, `#rf-nguoi`, `#rf-date` (chỉ gia tiên, `:889-890`), 3 bảng dòng `#rf-tienma`/`#rf-kinh`/`#rf-antang`, `#rf-printable` | JS: `#rf-last` rỗng → `[data-err=form]` (`:936-941`) | nút **`#rf-save`** → POST/PATCH `chinh-tien`|`gia-tien` (`:944-948`) |
| M6 | "Sửa ô chữ" | `editor.js:287-349`, `form#cef`, nút `#ce-save` "Lưu ô" | `#ce-qn[name=qn]`, `#ce-nom[name=nom].han` + hint "Đang in: …" (`:293`,`:296`) | Không bắt buộc; **rỗng cả 2 = xoá override** (`:297`,`:314`) | nút **`#ce-save`** → `PUT .../overrides/:tid` (`:318`); CONFLICT → nút `#ce-reload` (`:331-341`) |
| M7 | "Chọn hộ để soạn sớ" | `templates.js:126-177` | `#pk-q`, `#pk-list` (`button[data-pick]`), `#pk-cancel` | không | **không lưu** — chỉ điều hướng (`:160`) |
| M8 | "Lệnh in" (chi tiết job) | `jobs.js:107-141` | chỉ đọc `dl.kv`, `pre.err`; nút `#jb-pdf` | không | **không lưu** — chỉ tải PDF (`:134`) |

Không có autosave ở bất kỳ modal nào. Toàn bộ modal đều có nút hành động tường minh.

**Rủi ro phát hiện (INFERRED, cần test trình duyệt)**
1. Các nút lưu nằm **ngoài** `<form>` (`.dialog-actions` là sibling — `ui.js:24-31`, `households.js:442-445`, `:900-904`, `editor.js:300-303`, `:90-93`). Form không có `<button type=submit>` ⇒ Enter trong input sẽ kích hoạt *implicit submission*: với `method="dialog"` (M2) là **đóng dialog, mất dữ liệu**; với form mặc định GET (M3/M4/M5/M6) là submit điều hướng trang. Không có `keydown` handler nào để chặn.
2. ESC đóng `<dialog>` (hành vi native) → `close` → `el.remove()` (`ui.js:39`, `households.js:117`, `editor.js:306`) — **mất dữ liệu đang nhập, không hỏi lại**.
3. `formValues`/`reportValidity` (`ui.js:143`) không được dùng; mọi validate là JS thủ công.

---

## 5. Keyboard / shortcut

`grep -nE "keydown|keyup|keypress|addEventListener\('key|shortcut|aria-keyshortcuts"` trên `packages/web/**` → **0 match** (VERIFIED).

Kết luận: **KHÔNG có shortcut nào** trong Next. Chỉ có hành vi native của trình duyệt:
- ESC đóng `<dialog>` (`ui.js:33` `showModal()`).
- Tab/Shift-Tab theo DOM order; dialog native có sẵn focus trap (`ui.js:19` comment xác nhận ý định).
- Enter trong `<form>` → implicit submission (xem §4, rủi ro).
- Không `Ctrl+S`, không `Ctrl+K`, không `/` để focus search, không phím mũi tên điều hướng danh sách, không `J/K`.
- Gốc dùng Handsontable (lưới 20 cột — `ORIGINAL-VS-NEXT.md:104` D5) ⇒ mất toàn bộ điều hướng bàn phím dạng bảng (mũi tên, Enter xuống dòng, copy/paste vùng). **MISSING**.

---

## 6. Search / filter / sort theo từng màn

| Màn | Search | Filter | Sort | Phân trang |
|---|---|---|---|---|
| Hộ gia đình (`households.js:21`) | **CÓ** `#hh-search`, debounce 300, server `q` | không | **KHÔNG** | `Tải thêm` 40/lần (`:7`,`:28`) |
| Chi tiết hộ › Tín chủ (`:354`) | **KHÔNG** | không | không | không (tải hết `items`) |
| Chi tiết hộ › Địa chỉ (`:524`) | KHÔNG | không | không | không |
| Chi tiết hộ › Cung (`:645`) | KHÔNG | không | không | — |
| Chi tiết hộ › Thông tin chung (`:707`) | KHÔNG | không | không | — |
| Chi tiết hộ › Chính tiến / Gia tiên (`:769`) | KHÔNG | không | không | không |
| Chi tiết hộ › Bản sớ (`:994`) | KHÔNG | không | không | cứng `limit=8`, hiển thị 4 (`:997`,`:1007`) |
| Lòng sớ (`templates.js:13,15`) | **CÓ** `#tpl-search`, debounce 300 | **CÓ** lọc theo bộ sớ `#tpl-set` (client-side khi đã chọn bộ — `:68-71`) | KHÔNG | `Tải thêm` 40/lần; bộ sớ thì tắt (`:90`) |
| Soạn sớ › Ô chữ (`editor.js:181,180`) | **CÓ** `#cel-q` (client, debounce 200) | **CÓ** chọn tờ `#cel-w` | KHÔNG | không |
| Soạn sớ › Xem sớ | KHÔNG | chọn ngôn ngữ `#ed-lang` (`:89`) | — | — |
| Việc in (`jobs.js:39`) | **KHÔNG** | **CÓ** chip trạng thái (6 mức) | KHÔNG | **KHÔNG** — `limit=50` cố định (`api.js:268`) ⇒ job cũ hơn 50 bản **không xem được** |
| Tài khoản (`account.js`) | — | — | — | — |
| Modal chọn hộ (`templates.js:130`) | **CÓ** `#pk-q` debounce 250 | không | không | `limit=20`, không tải thêm (`:145`) |
| Picker lòng sớ (`editor.js:454`) | **CÓ** `#pk-search` debounce 250 | không | không | `limit=30`, không tải thêm (`:462`) |

Sort: **không có ở bất kỳ màn nào** (0 `<table>`, 0 header bấm được). Thứ tự hoàn toàn do server trả về — VERIFIED (không có tham số `sort` trong `api.js`).

---

## 7. Responsive / mobile

Breakpoint (VERIFIED, `app.css` — chỉ **3** media query + reduced-motion):
| Query | Line | Tác dụng |
|---|---|---|
| `@media (min-width: 1080px)` | `180-186` | hiện `.sidebar` (`display:flex`), **ẩn `.bottomnav`** (`:182`), padding `.main` lớn hơn, `.page-title` = `--fs-l` |
| `@media (min-width: 1080px)` | `320-323` | `.editor-grid` 2 cột + `.editor-preview` sticky (**class không dùng — dead CSS**) |
| `@media (min-width: 1080px)` | `330` | `.preview-frame { height:70vh }` |
| `@media (max-width: 719px)` | `359-366` | `dialog` thành bottom-sheet toàn chiều rộng, `max-height:88vh`, `.dialog-actions .btn { flex:1 1 0 }` |
| `@media (max-width: 719px)` | `409-411` | `.sticky-actions` dời lên trên bottomnav (**class không dùng — dead CSS**) |
| `@media (prefers-reduced-motion: reduce)` | `382-384` | tắt animation/transition |

Phần tử ẩn/hiện theo viewport:
- `.sidebar` mặc định `display:none` (`app.css:118`) → chỉ hiện ≥1080.
- `.bottomnav` `position:fixed` mặc định hiện (`app.css:166-170`) → ẩn ≥1080 (`:182`).
- Nav được render **hai lần** vào cùng 2 container (`nav.js:50-53`) ⇒ mobile và desktop dùng chung `NAV_ITEMS` (`nav.js:36-41`).
- `.main` có `padding-bottom: calc(var(--nav-h) + var(--sp-6))` (`app.css:163`) để không bị bottomnav che.

Tap target (VERIFIED):
- `--touch: 44px` (`app.css:52`); `.btn` `min-height: var(--touch)` (`:191`); `.tab` `min-height: var(--touch)` (`:313`); `.cell-row` `min-height: var(--touch)` (`:339`); `.nav a` `min-height: var(--touch)` (`:131`); `.item` `min-height: 64px` (`:255`); `.btn-sm` **36px** (`:208`) — dưới 44 nên nhiều nút phụ (Sửa/Xoá/Xoá hộ) không đạt chuẩn 44px.
- `input, select, textarea { font-size:16px }` để tránh zoom iOS (`app.css:218`, có comment).
- `viewport-fit=cover` (`index.html:5`) + `env(safe-area-inset-*)` cho topbar/bottomnav/dialog-actions (`app.css:150,169,364`).
- `dialog` mobile dùng `100vw` và `bottom:0` (`:361-362`) ⇒ không có nút đóng X, chỉ có nút trong `.dialog-actions`; ESC không tồn tại trên điện thoại ⇒ phải bấm nút (M7 có `#pk-cancel`, M1/M2/M3/M4/M5/M6 đều có nút "Huỷ"/"Đóng").
- PWA: `manifest.webmanifest` standalone, 2 icon (`manifest:14-18`), SW cache app shell, **không cache `/v1/*`** (`sw.js:46,59`).

Chưa kiểm: hành vi bàn phím ảo che input trong bottom-sheet (UNVERIFIED — cần chạy trên máy thật).

---

## 8. Những chỗ Next tự đổi so với thói quen bản gốc (tác động UX)

| # | Gốc (theo `ORIGINAL-VS-NEXT.md`) | Next | Loại / hệ quả |
|---|---|---|---|
| 1 | Lưới Handsontable sửa tại chỗ, **autosave từng ô** (`componentWillReceiveProps → saveTinChu`) — `ORIGINAL-VS-NEXT.md:102` (D3) | **Form + nút Lưu** cho mọi thực thể (M2–M6), có `dirty` + dialog chặn rời trang (`households.js:287-295`, `main.js:79-92`) | **MODIFIED** (có chủ ý, mobile-first). Hệ quả: 1 thao tác sửa = 1 click "Sửa" + 1 click "Lưu"; không có undo (`D5`, `C5`) |
| 2 | Thêm dòng bằng **chuột phải** Handsontable ("Chèn dòng dưới") — `:103` (D4) | Nút `+ Thêm dòng` / `+ Tín chủ` / `+ Địa chỉ` (`makeRows:192`, `households.js:357,527`) | **MODIFIED** (tốt hơn trên mobile) |
| 3 | Họ tên **1 ô** (`HOTEN type:null`) | Tín chủ: **1 ô** `#pf-name name=fullName` (`households.js:406`) → server `parseProperNoun`. **Nhưng chính tiến/gia tiên vẫn 3 ô** `#rf-sur/#rf-mid/#rf-last` (`households.js:872-874`) | **EXACT** ở tín chủ / **MODIFIED + không nhất quán** ở người đã mất. Lưu ý: `ORIGINAL-VS-NEXT.md:41` (C2) trích `households.js:392/397/401` là "ba ô" — **số dòng đã lệch** sau khi sửa; ba ô đó nay thuộc `riteForm` |
| 4 | Không có wizard | **Không có multi-step wizard**, nhưng luồng soạn sớ bị chia nhỏ: Hộ → `Soạn sớ` (topbar) → **màn picker lòng sớ** (`editor.js:449`) → chọn mẫu → tab `Ô chữ` → chọn tờ (`#cel-w`) → bấm ô → modal → `Lưu ô` → tab `In / PDF` → chọn khổ → `Tạo lệnh in` → sang `#/jobs`. Tối thiểu **8 tương tác** cho "soạn + in 1 sớ". Gốc: 1 màn editor có lưới + nút in (`ORIGINAL-VS-NEXT.md:104`). | **MODIFIED** — nhiều click hơn rõ rệt |
| 5 | Editor gốc cho sửa cả dữ liệu tín chủ trong cùng màn | Tab `Dữ liệu` của Next **chỉ đọc**, chỉ có link "Sửa dữ liệu hộ" (`editor.js:352-384`, `:363`) | **PARTIAL** — thêm 1 vòng điều hướng |
| 6 | Sửa chữ trong mẫu dùng chung | Next: override **theo từng bản sớ của hộ** (`editor.js:318`), ô cố định không sửa được (dialog `editor.js:279-285`) | **ADDED** (khác gốc, `ORIGINAL-VS-NEXT.md:115`) |
| 7 | In nhiều hộ × nhiều sớ | UI chỉ in **1 hộ × 1 mẫu** (`editor.js:425`) | **PARTIAL** (`ORIGINAL-VS-NEXT.md:71`) |
| 8 | Không có khái niệm tenant/PWA/offline bar | `#offline-bar` 3 trạng thái + probe `/health` 5s (`main.js:149-199`), PWA cài được (`account.js:37-70`) | **ADDED** |
| 9 | Rời màn không cảnh báo | Chỉ màn **chi tiết hộ** có leave guard (`households.js:291-295`); editor/modal **không** có (`editor.js` không import `setLeaveGuard`) | **BROKEN/PARTIAL** — bảo vệ không đều |
| 10 | — | Nhãn tab "Bản sớ" (`households.js:238`) thực chất liệt kê **mẫu sớ** (`GET /v1/templates`), không phải bản sớ đã lưu của hộ; tiêu đề trong tab ghi "Mẫu sớ đang dùng" (`:1003`) | **Sai ngữ nghĩa nhãn** (INFERRED về kỳ vọng người dùng) |
| 11 | Danh sách job in xem được toàn bộ | `limit=50` cố định, không phân trang/không tải thêm (`api.js:268`, `jobs.js:75`) | **HIDDEN dữ liệu** |
| 12 | — | `role="tablist"`/`role="tab"` nhưng **không** có `aria-controls`, `role="tabpanel"`, `aria-labelledby` (`editor.js:65-70`, `households.js:279-281`) | **a11y gap** (VERIFIED thiếu attr) |

---

## 9. Hidden API list (route có ở server nhưng KHÔNG có UI)

| # | Route | app.mjs | Ai đang gọi | Ghi chú |
|---|---|---|---|---|
| H1 | GET `/v1/templates/:id/rules` | 762 | `tests/api/api.test.mjs:525,532`; `scripts/dev/smoke-p21.mjs:20` | UI không có màn xem rule mẫu; `api.js:229` khai báo nhưng vô dụng |
| H2 | GET `/v1/templates/:id/payload` | 774 | `tests/api/api.test.mjs:537,546`; `scripts/dev/smoke-p21.mjs:21-22` | idem (`api.js:230`) |
| H3 | DELETE `/v1/households/:id/overrides/:templateId` | 689 | **không ai** (khai báo `api.js:195` `dropOverride`, 0 lời gọi) | UI không có "xoá toàn bộ override của bản sớ"; xoá từng ô thì làm được bằng cách để trống 2 ô (`editor.js:314`) |
| H4 | GET `/v1/print/jobs/:id` | 1049 | **không ai** (`api.js:270` `print.job`) | Chi tiết job lấy từ mảng đã tải (`jobs.js:68`), không gọi lại server |
| H5 | POST `/v1/print/agent/claim` | 1058 | `packages/print-agent/src/agent.mjs:58`; tests `tests/print/agent.test.mjs:120-167`, `tests/web/journeys.test.mjs:231` | Chỉ CLI agent (không có UI quản trị máy in/agent) |
| H6 | POST `/v1/print/jobs/:id/result` | 1098 | `agent.mjs:90,97`; `tests/e2e/edit-flow.test.mjs:249` | idem |

Trường/chức năng có ở API nhưng **không có UI** (không phải route riêng, nhưng cũng là "backend không có UI"):
| # | Thứ | Vị trí | UI? |
|---|---|---|---|
| H7 | `PATCH /v1/households/:id` nhận `active: boolean` | `app.mjs:175` (schema mở rộng) | **Không có toggle ẩn/lưu trữ hộ** trong `households.js` (chỉ name/address `:304`) |
| H8 | `groupIds` của hộ bị hard-code `[]` | `app.mjs:151` | Không UI nhóm khách hàng (`ORIGINAL-VS-NEXT.md:68`) |
| H9 | 12 kind từ điển server chấp nhận | `app.mjs:636` `DICT_KINDS` | Chỉ **đọc** để đổ select; **không có màn quản trị từ điển** (thêm/sửa/xoá) |
| H10 | Route tĩnh `/`, `/sw.js`, `/w/*` | `server.mjs:94-100` | Không phải UI — do trình duyệt/SW gọi |

---

## 10. Số liệu

| Hạng mục | Số | Cách đếm |
|---|---|---|
| Route hash của web | **6** pattern (`main.js:18-31`) → **7** màn hình thực tế (pattern #6 tách thành picker + editor) + **1** màn đăng nhập ngoài router (`auth.js:7`) = **8 màn** | đọc `ROUTES` + `showLogin()` |
| Mount function trong `js/views` | **7** export (`mountAuth`, `mountHouseholds`, `mountHousehold`, `mountTemplates`, `mountJobs`, `mountAccount`, `mountEditor`) + 1 hàm picker nội bộ (`editor.js:449`) | grep `export async function mount` |
| File JS web | 10 (`main.js`, `api.js`, `nav.js`, `ui.js` + 6 view) + `sw.js` = 11 | liệt kê thư mục |
| `<button>` trong views | **57** (account 2, auth 2, editor 13, households 32, jobs 4, templates 4) + 1 ở `index.html:29` (`#btn-back`) + 4×2 link nav sinh động (`nav.js:52-53`) | regex `<button` |
| `<a>` trong views | **10** (editor 4, households 4, jobs 1, templates 1) + nav động | regex `<a ` |
| `<select>` | **12** (editor 3, households 8, templates 1) | regex `<select` |
| `<input>` | **39** (auth 3, editor 4, households 30, templates 2) | regex `<input` |
| `<table>` | **0** | regex `<table` |
| Modal/dialog (điểm tạo) | **9** điểm = 2 helper (`ui.js:20`, `ui.js:50` — helper thứ 2 không dùng) + 7 modal cụ thể (M2–M8) | regex `createElement('dialog')` + đọc code |
| Modal có lưu dữ liệu | **5** (M2, M3, M4, M5, M6) | §4 |
| Modal chỉ xác nhận/đọc | **2** (M1, M7, M8 tách ra: M1 xác nhận, M7 chọn, M8 xem) | §4 |
| Autosave | **0** | không có `input → api` trực tiếp nào |
| Keyboard shortcut | **0** | grep `keydown|keyup|keypress|shortcut` = 0 match |
| Route API trong `app.mjs` | **48** | grep `^\s*app\.(get|post|put|patch|delete)` = 48 match |
| Route tĩnh trong `server.mjs` | **3** (`/`, `/sw.js`, `/w/*`) | `server.mjs:94-100` |
| **API CÓ UI gọi** | **42** | §3 cột "UI gọi" |
| **API HIDDEN (không UI)** | **6** (H1–H6) | §9 |
| API chỉ test/script gọi | **2** route (H1, H2) + 2 route agent (H5, H6) | §9 |
| Hàm API khai báo nhưng không dùng (`api.js`) | **4** (`dropOverride:195`, `rules:229`, `payload:230`, `print.job:270`) | grep |
| Kind từ điển: web khai báo / server chấp nhận | **10** / **12** (thiếu `DonViMa`, `NguoiDungCung`) | `api.js:238-247` vs `app.mjs:636` |
| Breakpoint CSS | **2** ngưỡng (1080px min, 719px max) + 1 reduced-motion | `app.css` |
| CSS chết (class không dùng trong JS/HTML) | **3** (`.editor-grid`/`.editor-preview` `:319-323`, `.sticky-actions` `:404-411`, `.cell-row[aria-current]` `:342`) | grep class trong web |
| Export JS chết | **2** (`ui.js:50` `openSheet`, `auth.js:99` `whoLine`) + `jobs.js:149` re-export `go` | grep |
| Màn có search | **5** (Hộ, Lòng sớ, Ô chữ, modal chọn hộ, picker lòng sớ) | §6 |
| Màn có sort | **0** | §6 |
| Màn có filter | **3** (Lòng sớ theo bộ, Ô chữ theo tờ, Việc in theo trạng thái) | §6 |

---

### Phụ lục — điểm cần kiểm chứng tiếp (không được coi là đã đạt)
1. **UNVERIFIED**: Enter trong ô nhập của modal M2–M6 có thực sự đóng/submit form (implicit submission) hay không — cần test trình duyệt thật (§4, INFERRED).
2. **UNVERIFIED**: bàn phím ảo trên iOS/Android che input trong bottom-sheet dialog (`app.css:359-366`).
3. **UNVERIFIED**: `#ed-iframe` `srcdoc` + `sandbox="allow-same-origin allow-scripts"` có render đúng nền vàng trên Safari iOS (chỉ có bằng chứng Chromium trong `PHUC-THO-ACCEPTANCE.md:40-43`).
4. **UNVERIFIED**: có job in cũ hơn 50 bản ⇒ UI `#/jobs` không truy cập được (INFERRED từ `api.js:268` + `jobs.js:75`).
