# VLS247 — DATA MODEL & BUSINESS LOGIC (A3)

> Forensic read-only. Nguồn: `C:\Users\THHTP\vls247\src` (Electron backend gốc), `C:\Users\THHTP\vls247-next\packages\engine` (port), DB Mongo `127.0.0.1:7102` (`vls`, `vls2`).
> Script chỉ-đọc: `scripts/forensics/db_probe.js` (liệt kê collection + count), `scripts/forensics/db_fields.js` ($sample 8 doc/collection → field/kiểu/ví dụ).
> Nhãn: **VERIFIED** = đọc code hoặc query DB thấy trực tiếp; **INFERRED** = suy ra từ code nhưng không chạy; **UNVERIFIED** = chưa kiểm; **CONFLICT** = hai nguồn mâu thuẫn.
> Thời điểm chạy: 2026-11-26, Mongo 7102. Lưu ý: dữ liệu `vls` đã bị mutate tới 2026 (createdAt 2026-xx) — không phải ảnh gốc 2019.

---

## 0. Tóm tắt điều hành

- Backend gốc là **Express + Mongoose + Socket.IO + ElasticSearch**, không phải REST thuần: 60 route trong `src/server/router/router.js:36-141`, mỗi route map 1-1 tới controller/service `services/swagger/*`.
- 16 collection trong `vls`; 6 thực thể lõi: `khachhangs` (hộ), `tinchus` (nhân khẩu), `chinhtiens` (người mất cúng chính tiến), `giatiens` (gia tiên), `thongtincungs` (1 buổi cúng), `longsos` (mẫu sớ, `_id` là **Number**).
- Toàn bộ schema dùng collation `vi@collation=traditional, strength:1` → so sánh tiếng Việt **bỏ dấu**; `timestamps.updatedAt = latestModified`.
- Port `vls247-next` **đổi tên collection**: `tinchus → persons`, `khachhangs → households`, `longsos → templates`, `bosos → templateSets`, `liemluatsos → templateRules`; thêm `tenants/users/households/printJobs/soOverrides`. Xem §1.3.
- **CẢNH BÁO dữ liệu**: `vls` và `vls2` **không cùng trạng thái**. `vls2` nhiều hơn: khachhangs 411 vs 266, chinhtiens 69 vs 58, giatiens 1901 vs 1891, tinchus/persons 21208 vs 21160, diachicungs 4030 vs 4029. `recentusages`, `checkrestores`, `autoincrements`, `duplicateds` **không có** trong `vls2`.

---

## 1. Collection inventory — DB `vls`

Lệnh: `node scripts/forensics/db_probe.js` → 16 collection; `node scripts/forensics/db_fields.js` → field/kiểu/ví dụ. **VERIFIED**.

| Collection | Docs | Vai trò |
|---|---:|---|
| BaseDict | 41955 | Từ điển Nôm/Hán-Việt dùng chung, có discriminator `__t` |
| autoincrements | 2 | Bộ đếm `_id` số cho `longsos` |
| bosos | 26 | Bộ sớ (nhóm lòng sớ) |
| checkrestores | 11 | Log kiểm tra khôi phục DB |
| chinhtiens | 58 | Chính tiến (người mất) |
| diachicungs | 4029 | Địa chỉ cúng đã tách từ |
| duplicateds | 0 | Hàng đợi chống trùng (rỗng) |
| giatiens | 1891 | Gia tiên |
| khachhangs | 266 | Hộ gia đình / khách hàng |
| liemluatsos | 762 | Điều kiện + cấu hình in của từng lòng sớ |
| longsos | 744 | Template lòng sớ (`_id:Number`, `template` JSON) |
| nhomkhachhangs | 2 | Nhóm khách hàng |
| recentusages | 1368 | Lịch sử dùng lòng sớ (gợi ý gần đây) |
| settingssos | 1 | Cấu hình toàn cục (in, font, sao hạn) |
| thongtincungs | 1135 | Thông tin 1 buổi cúng của hộ |
| tinchus | 21160 | Tín chủ / thành viên hộ |

### 1.1 Field chính (từ `db_fields.js`)

**khachhangs** (16 field top-level quan sát được; schema khai báo thêm nhiều field khác):
`cellphone:string` (validate `libphonenumber-js` VN — `models/KhachHang.js:38-45`), `address:string`, `hoCung:string` (`"Cấn"`, `"Nguyễn"`), `soTienLe:{total:number,unit:'VND'}` (`models/KhachHang.js:65-75`), `notes:string`, `ngayDangKiCung:string` (free-style, vd `"11:30 10/3/2018AL"` — comment `models/KhachHang.js:85-94`), `tienMaChung:[TienMa]`, `kinhChung:[BoKinh]`, `loiCau:string`, `groups:[OID→NhomKhachHang]`, `giaQuyen:[OID→TinChu]`, `cacDiaChiCung:[OID→DiaChiCung]`, `cacThongtinCung:[OID→ThongtinCung]`, `cacChinhTien:[OID→ChinhTien]`, `cacGiaTien:[OID→GiaTien]`, `active:boolean`, `createdAt/latestModified:date`.
Quan hệ: **cha** của TinChu/ChinhTien/GiaTien/ThongTinCung/DiaChiCung (tất cả đều có `hoGiaDinh`), **con** của NhomKhachHang (`groups`).

