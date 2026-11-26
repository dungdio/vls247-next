# WAVE C1 — RED TEAM: đập 7 kết luận CRITICAL của `ORIGINAL-VS-NEXT.md` + "737/744 PASS"

Vai: C1 — phản biện. Chỉ đọc. Không sửa source, không ghi DB, không chạy app gốc.
Ngày: 2026-11-26. Nguồn kiểm: bundle đã ship `analysis/main.prod.js`, các chunk renderer thật `dist\N.renderer.prod.js`, `dist\editor\editor.min.js`, source trích `vls247\src`, DB `vls`/`vls2` @127.0.0.1:7102.

Phân loại: **VERIFIED** (tự đo/tự đọc được) · **INFERRED** (suy từ code, chưa đo runtime) · **UNVERIFIED** (chưa có bằng chứng) · **CONFLICT** (hai nguồn nói khác nhau).
Kết luận về từng mục báo cáo: **REFUTED** (sai) / **WEAKENED** (đúng một phần, phạm vi hẹp hơn tuyên bố) / **CONFIRMED** (đúng, có bằng chứng mạnh hơn).

## 0. Bảng kết luận

| # | Kết luận bị kiểm | Verdict | Ghi chú ngắn |
|---|---|---|---|
| C1 | Nền vàng: 5 JPEG + editor gán CSS; gốc không in nền | **CONFIRMED** (2 lỗi chi tiết) | md5 5 ảnh khớp byte với data-URI trong bundle; offset trong báo cáo SAI; cơ chế chọn ảnh KHÔNG phải `e[this.paper]` |
| C2 | Họ tên: gốc 1 ô, Next 3 ô | **CONFIRMED** | `TinChuConfig.HOTEN{id:4,type:null}` trong bundle ship, không chỉ source trích |
| C3 | Năm sinh: lưới 3 cột, `dob` chuỗi, không validate | **CONFIRMED** / **WEAKENED** (phần "DB lưu chuỗi") | DB gốc có 4 dạng `dob`, trong đó **241 doc là BSON Date** |
| C4 | Giới tính: ObjectId, UI Next thiếu, "in sai xưng hô/nam-nữ" | **CONFIRMED** (lưu trữ/UI) + **WEAKENED** (hệ quả) | `gender` có thật trong render (`renderls.js:2106,2213`) nhưng "xưng hô" KHÔNG do gender; Phúc Thọ không đổi chữ |
| C5 | 3 tính năng gốc thiếu ở Next | **CONFIRMED** | nhóm khách hàng, `nCopy`, từ điển `NomDict` — chỉ còn code vendor chết |
| C6 | In: gốc không nền, không `pageRanges`; Next bật nền | **CONFIRMED** | `html2pdf.js:109 includeBackground:false`; `:218-224` không `printBackground` |
| C7 | Engine đúng, UI sai | **CONFIRMED** | Ví dụ mới: Xưng hô + Ngạch sớ riêng có trong lưới gốc, engine dùng, form Next không có |
| 737/744 | "737 PASS" | **CONFIRMED về số, WEAKENED về ý nghĩa** | 744 dòng = **1 hộ, 1 khổ A3s, 1 lang mặc định, cold**; không chứng minh gì khác |

---

## 1. C1 — nền giấy vàng

### 1.1 (a) 5 ảnh trích ra có phải JPEG thật, và có đúng là ảnh trong bundle? — **VERIFIED**

Đo trực tiếp `docs\forensics\assets\paper\*.jpg` (đọc magic bytes + parse SOF + md5):

| key | bytes | magic | kết thúc | dim | md5 |
|---|---|---|---|---|---|
| a3s | 97.711 | `ffd8ff` | `ffd9` | 1776×1134 (SOF2) | `28220707ec8582c883aa20e34884f59e` |
| a3 | 92.853 | `ffd8ff` | `ffd9` | 1587×1134 (SOF2) | `9bd5238651c8e7702da8455d9f56be20` |
| a2 | 136.729 | `ffd8ff` | `ffd9` | 2245×1587 (SOF2) | `c2e873e537a11eb7c3b6d5fbed22d925` |
| long | 104.754 | `ffd8ff` | `ffd9` | 2079×1134 (SOF2) | `85942737888e49211a4a2a9928393989` |
| super_long | 143.094 | `ffd8ff` | `ffd9` | 3024×1134 (SOF2) | `f41baddf71b89ef01b98e8481d86d587` |

Báo cáo **chưa** chứng minh 5 file này đến từ bundle. Tôi giải mã 5 `data:image/jpeg;base64` **trong** `analysis\main.prod.js` và so md5:

