# A9 — RED TEAM độc lập (VLS247 → port Next)

Ngày: 2026-11-26 · Vai: phản biện, không viết lại báo cáo của agent khác · Quyền: READ ONLY trên app gốc/DB/bundle.
Mọi kết luận dưới đây do tôi tự chạy lệnh trên máy này, không dựa vào báo cáo A1–A6 (trừ khi ghi rõ "đối chiếu báo cáo").
Nhãn: **VERIFIED** (tự đo/tự đọc được) · **INFERRED** (suy ra từ code, chưa chạy) · **UNVERIFIED** · **CONFLICT** (nguồn mâu thuẫn).

Script tạm dùng để đo DB: `scripts/forensics/rt-db.cjs`, `rt-db2.cjs`, `rt-db3.cjs` (chỉ đọc, không ghi DB).

---

## 1. Kiểm chứng 5 khẳng định rủi ro cao nhất

### (a) "Nền vàng = 5 JPEG base64 trong main bundle; Next thiếu 4 mắt" → **ĐÚNG MỘT NỬA; phần "Next" bị ĐÁNH GIÁ THẤP**

Tự đo `C:\Users\THHTP\vls247-next\analysis\main.prod.js` (20.382.855 B):

- Đúng **5** chuỗi `data:image/jpeg;base64,`; độ dài base64 lần lượt **130.284 / 123.804 / 182.308 / 139.672 / 190.792** ký tự — **VERIFIED**.
- Cả 5 nằm trong cùng một module, context literal của bundle:
  `_engine/bg_base64_map.js":function(e,t,r){"use strict";Object.defineProperty(t,"__esModule",{value:!0}),t.default={a3s:"data:image/jpeg;base64,...",a3:"...",a2:"...",long:"...",super_long:"..."}`
  ⇒ **đúng 5 khổ**: `a3s, a3, a2, long, super_long` — **VERIFIED**.
- `renderer.prod.js`: `data:image/jpeg;base64` = **0** → ảnh nền **chỉ** có ở main bundle — **VERIFIED**.
- Cơ chế tiêu thụ (trích nguyên văn từ bundle, trong một template string HTML):
  `<script id="vlsscript" type="text/javascript"> window.VLS_BG_BASE64 = ${JSON.stringify(T)}; var hlcells = [...];`
  ⇒ main bundle **bơm** map vào iframe preview; `VLS_BG_BASE64` xuất hiện **1** lần trong main, **0** lần trong renderer — **VERIFIED**.

**Phản biện A4:** "Next thiếu **4 mắt**" là **sai hướng** (đánh giá thấp). Tôi grep toàn `C:\Users\THHTP\vls247-next\packages`:

- `VLS_BG_BASE64|bg_base64_map` → **0 match**.
- `backgroundImage` trong `packages/engine` (mọi .js/.mjs/.cjs) → **0 match**.
- `packages/web/js/views/editor.js` (474 dòng, 21.816 B) → **0 match** cho `background|bgColor|data:image`.
  ⇒ Next **không có bất kỳ mắt nào** của tính năng nền (không có map, không có consumer, không có CSS background) — **VERIFIED**. Đây là **mất toàn bộ tính năng**, không phải "thiếu 4/5".

**Lỗ hổng nguồn (mới):** `bg_base64_map.js` **không tồn tại dưới dạng file** ở bất kỳ đâu trong `C:\Users\THHTP\vls247` (grep `-Filter bg_base64_map*` = 0 file). Map chỉ tồn tại trong bundle minify ⇒ nếu rebuild từ `src` đã khôi phục, **không thể tái tạo 5 ảnh nền**. A1 (SOURCE-COVERAGE) chưa ghi nhận file nguồn này là "missing".

**CONFLICT nhỏ:** A4 nói `editor.min.js` gán `background-image`. File thật có ở `C:\Users\THHTP\vls247\dist\editor\editor.min.js` (43.669 B) và `…\Downloads\vlso247\x\asar\dist\editor\editor.min.js` (43.669 B) — **không** nằm trong `src-renderer` đã khôi phục. Cần đọc file này để chốt (xem §5, blind spot B3).