**tinchus**: `printable:bool`, `hoh:bool` (bắt buộc, alias `chuHo` — `models/TinChu.js:52-57`), `properName:{surname,midname,lastname}` (bắt buộc), `nameRaw:string`, `xungHo:OID→XungHo`, `gender:OID→GioiTinh`, `dob:{day,month,year}` (năm bắt buộc, `models/Date.js:17-21`), `phapDanh:string`, `vaiTro:enum['con','cha','mẹ',null]`, `tuoiChuoc:number min 0`, `ngachSoRieng:OID→NgachSo`, `hoGiaDinh:OID→KhachHang`, `active`.
Ví dụ thật: `dob:{year:"1971"}`, `gender:OID(5c32f765...58491)`.

**chinhtiens**: `nguoiDungCung:OID`, `xungHo:OID` (**required**), `properName` (required), `yearOfBirth:number` required min 1900 + `<= currentYear`, `gender:OID` required, `yearOfDeath:number` required min 1900 + `<= currentYear`, `monthOfDeath:string` enum `[null, '1'..'12', THANG_BAN, THANG_KIM, THANG_CAT, THANG_MUOI, THANG_DUONG]`, `dayOfDeath:string` enum `[null,'1'..'31', NGAY_KIM, NGAY_CAT, NGAY_MUOI, NGAY_DUONG]`, `hourOfDeath:string` enum `LUNAR_HOURS`, `tuanCung:OID` required, `cacTienMa:[TienMa]`, `cacKinhTriTung:[BoKinh]`, `anTang:[DCItem]`, `anTangText:string`, `hoGiaDinh:OID`, `active`.
Bằng chứng: `models/ChinhTien.js:66-158`.

**giatiens**: `printable`, `xungHo:OID`, `properName` required, `dateOfDeath:string` (**free string** vì nhập tuỳ ý — comment `models/GiaTien.js:67-73`), `cacTienMa`, `cacKinhTriTung`, `anTang:[DCItem]`, `anTangText`, `hoGiaDinh`, `active`. Bằng chứng `models/GiaTien.js:43-114`.

**thongtincungs**: `noiCung:OID→NoiCung`, `tuanCung:OID→TuanCung`, `gioCung:string enum LUNAR_HOURS`, `ngayCungAL:{d,m,y,leap}` **required** (default `{d:'cát',m:'kim',y:currentYear,leap:false}`; validator cho phép d/m là chữ như `'cát'`,`'kim'` — `models/ThongTinCung.js:64-88`), `cacNgachSo:[OID→NgachSo]` (0-2 phần tử: [0]=ngạch chính, [1]=ngạch riêng — comment `:91-102`), `hoGiaDinh:OID`, `active`.

**longsos**: `_id:Number` (khai báo tường minh `models/LongSo.js:34`, vì source map mất), `lang:enum LONG_SO_LANGUAGE` default `'qn'`, `name:string` required, `shortUID:string` (hash nội dung template), `description`, `template:Object` required + validate plain object, `kind:enum WORSHIP_KIND`, `placeholders:[]` required + validate **tập con** của `constants.LONG_SO_PLACEHOLDERS` (`models/LongSo.js:100-123`), `active`, `verified:bool`, `cacBoSo:[OID→BoSo]`.
Ví dụ: `_id:484`, `name:"Tống Thần"`, `template.A2.cells[]` chứa `qn/nom` + style.

**bosos**: `name`, `description`, `cacLongSo:[Number]` (**mảng số**, không ref), `active`.
**liemluatsos**: `name`, `longso:number` (khóa số), `lang:enum`, `shortUID`, `config:Object` (bật/tắt từng mục in theo nhóm `Lòng sớ/Địa chỉ/Tín chủ...`).
**diachicungs**: `hoGiaDinh:OID`, `diachi:[{diaChi:string, flipFlags:bool}]`, `yNghe:string`, `active`.
**nhomkhachhangs**: `name`, `description`, `customers:[OID→KhachHang]` (quan hệ **2 chiều** với `khachhangs.groups`), `active`.
**settingssos** (singleton): `backupFolder:"D:\"`, `cauHinhIn:{paper:'A3s',width,height,...}`, `dpi:96`, `fontChuMacDinh`, ~35 cờ `isHien*/isIn*/isRutGon*`, `loaiThayCung:OID`, `printingPriority:"customer"`, `soDangSaoMoiNguoiMotLa:[496,254,7]`, `soSaoLuonInSao:[507,265,17]`, `soTetNamCuNamMoi:[513,512,511,271,270,269,23,22,21]`, `tenThayCung`.
**autoincrements**: `{_id:string, seq:number}` — `longsoid:657`, `longsotutao:2`.
**recentusages**: `longso:number|OID`, `shortUid:string`, `count:number`.
**BaseDict**: `__t` (discriminator: `NomDict`, `GioiTinh`, `XungHo`, `TenMa`, `TenKinh`, `NgachSo`, `NoiCung`, `TuanCung`, `DonViMa`, `DonViHanhChinh`, `DiaDiem`, `PhapDanhThayCung`, `NguoiDungCung`, `YNghe`, ...), `qn`, `nom`, `canchi`, `meaning`, `origin ('seal'|'customize')`, `active`, `dcType:OID`.

### 1.2 Quan hệ (ERD text)