| # | vị trí trong bundle | b64 chars | bytes | md5 | == file trích |
|---|---|---|---|---|---|
| 1 | 1.524.080 | 130.284 | 97.711 | `28220707…` | a3s ✓ |
| 2 | 1.654.393 | 123.804 | 92.853 | `9bd52386…` | a3 ✓ |
| 3 | 1.778.226 | 182.308 | 136.729 | `c2e873e5…` | a2 ✓ |
| 4 | 1.960.565 | 139.672 | 104.754 | `85942737…` | long ✓ |
| 5 | 2.100.274 | 190.792 | 143.094 | `f41baddf…` | super_long ✓ |

⇒ 5 asset là **bản sao byte-for-byte** của ảnh nhúng trong app đã ship. Không phải ảnh tự tạo. Đây là bằng chứng mạnh hơn báo cáo (báo cáo chỉ so `index.json` với chính nó).

**Sai số trong báo cáo:** `ORIGINAL-VS-NEXT.md:28,30` ghi module `bg_base64_map.js` @char **1.708.403**. Thực đo: chuỗi module key nằm ở **1.511.858**, data-URI đầu tiên ở **1.524.080**. Không có mốc nào ở 1.708.403 ⇒ **CONFLICT** (offset không tái lập được). `WAVE-C3-PHUCTHO-GAP.md:35` ghi "URI dài nhất 190.815 ký tự" — thực đo **190.792** (super_long). Lệch 23 ký tự ⇒ CONFLICT nhỏ.

### 1.2 (b) Cơ chế chọn ảnh theo khổ — **có thật, nhưng báo cáo mô tả SAI**

`analysis\main.prod.js` @2.353.345:

```js
const v=[{key:"a3s",w:1760,h:1106,file:"a3s.jpg"},{key:"a3",w:1571,h:1095,file:"a3.jpg"},
         {key:"long",w:2063,h:1106,file:"long.jpg"},{key:"super_long",w:2959,h:1109,file:"super_long.jpg"},
         {key:"a2",w:2252,h:1559,file:"a2.jpg"}];
const C=(function(e,t){ /* nearest by min(hypot(w-…), hypot(h-…)) */ return o>600?"a3s.jpg":n.file })(t,r)
          .replace(/\.(jpg|jpeg|png)$/i,""),
      T=I.default[C]||I.default.a3s;
x=`<div id="vlscontent" …`
```

và @2.342.483 (trong `getHtml`):

```js
<script id="vlsscript" type="text/javascript">
window.VLS_BG_BASE64 = ${JSON.stringify(T)};
```

⇒ Ảnh chọn bằng **khoảng cách tỉ lệ gần nhất giữa (rộng,cao) nội dung thật và bảng 5 khổ**, có ngưỡng `>600 → a3s`, fallback `a3s`. **KHÔNG** phải "chọn theo khoá khổ giấy `e[this.paper]`" như `ORIGINAL-VS-NEXT.md:29` viết — `e[this.paper]` (main.prod.js @2.318.401, trong `fromJson`) là chọn **template JSON** theo khổ, không liên quan ảnh nền. ⇒ **CONFLICT** ở phần giải thích cơ chế; kết luận "có cơ chế chọn ảnh theo khổ" thì **CONFIRMED**.

Chi tiết đáng ghi: bảng khai `a3s 1760×1106` nhưng ảnh thật `1776×1134` (lệch 16/28 px). Nghĩa là khớp khổ **không** dùng kích thước ảnh thật, mà dùng hộp nội dung ước lệ; sai số này chưa ai đo.

### 1.3 (c) Có đường nào khác sinh nền? — **VERIFIED: không**

| Nguồn | Đo |
|---|---|
| `analysis\main.prod.js` | `background-image` = **0**, `backgroundImage` = **0** |
| `analysis\dist-style.css` | `background-image` = **0**, `url(` = **0**, `.jpg` = **0** |
| `dist\editor\editor.min.js` | `VLS_BG_BASE64` = 2 (1 câu lệnh), `background-image` = 1 @**39.247** |
| `dist\editor\editor2.min.js` (bản 247) | `VLS_BG_BASE64` = **0**, `background-image` = **0**, `vlscontent` = 2 |

