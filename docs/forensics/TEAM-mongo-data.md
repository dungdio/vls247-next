# TEAM-mongo-data — kiểm toán dữ liệu cho mẫu Phúc Thọ

Đo ngày **2026-11-26 09:30–10:17 (+07)**, mongod `127.0.0.1:7102`, DB `vls` (gốc) + `vls2` (Next).
**Chỉ đọc** — không có lệnh ghi nào. Nhãn: `[V]` VERIFIED · `[I]` INFERRED · `[U]` UNVERIFIED · `[C]` CONFLICT.

## 0. Cảnh báo: số liệu vls2 đang động

Trong ~45 phút đo, số doc `vls2` tăng liên tục (`households` 404→406→411, `khachhangs` 429→431→438, `diachicungs` 4030→4033, `thongtincungs` 1135→1138) vì có tiến trình khác đang tạo hộ — thấy 3 hộ mới tên `Hộ Phúc Thọ 2026112602xx` (`createdAt` 2026-11-26). `[V]` Mọi con số dưới đây là ảnh chụp **10:09**.

---

## 1. Đường render thật của Next (quan trọng nhất — đọc trước mọi kết luận khác)

- API ghi/đọc **render store = collection legacy**, không phải `households`/`persons`: `packages/api/src/legacy.mjs:200-207` → `tinchus, khachhangs, diachicungs, thongtincungs, chinhtiens, giatiens, BaseDict, soOverrides`. `[V]`
- Render dùng **`households.legacyId`** làm `familyId`, không dùng `households._id`: `packages/api/src/app.mjs:854-857` → `engine.buildSnapshot({ familyId: hh.legacyId })`. Hộ nào `legacyId` null → `HOUSEHOLD_EMPTY` (`app.mjs:707,897`). `[V]`
- Engine đọc qua mongoose model cũ: `packages/engine/vendor/server/data/loaders.js:39-46` (`customer/tinchu/diaChiCung/thongTinCung/...`), `:30-37` (`longso/liemLuatConfig/settings`). `[V]`
- `packages/engine/vendor/server/utils/renderls.js:2777` `Loaders.customer(hoGiaDinhId)` → `{giaQuyen, cacDiaChiCung, cacThongtinCung, cacChinhTien, cacGiaTien, thongtinChung}`. `[V]`
- `renderls.js:2778` `const ttcNewest = [maxBy(cacThongtinCung, ttc => ttc.toString())]` → chỉ **1 thông tin cúng** (ObjectId lớn nhất) được dùng cho mọi placeholder ngày/tháng/nơi cúng. `[V]`
- `renderls.js:3333` `Loaders.liemLuatConfig(shortUID)` → đọc **`liemluatsos`** (762 doc), KHÔNG phải `templateRules`. `templateRules` chỉ phục vụ API/UI (`app.mjs:767`). Hai nơi trùng `shortUID` và trùng `config` hiện tại nhưng là 2 bản copy độc lập. `[V]`
- `renderls.js:3330` + `:144-155` `loadConfigDefault()`: `printingConfig = settingssos.cauHinhIn`, `contentLayout = toàn bộ doc settingssos`; thiếu `cauHinhIn` → ném `SettingsSo chưa thiết lập cấu hình in mặc định!`. `[V]`
- Hệ quả: **mọi placeholder đều đọc từ `khachhangs` + con của nó**, nên đếm dữ liệu phải đếm trên `khachhangs` (438 doc), không phải `households` (411). `[V]`

---

## 2. Ánh xạ 11 placeholder của mẫu Phúc Thọ (15 songngu / 262 nom / 504 qn)

Vị trí ô trong `longsos._id=15 → template.A3s.cells` (459 ô): `87 <địa chỉ>`, `97 <nơi cúng>`, `120 <ngạch sớ cố định>`, `125 <danh sách tín chủ>`, `437 <can năm cúng>`, `438 <dấu triện>`, `439 <chi năm cúng>`, `441 <tháng cúng>`, `443 <ngày cúng>`, `457 <tên sớ>`, `458 <tên chủ hộ>` — trường là `cellType` (không phải `type`), thêm `anchor:4`, **không có payload**. `[V]`

Dispatch: `buildDataOfPlaceholders` `renderls.js:2750`, `switch (tag)` :2797, `default: break;` :3242.