```
NhomKhachHang.customers  <-->  KhachHang.groups
KhachHang 1--n TinChu.giaQuyen            (hộ chứa nhiều tín chủ)
KhachHang 1--n ChinhTien.hoGiaDinh
KhachHang 1--n GiaTien.hoGiaDinh
KhachHang 1--n ThongTinCung.hoGiaDinh
KhachHang 1--n DiaChiCung.hoGiaDinh
ThongTinCung.cacNgachSo -> NgachSo (BaseDict)
ThongTinCung.noiCung -> NoiCung ; .tuanCung -> TuanCung
TinChu.xungHo -> XungHo ; .gender -> GioiTinh ; .ngachSoRieng -> NgachSo
ChinhTien.tuanCung -> TuanCung ; .nguoiDungCung -> NguoiDungCung
LongSo.cacBoSo -> BoSo (và BoSo.cacLongSo là mảng Number, KHÔNG đồng bộ 2 chiều tự động)
LiemLuatSo.longso (Number) -> LongSo._id
RecentUsage.longso -> LongSo._id
```
**VERIFIED** từ `ref:` + field thực tế. Lưu ý: `boSo.cacLongSo` là `[Number]` còn `longSo.cacBoSo` là `[ObjectId]` → **hai chiều lưu khác kiểu**, không có ràng buộc DB.

### 1.3 DB `vls2` (Next) — mapping

| vls | vls2 | Docs vls2 |
|---|---|---:|
| khachhangs | households (+ persons?) | 390 (vls 266) |
| tinchus | persons | 21160 |
| longsos | templates | 744 |
| bosos | templateSets | 26 |
| liemluatsos | templateRules | 762 |
| — | tenants/users/printJobs/soOverrides | 1/4/0/0 |
| recentusages/checkrestores/autoincrements/duplicateds | **(không có)** | — |

`BaseDict`, `chinhtiens`, `giatiens`, `thongtincungs`, `diachicungs`, `nhomkhachhangs`, `settingssos` giữ nguyên tên. **CONFLICT**: số doc lệch → `vls2` không phải bản clone tại một thời điểm của `vls`.

---

### 1.4 Toàn vẹn tham chiếu — DB `vls` **HỎNG NẶNG**

Lệnh: `node scripts/forensics/db_integrity.js` (**VERIFIED**, read-only):

| Kiểm tra | Kết quả |
|---|---|
| `tinchus.hoGiaDinh` trỏ tới `khachhangs` không tồn tại | **19.963 / 21.160 doc** (3.815 hộ id khác nhau) |
| `giatiens.hoGiaDinh` orphan | **1.888 / 1.891** |
| `diachicungs.hoGiaDinh` orphan | **3.754 / 4.029** |
| `thongtincungs.hoGiaDinh` orphan | **892 / 1.135** |
| `chinhtiens.hoGiaDinh` orphan | 57 / 58 |
| `khachhangs.giaQuyen` trỏ `tinchus` không tồn tại | 0 / 1.197 (sạch) |
| `bosos.cacLongSo` trỏ `longsos._id` không tồn tại | 19 / 757 |
| `liemluatsos.longso` trỏ `longsos._id` không tồn tại | 19 / 762 |
| Soft-delete | khachhangs 40/266, tinchus 341/21160, chinhtiens 19/58, giatiens 9/1891, longsos 0/744 |
| `settingssos.loaiThayCung` | tồn tại trong BaseDict (1) |

Cơ chế: `khachhangs` hiện tại chỉ 266 doc, `createdAt` **2026-02**; trong khi tín chủ/gia tiên/địa chỉ cúng là dữ liệu **2019**. → Collection cha đã bị **reseed/xoá một phần**, con trỏ tới hộ cũ không còn. DB `vls` là **DB đã bị phá**, không dùng làm "golden" để so sánh hành vi.

**vls2 (Next)**: `households` 390 doc, **390/390 có `legacyId`**; 390/390 `legacyId` tồn tại trong `vls2.khachhangs` (411 doc), 266/390 tồn tại trong `vls.khachhangs`. `persons` 21.160 doc và **21.160 doc có `hoGiaDinh` KHÔNG khớp `households._id`** — Next cố ý giữ ref legacy và đi qua `households.legacyId` (`packages/api/src/app.mjs:158-162`). Ngoài ra **32 `tenantId` khác nhau** trong households nhưng `tenants` chỉ có 1 doc. **CONFLICT**.

---

## 2. Validation 6 thực thể lõi & quy tắc nghiệp vụ

### 2.1 khachhangs

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `cellphone` phải là số VN hợp lệ (`isValidNumber(...,'VN')`) | `models/KhachHang.js:40-43` | VERIFIED |
| `soTienLe.total` là number `>= 0`, default `{total:0,unit:'VND'}` | `models/KhachHang.js:65-75` | VERIFIED |
| Collation bỏ dấu + `caseLevel` + `numericOrdering` | `models/KhachHang.js:168-174` | VERIFIED |
| Tạo mới: **xóa vĩnh viễn record rỗng gần nhất** nếu không có giaQuyen/địa chỉ/thông tin cúng/chính tiến/gia tiên | `services/swagger/KhachHangService.js:304-319` | VERIFIED |
| Lưu khách: nếu `groups` có → `clearNhomKH` rồi add lại (không merge) | `KhachHangService.js:291-294` | VERIFIED |
| Xóa mềm mặc định (`active=false`); `force:true` mới xóa cứng | `KhachHangService.js:333-361` | VERIFIED |
| `address` rỗng → lấy từ `cacDiaChiCung[0].diachi` join `, ` **và ghi ngược vào DB** | `KhachHangService.js:239-246`, `:140-146` | VERIFIED |
| `hoCung` rỗng → fallback `headOfHouse.properName.surname` | `KhachHangService.js:234-237` | VERIFIED |
| `ngayDangKiCung` lưu `yyyy-mm-dd`, trả ra `dd/mm/yyyy` | `KhachHangService.js:228-232` | VERIFIED |
| Chỉ 1 chủ hộ: khi lưu tín chủ `hoh:true`, mọi tín chủ khác trong hộ bị set `hoh:false` | `services/swagger/TinChuService.js:121-129` | VERIFIED |