### (b) "763 ZIP ↔ 744 DB, 737 PASS L1/L2" → **SỐ ĐÚNG, NHƯNG KHÔNG CHỨNG MINH ĐƯỢC TƯƠNG ĐƯƠNG SẢN PHẨM**

Đối chiếu `docs/audit/L1L2-FULL.md` (tự đọc, không tin bản tóm tắt):

- §1: `PASS 737`, `FAIL 0`, `ERROR-PARITY 7`, `Tổng 744` (737+7=744, tự nhất quán) — **VERIFIED (số trong báo cáo)**.
- §6 coverage: `lang=songngu 221/221`, `nom 242/242`, `qn 274/281`; `kind=tradition 712/712`, `modern 25/32` — **VERIFIED (số trong báo cáo)**.
- 763 ZIP ↔ 744 doc: 19 ZIP mồ côi, chính báo cáo thừa nhận (§7 dòng "19 ZIP mồ côi vẫn để riêng") — **VERIFIED (số học 763−744=19 khớp)**.

Ba lỗ hổng làm "737 PASS" **không** đỡ được câu "engine port byte-identical với sản phẩm":

1. **PASS chỉ đúng ở chế độ cold.** §4 tự ghi: chạy warm trong **một** tiến trình → `PASS=672, FAIL=65`; chạy cold (mỗi mẫu một process) → 737. Nguyên nhân: engine gốc **sửa trực tiếp** `cellStyle.fontSize`/`cellStyle.margin` khi scale (`template.js:1453-1479`). App thật **luôn warm** (một tiến trình Electron in nhiều sớ) ⇒ **hành vi production chính là trạng thái FAIL 65/744**. Báo cáo gọi đây là "rủi ro kế thừa", nhưng chưa ai đo **bao nhiêu mẫu lệch trong warm trên bản port**; con số 65 là của **reference**, không phải của Next. ⇒ **UNVERIFIED (tác động lên Next)**, và bất kỳ tuyên bố "in ổn định" nào hiện tại là **false**.
2. **PASS = hash chuỗi HTML, không phải hình.** §2: `sha256(JSON.stringify(worships))`. L3 (ảnh) và L4 (PDF/in) **BLOCKED** (`L1L2-FULL.md:93`, `REFERENCE-L3L4.md`). Nền vàng/màu/font rendering/khổ giấy **không** nằm trong hash này. ⇒ 737 PASS **không** nói gì về giao diện in — nơi có lỗi nền (a).
3. **Một tổ hợp duy nhất.** §2 và §7: 1 hộ (`5e77f928cbd52004309293d1`), `lang='songngu'`, **A3s 470×300 mm**, `cellsConfigRuntime` rỗng, `isPreview=false`, 1 bộ `settingssos`. Các cờ `isHienVanHan`, `isRutGonSaoTuoi`, `isPrintAllInOne` chưa thử. ⇒ "737/744" **không** nhân lên thành "744 mẫu đã kiểm".

**Hệ quả tài liệu:** `docs/PLAN-COMMERCIAL.md:9` ghi "*Engine Hán–Nôm port | 737/744 lòng sớ byte-identical với code gốc*" **không kèm caveat cold/L1-L2**. Đây là câu dễ bị dùng làm cam kết nghiệm thu — **phải sửa thành "737/744 PASS L1/L2 ở chế độ cold, 1 hộ/1 ngôn ngữ/1 khổ; L3/L4 BLOCKED"**.

**Caveat phương pháp (đáng ghi):** cả 744 mẫu được so với reference chạy trên DB `vls` — chính DB mà A3 nói "hỏng tham chiếu". Với *render* thì chỉ cần doc + settings, nên kết quả không bị vô hiệu; nhưng nghĩa là **không có bộ dữ liệu sạch độc lập** để kiểm chéo. Ghi nhận **CONFLICT nhẹ**: A3 cấm dùng `vls` làm baseline dữ liệu, A5 lại dùng `vls` làm baseline render.