| # | Placeholder | Builder (file:line) | Nguồn dữ liệu | Hộ có dữ liệu (trên 438 khachhang) |
|---|---|---|---|---|
| 1 | `<địa chỉ>` | `buildDiaChi` :2800 → `:506` | `diachicungs.diachi[{dvhc,diaChi,flipFlags}]`, `active≠false` | **244** |
| 2 | `<nơi cúng>` | `buildNoiCung` :2804 → `:1212` | `thongtincungs.noiCung` → `BaseDict.__t='NoiCung'` (104 doc) | **161** |
| 3 | `<ngạch sớ cố định>` | **KHÔNG có case** → rỗng | bundle gốc: `longsos.ngachCoDinh{qn,nom,isShow}` — 683/744 doc có, `isShow:true` cả 683 | template-level, không phụ hộ |
| 4 | `<danh sách tín chủ>` | `buildDanhSachTinChu` :2852 → `:894` | `khachhangs.giaQuyen[]` → `tinchus` (`printable:true, active:true`), `xungHo`, `ngachSoRieng`, `sao`, `cungmenh`, `bangdong` | **304** |
| 5 | `<can năm cúng>` | `buildCanNamCung` :2824 → `:1543` | ttc mới nhất `.ngayCungAL.y` → can âm lịch | **243** |
| 6 | `<dấu triện>` | **KHÔNG có case** (cả port lẫn bundle gốc) | `template.A3s.seal` = hình học, không phải dữ liệu | 0 (không cần dữ liệu) |
| 7 | `<chi năm cúng>` | `buildChiNamCung` :2828 → `:1569` | như #5 | **243** |
| 8 | `<tháng cúng>` | `buildThangCung` :2812 → `:1259` | ttc.`ngayCungAL.m` | **241** |
| 9 | `<ngày cúng>` | `buildNgayCung` :2816 → `:1290` | ttc.`ngayCungAL.d` | **241** |
| 10 | `<tên sớ>` | `buildTenSo` :2840 → `:1593` | `longsos.name` + `config["Lòng sớ"]["Tên sớ"]` | template-level |
| 11 | `<tên chủ hộ>` | `buildTenChuHo` :2846 → `:1612` | `thongtinChung.headOfHouse` ← `tinchus.hoh`; nếu không ai `hoh` thì lấy người đầu (`renderls.js:241-248`) | **304** |

- `<danh sách tín chủ>` là placeholder **bắt buộc**: `renderls.js:3373-3385` ném `Không thể sinh lòng sớ ... do thiếu placeholder <danh sách tín chủ (quốc ngữ)> hoặc không phải sớ khoán`. `[V]`
- `khachhangs.giaQuyen` chỉ có ở **361/438** hộ; `cacThongtinCung` 243; `cacDiaChiCung` 245. `[V]`

---

## 3. `templateRules` của mẫu 15 — tờ sớ Phúc Thọ in ra gồm những khối nào

`templateRules` (`longSoId:15, shortUID:BdZj26jNPK, lang:songngu`), 25 cờ / 4 nhóm. `262` và `504` **giống hệt**. `[V]`

```json
{"Lòng sớ":{"Chủ hộ":true,"Tên sớ":true,"Chính tiến":false},
 "Địa chỉ":{"Ngắt dòng":false,"Tên quốc gia":true,"Rút gọn":false},
 "Tín chủ":{"Tất cả trong một":true,"Cung mệnh":false,"Động bàng lâm":false,"Năm sinh":true,
            "Ngắt dòng":false,"Rút gọn":true,"Sao":false,"Số tuổi":true,"Xưng hô":true,
            "Ngạch sớ riêng":true,"Đồng Gia…Ngưỡng Can":true},
 "Gia tiên":{"Tất cả trong một":true,"An táng":true,"Năm mất":true,"Ngắt dòng":false,
             "Ngày mất":false,"Tháng mất":false,"Xưng hô":true}}
```

- **Tắt**: Chính tiến, Sao, Cung mệnh, Động bàng lâm, Ngày mất, Tháng mất, Ngắt dòng (địa chỉ + tín chủ), Rút gọn địa chỉ.
- **Bật**: Chủ hộ, Tên sớ, Tên quốc gia, "Tất cả trong một", Năm sinh, Rút gọn (tín chủ), Số tuổi, Xưng hô, Ngạch sớ riêng, "Đồng Gia…Ngưỡng Can", An táng, Năm mất, Xưng hô (gia tiên).
- ⇒ Tờ Phúc Thọ = **1 lá/hộ** (`Tất cả trong một:true`), gồm: tên sớ, tên chủ hộ, địa chỉ (có tên quốc gia, không ngắt dòng), khối tín chủ (năm sinh + số tuổi + xưng hô + ngạch sớ riêng + can chi/ngưỡng can), nơi cúng, ngày/tháng/can/chi năm cúng, ngạch sớ cố định, dấu triện. **Không** có Sao, Cung mệnh, Động bàng lâm, chính tiến. `[V]`
- Nhóm `Gia tiên` bật nhưng mẫu 15 **không có** placeholder gia tiên (11 placeholder không gồm) ⇒ nhóm này không được in. `[V]`