### 2.2 tinchus

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `hoh` và `properName` bắt buộc | `models/TinChu.js:52-68` | VERIFIED |
| `vaiTro ∈ {con, cha, mẹ, null}` (dùng cho "sớ khoán") | `models/TinChu.js:108-112` | VERIFIED |
| `tuoiChuoc >= 0` ("tuổi âm chuộc") | `models/TinChu.js:114-118` | VERIFIED |
| `dob.year` bắt buộc (chuỗi), day/month optional | `models/Date.js:8-21` | VERIFIED |
| Trả về: dịch xưng hô/giới tính/pháp danh/tên sang Nôm, tính **sao, hạn (vận hạn), bát quái (cung mệnh)**, can chi năm sinh, tuổi âm | `services/swagger/TinChuService.js:36-48` | VERIFIED |
| `properName` dịch sang Nôm rồi dịch ngược `getTenQuocNgu` để trả `properName` | `TinChuService.js:49` | VERIFIED |
| Xóa mềm mặc định | `TinChuService.js:156-171` | VERIFIED |
| Lưu tuần tự từng tín chủ (không transaction) | `TinChuService.js:148-154` | VERIFIED |

### 2.3 chinhtiens

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `xungHo`, `properName`, `yearOfBirth`, `gender`, `yearOfDeath`, `tuanCung` required | `models/ChinhTien.js:66-158` | VERIFIED |
| `yearOfBirth >= 1900` và `<= currentYear` | `models/ChinhTien.js:86-97` | VERIFIED |
| `yearOfDeath >= 1900` và `<= currentYear` | `models/ChinhTien.js:111-122` | VERIFIED |
| Ngày/tháng/giờ mất là **chuỗi âm lịch**, chấp nhận cả chữ đặc biệt: tháng `bán/kim/cát/mười/đường`, ngày `kim/cát/mười/đường`, giờ trong `LUNAR_HOURS` | `models/ChinhTien.js:127-149`, hằng số `constants/common.js` | VERIFIED |
| `anTang` là mảng DCItem (địa chỉ tách từ), `anTangText` để index search | `models/ChinhTien.js:170-184` | VERIFIED |
| Không có validator "năm mất >= năm sinh" | grep `ChinhTien.js` không thấy | VERIFIED (thiếu ràng buộc) |

### 2.4 giatiens

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `properName` required; các field khác optional | `models/GiaTien.js:59-65` | VERIFIED |
| `dateOfDeath` là **String tự do** (không parse âm lịch) | `models/GiaTien.js:67-73` | VERIFIED |
| Không có `yearOfBirth`/`gender` → không tính sao hạn cho gia tiên | `models/GiaTien.js:38-115` | VERIFIED |

### 2.5 thongtincungs

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `ngayCungAL` required; default `d:'cát', m:'kim'` (ngày "cát", tháng "kim") | `models/ThongTinCung.js:64-72` | VERIFIED |
| Validator: nếu ≥2 trong d/m/y là null → invalid; d 1..30 **hoặc string**, m 1..12 **hoặc string**, y ≥1900 **hoặc string**. Bug tiềm ẩn: `validM` dùng `isString(d)` thay vì `isString(m)`; `validY` cũng dùng `isString(d)` | `models/ThongTinCung.js:73-87` | VERIFIED (bug) |
| `cacNgachSo` tối đa 2: [0] ngạch tự động, [1] ngạch riêng | `models/ThongTinCung.js:91-102` | VERIFIED |
| `gioCung` lowercase theo `LUNAR_HOURS` | `models/ThongTinCung.js:51-58` | VERIFIED |

### 2.6 longsos

| Quy tắc | Bằng chứng | Nhãn |
|---|---|---|
| `_id` kiểu **Number** (không ObjectId) | `models/LongSo.js:34` + DB sample `_id:484` | VERIFIED |
| `name`, `template`, `placeholders` required | `models/LongSo.js:49-123` | VERIFIED |
| `placeholders` phải là **tập con** của `constants.LONG_SO_PLACEHOLDERS` (so khớp lowercase+trim) | `models/LongSo.js:100-123` | VERIFIED |
| `lang ∈ LONG_SO_LANGUAGE` (qn/nom/songngu), default `qn` | `models/LongSo.js:39-44` + DB `nom`,`songngu` | VERIFIED |
| `kind ∈ WORSHIP_KIND` (`tradition`...) | `models/LongSo.js:90-94` + DB `tradition` | VERIFIED |
| `verified` default false — cờ duyệt nội dung | `models/LongSo.js:135-139` | VERIFIED |
| `shortUID` **không unique** (nhiều thầy dùng trùng sớ) — cố ý | `models/LongSo.js:55-60` | VERIFIED |

---

## 3. Chức năng nghiệp vụ backend (routes → service)

Nguồn route: `src/server/router/router.js`. Trạng thái "có trong Next?" xem §5.