### (c) "DB `vls` hỏng tham chiếu, không dùng làm baseline" → **VERIFIED, tự đếm khớp**

Tự đếm trên `mongodb://127.0.0.1:7102/vls` (script `rt-db3.cjs`; FK thật là `hoGiaDinh`, không phải `householdId`):

| Collection | total | `hoGiaDinh=null` | parent distinct | parent mồ côi | **doc mồ côi** |
|---|---|---|---|---|---|
| tinchus | 21.160 | 0 | 4.069 | 3.815 | **19.963** |
| giatiens | 1.891 | 5 | 194 | 192 | **1.883** (+5 null = 1.888) |
| diachicungs | 4.029 | 0 | 3.965 | 3.724 | **3.754** |
| thongtincungs | 1.135 | 0 | 951 | 711 | **892** |
| chinhtiens | 58 | 0 | 37 | 36 | **57** |

- Khớp chính xác các số `DATA-MODEL.md:106-116,369` (19.963/21.160; 3.754/4.029; 892/1.135; 57/58) — **VERIFIED**.
- Riêng `giatiens`: báo cáo ghi **1.888**, tôi đếm **1.883 orphan + 5 null** = 1.888. Không phải sai số, nhưng báo cáo **gộp null vào orphan** mà không nói — **cần ghi rõ định nghĩa**, nếu không sẽ bị chất vấn.
- Bổ sung: `khachhangs` 266 doc nhưng **226 active**; `tinchus` 21.160 nhưng **20.819 active** ⇒ ngoài orphan còn **soft-delete lệch**, chưa báo cáo nào định lượng.

**Phát hiện mới (không báo cáo nào có): bản migrate `vls2` còn tệ hơn `vls` về toàn vẹn.**

| Đại lượng | vls | vls2 | Nhận xét |
|---|---|---|---|
| khachhangs | 266 | **411** | +145 |
| households | – | **390** | +124 so với 266 hộ gốc |
| tinchus / persons | 21.160 | 21.208 | +48 |
| chinhtiens | 58 | **69** | +11 |
| giatiens | 1.891 | **1.901** | +10 |
| persons.householdId mồ côi | – | **3.815 / 21.160** | 18% |
| persons.gioiTinhId != null | – | **0** | |
| vls.tinchus.gender != null | **18.733** | gender={} 100% | **mất 18.733 giá trị giới tính** |

⇒ Migration **không 1:1** và **làm rỗng trường giới tính**. `docs/P1.md:36-40` tuyên bố "khớp đếm 266 hộ / 21.160 người" — **hiện không còn đúng** (xem §3, false PASS).

### (d) "UI gốc nhập họ tên MỘT ô" → **VERIFIED**

`C:\Users\THHTP\vls247\src-renderer\app\containers\ThongTinSo\NewTabTinChu\config.js:37-42`:

```js
  HOTEN: {
    id: 4,
    name: '* Họ tên',
    type: null,          // text input thường, KHÔNG tách họ/đệm/tên
    width: 150,
  },
```

Cùng file: `GIOITINH` id 5 (`:49-54`, `type:'auto-complete'`), `NAMSINH` id 6 (`:43-48`), `NGAYSINH` id 7 (`:55-60`), `THANGSINH` id 8 (`:61-66`).
⇒ Nguyên bản: **một ô "Họ tên"** + giới tính + năm sinh + ngày/tháng sinh **riêng**. — **VERIFIED**.
Hệ quả quan trọng: **nguyên bản CŨNG tách ngày/tháng + năm** ⇒ khẳng định (e) "Next đòi ngày/tháng/năm" **không phải điểm khác biệt**. Điểm khác biệt thật là **tách họ/đệm/tên** và **mất ô giới tính**.

