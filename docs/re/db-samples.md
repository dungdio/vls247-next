# DB evidence — sample DB `vls` (mongod 127.0.0.1:7102, dbpath C:\Users\THHTP\vls247\data)

Source: `vlsdb.gz` (23.2 MB) restored into 387 MB WiredTiger files. Sampled 2026-11-17 with bundled
`mongod.exe`/`mongo.exe` from the install dir. Counts are from the *sample* DB, not a customer install.

## Collections + counts
| collection | count | note |
|---|---:|---|
| BaseDict | 41,955 | Hán–Nôm dictionary entries, mongoose discriminator `__t` (e.g. `YNghe`) |
| tinchus | 21,160 | persons ("tín chủ") with `hoh`, `nameRaw`, `printable` |
| diachicungs | 4,029 | address/ceremony address records, per-`dvhc` components |
| giatiens | 1,891 | "gia tiên" (deceased ancestors) |
| recentusages | 1,368 | template usage counters, `count`, `enabled` |
| thongtincungs | 1,135 | ceremony records |
| liemluatsos | 762 | per-template rendering config |
| longsos | 744 | **templates**, avgObjSize **1,540,851 B (1.54 MB/doc)** |
| khachhangs | 266 | customer/household records |
| chinhtiens | 58 | |
| bosos | 26 | template sets |
| checkrestores | 11 | restore bookkeeping |
| autoincrements | 2 | `longsoid seq=657`, `longsotutao seq=2` |
| settingssos | 1 | global print settings |
| nhomkhachhangs | 2 | customer groups |
| duplicateds | 0 | dead collection |

## Document shapes (verbatim, trimmed)

### settingssos (1 doc — global config)
```json
{"isPrintAllInOne":true,"isHienBanMenhSinh":false,"isHienHanhCanh":false,"isHienTinhQuan":false,
 "isHienBatQuai":false,"isHienVanHan":false,"isNgatDongTinChu":true,"isTinChuShortForm":false,
 "isNgatDongDiaChi":true,"isInSoTrong":true,"isInDauNghachSoRieng":true,"isHienXungHo":true,
 "isDiaChiNuocNgoai":true,"isHienTenGiaChu":true,"isHienTenSo":true,"isInNamCung":true,
 "isInThangCung":true,"isInNgayCung":true,"isRutGonDiaChi":true,"isRutGonSaoTuoi":true,
 "isHienTenRutGon":true,"isHienHuongDanSuDung":true,"isGiuNguyenTuChuaDich":true,
 "cauHinhIn":{"paper":"A3s","width":470,"height":300,"top":20,"bottom":2,"left":10,"right":18,
   "cpc":20,"columnDisplay":"flex","flexDirection":"row","cpcsn":20,"globalPadding":false,
   "printingPriority":"customer","capitalize":"capitalizeFirst","cpcqn":20},
 "fontChuMacDinh":{"fontFamily":"Chu Nom Khai","fontSize":16},"dpi":96}
```
→ **~25 booleans** of rendering toggles; print layout is a hand-rolled box model in *millimetres on paper A3s*, not CSS.

### longsos (template) — `_id` is an integer (1..), 1.54 MB average
```json
{"_id":1,"lang":"songngu","placeholders":["<địa chỉ>","<nơi cúng>","<ngạch sớ cố định>",
 "danh sách tín chủ>","<can năm cúng>","<dấu triện>","<chi năm cúng>","<tháng cúng>","<ngày cúng>",
 "tên sớ>","<tên chủ hộ>"],"active":true,"verified":false,"cacBoSo":["6a5df6c918e51569e8057a7f"],
 "name":"Hà Bá Thủy Quan","shortUID":"aq1lO880ZM",
 "template":{"A2":{"cells":[{"qn":{"word":" ","lang":"qn","style":{"fontName":"UVN Bo Quen","fontSize":10.78,
   "color":"#000","margin":{"left":1,"top":0,"right":1,"bottom":0},"hAlign":"center","vAlign":"center"}},
   "nom":{"word":" ","lang":"nom","style":{"fontName":"Han-Nom Kai","fontSize":21.56,...}},
   "style":{"fontName":"Chu Nom Khai","fontSize":9,"color":"#000",
   "margin":{"left":0,"top":56.692913328,"right":7.559055110399999,"bottom":0},"hAlign":...}}]}}}
```
→ a template is **a grid of cells per paper size**; each cell stores the Vietnamese (`qn`) and Hán–Nôm (`nom`)
word plus absolute font/margin/hAlign/vAlign style. 744 of these × 1.54 MB = the reason the DB and installer are huge.
Placeholders are Vietnamese strings inside `<...>`.