| # | Chức năng | Entry (controller → service) | Input | Output | Ràng buộc / lỗi | Next |
|---|---|---|---|---|---|---|
| 1 | Lấy hộ theo id | `controllers/swagger/KhachHang.js` → `KhachHangService.getKhachHangById` | `cId` | hộ + chủ hộ + kinh/tiến mã đã dịch + lời cầu Nôm | populate `groups/tenMa/donviMa/kinhTriTung/cacDiaChiCung` (chỉ 1 địa chỉ active) | CÓ |
| 2 | Danh sách hộ (phân trang) | `getListKhachHang` | pageSize,pageNum,active,groupId,conditions | `{results,count}` | `paginate` plugin | CÓ |
| 3 | Tạo/cập nhật hộ | `addOrUpdateCustomer` | body hộ | hộ đã load | xóa record rỗng; clear+add groups | CÓ |
| 4 | Cập nhật nhiều hộ | `updateCustomers` | `{data:[]}` | mảng hộ | Promise.all, không transaction | CÓ |
| 5 | Xóa hộ / xóa nhiều | `deleteCustomer`, `deleteManyCustomer` | `{id(s),force}` | bool | mặc định xóa mềm | CÓ |
| 6 | Thêm/xóa hộ khỏi nhóm | `addCustomerIntoGroup`, `deleteCustomerFromGroup` | customerIds, groupIds | bool | bulk | CÓ |
| 7 | DS tín chủ theo hộ | `TinChu.getListTinChuByFamilyId` | familyId | mảng tín chủ đã dịch | chỉ `active:true` | CÓ |
| 8 | Lưu tín chủ | `TinChuService.saveTinChu` | mảng | mảng đã load | 1 chủ hộ/hộ; tuần tự | CÓ |
| 9 | Xóa tín chủ | `deleteTinChu` | `{ids,force}` | bool | xóa mềm | CÓ |
| 10 | Gợi ý địa chỉ | `DiaChi.getSuggestDiaChi` | chuỗi địa chỉ | gợi ý | `utils/address_suggestion.js` | THIẾU |
| 11 | DS địa chỉ cúng | `DiaChi.getListDiaChiByFamilyId` | familyId | mảng | — | CÓ |
| 12 | Lưu/xóa địa chỉ cúng | `saveDiaChi`/`deleteDiaChi` | body | — | — | CÓ |
| 13 | Tiền xử lý địa chỉ (QN→Nôm) | `DiaChi.translateAddress` | địa chỉ | `{qn,nom}` | `translator/translate_address.js` | THIẾU |
| 14 | DS thông tin cúng | `Cung.getListCungByFamilyId` | familyId | mảng | — | CÓ |
| 15 | Lưu/xóa thông tin cúng | `saveCung`/`deleteCung` | body | — | validator ngayCungAL | CÓ |
| 16 | DS chính tiến | `ChinhTien.getListChinhTienByFamilyId` | familyId | mảng | — | CÓ |
| 17 | Lưu/xóa chính tiến | `ChinhTienService` | body | — | required/year | CÓ |
| 18 | DS gia tiên | `GiaTien.getListGiaTienByFamilyId` | familyId | mảng | — | CÓ |
| 19 | Lưu/xóa gia tiên | `GiaTienService` | body | — | properName required | CÓ |
| 20 | Từ điển (BaseDict) CRUD | `TuDien.*` → `TuDienService` | qn/nom/... | — | discriminator | MỘT PHẦN |
| 21 | Ngạch sớ CRUD | `NgachSo.*` | — | — | BaseDict | MỘT PHẦN |
| 22 | Nơi cúng CRUD | `NoiCung.*` | — | — | — | MỘT PHẦN |
| 23 | Pháp danh thầy cúng CRUD | `PhapDanhThayCung.*` | — | — | — | MỘT PHẦN |
| 24 | Đơn vị hành chính CRUD | `DonViHanhChinh.*` | — | — | — | MỘT PHẦN |
| 25 | Địa điểm CRUD | `DiaDiem.*` | — | — | — | MỘT PHẦN |
| 26 | Họ tên CRUD + lưu nhiều | `HoTen.*` → `saveMutipleHoTen` | — | — | — | MỘT PHẦN |
| 27 | Xưng hô CRUD | `XungHo.*` | — | — | — | MỘT PHẦN |
| 28 | Tên mã CRUD | `TenMa.*` | — | — | — | MỘT PHẦN |
| 29 | Người dùng cung CRUD | `NguoiDungCung.*` | — | — | — | MỘT PHẦN |
| 30 | Tuần cúng CRUD | `TuanCung.*` | — | — | — | MỘT PHẦN |
| 31 | Đơn vị mã CRUD | `DonViMa.*` | — | — | — | MỘT PHẦN |
| 32 | Tên kinh CRUD | `TenKinh.*` | — | — | — | MỘT PHẦN |
| 33 | Nhóm khách hàng CRUD | `NhomKhachHang.*` | — | — | quan hệ 2 chiều | MỘT PHẦN |
| 34 | Lòng sớ: list/save/delete/update nhiều | `LongSo.*` | — | — | `_id` Number, placeholders subset | MỘT PHẦN |
| 35 | Thêm/xóa lòng sớ khỏi nhiều bộ | `themLongSoVaoCacBoSo`, `xoaLongSoTuCacBoSo` | — | — | cập nhật 2 chiều thủ công | MỘT PHẦN |
| 36 | Bộ sớ CRUD + lấy theo ids | `BoSo.*` | — | — | — | MỘT PHẦN |
| 37 | Render preview mẫu sớ | `RenderTemplate.renderMauSo` | longso + data | HTML/JSON | `vlstpl_engine/*` | CÓ |
| 38 | Render template | `renderTemplate` | template + data | — | — | CÓ |
| 39 | Đo số (measure) template | `measureTemplateNum` | — | số | dùng cho phân trang in | THIẾU |
| 40 | Render cúng lễ đầu năm | `renderCungLeDauNam` | — | — | `utils/GenCungLeDauNam.js` | THIẾU |
| 41 | Render dâng sao giải hạn | `renderDangSaoGiaiHan` | — | — | `utils/GenDangSaoGiaiHan.js` | THIẾU |
| 42 | Trạng thái in | `Printing.printingStatus` | — | — | — | MỘT PHẦN |
| 43 | In nhiều lòng sớ | `printMultipleTemplates` | — | — | `utils/printing.js`, `printer.js` | CÓ |
| 44 | In cúng lễ đầu năm / dâng sao | `printCungLeDauNam`, `printDangSaoGiaiHan` | — | — | — | THIẾU |
| 45 | Settings: get/save | `SettingsSo.*` | — | settings | singleton | THIẾU |
| 46 | Danh sách sao + lưu sao xấu | `getListSao`, `saveSaoXau` | — | — | model `Sao` | THIẾU |
| 47 | Danh sách máy in (online/local) | `getListOnlinePrinters`, `getAllPrinters` | — | — | — | THIẾU |
| 48 | Liêm luật sớ: list/save nhiều/delete/chọn | `LiemLuatSo.*` | — | — | `select*` ghi `recentusages` | MỘT PHẦN |
| 49 | Search toàn văn | `ElasticSearch.search` | query | hits | ES + fallback Mongo | THIẾU |
| 50 | Search khách hàng | `searchCustomers` | query | hits | — | THIẾU |
| 51 | Gợi ý dữ liệu (autocomplete) | `SuggestionData.getSuggestionData` | type | mảng | 4 route phụ | THIẾU |
| 52 | Socket.IO realtime | `socket-io/index.js` | — | — | in/print status | MỘT PHẦN |