### (e) "Next tách họ/đệm/tên, đòi ngày/tháng/năm, bỏ Nam/Nữ" → **2/3 ĐÚNG; "đòi ngày/tháng/năm" SAI**

`C:\Users\THHTP\vls247-next\packages\web\js\views\households.js`:

- `:391-393` — `<label for="pf-last">Tên</label>` … `name="lastname" … required`
- `:396-397` — `Đệm` / `name="midname"`
- `:400-401` — `Họ` / `name="surname"`
  ⇒ tách 3 ô, **và thứ tự nhãn là Tên → Đệm → Họ** (ngược thứ tự Việt/Hán-Việt chuẩn Họ → Đệm → Tên) — **VERIFIED**.
- `:404-409` — `Ngày sinh` / `Tháng` / `Năm`: **không có `required`**, không `inputmode` mask ngày-tháng; `:445` gửi `dob:{day,month,year}`.
- **Không có input giới tính nào** trong toàn form (`:388-427`); `body` `:439-450` **không có** `gender`/`gioiTinhId`. — **VERIFIED**.
- Validate duy nhất: `:451-457` `if (!body.properName.lastname)` ⇒ chỉ **Tên** bắt buộc.

API `C:\Users\THHTP\vls247-next\packages\api\src\app.mjs`:

- `:238-240` `day/month/year` là `{type:'string', maxLength:2/2/4}` — **optional**;
- `:247-257` `properName{surname,maxLength:60; midname,120; lastname,60}`, `dob: dobSchema`;
- `:262` `gioiTinhId: refId` ⇒ **schema API VẪN CÓ giới tính**, chỉ **UI không gửi**;
- `:286-288` chỉ chặn khi thiếu cả `properName.lastname` và `nameRaw`.

⇒ Kết luận đúng phải là: **(e1) tách 3 ô tên — VERIFIED; (e2) UI bỏ giới tính — VERIFIED nhưng lỗi nằm ở UI + migration, không phải schema; (e3) "đòi ngày/tháng/năm" — SAI**, không required ở UI lẫn API. Sai này làm báo cáo **thổi phồng** một lỗi không tồn tại, trong khi bỏ sót lỗi thật: **18.733 giá trị giới tính đã mất khi migrate**.

**Rủi ro nghiệp vụ cụ thể của (e1):** engine/placeholder dùng `properName.lastname` làm `<tên chủ hộ>`; người dùng Next chỉ điền "Tên" (bắt buộc) mà bỏ "Họ" ⇒ sớ in ra **thiếu họ**, trong khi dữ liệu gốc lưu **một chuỗi họ tên đầy đủ** (`vls2.persons.nameRaw = "Trần Minh Trí"`, `name.lastname="Trí"`). Chưa có test nào bắt trường hợp này.

---

## 2. Chức năng/nhánh bị bỏ sót trong chiến dịch RE

Tôi liệt kê theo **sự tồn tại trong code gốc** (tự grep), đối chiếu `docs/FEATURE-INVENTORY.md`.