---

## 4. Ngạch sớ

- `BaseDict.__t='NgachSo'`: **145** doc, `active:true` 145, `origin:'seal'` 145, `nsType`: `chính` **142**, `riêng` **3**. `[V]`
- Render: `renderls.js:309` `nsChinh: cacngachso[0]` — lấy **phần tử đầu**, không lọc `nsType`; `:1491` `buildNgachSoRieng` dùng `cacTC[0].nsRieng` ← `tinchus.ngachSoRieng` (`:227`); `:1434` `buildNgachSo` tách `qn`/`nom` thành cột. `[V]`
- `ThongTinCung.js:119-150` `translateCacNgachSo` **bỏ qua ref chưa populate** (`isObjectRef` → log `cần gọi hàm populate trước`) ⇒ DB lưu `ObjectId` bắt buộc phải populate mới ra chữ. `[V]`
- Next đã có đường nhập **ngạch sớ của hộ**: API `app.mjs:454` `ngachSoIds` (array, `maxItems: 2`) → `legacy.mjs:477` `base.cacNgachSo`; UI `packages/web/js/views/households.js:654,675-690` = 2 select "Ngạch sớ 1 / Ngạch sớ 2". `[V]`
- Next **chưa có đường nhập `ngachSoRieng`** (ngạch sớ riêng của từng tín chủ): API nhận `ngachSoRiengId` (`app.mjs:283`, `legacy.mjs:299,345`) nhưng **không view nào trong `packages/web/js/views/` render ô này** (grep `ngachSoRieng` ở web = 0 hit). `[V]`
- Dữ liệu thực: chỉ **204/1138** `thongtincungs` có `cacNgachSo` non-empty (298 `null`, 635 mảng rỗng); `persons/tinchus.ngachSoRieng` có 6 giá trị distinct, 2 người dùng bản default. Trong 155 hộ "đủ lõi": **5 hộ** có ngạch sớ. `[V]`

---

## 5. Dấu triện (seal)

- **Không phải dữ liệu.** `template.A3s.seal` (và `A3/long/super_long.seal`) chỉ là hình học: `{"cpos":18,"offset":0,"width":226.771653312,"height":226.771653312,"x":113.385826656,"y":113.385826656}`. `[V]`
- `constant.js:431` comment: "dành riêng cho dấu triện in sẵn trên giấy sớ" ⇒ ô này để **chừa chỗ cho mộc/dấu đóng tay**, không render nội dung. `[V]`
- `template.js:1737,1800-1844` dựng "cột dấu triện" theo `seal.offset/x/width` và tách 5 ô đầu cột (`sealRegionCells`). `[V]`
- Không có case render trong **cả** bundle gốc lẫn port (tag xuất hiện đúng 2 lần trong bundle: enum + `LONG_SO_PLACEHOLDERS`). Không có asset ảnh dấu triện trong engine (`bg_base64_map.js` chỉ có 5 ảnh nền giấy). `[V]`
- Next: **không route, không field, không UI** (grep `seal|triện` trong `packages/web`, `packages/api` chỉ ra class CSS `chip-seal` của chip "chủ hộ"). `[V]`
- ⇒ Không cần chuẩn bị dữ liệu; chỉ cần port vẽ đúng vùng trống (ô `438` của A3s) để khi in không đè chữ.

---

## 6. Rà 16 collection của `vls` (đối chiếu COVERAGE-GAPS §6)

`vls` đo lại: **đúng 16 collection**, số khớp DATA-MODEL §1.1 (khachhangs 266, tinchus 21160, diachicungs 4029, thongtincungs 1135, chinhtiens 58, giatiens 1891, longsos 744, liemluatsos 762, bosos 26, BaseDict 41955, autoincrements 2, nhomkhachhangs 2, recentusages 1368, settingssos 1, checkrestores 11, duplicateds 0). `[V]`