> Cột "Next" đã đối chiếu với `packages/api/src/app.mjs` (route thật, xem §5). "MỘT PHẦN" = chỉ còn đường đọc hoặc chỉ một nửa CRUD.

---

## 4. Quy tắc đặc biệt

### 4.1 Năm sinh / âm lịch / tuổi mụ / sao hạn — CÔNG THỨC VERIFIED

Tất cả tính **on-the-fly**, không lưu DB.

| Đại lượng | Công thức | Bằng chứng |
|---|---|---|
| Tuổi mụ (`age(true)`) | `currentYear() - dob.year + 1`; thiếu `dob.year` → `null` | `models/TinChu.js:655-664` |
| Tuổi dương (`age(false)`) | `currentYear - dob.year` | `models/TinChu.js:663` |
| Năm chuộc (sớ khoán) | `currentYear + (tuoiChuoc - tuổi hiện tại)`; `tuoiChuoc` null → `undefined` | `models/TinChu.js:671-684` |
| Sao (9 sao) | `tuoiAL % 9` → Mộc Đức/Lá Hầu/Thổ Tú/Thuỷ Diệu/Thái Bạch/Thái Dương/Văn Hớn/Kế Đô/Thái Âm; **bảng nam khác nữ**; chỉ trả khi `0 < tuổi < 91` | `utils/common.js:260-294` |
| Vận hạn (8 hạn) | `r=tuoi%8; q=floor(tuoi/10); han=(r + (9-(q%10))) % 8` → Địa Vong/Điểm Vương/Huỳnh Tiền/Tam Kheo/Ngũ Mộ/Thiên Tinh/Tân Tân/Thiên La; nam/nữ khác nhau; chỉ `10..88` | `utils/common.js:304-338` |
| Cung mệnh (bát quái) | tổng 4 chữ số **năm dương** `% 9` → Khôn/Tốn/Khảm/Cấn/Ly/Đoài/Càn/Chấn; nam/nữ khác nhau | `utils/common.js:347-373` |
| Bàng/Động | tuổi AL chẵn → "bàng", lẻ → "động"; chỉ `10 < tuổi < 121` | `models/TinChu.js:778-792` |
| Can chi năm sinh | `canChiYearOfBirth()` — dùng `amlich-aa98` / bảng can chi | `models/TinChu.js:492-516` (thân hàm: INFERRED) |

- Cả 3 hàm sao/hạn/cung mệnh đều nhận `isMale` từ `gender.qn.toLowerCase()`; `isMale = (qn === 'nam' || qn === 'tăng')` — `models/TinChu.js:692`.
- Thiếu `gender` hoặc chưa `populate('gender')` → `sao()/vanHan()/cungMenh()` trả `null` hoặc reject; service bắt lỗi và trả `undefined` (`services/swagger/TinChuService.js:36-48`).
- `utils/amlich-aa98.js` — chuyển âm↔dương (AA98); dùng cho can chi / ngày cúng.
- `settingssos.soDangSaoMoiNguoiMotLa=[496,254,7]`, `soSaoLuonInSao=[507,265,17]`, `soTetNamCuNamMoi=[513,512,511,271,270,269,23,22,21]` = `_id` lòng sớ cho nghi dâng sao / tết. **VERIFIED** (DB), ý nghĩa suy từ tên field (**INFERRED**).
- `utils/GenDangSaoGiaiHan.js`, `utils/GenCungLeDauNam.js` sinh payload 2 nghi lễ này.