| # | Chức năng gốc | Bằng chứng | Trạng thái trong tài liệu | Trạng thái trong Next |
|---|---|---|---|---|
| 1 | **Undo/Redo từng ô** (5 bảng) | `app/core/UndoRedo.js:3 class UndoRedo`; `NewTabTinChu/reducer.js:16`, `NewTabCung/reducer.js:15`, `NewTabChinhTien/reducer.js:16`, `NewTabGiaTien/reducer.js:18`, `NewDiaChi/reducer.js:12` đều `import UndoRedo`; `constants.js` có `UNDO`; `VlsToolBar.js:217 icon={<Undo />}` | **KHÔNG có dòng nào** trong FEATURE-INVENTORY | `packages/web/js` grep `undo|redo` = **0 match** |
| 2 | **Sao lưu dữ liệu (backup)** | `containers\SettingPage\TabTongQuan\index.js:91 backUpData={this.backUpData}`; `components\SettingPage\TabTongQuan\UpdateData.js:6 import Backup` | **KHÔNG có dòng** | grep `backup` = 0 |
| 3 | **Nhập/khôi phục dữ liệu (restore)** | `containers\SettingPage\reducer.js:12 loadingImportData`; `containers\Home\index.js:21 import Restore`; `components\ThongTinSo\TableAllCustomer.js:137 isRestoreMode`; DB `vls.checkrestores` = **11 doc** | **KHÔNG có dòng** | grep `restore|importData` = 0 |
| 4 | **Trình tạo/sửa mẫu sớ** | `containers\TaiNguyenPage\{SettingTemplate,TabNgachSo,TabTaoBoSo,TabTaoLongSo,TabTuDien}` + `dist\editor\editor.min.js` (43.669 B) | Chỉ có "D1 chọn mẫu", không có "tạo/sửa mẫu" | chỉ có `views/editor.js` 21,8 KB, **không** có module bg (xem (a)) |
| 5 | **In danh sách / xuất danh sách** | FEATURE-INVENTORY B7 ghi ⛔ "chưa có" | có dòng nhưng **⛔** | chưa có (đúng như ghi) |
| 6 | **Chọn in / PrintPage / in nhiều hộ** | `containers\ChonInPage`, `containers\PrintPage` | D6/B6 có nhắc, chưa có bằng chứng hành vi | chưa rõ |
| 7 | **Tìm kiếm bảng** | `components\ThongTinSo\TableAllCustomer` (component bảng tổng) | không có dòng riêng | **CÓ** (Next tốt hơn tài liệu ghi): `households.js:21`, `templates.js:13`, `editor.js:165` |

**Kết luận mục 2:** báo cáo A9 nhận thấy **3 nhóm chức năng lớn hoàn toàn vắng mặt trong FEATURE-INVENTORY** (undo/redo, backup, restore/import). Với một app kế toán-sớ, **backup/restore là chức năng sống còn**; "không có dòng nào" nghĩa là chiến dịch RE **chưa từng đọc** các file đó, chứ không phải "đã đánh giá là không cần".

---

## 3. False PASS / kết luận thiếu bằng chứng trong báo cáo hiện có

| Nguồn | Câu bị chất vấn | Lý do (bằng chứng phản bác) |
|---|---|---|
| `docs/P1.md:36-40` | "`tenants 1, households 266, persons 21160, templates 744, templateRules 762` = số thật" | Đo lại `vls2`: **households=390, khachhangs=411, tinchus=21208, chinhtiens=69, giatiens=1901**, persons.householdId mồ côi **3.815**. Số liệu đã **stale hoặc sai** ⇒ PASS này không còn giá trị. |
| `docs/PLAN-COMMERCIAL.md:9` | "737/744 byte-identical" | Đúng số, thiếu caveat: **cold-only, L1/L2 (HTML string), 1 hộ/1 lang/1 khổ A3s**, L3/L4 BLOCKED. Dùng làm cam kết → **overstated**. |
| A4/TEMPLATE-ASSET-MAP | "Next thiếu **4 mắt**" | Next **thiếu cả 5** (0 tham chiếu tới `VLS_BG_BASE64`/`backgroundImage`) — đánh giá thấp mức thiệt hại. |
| A4 (chuỗi nhân quả) | "`editor.min.js` gán `background-image`" | File **không có** trong `src-renderer`; chỉ có ở `dist/editor/editor.min.js`. Chuỗi nhân quả chưa được chứng minh bằng trích dòng. **UNVERIFIED** (đang kiểm). |
| `docs/audit/REFERENCE-METHOD.md:5` | "dùng 12/12 PASS để kết luận cho 744 lòng sớ" | Chính văn bản thừa nhận suy diễn. Mọi tài liệu downstream trích "744 verified" là **false**. |
| `DATA-MODEL.md:369` | "1.888/1.891 gia tiên orphan" | Tôi đếm **1.883 orphan + 5 null**. Đúng tổng nhưng **định nghĩa không nêu** ⇒ dễ bị bác khi đối chất. |
| A9 (mục (b)) | "737 PASS" ngụ ý chất lượng in | Không có bất kỳ kiểm tra **hình ảnh/PDF** nào; nền vàng (a) **không** nằm trong hash ⇒ PASS này **không** phủ được lỗi thị giác đã biết. |