| Collection | Ảnh hưởng render/in? | Vai trò |
|---|---|---|
| `khachhangs` | **Có (gốc)** | hộ + `giaQuyen`/`cacThongtinCung`/`cacDiaChiCung`/`hoCung`/`address` |
| `tinchus` | **Có** | tín chủ, `hoh`, `xungHo`, `gender`, `dob`, `ngachSoRieng` |
| `diachicungs` | **Có** | `<địa chỉ>` |
| `thongtincungs` | **Có** | `<nơi cúng>`, `<ngày/tháng/can/chi năm cúng>`, ngạch sớ chính |
| `BaseDict` | **Có (gián tiếp)** | mọi tra cứu: XungHo 279, NgachSo 145, NoiCung 104, GioiTinh 4, NomDict 29728, … |
| `longsos` | **Có** | payload template (A3/A3s/long/super_long), `ngachCoDinh` |
| `liemluatsos` | **Có** | `config` bật/tắt khối (bảng §3) |
| `settingssos` | **Có (bắt buộc)** | `cauHinhIn` = khổ giấy; thiếu → throw |
| `chinhtiens` | Có (placeholder chính tiến) | mẫu 15 tắt `Chính tiến` ⇒ không dùng |
| `giatiens` | Có (placeholder giá tiền) | 11 placeholder của Phúc Thọ không có ⇒ không dùng |
| `bosos` | Không (UI) | nhóm bộ sớ, `cacLongSo` |
| `nhomkhachhangs` | Không (UI lọc) | nhóm khách hàng |
| `recentusages` | Không | danh sách dùng gần đây |
| `checkrestores` | Không | log sao lưu/khôi phục |
| `autoincrements` | Không (chỉ khi tạo sớ mới) | `longsoid:657`, `longsotutao:2` |
| `duplicateds` | Không | rỗng |

- **Không collection nào vô danh** — khớp `COVERAGE-GAPS.md:148`. `[V]`
- Vẫn thiếu field list: `recentusages`, `chinhtiens`, `checkrestores`, `duplicateds` (rỗng) — không ảnh hưởng render Phúc Thọ. `[V]`
- Bỏ được khi nghiệm thu in: `recentusages`, `checkrestores`, `duplicateds`, `autoincrements`, `nhomkhachhangs`. `[I]`

---

## 7. Dữ liệu cần chuẩn bị để nghiệm thu Phúc Thọ

**Điều kiện đủ tối thiểu** (theo đúng code render): 1 `khachhangs` có `giaQuyen` ≥1 `tinchus` (`printable:true, active:true`, có `hoh`, `dob.year`, `xungHo`, `gender`) · ≥1 `diachicungs.active` có `diachi[]` · đúng 1 `thongtincungs.active` có `noiCung` + `ngayCungAL{d,m,y}` là **số** · và `households.legacyId` trỏ về `khachhangs._id` đó.

Đếm thật trên `vls2` (10:09): `khachhangs` 438 · **155** hộ đủ lõi (người + địa chỉ + nơi cúng + y/m/d) · **47** hộ đủ lõi + 100% người có `xungHo`+`gender` · **5** hộ đủ lõi + có ngạch sớ. `[V]`

### Ứng viên A — khuyến nghị (hộ thật, đủ 11 ô trừ 2 ô không-phải-dữ-liệu)

- `khachhangs._id` = **`5e67b0803d850d165806da42`** = `households.legacyId` (households `_id` = `5e67b0803d850d165806da42`, `personCount:4`).
- 4 tín chủ, **đủ 100% `gender` + `xungHo`**:

| tinchus._id | hoh | giới tính | xưng hô | năm sinh |
|---|---|---|---|---|
| `5e67b09f3d850d165806da43` | ✔ | nam | tín chủ | 1967 |
| `5e67b0c73d850d165806da44` | | nữ | thê | 1974 |
| `5e67b0fa3d850d165806da45` | | nam | nam tử | 1997 |
| `5e67b1163d850d165806da46` | | nữ | nữ tử | 1998 |

- Địa chỉ `diachicungs._id` `5e67b14e3d850d165806da47`: "xóm 3, Xã Hải Phong, Huyện Hải Hậu, Tỉnh Nam Định" (`active:true, printable:true`).
- Thông tin cúng `thongtincungs._id` `5e67b1963d850d165806da48`: `ngayCungAL {d:"22", m:"6", y:"2026"}`, `noiCung` `5c7f985239476614b484d98d`, `cacNgachSo` = `["5c32f76188a0963b78b57911"]` → ngạch sớ chính **"Khởi Công Động Thổ"** (`nsType:"chính"`).
- Lưu ý: `khachhangs.active=false` (dữ liệu cũ) — render **không** lọc theo cờ này của khách hàng, chỉ lọc `active` trên con (`tinchus/diachicungs/thongtincungs`). `[V]`