### 4.2 Giới tính ảnh hưởng gì

- Quyết định **bảng sao, bảng hạn, bảng cung mệnh** (mỗi bảng nam/nữ khác nhau) — §4.1.
- Dùng để dịch `nam/nữ/tăng/ni` sang Nôm (`translateGender`) — `models/TinChu.js:285`.
- `ChinhTien.gender` **required** (`models/ChinhTien.js:102-106`) → lưu bắt buộc khi nhập người mất.
- Không ảnh hưởng validate khác, không đổi cấu trúc sớ.

### 4.3 Quốc ngữ ↔ Nôm

- `translator/general.js` (58KB) — engine dịch chính (singleton `Translator.instance`); `translator/dict.js` + `translate_address.js` (địa chỉ), `translate_canchi.js`, `translate_numeric.js` (số → chữ Hán), `translate_propername.js` (tên riêng), `translate_huongtho.js`, `translate_bangdong.js`, `translate_dmys.js` (ngày/tháng/năm).
- Mọi text trên sớ lưu cặp `qn`/`nom`; `LongSo.lang: 'qn'|'nom'|'songngu'`.
- Dịch ngược Nôm→Quốc ngữ dùng `getTenQuocNgu` (dùng lại khi đọc `properName` — `TinChuService.js:49`).
- `utils/vi_no_diacritic_mark.js` — bỏ dấu tiếng Việt (search/index ES).

### 4.4 Import/Export, sao lưu/khôi phục

- `utils/import_old_versions.js` (38KB) — migrate dữ liệu từ phiên bản cũ (mapping version → schema hiện tại). **Chưa đọc chi tiết** → INFERRED.
- `src/restore_db.js` — khôi phục DB; `checkrestores` collection ghi `{isRestored, createdAt}`.
- `settingssos.backupFolder = "D:\"` — thư mục backup.
- Xuất/in: `utils/printing.js`, `utils/printer.js`, `utils/html2pdf.js`, `utils/printing.js`; socket.io trả trạng thái in.
- Không có endpoint export CSV/Excel trong router; export chỉ qua in/PDF (**VERIFIED** theo `router.js`).

---

## 5. Port `vls247-next` — đối chiếu

### 5.1 Kiến trúc khác biệt (VERIFIED)

- Gốc: Express + **không auth**, 1 thầy/1 máy, Mongo local `vls`. Next: Fastify + JWT + **multi-tenant** (`tenantId` trên mọi doc) — `packages/api/src/app.mjs:65-119`.
- Next thêm **optimistic concurrency**: `rev` bắt buộc khi PATCH person/address (`app.mjs:298-317`), trả `409` nếu lệch — gốc không có.
- Next giữ **2 kho song song**: store Next (`households/persons/templates/templateSets/templateRules`) + **render store legacy** (`khachhangs/tinchus/longsos/...` trong `vls2`). Liên kết qua `households.legacyId` (`app.mjs:158-162`); `common` (tiền mã/kinh chung/ lời cầu) vẫn đọc từ doc khách hàng legacy (`app.mjs:171-172`).
- Next thay "sửa template" bằng `soOverrides` theo hộ (`app.mjs:632-670`), render áp override (`packages/engine/src/index.js:32-46`).
- `engine.astro(id)` dùng lại `TinChu.sao/vanHan/cungMenh` của vendor → công thức §4.1 không đổi (`engine/src/index.js:139-153`, `app.mjs:273-279`).

### 5.2 Endpoint Next (nhóm chức năng)

| Nhóm | Endpoint | Ghi chú |
|---|---|---|
| Auth | `POST /v1/auth/register`, `/v1/auth/login`, `GET /v1/me` | mới |
| Hộ | `GET/POST /v1/households`, `GET/PATCH/DELETE /v1/households/:id` | list có `q` regex tên + limit/offset (`app.mjs:121-132`) |
| Tín chủ | `GET/POST /v1/households/:id/persons`, `PATCH/DELETE /v1/persons/:id` | `?astro=1` trả sao/hạn/bát quái |
| Địa chỉ | `GET/POST /v1/households/:id/addresses`, `PATCH/DELETE /v1/addresses/:id` | — |
| Cúng | `GET/PUT /v1/households/:id/ceremony` | = thongtincung, 1 bản/hộ |
| Chung | `GET/PUT /v1/households/:id/common` | tiền mã/kinh/lời cầu (legacy) |
| Chính tiến / Gia tiên | `GET/POST /v1/households/:id/chinh-tien|gia-tien`, `PATCH/DELETE .../:rid` | CRUD đầy đủ |
| Từ điển | `GET /v1/dict/:kind` | **chỉ đọc**, 12 kind (`app.mjs:617-620`) |
| Template | `GET /v1/templates`, `/v1/templates/:id`, `/:id/rules`, `/:id/payload`, `/v1/template-sets`, `/:id` | **chỉ đọc** |
| Override | `GET/PUT/DELETE /v1/households/:id/overrides/:templateId` | thay sửa template |
| Ô chữ | `GET /v1/households/:id/templates/:templateId/cells` | sửa chữ trên sớ |
| Render | `POST /v1/render/preview`, `POST /v1/render/pdf` | engine vendor |
| In | `POST/GET /v1/print/jobs`, `GET /v1/print/jobs/:id`, `/:id/pdf`, `POST /v1/print/agent/claim`, `/:id/result` | thay socket.io bằng polling + print-agent |