---

## 4. 10 blind spot lớn nhất (xếp theo rủi ro tuyên bố sai)

1. **Chế độ warm vs cold.** App thật warm; toàn bộ 737 PASS đo cold. Chưa ai đo **warm trên bản port** → rủi ro "in lệch font-size/margin giữa các sớ trong cùng phiên" **chưa được định lượng** (VERIFIED là có drift ở reference: 672 vs 737).
2. **Không có kiểm chứng thị giác (L3/L4).** Nền vàng, font Nôm, khổ giấy, căn lề, dấu triện đều **BLOCKED**. Đây là thứ người dùng cuối nhìn thấy.
3. **Nền/asset trang trí chỉ tồn tại trong bundle minify.** 5 JPEG base64 không có nguồn trên đĩa ⇒ không thể port đúng, không thể regenerate, không thể kiểm bản quyền.
4. **Migration `vls`→`vls2` không 1:1** (+145 khách, +124 hộ, +48 tín chủ, +11 chính tiến) và **18.733 giới tính bị rỗng**. Chưa có test round-trip dữ liệu.
5. **Mất chức năng vận hành: backup/restore/import và undo/redo.** Không có trong inventory, không có trong Next → người dùng mất khả năng cứu dữ liệu.
6. **Mô hình tên khác nhau giữa UI gốc (1 chuỗi) và Next (3 phần, Tên bắt buộc).** Chưa có test "nhập tên kiểu cũ" và chưa có chuyển đổi ngược `nameRaw → properName` đúng.
7. **`vls` không dùng được làm baseline dữ liệu, nhưng vẫn là baseline render.** Không có corpus sạch thứ hai để kiểm chéo; 7 ERROR-PARITY là lỗi dữ liệu, không ai xác minh độc lập bằng tay.
8. **Nguồn khôi phục thiếu file** (`bg_base64_map.js`, `editor.min.js` ngoài src). Coverage A1 đếm file nhưng không kiểm "file nào cần cho tính năng nào".
9. **Chưa có test in nhiều hộ / in liên / preview.** `isPrintAllInOne`, `isPreview=true`, các cờ `settingssos` chưa chạy — đây là luồng dùng thật của nhà sớ.
10. **Chưa có acceptance test từ phía người dùng Phúc Thọ** (mẫu thật, hộ thật, giấy thật). Mọi kết luận hiện dựa trên 1 hộ seed `5e77f928cbd52004309293d1`.

---

## 5. Kết luận nghiệm thu

**CHƯA ĐỦ để nghiệm thu Phúc Thọ.** Audit hiện tại trả lời tốt câu "engine port có giống bản gốc ở mức HTML không" (có, 737/744, cold), nhưng **không** trả lời được 3 câu mà nghiệm thu thật cần:

1. **In ra có giống không?** → L3/L4 BLOCKED, nền vàng mất hoàn toàn ở Next.
2. **Dữ liệu có mang sang đủ không?** → migration lệch đếm và mất 18.733 giới tính; `vls` hỏng FK là thật (19.963 tín chủ mồ côi).
3. **Người dùng có làm được việc cũ không?** → thiếu backup/restore/import, undo/redo, mô hình nhập tên khác.

**Điều kiện tối thiểu để chuyển sang "ĐỦ":**