⇒ Chỉ **một** chỗ gán nền, phía client, trong `VlsEditor.inject()` của `editor.min.js`. Không canvas, không `toDataURL`, không screenshot, không CSS tĩnh. (Giới hạn: chưa giải nén asar để tìm HTML editor — nhưng `dist\` đã là toàn bộ asset web của app.)

### 1.4 In nền — **VERIFIED (khớp báo cáo)**

`vls247\src\server\utils\html2pdf.js`:

- `:82` `convert(html, personName, tenSo, width, height, pageRanges = [1])` — mặc định **chỉ trang 1**
- `:109` `includeBackground: false` (nhánh `AnotherHtml2Pdf`)
- `:203` `async convert(…, pageRanges = [1])`
- `:216` `await page.setContent(html)`
- `:218-224` `await page.pdf({ path, displayHeaderFooter:false, landscape:false, width, height, pageRanges: this.genPages2Print(pageRanges) })` — **không** `printBackground`

Đối chiếu bundle: @12.384.465 `generateSinglePdf(..., {noMargins:!0, landscape:!1, includeBackground:!1, pageRanges:g, …})`; @12.398.486 `page.pdf(...)` không `printBackground`. Hai nhánh in **đều tắt nền**.

Next: `packages/api/src/pdf.mjs:97` `emulateMedia({media:'print'})`, `:102` `printBackground:true`, **không có** `pageRanges` trong toàn file (đã quét cả 234 dòng… của html2pdf gốc; pdf.mjs chỉ 6 mốc khổ `:19-25`).

⇒ **CONFIRMED**: gốc không in nền và cắt trang 1; Next in nền + in mọi trang ⇒ lệch gốc, không phải "sửa cho đúng gốc".

---

## 2. C2 — họ tên một ô

Báo cáo dựa vào `src-renderer\...\config.js:37` (source trích, CP1252 mojibake). Tôi kiểm **bundle renderer đã ship**: chuỗi `"* Họ tên"` **không** có trong `analysis\renderer.prod.js` (0 hit) — nó nằm ở chunk `dist\6.renderer.prod.js` @**166.771**:

```js
const u=t.TinChuConfig={ID:{id:0,name:"Id",type:null,width:0}, IN:{id:1,...},
  CHUHO:{id:2,name:"* Chủ hộ",type:"checkbox",width:100},
  XUNGHO:{id:3,name:"Xưng hô",type:"auto-complete",width:90},
  HOTEN:{id:4,name:"* Họ tên",type:null,width:150},
  NAMSINH:{id:6,name:"Năm sinh (Tuổi âm)",type:"numeric",width:70},
  GIOITINH:{id:5,name:"Giới tính",type:"auto-complete",width:60},
  NGAYSINH:{id:7,name:"Ngày sinh",type:"numeric",width:50},
  THANGSINH:{id:8,name:"Tháng sinh",type:"numeric",width:50},
  … NGACHSORIENG:{id:12,name:"Ngạch sớ riêng",type:"auto-complete",width:150} …}
```

`rowNum=150, colNum=20`. `HOTEN.type = null` ⇒ ô text thường, một ô, không tách.

Payload của gốc (cùng chunk, char **177.522**, hàm `convertRowData`):

```js
if(a&&""!==a){ const {oid:e}=this.suggestData.xungHo.find(x=>x.qn===r)||{oid:null}, …
  const v={id:t,printable:n,hoh:o||!1,xungHoId:e,properName:a,dob:y,genderId:p,phapDanh:h,
           vaiTro:d,ngachSoRieng:g,tuoiChuoc:c,familyId:this.props.familyId};
  for(const k in v) null!==v[k]&&void 0!==v[k]&&""!==v[k]||delete v[k];
  return v }
return null
```

⇒ `properName` là **chuỗi**, điều kiện lưu duy nhất là chuỗi khác rỗng. Next: `households.js:392` `pf-last`, `:397` `pf-mid`, `:401` `pf-sur`, payload `:440-444`, bắt buộc `lastname` `:451-457`.

**CONFIRMED**, và mạnh hơn: bằng chứng từ bundle ship, không phải source trích (nhánh nguồn mà `WAVE-C3` R2 đã chứng minh là không đáng tin).

---

## 3. C3 — năm sinh

Bundle (`dist\6.renderer.prod.js` @166.771) có **3 cột riêng** `NAMSINH(id 6,numeric)`, `NGAYSINH(id 7,numeric)`, `THANGSINH(id 8,numeric)`.

Gộp `dob` (char 177.522): `let y=null; s&&(y=`${s}-${pad(u||0,2,"0")}-${pad(l||0,2,"0")}`)` — chỉ khi **năm** `s` có giá trị; ngày/tháng trống → `"00"`. Không có thông báo validate: trong chunk 6, `"không được"` = **0**, `"Vui lòng"` = **0**; gate duy nhất là `properName` khác rỗng.

Đo DB `vls.tinchus` (21.160 doc):

| dạng `dob` | số doc |
|---|---|
| object | 18.841 |
| **BSON Date** | **241** |
| null | 920 |
| missing | 1.158 |
| `dob.day == "00"` | 2.610 |

Mẫu: `{"gender":null,"dob":{"day":"00","month":"00","year":"1972"},"properName":{"surname":"Trần","midname":"Minh","lastname":"Trí"},"xungHo":ObjectId(...)}`.

⇒ Mệnh đề "gốc lưu `dob` chuỗi `YYYY-MM-DD`" chỉ đúng ở **payload client**, không đúng ở **DB**: 241 doc đã bị ghi thành `Date` (có thể từ luồng import/phiên bản cũ). Báo cáo `ORIGINAL-VS-NEXT.md:47` không nêu ⇒ **WEAKENED**. Phần "3 cột, năm là trục quyết định, không validate" ⇒ **CONFIRMED**.

Cũng xác nhận: `properName` trong DB là **object** 21.160/21.160 (không có doc nào lưu chuỗi) — khớp `TinChu.js:510-530` parse chuỗi→object.

---

## 4. C4 — giới tính

Đo trực tiếp `vls.tinchus`: `gender` ≠ null = **18.733/21.160**, kiểu **objectId 18.733/18.733** (không lẫn string) ⇒ khớp đúng con số báo cáo.

Next: `households.js` — `gender|gioiTinh` = **0 hit** trong toàn file (kể cả form chính tiến `:859-910`); API vẫn nhận `app.mjs:262 gioiTinhId: refId`. ⇒ phần "MISSING ở UI" **CONFIRMED**.

**Phần hệ quả bị WEAKENED.** Báo cáo viết "lòng sớ in sai phần xưng hô/nam-nữ". Đọc `packages\engine\vendor\server\utils\renderls.js`:

- `:940`, `:1124` — `// gender, // { qn, nom } có thể null`: gender bị **bỏ** khỏi bộ dựng `<danh sách tín chủ>`.
- `:1813-1814` (`cacChinhtien[0].gender`), `:1977-1978` (con), `:2106-2119` (latestTC), `:2213-2219` (cacTC[0]) — **có** dùng `gender.qn === 'nam' || 'tăng'` / `'ni' || 'nữ'` để chọn chữ.

⇒ gender **có** ảnh hưởng chữ ở các placeholder đó (nên câu "in sai nam/nữ" không sai tuyệt đối), nhưng **"xưng hô" không do gender**: xưng hô lấy từ `tinchu.xungHo` (`:204`, `:331` destructure `xungho`). Với mẫu Phúc Thọ, `vls2.templateRules` `_id 6a5df6d018e51569e8057a8e` (`longSoId:15`) đặt `Tín chủ.Sao=false`, `Cung mệnh=false`, `Động bàng lâm=false` ⇒ không chạm các nhánh gender ở trên.

Kết luận đúng phạm vi: thiếu gender là **mất khả năng** (không nhập được, không lọc được, không in được các mẫu dùng placeholder nam/nữ), **không** phải "mọi tờ sớ in sai".

---

## 5. C5 — 3 tính năng gốc thiếu (lấy từ `WAVE-B2-FEATURE-MATRIX.md`)

| Mã | Tính năng | Đo trong `packages` | Verdict |
|---|---|---|---|
| B9 | Nhóm khách hàng CRUD + gán hộ vào nhóm | `nhomKhachHang` chỉ có ở `engine\vendor\server\services\swagger\NhomKhachHangService.js:10-13`; `packages\api`, `packages\web` **0 hit** | **MISSING — CONFIRMED** |
| E7 | Số bản in (`nCopy`) | `nCopy` chỉ ở `engine\vendor\...\PrintingService.js:26,34,49,57,64`; API job body `app.mjs:952` không có `copies`; print-agent không có | **MISSING — CONFIRMED** |
| D4 | Từ điển Nôm (`NomDict`, 29.728 doc) | `app.mjs:617` `DICT_KINDS` = 12 loại, **không** có `NomDict`/`HoTen`/`DiaChi`/`Sao`; engine vẫn **đọc** `NomDict` khi render (`translator\general.js:21,190`) | **MISSING UI/API — CONFIRMED**, và nặng hơn: dữ liệu vẫn ảnh hưởng đầu ra mà không quản trị được |

Thêm một điểm matrix đúng mà tôi kiểm được: `Sao` **không** nằm trong `DICT_KINDS` ⇒ `DinhNghiaSaoNang` không có đường đọc, đúng như D16.

---

## 6. C6 — print settings

Xem §1.4. Bổ sung đo được:

| Khía cạnh | Gốc | Next |
|---|---|---|
| `printBackground` | không truyền (mặc định false), còn **tường minh** `includeBackground:false` (`html2pdf.js:109`) | `pdf.mjs:102 true` |
| `pageRanges` | `[1]` mặc định (`html2pdf.js:82,203`), truyền vào `page.pdf` `:224` | **không có** (in hết trang) |
| media | không `emulateMedia` | `pdf.mjs:97 emulateMedia('print')` |
| khổ | `width/height` mm truyền vào từ `SettingsSo` | `PAPER_MM` `pdf.mjs:19-25` |

⇒ **CONFIRMED** (C6 + D8 đúng). Bổ sung rủi ro: `PAPER_MM.A4 = {297,210}` là **landscape**, nếu ai đó in A4 dọc sẽ ra sai hướng — chưa ai đối chiếu `getPaperTypeConfig` gốc.

---

## 7. C7 — engine vs UI: chữ engine in ra mà UI Next không thể nhập

Ví dụ đo được (không dùng placeholder mơ hồ):

1. Rule thật của mẫu Phúc Thọ (`vls2.templateRules`, `longSoId:15`, `_id 6a5df6d018e51569e8057a8e`): `"Tín chủ": {"Xưng hô": true, "Ngạch sớ riêng": true, "Năm sinh": true, "Số tuổi": true, "Sao": false, "Cung mệnh": false, …}` ⇒ engine **sẽ in** xưng hô và ngạch sớ riêng của từng tín chủ.
2. Engine lấy hai trường đó từ `tinchu.xungHo` / `tinchu.ngachSoRieng` (`renderls.js:204`, `:331`).
3. Lưới gốc có cột để nhập: `XUNGHO{id:3,type:"auto-complete"}` và `NGACHSORIENG{id:12,type:"auto-complete"}` (`dist\6.renderer.prod.js` @166.771).
4. Form Next **không có** hai trường này cho tín chủ: payload `households.js:439-450` chỉ gồm `properName, dob, vaiTro, tuoiChuoc, isHead, printable`. (`#rf-xungHo` ở `:864` là form **chính tiến/gia tiên**, không phải tín chủ.)

⇒ Một tín chủ tạo trên Next **không thể** có xưng hô/ngạch sớ riêng ⇒ engine render ra ô trống nơi bản gốc in chữ. **CONFIRMED** (mức code). Chưa đo ảnh hưởng pixel — UNVERIFIED ở mức hình.

---

## 8. "737/744 PASS" — chứng minh gì, không chứng minh gì

Tôi tự đếm `docs\audit\compare-full.json` (không tin bảng tóm tắt):

```
counts = {"PASS":737,"FAIL":0,"ERROR":0,"ERROR-PARITY":7,"TIMEOUT":0,"NOT TESTED":0}
total  = 744
```

### 8.1 Chứng minh (VERIFIED)

Với **đúng một cấu hình cố định**, sha256 của toàn bộ `worships` (lshtml + tinchu) của bản port **trùng byte** bản gốc ở 737/744 mẫu, 7 mẫu còn lại lỗi **cùng thông điệp byte**:

- `render.family` = `5e77f928cbd52004309293d1` — **744/744 dòng cùng một hộ**
- `render.paper` = `"A3s (mặc định engine)"` — **744/744 cùng một khổ**
- `render.lang` = `"template default"` — **744/744**, không thử chéo ngôn ngữ
- `render.isPreview` = `false` — **744/744**
- `render.cellsConfigRuntime` = `formatCellsCRT({}, lang)` — cấu hình rỗng
- cold: mỗi mẫu một tiến trình (`L1L2-FULL.md:25`)

Đây là bằng chứng **tương đương HTML-string** cho đường render cơ bản. Có giá trị thật: engine port tái hiện được cả 7 lỗi gốc (737/738/741/754/755/758 thiếu placeholder danh sách tín chủ; 763 `TypeError … 'config' … null`).

### 8.2 KHÔNG chứng minh

| Nhánh | Bằng chứng nó chưa được test |
|---|---|
| **warm** | `L1L2-FULL.md:39` warm: PASS=672, FAIL=65; cold: 9 FAIL. Cùng mẫu 252 render sau 2 vs render một mình ra hash khác (`2c41fb162feb` vs `c10d7c3afa1b`) — và code gốc cũng vậy ⇒ drift là thật, và 737 PASS **không** nói gì về chế độ chạy liên tục (chế độ app thật dùng). |
| **nhiều hộ trong 1 sớ** (`isPrintAllInOne`) | Engine có nhánh `renderls.js:906,1090,1112,1191,3268`; Next API **không** có tham số `familiesId`/`householdIds` nào ngoài vendor (grep toàn `packages`) ⇒ không thể chạm nhánh này. |
| **khổ khác A3s** | 744/744 dòng `paper=A3s`. `pdf.mjs:19-25` khai 6 khổ; C1 §1.2 cho thấy chọn ảnh nền phụ thuộc kích thước thật ⇒ 5 khổ còn lại chưa có một mẫu nào. |
| **lang chéo** | 744/744 `"template default"` (262=nom, 504=qn theo `vls2.templates`). Render mẫu nom với `lang=songngu` chưa thử. |
| **pixel / PDF** | Chỉ so chuỗi HTML; `L1L2-FULL.md:93` L3/L4 = **BLOCKED**; không có PDF gốc để so. |
| **~40 cờ `settingssos`** | `L1L2-FULL.md:91` chưa thử `isHienVanHan`, `isRutGonSaoTuoi`, …; matrix G2 xác nhận Next không có UI đổi cờ. |

### 8.3 Sai lệch artifact (nhỏ, nhưng là số)

`L1L2-FULL.md:98-99` nói `docs/audit/ref/` 744 kết quả và `cand-cold2/` 744. Đếm thực: **739** và **738** file `.json`. `compare-full.json` có đủ 744 dòng, nên thiếu artifact ở đây là do 7 dòng ERROR-PARITY (và vài dòng) không ghi file — nhưng con số trong báo cáo thì sai. ⇒ **WEAKENED**.

---

## 9. Tổng hợp lỗi của báo cáo bị kiểm (để sửa tài liệu)

| Vị trí | Nội dung sai | Đúng |
|---|---|---|
| `ORIGINAL-VS-NEXT.md:28,30` | `bg_base64_map.js` @char 1.708.403 | module @1.511.858; URI đầu @1.524.080 |
| `ORIGINAL-VS-NEXT.md:29` | "Nền chọn theo khoá khổ (`fromJson`: `e[this.paper]`)" | `e[this.paper]` chọn **template**; nền chọn bằng khoảng cách tỉ lệ gần nhất + `>600→a3s` (main.prod.js @2.353.345) |
| `WAVE-C3-PHUCTHO-GAP.md:35` | URI dài nhất 190.815 ký tự | 190.792 (super_long) |
| `ORIGINAL-VS-NEXT.md:47` | gốc lưu `dob` chuỗi `YYYY-MM-DD` | payload = chuỗi; DB có 241 `Date`, 920 null, 1.158 missing |
| `ORIGINAL-VS-NEXT.md:58` | thiếu gender ⇒ "lòng sớ in sai phần xưng hô" | gender không sinh xưng hô; gender chỉ vào placeholder nam/nữ (`renderls.js:2106,2213`) |
| `L1L2-FULL.md:98-99` | 744 artifact mỗi thư mục | 739 / 738 |

## 10. Còn UNVERIFIED

- Nền vàng **trong PDF gốc**: suy từ code (`includeBackground:false`, không `printBackground`) — chưa có PDF gốc để đếm pixel. **UNVERIFIED** (mức hình), **VERIFIED** (mức code).
- Bảng khổ trong selector ảnh (`1760×1106` vs ảnh thật `1776×1134`) có gây chọn sai ảnh ở khổ lạ hay không: chưa dựng lại được (không chạy app gốc). **UNVERIFIED**.
- `age()` với `dob = {day:"00", month:"00"}` (2.610 doc) có ra tuổi mụ đúng: chưa đọc hàm. **UNVERIFIED**.
- Vì sao `dist\6` và `dist\7` gần như trùng nhau (2.371.592 vs 2.370.344 ký tự, cùng `TinChuConfig`): có thể 2 build song song — chưa xác định bản nào app thật nạp. **UNVERIFIED** (rủi ro: trích sai chunk).
- `analysis\renderer.prod.js` **không** chứa chuỗi UI nào (`* Họ tên`=0) — form nằm ở chunk lazy. Mọi kết luận "đối chiếu renderer.prod.js" phải quét **toàn bộ 16 chunk**, không chỉ file gốc. **VERIFIED (negative)** — đây là bẫy quy trình.


---

## 11. BỔ SUNG (đo lại sau khi ghi báo cáo) — Next ĐÃ ĐỔI, mục C1 của tôi và của ORIGINAL-VS-NEXT đều thành STALE

Lý do bổ sung: khi kiểm lại lần hai, cây `packages` KHÔNG còn như lúc các báo cáo trước đo. Đây là phát hiện quan trọng nhất của lần red-team này.

### 11.1 Trạng thái git của phần nền giấy (VERIFIED)
```
git log -3 (C:/Users/THHTP/vls247-next)
85e4a6a 2026-11-26 feat(groupA): thong tin chung + chinh tien + gia tien + sao/han/bat quai tren Web
git status --short -- packages/engine/vendor/server/vlstpl_engine packages/web/js/views/editor.js
 M packages/engine/vendor/server/vlstpl_engine/template.js
 M packages/web/js/views/editor.js
?? packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js
```
⇒ Toàn bộ đường nền giấy đang nằm ở **working tree chưa commit** (1 file mới + 2 file sửa), tạo ra SAU báo cáo ORIGINAL-VS-NEXT. Báo cáo đó không sai khi viết — nó chỉ **hết hiệu lực**.

### 11.2 Next BÂY GIỜ CÓ đủ 3 khâu nền (VERIFIED bằng số đo)
(a) Asset: `packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js` dòng 9/11/13/15/17 = 5 data-URI JPEG. Giải mã + md5 + đọc SOF, so với 5 file trong `docs/forensics/assets/paper`:

| # | b64 chars | bytes | magic/đuôi | kích thước | md5 | khớp file gốc |
|---|---|---|---|---|---|---|
| 0 | 130.284 | 97.711 | FFD8FF / FFD9 | 1776×1134 | 28220707ec8582c883aa20e34884f59e | a3s.jpg |
| 1 | 123.804 | 92.853 | FFD8FF / FFD9 | 1587×1134 | 9bd5238651c8e7702da8455d9f56be20 | a3.jpg |
| 2 | 182.308 | 136.729 | FFD8FF / FFD9 | 2245×1587 | c2e873e537a11eb7c3b6d5fbed22d925 | a2.jpg |
| 3 | 139.672 | 104.754 | FFD8FF / FFD9 | 2079×1134 | 85942737888e49211a4a2a9928393989 | long.jpg |
| 4 | 190.792 | 143.094 | FFD8FF / FFD9 | 3024×1134 | f41baddf71b89ef01b98e8481d86d587 | super_long.jpg |

⇒ 5/5 **byte-identical** với 5 JPEG đã trích từ `main.prod.js` của bản gốc (cùng md5 ở §C1). Đây là parity asset mức byte, mạnh hơn mọi so sánh "có/không".

(b) Chọn ảnh: `template.js:44 pickPaperBackground(width,height)`:
```js
const dist = (x, y, w, h) => Math.hypot(x - w, y - h);
... const d = Math.min(dist(width, height, shape.w, shape.h), dist(width, height, shape.h, shape.w));
const key = min > 600 ? 'a3s' : best.key;
return bgBase64Map[key] || bgBase64Map.a3s;
```
Trùng thuật toán gốc @`analysis/main.prod.js` 2.353.345 (hypot min, ngưỡng 600 → a3s, fallback a3s). VERIFIED.
Phát biến: `template.js:1882` `const paperBgBase64 = pickPaperBackground(maxWidth, maxHeight)` → chèn `window.VLS_BG_BASE64 = ${JSON.stringify(paperBgBase64)}` trong `<script id="vlsscript">` (khối `display:none`), kèm comment "phía client gán (giống bản gốc)".

(c) Lớp CSS: `packages/web/js/views/editor.js`:
- :107 `sandbox="allow-same-origin allow-scripts"` (đã khác báo cáo cũ: KHÔNG còn thiếu allow-scripts)
- :111 `f.srcdoc = state.previewHtml`
- :116 `const bg = f.contentWindow && f.contentWindow.VLS_BG_BASE64;`
- :119-122 `sheet.style.backgroundImage = url("${bg}")` + `no-repeat` + `center` + `cover`
- :109 comment: "bản gốc: editor.min.js gán CSS nền sau khi iframe nạp xong".
Quét toàn bộ `packages` (198 file js/mjs/cjs/html/css/ejs/json): `VLS_BG_BASE64` chỉ có ở `engine/dist/engine.cjs`, `vlstpl_engine/template.js`, `web/js/views/editor.js`; `style.background|backgroundImage` chỉ có ở `editor.js`. ⇒ không còn "đường sinh nền thứ hai" lạ.

(d) Engine build: `packages/engine/dist/engine.cjs` có 1 hit `VLS_BG_BASE64` ⇒ bundle đã build lại kèm thay đổi (nếu chạy bản cũ trong dist sẽ không thấy).

### 11.3 KẾT LUẬN LẠI cho C1
- Mục C1 của `ORIGINAL-VS-NEXT.md:29-32` ("MISSING", "grep 0 hit", "iframe không cho chạy script"): **CONFIRMED tại thời điểm commit 85e4a6a**, **STALE/REFUTED tại working tree hiện tại**. Phải ghi rõ mốc commit khi trích, nếu không red-team sau sẽ đo lại và kết luận báo cáo sai.
- Mục C1 trong chính báo cáo này (§1) cũng phải hạ xuống: cơ chế **đã có**, asset **khớp byte**, chỉ còn 1 điểm chưa chứng minh được (xem 11.4).
- (a) 5 JPEG hợp lệ: VERIFIED (FFD8FF…FFD9, SOF2, 5 kích thước ở trên).
- (b) cơ chế chọn theo khổ: VERIFIED (hypot + 600 + fallback), cả bản gốc và Next.
- (c) đường sinh nền khác: VERIFIED là không có — chỉ client CSS từ `VLS_BG_BASE64` (gốc: `dist/editor/editor.min.js` @39.247 dùng jQuery; Next: `editor.js:119` dùng DOM thuần).

### 11.4 Cái vẫn KHÔNG chứng minh được (UNVERIFIED / INFERRED)
- Chưa chạy app (bị cấm) ⇒ chưa có ảnh chụp chứng minh nền vàng hiện ra. Mức chứng minh: code path đầy đủ + asset khớp byte ⇒ **INFERRED rất mạnh**, không phải VERIFIED.
- Nhánh in: `packages/api/src/pdf.mjs:102 printBackground:true` nhưng HTML đưa vào `setContent` chỉ mang biến `window.VLS_BG_BASE64`, KHÔNG kèm lớp CSS (lớp CSS nằm ở `web/js/views/editor.js`, chỉ chạy trong iframe preview). ⇒ bản in không có nền — **giống hệt bản gốc** (`html2pdf.js:109 includeBackground:false`, `page.pdf` không `printBackground`). Parity về hành vi, nhưng nghĩa là "in ra giấy trắng", không phải "in ra nền vàng". Ai đọc báo cáo mà tưởng Next in được nền vàng là hiểu sai.
- Thứ tự nạp: `editor.js:116` đọc `contentWindow.VLS_BG_BASE64` ngay sau khi set `srcdoc` — cần `load` event; nếu đọc đồng bộ sẽ ra `undefined` và rơi vào nhánh "không gán nền" (không throw). Không kiểm được thứ tự nếu không chạy ⇒ UNVERIFIED (rủi ro thấp, nhưng là chỗ dễ hỏng im lặng).

### 11.5 Đo lại mẫu Phúc Thọ (VERIFIED — độc lập với WAVE-C3)
`vls2.longsos` `_id:15` → `template.A3s.cells` = **459** = 440 `static` + 8 `faked` (8/8 có `metadata`) + **11 placeholder**. Danh sách 11 (đúng thứ tự trong doc):
`["<địa chỉ>","<nơi cúng>","<ngạch sớ cố định>","<danh sách tín chủ>","<can năm cúng>","<dấu triện>","<chi năm cúng>","<tháng cúng>","<ngày cúng>","<tên sớ>","<tên chủ hộ>"]`
`vls2.templates._id:15` có `placeholdersCount: 11` và cùng danh sách. `longsos 15` còn `ngachCoDinh = {qn:"PHẬT THÁNH CÚNG DƯỠNG <mùa cúng> …", nom:"佛聖供養<mùa cúng>…", isShow:true}`.
Lưu ý đường dẫn: cells nằm ở `ls.template.A3s`, KHÔNG phải `ls.A3s`; `templates` doc không chứa cells (payload ở collection `longsos`, `payloadCollection:"longsos"`).

### 11.6 Sửa lại C7 (chính xác hơn §7)
Mẫu Phúc Thọ KHÔNG có placeholder giới tính riêng trong 11 cái trên. Chỗ engine in ra chữ mà UI Next không nhập được là **xưng hô nằm trong `<danh sách tín chủ>`**:
- Engine lấy `xungho` từng tín chủ: `packages/engine/vendor/server/utils/renderls.js:203-206` (mảng `translationPromises` rồi `const [xungho, properName, gender, ...]`), gói vào `tinchuMetadata` :209-228 (`xungho, properName, gender, phapdanh, sao, han, cungmenh, ageAL, ageDL, bangdong, canchiYoB, tuoichuoc, familyRole, mob, dob, tcBirthday, hoh, nsRieng`).
- Rule `vls2.templateRules` (`_id 6a5df6d018e51569e8057a8e`, `longSoId:15`) bật `Xưng hô: true` cho cả Tín chủ và Gia tiên ⇒ chuỗi xưng hô THẬT SỰ vào bản in.
- Next `web/js/views/households.js` payload tín chủ :439-450 `{properName, dob, vaiTro, tuoiChuoc, isHead, printable}` — **không có xungHoId, không có gioiTinhId** (chỉ form chính tiến :864 `#rf-xungHo` / :904-905 mới có).
⇒ In sớ Phúc Thọ từ Next sẽ ra dòng tín chủ **thiếu/mất xưng hô** so với bản gốc. Đây là lỗi render thật, mức VERIFIED ở phía code (payload không mang field) + INFERRED ở phía hình ảnh.

### 11.7 Gender: 4 chỗ engine thực sự dùng (VERIFIED, file:line)
`packages/engine/vendor/server/utils/renderls.js`:
- :1810-1818 `buildGioitinhChinhTien` — `const [{ gender } = {}] = cacChinhtien`
- :1975-1982 `buildGioiTinhCon` — `getPersonByRole(cacTC,'con').gender`
- :2103-2117 `buildTaoQuanNguyenThan` — `gender.qn === 'nam' || gender.qn === 'tăng'` → `ntnam`; `'ni' || 'nữ'` → `ntnu` (không khớp cả 6 → hàm trả `undefined`, placeholder rỗng)
- :2212-2220 `buildThienNamTinNu` — → `{qn:'thiện nam',nom:'善男'}` / `{qn:'tín nữ',nom:'信女'}`
Ngược lại :940 và :1124 cố ý bỏ `gender` khỏi danh sách tín chủ (comment "`{ qn, nom }` có thể null"). ⇒ gender không phải field trang trí: thiếu nó thì 4 placeholder sai/rỗng, trong đó `buildTaoQuanNguyenThan` **im lặng trả undefined** (không throw) — đúng kiểu lỗi khó thấy khi in.

### 11.8 Cập nhật bảng §1
| Mục | Kết luận cũ (§1) | Kết luận sau 11.x |
|---|---|---|
| C1 nền vàng | MISSING | **REFUTED (stale)** — có đủ 3 khâu, asset khớp byte; chỉ in-PDF vẫn không nền (parity) |
| C7 phía Next | "không có input xưng hô" | Giữ, nhưng nêu đúng đường: xưng hô đi qua `<danh sách tín chủ>`, và gender thiếu làm 4 builder sai/rỗng |