### khachhangs
```json
{"groups":[{"$oid":"652e4d59b0e5b003608b09ed"}],"giaQuyen":[8 oids],"cacDiaChiCung":[oid],
 "cacThongtinCung":[oid],"cacChinhTien":[],"cacGiaTien":[],"active":false,"tienMaChung":[],
 "kinhChung":[],"createdAt":"2020-03-22T23:47:52.526Z","latestModified":"2026-01-21T11:56:22.316Z",
 "hoCung":"Trần","address":"1  tiểu khu 10, nông trường rạng đông, Nghĩa Hưng, Nam Định"}
```
→ household holds only refs; "gia quyến", "địa chỉ cúng", "thông tin cúng" live in child collections.
No index on name — only `active_-1_latestModified_-1` (search by name = collection scan).

### liemluatsos (per-template render config, Vietnamese keys persisted in JSON)
```json
{"longso":1,"shortUID":"aq1lO880ZM",
 "config":{"Lòng sớ":{"Chủ hộ":true,"Tên sớ":true,"Chính tiến":false},
  "Địa chỉ":{"Ngắt dòng":false,"Tên quốc gia":true,"Rút gọn":false},
  "Tín chủ":{"Tất cả trong một":true,"Cung mệnh":false,"Động bàng lâm":false,"Năm sinh":true,
   "Ngắt dòng":false,"Rút gọn":true,"Sao":false,"Số tuổi":true,"Xưng hô":true,"Ngạch sớ riêng":true,
   "Đồng Gia…Ngưỡng Can":true},
  "Gia tiên":{"Tất cả trong một":true,"An táng":true,"Năm mất":true,"Ngắt dòng":false,
   "Ngày mất":false,"Tháng mất":false,"Xưng hô":true}},
 "name":"Hà Bá Thủy Quan","lang":"songngu"}
```
→ **user-facing Vietnamese strings used as object keys in the database** — renaming a label breaks stored data.

### bosos (template set)
```json
{"active":true,"cacLongSo":[1,2,3,4,5,248,249,250,251,252,490,491,492,493,494],"name":"Bổ sung 3"}
```

### thongtincungs (ceremony)
```json
{"ngayCungAL":{"d":"2","m":"12","y":"2026"},"cacNgachSo":[oid],"active":true,
 "hoGiaDinh":oid,"gioCung":"thìn","tuanCung":oid,"noiCung":oid}
```
→ lunar date stored as three **strings**, no timezone, no validation.

### tinchus (21k docs)
fields seen: `hoh`, `nameRaw`, `printable`; index `hoh_-1_printable_-1_latestModified_-1_active_-1`,
`nameRaw_1`.
### diachicungs
```json
{"active":true,"diachi":[{"flipFlags":false,"dvhc":"Gia số","diaChi":"84"},{"dvhc":"Tổ","diaChi":"Kiên Thành"},
 {"dvhc":"Thị trấn","diaChi":"Trâu Quỳ"},{"dvhc":"Huyện","diaChi":"Gia Lâm"},{"dvhc":"Thành phố","diaChi":"Hà Nội"}],
 "hoGiaDinh":oid,"yNghe":"Y Vu","printable":false}
```
→ address is a **hand-ordered list of `{dvhc, diaChi, flipFlags}`** with free-text `dvhc` labels (not an enum, not normalized).
### BaseDict
```json
{"origin":"seal","active":true,"__t":"YNghe","qn":"y vu","nom":"依于"}
```
### autoincrements
```json
[{"_id":"longsoid","seq":657},{"_id":"longsotutao","seq":2}]
```
### recentusages
```json
{"shortUid":"k4yQj","longso":oid,"count":66,"enabled":false}
```

## Implications for a rewrite
1. **Template payload is the product.** 1.54 MB/doc × 744 with per-cell styles — this must stay compatible (or be re-encoded) or all 763 shipped templates (`longsogoc\*.zip`, 30.8 MB) become unusable.
2. `longsos` is served whole (`find()` without projection) → the "lag" is largely **JSON transfer/parse of megabyte templates** to the renderer.
3. Vietnamese strings as DB keys in `liemluatsos.config` = schema-by-convention; a rewrite needs a translation layer to a stable field-based schema.
4. Dates are strings (`ngayCungAL`), addresses are free-text ordered lists — both need normalization for multi-device use.
5. `BaseDict` 42k entries with discriminators is the Hán–Nôm knowledge base → read-only reference data, good candidate for a static asset instead of Mongo.