### 5.3 Thiếu hoàn toàn so với gốc (đối chiếu 52 chức năng §3)

Search/ES (49-50), nhóm khách hàng (33), settings (45), danh sách sao (46), máy in (47), gợi ý dữ liệu (51), gợi ý/dịch địa chỉ (10,13), measure template (39), cúng lễ đầu năm & dâng sao giải hạn (40,41,44), ghi template/bộ sớ/liêm luật sớ (34-36,48 chỉ đọc), import/backup/restore (không có endpoint), Socket.IO (52 thay bằng polling).

### 5.4 Lệch data model Next vs gốc

- `households` **không chứa** `cellphone, hoCung, soTienLe, ngayDangKiCung, notes, loiCau, tienMaChung, kinhChung, groups` — các field này nằm ở `khachhangs` legacy; `groupIds: []` luôn rỗng (`app.mjs:151`) → **mất tính năng nhóm**.
- `persons` 21.160 nhưng `vls2.tinchus` vẫn còn 21.208 → **hai bản dữ liệu song song**, dễ lệch.
- `templateRules` = `liemluatsos` (762) nhưng không có API ghi; `templates` = `longsos` (744) chỉ đọc.
- `printJobs`/`soOverrides` rỗng; `tenants` 1 doc nhưng households có 32 `tenantId` khác nhau.

---

## 6. UNVERIFIED

1. Thân hàm `canChiYearOfBirth()` và `translateYoB/translateDoD/translateMoD` (`models/TinChu.js`, `ChinhTien.js`) — mới đọc tên/khai báo.
2. `amlich-aa98.js` có được gọi cho "tuổi mụ" hay chỉ can chi/ngày cúng.
3. Ý nghĩa nghiệp vụ 3 mảng `_id` sớ trong `settingssos` (dâng sao / tết).
4. `ElasticSearch` bắt buộc hay fallback Mongo khi ES down (`plugins/es/vlses.js`).
5. `import_old_versions.js` mapping version cũ → schema hiện tại.
6. `restore_db.js` + `checkrestores`: quy trình backup/restore thực tế.
7. `LiemLuatSo.config` — ý nghĩa từng cờ in (chỉ thấy JSON mẫu).
8. `NhomKhachHang` hai chiều có đồng bộ khi xóa cứng không.
9. Next: `soOverrides` áp lúc render có ghi đè đúng mọi placeholder không.
10. `diachicungs.diachi[].flipFlags` — thuật toán đảo thứ tự từ khi dịch địa chỉ.

---

## 7. Phát hiện chính (xếp theo mức nghiêm trọng)

1. **DB `vls` hỏng tham chiếu**: 19.963/21.160 tín chủ trỏ hộ không tồn tại; 1.888/1.891 gia tiên, 3.754/4.029 địa chỉ cúng, 892/1.135 thông tin cúng cũng orphan. Nguyên nhân: `khachhangs` bị reseed 2026 (266 doc) trong khi dữ liệu con là 2019. **VERIFIED** — không thể coi `vls` là baseline toàn vẹn.
2. **`vls2` không phải clone**: `khachhangs` 411 vs 266, `tinchus` 21208 vs 21160, `chinhtiens` 69 vs 58, `giatiens` 1901 vs 1891; `recentusages/checkrestores/autoincrements/duplicateds` biến mất. **VERIFIED**.
3. **Next mất nhóm khách hàng**: `groupIds: []` hard-code khi tạo hộ (`app.mjs:151`), không endpoint nhóm; gốc có quan hệ 2 chiều + 6 route. **VERIFIED**.
4. **Next bỏ toàn bộ search**: không endpoint `/search`, không ES; gốc có 2 route + index `es_indexed` trên ~10 field. **VERIFIED**.
5. **Next bỏ settings/sao/máy in/in nghi lễ**: không API cho `settingssos`, `sao`, printers, `render-cung-le-dau-nam`, `render-dang-sao-giai-han`. **VERIFIED**.
6. **Bug gốc**: `ChinhTienService.getListChinhTienByFamilyId` chỉ trả `results[0]` → hộ có nhiều chính tiến chỉ thấy 1 (`services/swagger/ChinhTienService.js:155-156`). **VERIFIED**.
7. **Bug validator**: `ThongTinCung.ngayCungAL` dùng `isString(d)` cho cả tháng và năm thay vì `isString(m)/isString(y)`; thiếu ràng buộc `yearOfDeath >= yearOfBirth` ở ChinhTien. **VERIFIED**.
8. **Hai chiều lưu khác kiểu**: `BoSo.cacLongSo: [Number]` vs `LongSo.cacBoSo: [ObjectId]`, không có hook đồng bộ; 19/757 ref bị mồ côi. **VERIFIED**.
9. **Next vẫn phụ thuộc kho legacy**: mọi field hộ ngoài `name/address` (điện thoại, họ cúng, tiền lễ, tiền mã, kinh, lời cầu) đọc/ghi qua `khachhangs` legacy; `households.legacyId` là mắt xích duy nhất. **VERIFIED** (`app.mjs:158-172`).
10. **32 tenantId vs 1 tenants doc** trong `vls2` → dữ liệu test lẫn production hoặc tenant bị xoá. **VERIFIED** (query), nguyên nhân **UNVERIFIED**.