- (C1) Đo **warm-mode** trên bản port cho ≥30 mẫu (3 lang × 5 khổ, cùng process) và công bố tỉ lệ lệch; nếu lệch, phải reset state giữa các lần render.
- (C2) Dựng được **L3**: ảnh reference vs port cho ≥12 mẫu đại diện 5 khổ, so từng ô, có nền vàng.
- (C3) Port **nền**: trích 5 base64 từ bundle, lưu asset có hash, và xác nhận Next render đúng background ở 5 khổ.
- (C4) Viết **data migration test**: đếm 1:1 theo từng collection + đối chiếu `gender`; sửa lệch +145/+124/+48 trước khi tuyên bố.
- (C5) Bổ sung vào FEATURE-INVENTORY 3 nhóm: undo/redo, backup, restore/import — kèm quyết định **port hay bỏ** (và nếu bỏ, phải là quyết định của khách hàng, không phải im lặng).
- (C6) Test "nhập họ tên một ô" end-to-end: `nameRaw` → `properName` → `<tên chủ hộ>` trong sớ, so với bản gốc.
- (C7) Sửa các câu overstated: `PLAN-COMMERCIAL.md:9`, `P1.md:36-40`, "Next thiếu 4 mắt".

---

## 6. Bổ sung sau kiểm chứng cuối (nâng (a) từ INFERRED → VERIFIED)

**Chuỗi nhân quả nền vàng đã đóng, trích nguyên văn `C:\Users\THHTP\vls247\dist\editor\editor.min.js` (42.906 ký tự, 43.669 B):**

```js
window.VLS_BG_BASE64&&$("#vlscontent").css({"background-image":`url("${window.VLS_BG_BASE64}")`,"background-repeat":"no-repeat","background-position":"center","background-size":"cover"})
```

Đếm trong file: `VLS_BG_BASE64` = **2** (guard + dùng), `background-image` = **1**, `backgroundImage` = **0**.

⇒ Chuỗi đầy đủ, **VERIFIED**: main bundle (`_engine/bg_base64_map.js` → `t.default={a3s,a3,a2,long,super_long}`) → `window.VLS_BG_BASE64 = JSON.stringify(T)` trong iframe → `editor.min.js` gán `background-image` lên `#vlscontent`. Không còn là INFERRED.

**Hai điều chỉnh so với A4:**

1. **File nguồn không tồn tại trong `src-renderer`:** `Get-ChildItem -Filter editor*.js` trong `C:\Users\THHTP\vls247\src-renderer` = **0 file**; chỉ có bản `dist` (và bản asar giống hệt, cùng 43.669 B). ⇒ "renderer đã khôi phục" **không bao gồm** editor + map nền. A1 phải ghi 2 artifact này là *bundle-only*, nếu không port sẽ không tái tạo được.
2. **Next không có mắt nào** (đã ghi ở §1a): `VLS_BG_BASE64|bg_base64_map|backgroundImage` trong `packages/` = **0 match**.

**Về "trình soạn sớ" của Next (đính chính mục 2, hàng 4):**
`packages/web/js/views/editor.js` **không phải** trình tạo mẫu. Nó là *soạn sớ theo hộ*: `API.households.get` (`:23`), `API.templates.get` (`:34`), `API.render.preview` (`:141`), `API.households.override/saveOverride` (`:184,:302`, sửa **ô chữ của riêng bản sớ này**), `API.render.pdf` (`:393`), `API.print.create` (`:409`) — có `jobs.js` + collection `printJobs` (0 doc).
Còn `views/templates.js` chỉ **đọc**: `API.templates.list/getSet` (`:38,:67,:73`), không có POST/PUT mẫu.
⇒ Chức năng **tạo/sửa mẫu sớ, bộ sớ, từ điển, ngạch số** (`TaiNguyenPage\{TabTaoLongSo,TabTaoBoSo,SettingTemplate,TabTuDien,TabNgachSo}`) **không có** tương đương ở Next — đây là **mất năng lực tác giả nội dung**, không chỉ "thiếu UI".

**Sửa lại mức độ 2 hàng trong bảng §2 cho đúng bằng chứng:** hàng 4 = "Next chỉ có soạn sớ theo hộ + đọc mẫu, KHÔNG có tác giả mẫu"; hàng 7 = "Next CÓ tìm kiếm" (3 màn).