### Ứng viên B — nhiều người nhất: `69829241f815315e7c33733c` (12 tín chủ, đủ xung hô + giới tính, cúng 17/12/2026, không ngạch sớ)

### Ứng viên C — hộ tạo hôm nay, `active:true`: `6b079a99b094dba2744626f0` (legacyId `…f1`, 1 người, cúng 08/12/2026, có ngạch sớ)

### Còn thiếu (xếp theo mức chặn)

1. **`<ngạch sớ cố định>`: port không có case** ⇒ ô luôn rỗng dù `longsos.ngachCoDinh` có ở 683/744 sớ (isShow true cả 683). Bundle gốc có tag + builder `Ne` (`isShow` guard); port đã bỏ. Cần port lại. `[V]`
2. **`<dấu triện>`: không có case ở bất kỳ bản nào** ⇒ ô rỗng; đúng thiết kế (vùng đóng dấu) nhưng phải nghiệm thu bằng mắt rằng vùng đó không bị chữ đè.
3. **Ngày/tháng cúng bẩn**: `420/1132` `thongtincungs.active` có `ngayCungAL.d/m` **không phải số** (giá trị `"cát"`, `"kim"` — di chứng import cũ) ⇒ `<ngày cúng>`/`<tháng cúng>` sẽ in sai hoặc lỗi. `[V]`
4. **Ngạch sớ**: chỉ `204/1138` ttc có `cacNgachSo`; `tinchus.ngachSoRieng` gần như rỗng (6 giá trị distinct) và **UI chưa có ô nhập**. `[V]`
5. **Xưng hô / giới tính**: `2041/21215` tinchus `xungHo:null`, `2464` `gender:null`. `[V]`
6. **Mồ côi**: `19.963/21.160` tinchus (`persons`) có `hoGiaDinh`/`householdId` không trỏ tới hộ nào — chỉ **1.197 người thuộc 254 hộ** resolve được; `4069` id hộ được tham chiếu nhưng chỉ có 411 `households` + 438 `khachhangs`. `[V]`

---

## 8. Lệch số liệu (CONFLICT phải sửa trong doc cũ)

- `DATA-MODEL.md` §1.3 / `COVERAGE-GAPS.md:169-170` ghi `vls2`: khachhangs 411, households 390, tinchus 21208, diachicungs 4029. Đo thật: **khachhangs 438 · households 411 (active 357) · persons 21160 · tinchus 21215 · diachicungs 4033 · thongtincungs 1138**. `[C]`
- `vls` gốc khớp doc cũ ⇒ chỉ số của `vls2` bị lệch, do migrate + ghi mới. `[V]`
- `templateRules` (762) và `liemluatsos` (762) trùng `shortUID`/`config` — hai bản copy. Sửa config ở UI (`templateRules`) **không** đổi bản engine đọc (`liemluatsos`). `[V]` (rủi ro tiềm ẩn, chưa thấy route nào ghi `liemluatsos`).

---

## 9. Truy vấn tái lập (mongo shell 3.4, chỉ đọc)

```bash
M="C:\Users\THHTP\Downloads\vlso247\x\VLSo247\bin\mongo.exe"
& $M --host 127.0.0.1 --port 7102 --quiet <file.js>
```

Script đã dùng nằm ở `C:\Users\THHTP\vls247\data\probe{1..12}.js` (+ `.out.txt`): probe1 shape + counts · probe2 BaseDict/NgachSo · probe3 A3s cells · probe4 rules/ngachCoDinh/seal · probe5 cell types + coverage · probe6 join · probe7 per-household coverage · probe8 reachability · probe9 per-placeholder on render store · probe10 liemluatsos/settings/candidate · probe11 best household · probe12 candidate detail + ngày cúng bẩn.

Query gọn:

```js
var v=db.getSiblingDB('vls2');
v.templateRules.findOne({longSoId:15}).config
v.longsos.findOne({_id:15}).ngachCoDinh
v.khachhangs.findOne({_id:ObjectId('5e67b0803d850d165806da42')})
v.tinchus.find({hoGiaDinh:ObjectId('5e67b0803d850d165806da42')})
v.thongtincungs.findOne({hoGiaDinh:ObjectId('5e67b0803d850d165806da42')})
v.BaseDict.count({__t:'NgachSo'})            // 145
v.longsos.count({ngachCoDinh:{$exists:true}}) // 683
```
