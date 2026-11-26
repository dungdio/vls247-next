# TEAM-re-runtime — kiểm chứng độc lập 7 câu hỏi (read-only)

- Repo: `C:\Users\THHTP\vls247-next`, HEAD `85e4a6a` (working tree có 8 file sửa + 7 path chưa track; xem §0).
- Nguồn đối chiếu: bundle đã ship `C:\Users\THHTP\vls247\main.prod.js` (21 129 006 B, sha256 `e563e190b897f18735aef40cc6c3f4de376fecc43ea40119c2bd33386aecca5b`) + client gốc `C:\Users\THHTP\vls247\dist\editor\editor.min.js` + DB gốc **không truy vấn được** (read-only, không start mongod).
- Đã tuân thủ: không chạy app/server/UAT/test, không sửa file trong `packages/**`, chỉ ghi đúng file này. Mọi phép đo dưới đây là đọc file/tính hash tại chỗ.
- Nhãn: **VERIFIED** = tự đo/tự đọc được, có lệnh + số; **INFERRED** = suy ra từ code nhưng chưa chạy; **UNVERIFIED** = chỉ có tuyên bố của tài liệu khác; **CONFLICT** = hai nguồn nói khác nhau.

## 0. Trạng thái working tree đã kiểm

**VERIFIED** (`git status --porcelain`, `git diff --stat`): 8 file sửa — `packages/api/src/app.mjs` (+29/−?), `packages/engine/src/index.js` (+18), `packages/engine/vendor/server/vlstpl_engine/template.js` (+31), `packages/web/js/views/editor.js` (+17), `packages/web/js/views/households.js` (+51/−33), `tests/api/render.e2e.test.mjs` (+8), `tests/golden/expected.json` (16 dòng đổi), `tests/web/journeys.test.mjs` (+24/−12); untracked: `packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js` (767 377 B), `tests/golden/{regen.mjs,bg.test.mjs}`, `scripts/forensics/`, `artifacts/`, `docs/forensics/`.

**VERIFIED**: `packages/engine/dist/engine.cjs` **không** được git track (`git ls-files packages/engine/dist` rỗng), mtime `2026-11-26 09:58:50`, 8 200 916 B → bundle engine đã được build lại sau khi sửa `vendor/.../template.js`. Nếu CI/người khác dùng dist cũ, mọi kết luận "có nền" bên dưới sai — xem §3.3.

---

## 1. Nền giấy vàng: 5 JPEG có khớp base64 trong bundle không?

**VERIFIED — khớp tuyệt đối cả 3 chiều (bundle → base64 decode → file trên đĩa).**

Cách đo: đọc `bg_base64_map.js`, decode từng `data:image/jpeg;base64,…`, tính MD5; đồng thời cắt đúng offset trong bundle gốc và decode lại; so với MD5 của 5 file `docs/forensics/assets/paper/*.jpg` (đọc byte, không qua ảnh).

| khổ | file bytes | md5 (file trên đĩa = base64 trong bundle) | offset base64 trong bundle | kích thước ảnh (SOF) |
|---|---|---|---|---|
| a3s | 97 711 | `28220707ec8582c883aa20e34884f59e` | 1 524 103 | 1776×1134 |
| a3 | 92 853 | `9bd5238651c8e7702da8455d9f56be20` | 1 654 416 | 1587×1134 |
| a2 | 136 729 | `c2e873e537a11eb7c3b6d5fbed22d925` | 1 778 249 | 2245×1587 |
| long | 104 754 | `85942737888e49211a4a2a9928393989` | 1 960 588 | 2079×1134 |
| super_long | 143 094 | `f41baddf71b89ef01b98e8481d86d587` | 2 100 297 | 3024×1134 |

- Byte count + MD5 + kích thước ảnh khớp **đúng** 5 con số trong đề bài (97 711 / 92 853 / 136 729 / 104 754 / 143 094; 1776×1134 / 1587×1134 / 2245×1587 / 2079×1134 / 3024×1134).
- `index.json` ghi cùng MD5 ⇒ **không** phải "tự khai rồi tự tin": MD5 lấy từ bundle độc lập với file JPEG.
- `artifacts/bg/manifest.json` khai `sourceSha256 = e563e190…cca5b`; tôi băm lại bundle được **đúng** chuỗi đó ⇒ module `bg_base64_map` trong repo là bản trích từ bundle **đã ship**, không phải bản viết lại.

**VERIFIED (phụ)**: đây là asset **chỉ có trong bundle biên dịch**, không có trong sourcemap — sourcemap `template.js` (109 822 ký tự) không chứa `VLS_BG_BASE64` (theo `REF-STALENESS.md`, và khớp với việc `src/server/vlstpl_engine/template.js` 116 054 B cũng không có). Vì vậy mọi "baseline từ sourcemap" đều thiếu khối này.

---

## 2. Thuật toán chọn khổ giấy có được port đúng?

**VERIFIED — port 1:1, không khác biệt hành vi.** Khác biệt duy nhất là **comment ghi sai offset**.

Bundle gốc (`main.prod.js`, char **2 353 443**, không phải 2 539 749 như comment):

```js
const v=[{key:"a3s",w:1760,h:1106,file:"a3s.jpg"},{key:"a3",w:1571,h:1095,file:"a3.jpg"},
         {key:"long",w:2063,h:1106,file:"long.jpg"},{key:"super_long",w:2959,h:1109,file:"super_long.jpg"},
         {key:"a2",w:2252,h:1559,file:"a2.jpg"}];
const C=function(e,t){const r=(e,t,r,n)=>Math.hypot(e-r,t-n);let n=v[0],o=1/0;
  for(const i of v){const s=r(e,t,i.w,i.h),a=r(e,t,i.h,i.w),u=Math.min(s,a);u<o&&(o=u,n=i)}
  return o>600?"a3s.jpg":n.file}(t,r).replace(/\.(jpg|jpeg|png)$/i,""),
T=I.default[C]||I.default.a3s
```

Port (`packages/engine/vendor/server/vlstpl_engine/template.js:30-57`): cùng 5 bộ số (1760×1106, 1571×1095, 2063×1106, 2959×1109, 2252×1559), cùng `Math.hypot`, cùng `Math.min` hai chiều, cùng ngưỡng `>600 → a3s`, cùng fallback `|| a3s`, cùng thứ tự mảng (quyết định tie-break vì so sánh `<`).

- Vị trí chèn cũng khớp: bundle char **2 354 586** = `window.VLS_BG_BASE64 = ${JSON.stringify(T)};` nằm trong `<script id="vlsscript" type="text/javascript">` (thụt lề y hệt); port chèn ở `template.js:1891` cùng chuỗi, cùng vị trí trong `#vlscontent`.
- Đối số: bundle dùng `(t,r)` = chính `width/height` của `#vlscontent`; port dùng `pickPaperBackground(maxWidth, maxHeight)` và `#vlscontent` cũng dựng bằng `maxWidth/maxHeight` ⇒ cùng đại lượng.
- **CONFLICT (nhỏ, tài liệu)**: comment `template.js:33` và `REF-STALENESS.md` ghi offset `@2539749`; offset thật là **2 353 443** (2 540 629 cũng lệch: injection thật ở 2 354 586). Ai grep theo offset trong comment sẽ đọc vào code zlib — nên sửa số trong comment, đừng để người sau "xác minh" nhầm chỗ.

**INFERRED**: ảnh 1776×1134 nhưng "shape" dùng 1760×1106 là **đúng như gốc** (không phải lỗi port) — bản gốc cố ý dùng hộp nhỏ hơn ảnh để chọn khổ theo vùng in, không theo pixel ảnh.

---

## 3. `editor.js`: có race làm mất nền không?

Đoạn liên quan: `packages/web/js/views/editor.js:107-126`.

```js
pv.innerHTML = `<iframe class="preview-frame" id="ed-iframe" title="Bản sớ"
                 sandbox="allow-same-origin allow-scripts"></iframe>`;
const f = pv.querySelector('#ed-iframe');
f.addEventListener('load', () => applyPaperBackground(f), { once: true });
f.srcdoc = state.previewHtml;
```

và `applyPaperBackground` đọc `f.contentWindow.VLS_BG_BASE64` + `f.contentDocument.getElementById('vlscontent')`, set `background-image/repeat/position/cover` (đúng 4 thuộc tính của gốc — xem dưới).

**VERIFIED**: `allow-scripts` là **bắt buộc**. HTML sớ đặt `window.VLS_BG_BASE64` bằng `<script>` **inline**; trước diff này iframe chỉ có `allow-same-origin`, inline script bị chặn ⇒ `window.VLS_BG_BASE64 === undefined` ⇒ nền mất 100%, không phải race. Đây là nguyên nhân chính, đã sửa đúng.

**VERIFIED**: 4 thuộc tính CSS + điều kiện `if (!bg || !sheet) return;` sao y client gốc `dist/editor/editor.min.js` @char 39 209:
`window.VLS_BG_BASE64 && $("#vlscontent").css({"background-image":url(...),"background-repeat":"no-repeat","background-position":"center","background-size":"cover"})`.

Các đường **mất nền** còn lại, xếp theo xác suất:

1. **`{once:true}` bị "ăn" bởi load của `about:blank`** — **INFERRED, chưa chứng minh**. Iframe vừa `innerHTML` có document khởi tạo `about:blank`; nếu load event của nó rơi sau khi listener gắn mà trước khi `srcdoc` commit, handler chạy trên document rỗng (`#vlscontent` không có) → `return` sớm, listener bị remove vì `once` ⇒ nền mất **vĩnh viễn cho lần paint đó**, không có log vì `catch {}` im lặng. Xác suất thấp nhưng đúng loại lỗi "lúc có lúc không". Sửa 1 dòng: bỏ `{once:true}` và `if (!sheet) return;` (idempotent, set CSS nhiều lần vô hại) — hoặc gọi thêm `applyPaperBackground` ngay sau `srcdoc` như fallback.
2. **`kind === 'string'`** — mẫu 732/734 (`tests/golden/expected.json`) render ra string **không** có `#vlscontent` ⇒ không nền. Đúng như gốc (gốc cũng `$("#vlscontent")` rỗng), không phải bug.
3. **`engine/dist/engine.cjs` cũ** — dist không tracked, hiện mtime 09:58 hôm nay. Deploy chỉ copy `packages/**` mà quên build lại ⇒ HTML không có khối `VLS_BG_BASE64`, editor im lặng không nền. Đây là rủi ro **vận hành**, không phải race.
4. **Sandbox bị nới**: `allow-same-origin` + `allow-scripts` trên `srcdoc` cho script trong HTML sớ chạy với quyền same-origin (đọc `parent`). Với app desktop 1 tenant là chấp nhận được, nhưng nếu nội dung sớ/template do người dùng nhập thì đây là **bề mặt XSS** mới — nên ghi nhận, và nếu chỉ cần nền thì có thể bỏ `allow-scripts` bằng cách khác (xem khuyến nghị §8).

**UNVERIFIED**: không chạy browser nên không biết tần suất (1) trên Chromium thật; test `journeys.test.mjs:136-141` có assert `getComputedStyle` thấy `url("data:image/jpeg;base64,` — nếu test này pass ổn định nhiều lần thì (1) hiếm, nhưng **một lần pass không chứng minh không race**.

---

## 4. `tests/golden/expected.json`: baseline lịch sử hay tự sinh?

**VERIFIED — hiện tại là SELF-GENERATED từ chính engine candidate; PASS của golden KHÔNG chứng minh khớp bản gốc.**

Bằng chứng:

1. `tests/golden/regen.mjs:44-60`: lấy `expected.json` cũ, gọi `engine.render(c.longSoId, c.familyId)` của **candidate**, ghi đè `htmlLength` + `outSha256 = sha256(JSON.stringify(res.worships))` rồi `writeFileSync` lại chính file đó. Không có bước nào so với app gốc.
2. `git diff tests/golden/expected.json`: **chỉ** 2 trường `htmlLength` + `outSha256` đổi; `lsname/lslang/kind/pages` giữ nguyên.
3. Số học khớp tuyệt đối: case 1 `625 971 → 756 341` = **+130 370**; dataUri a3s = 130 284 base64 + 23 ký tự `data:image/jpeg;base64,` = **130 307**; chênh 63 ký tự = `window.VLS_BG_BASE64 = ` + `""` + `;` + xuống dòng/thụt lề. Tức thay đổi duy nhất là khối nền.
4. Baseline cũ (HEAD) do `scripts/golden-ref.mjs` sinh: nó gọi `C:\Users\THHTP\vls247\tools\golden\golden-make.js` (harness tham chiếu). Theo `REF-STALENESS.md`, harness này dựa trên **sourcemap** — mà sourcemap thiếu đúng module nền ⇒ `625 971` **chưa bao giờ** là HTML người dùng nhận. Hai doc khác xác nhận cùng số: `P1.md:115` (`htmlLength=625971` qua smoke HTTP của candidate), `P2.2.md:44` (`firstLen: 625971`).
5. `git log -- tests/golden/expected.json`: `aa0090d` → `7762f19` → `42d8929`, đều là commit của dự án port; không có commit nào nhúng output của bundle gốc.

Hệ quả:

- **Không** được nói "golden PASS ⇒ engine khớp bản gốc". Nó chỉ là **regression pin tự tham chiếu**: `tests/golden/render.mjs:46-50` so `htmlLength` + `outSha256` **chính xác**, nên lần sau ai sửa engine sẽ FAIL cho tới khi chạy `regen.mjs` — tức baseline luôn đúng theo định nghĩa, vòng tròn.
- Giá trị thật còn lại: (a) pin hành vi để tránh trôi, (b) `bg.test.mjs` khoá **byte-level** ảnh a3s (97 711 B, `ffd8ff`) — cái này neo vào bundle và **có** giá trị.
- **Thiếu oracle**: không có artifact nào giữ `outSha256` của HTML do bundle gốc phát. Muốn chứng minh parity phải trích 1 lần HTML từ app gốc (hoặc từ `main.prod.js` chạy headless) và lưu hash — xem §8.

**CONFLICT**: `REF-STALENESS.md` nói rõ "không được dùng PASS golden làm bằng chứng visual parity", nhưng `expected.json` vẫn được commit như một "golden" và `render.mjs` in `GOLDEN OK — N/N templates khớp bản gốc` — câu chữ trong log **sai** so với bản chất file. Sửa log thành "khớp baseline hiện hành".

---

## 5. Person API: field nào của client bị mất?

**VERIFIED — không field nào của form mất; chỉ `fullName` bị "tiêu hoá" có chủ đích.** Nhưng có 4 điểm cần biết.

Schema nhận (`packages/api/src/app.mjs:259-285`): `fullName`, `properName{surname,midname,lastname}`, `nameRaw`, `dob`, `vaiTro`, `tuoiChuoc`, `printable`, `isHead`, `gioiTinhId`, `xungHoId`, `phapDanhId`, `ngachSoRiengId`; `additionalProperties:false`. UI gửi (`packages/web/js/views/households.js:453-462`): `fullName, gioiTinhId, xungHoId, dob{day,month,year}, vaiTro, tuoiChuoc, isHead, printable` (+ `rev` khi PATCH, `:473`).

Đường đi từng field:

| field client | xử lý | lưu DB |
|---|---|---|
| `fullName` | `normalizePersonName` (`app.mjs:245-257`) xoá khỏi body, `properName = engine.parseFullName(text)`, `nameRaw = text` | `properName.*`, `nameRaw` (`legacy.mjs:290-300`) |
| `gioiTinhId` | `refId` schema | `gender: oid(...)` (`legacy.mjs:283`; patch `:342`) |
| `xungHoId` | `refId` | `xungHo: oid(...)` (`legacy.mjs:295`; patch `:343`) |
| `dob` | schema `dobSchema` | `dob{day,month,year}`, rỗng → `'00'/'00'/'0000'` (`legacy.mjs:284-288`) |
| `vaiTro` | string | `vaiTro` (`:297`; patch `:339`) |
| `tuoiChuoc` | int 0..200 | `tuoiChuoc` (`:298`; patch `:340`) |
| `printable` | bool | `printable !== false` (`:280`; patch `:341`) |
| `isHead` | bool | `hoh` (`:282`; patch `:346`) |
| `rev` | optimistic lock | `rev: Number(body.rev)+1` (`:347`) |

Các điểm cần biết (không phải "rơi field" nhưng dễ thành mất dữ liệu im lặng):

1. **`risk: PATCH fullName rỗng** — `normalizePersonName` chỉ set `properName` khi `fullNameText` khác rỗng; người dùng xoá trắng ô tên rồi lưu sẽ **không đổi gì** (UI chặn trước nên hiếm, nhưng API trả 200 "đã lưu"). Nếu muốn chặn: validate ở API khi `fullName === ''`.
2. **`isHead` bị bỏ qua cho người đầu tiên** — `hoh = count === 0 ? true : !!body.isHead` (`legacy.mjs:282`). Checkbox "chủ hộ" của tín chủ đầu tiên không có tác dụng; đây là hành vi **có trước diff**, nhưng form mới vẫn hiện checkbox gây hiểu nhầm.
3. **PATCH không gửi `rev`** ⇒ `changes.rev = NaN` ⇒ filter không match ⇒ trả 409 chứ không âm thầm ghi đè (fail-closed, tốt). UI hiện gửi `rev` (`households.js:473`), test `journeys.test.mjs:290-300` kiểm đúng ca này.
4. **`dto.mjs:32-44` (`personDto`) không có `gioiTinhId`/`xungHoId`** — hiện **không dùng** cho person (app.mjs:16 chỉ import `userDto, householdDto, templateDto, templateSetDto, templateRuleDto, printJobDto`; `legacy.mjs:35-59` mới là DTO trả `gioiTinhId:54`, `xungHoId:55`). Nếu sau này ai wire `dto.personDto` vào route person thì form **mất preselect** và lần lưu kế tiếp **xoá gender/xưng hô** — cần xoá hàm chết hoặc bổ sung 2 field.
5. `properName` vẫn nhận được (client cũ / import) — không phá hợp đồng cũ.

**INFERRED**: `engine.parseFullName` (`packages/engine/src/index.js:151-156`) gọi `common.parseProperNoun` của vendor — cùng hàm bản gốc dùng để tách họ tên, nên cách tách khớp; nhưng tôi **không** đối chiếu output của `parseProperNoun` gốc với bản vendor (2 bản có thể đã trôi).

---

## 6. `xungHoId → tinchus.xungHo → <danh sách tín chủ>` có liền mạch? gender dùng ở đâu?

**Chuỗi xưng hô: VERIFIED liền mạch** (đọc code, không chạy):

1. UI: `households.js:395-402` nạp `API.dict.list('XungHo')`; `:410` render `<select name="xungHoId">`; `:456` gửi `xungHoId`.
2. API: `app.mjs:281` `xungHoId: refId` → `legacy.mjs:295` `xungHo: oid(body.xungHoId)` (PATCH `:343`).
3. Engine: `renderls.js:187-190` `DataTinChu.translateXungHo(tinchu)` → `xungho` (`:945`); builder `<danh sách tín chủ>` `:954-956`:
   `if (hienXungHo && xungho) { tinchuQn.push(...words(xungho.qn)); tinchuNom.push(...splitNomText(xungho.nom)); }` với `hienXungHo = tinchuRules[RENDER_CONFIG_TIN_CHU_PROPERTY_XUNG_HO]`.
4. Không suy từ gender — đúng như `WAVE-C1-REDTEAM.md:176`.

**Gender được dùng ở 4 builder trong `renderls.js`:**

| # | hàm | dòng | tác dụng |
|---|---|---|---|
| 1 | `buildGioitinhChinhTien` | 1810-1815 | giới tính của chính tiến (placeholder riêng) |
| 2 | `buildGioiTinhCon` | 1975-1979 | giới tính của người con (`getPersonByRole(cacTC,'con')`) |
| 3 | `buildTaoQuanNguyenThan` | 2103-2117 | `gender.qn ∈ {nam,tăng}` → `ntnam`; `{ni,nữ}` → `ntnu` |
| 4 | `buildThienNamTinNu` | 2212-2220 | `nam/tăng` → "thiện nam"; `ni/nữ` → "tín nữ" |

Ngoài ra `gender` **có** được dịch (`translateGender`, `renderls.js:189,337`) nhưng bị **comment khỏi** payload dựng danh sách tín chủ (`:940` và `:1124`: `// gender,`) ⇒ tờ sớ **không** in "nam/nữ/ông/bà" theo gender trong khối tín chủ.

**Mẫu Phúc Thọ (15/262/504) có phụ thuộc gender không?**

- Rule được trích dẫn: `"Sao": false, "Cung mệnh": false, "Động bàng lâm": false, "Xưng hô": true` (`WAVE-C3-PHUCTHO-GAP.md:50`, `WAVE-C1-REDTEAM.md:213`, `PHUC-THO-ACCEPTANCE.md:20`) ⇒ 3 placeholder phụ thuộc gender đều tắt ⇒ **không** đổi chữ.
- Bằng chứng đo (artifact, không phải tôi chạy): `docs/forensics/gender-probe.log` tail — cùng mẫu 504 render với nam và nữ: `html length: nam 189042 | nữ 189042 | identical: true`, `text identical: true`, `gender ids in html? false false`. ⇒ **VERIFIED-as-artifact**.
- **UNVERIFIED (bởi tôi)**: giá trị rule lấy từ `vls2.templateRules` trong Mongo — read-only không start được mongod nên tôi **không** tự truy vấn lại. Nếu rule của mẫu 15 khác đi thì kết luận "không phụ thuộc gender" sai.
- **CONFLICT (giữa tài liệu của chính dự án)**: `WAVE-C1-REDTEAM.md:176` nói gender **có** ảnh hưởng chữ ở các placeholder gender (đúng, với mẫu bật Sao/Cung mệnh), còn `WAVE-C3:18,141` nói "REFUTED với Phúc Thọ". Hai câu không mâu thuẫn **nếu** đọc đúng phạm vi, nhưng câu chữ "thiếu giới tính ⇒ in sai" đang bị dùng lẫn: với Phúc Thọ thì sai, với mẫu khác thì đúng. Báo cáo nên tách 2 phạm vi.

**Hệ quả thực dụng**: thêm ô giới tính là **đúng** (dữ liệu gốc dùng thật; nhiều mẫu khác bật `Sao`/`Cung mệnh`), nhưng **không** được quảng cáo là "sửa lỗi in sai tờ Phúc Thọ" — và chưa có test nào chứng minh gender → chữ trên mẫu **có** bật gender (`UNVERIFIED` coverage).

---

## 7. `htmlLength > 700000` — ngưỡng thật hay nới cho test qua?

**VERIFIED số đo; INFERRED bản chất ngưỡng.**

- Test: `tests/api/render.e2e.test.mjs:80-83` — `assert.equal(body.htmlLength, body.html.length)`, `assert.match(html, /<script id="vlsscript"/)`, `assert.match(html, /window\.VLS_BG_BASE64 = "data:image\/jpeg;base64,\/9j\//)`, rồi `assert.ok(body.htmlLength > 700000)`.
- Số đo thật của case đó: **756 341** (`tests/golden/expected.json` case `longSoId 1`, family `5e77f928cbd52004309293d1`; cùng số với `render.e2e` vì cùng engine + cùng hộ).
- Số cũ: **625 971** (HEAD `expected.json`; `P1.md:115`; `P2.2.md:44`).
- 700 000 nằm giữa hai số: **không** phải giá trị đo được (không phải 756 341, không phải 625 971), và **không** phải "nới xuống cho pass" theo nghĩa tệ nhất — vì 625 971 < 700 000, HTML **thiếu nền vẫn FAIL**. Nó là **sàn heuristic** (mới −56 341 / cũ +74 029).
- Bản chất: ngưỡng này **dư thừa** — 2 `assert.match` ở trên đã kiểm đúng dấu hiệu nền; con số 700 000 chỉ chống trường hợp base64 bị rỗng/ngắn. Nếu muốn chặt: assert `htmlLength > 700000` **và** `body.htmlLength - body.html.indexOf('window.VLS_BG_BASE64') > 130000`, hoặc bỏ hẳn số và giữ regex.

Kết luận cho Lead: **không phải "nới để test cũ qua"**, nhưng **cũng không phải số đo** — đừng trích 700 000 như benchmark; số thật là 756 341 (và 625 971 là bản thiếu nền).

---

## 8. Việc nên làm trước khi tin "đã xong"

| # | Việc | Vì sao | Mức |
|---|---|---|---|
| 1 | Bỏ `{once:true}` ở `editor.js:110` (hoặc fallback gọi lại sau `srcdoc`) | loại bỏ hẳn đường mất nền do `about:blank` load | 1 dòng |
| 2 | Sửa offset trong comment `template.js:33` → `@2353443` (và injection `@2354586`) | comment hiện sai, người sau xác minh nhầm | 1 dòng |
| 3 | Đổi log `GOLDEN OK … khớp bản gốc` → "khớp baseline hiện hành" | tránh claim parity sai (`render.mjs:71`) | 1 dòng |
| 4 | Thêm oracle bundle: trích 1 lần HTML từ `main.prod.js` (hoặc từ `tools/golden`) → lưu sha256 vào `docs/forensics/` | golden hiện tự tham chiếu | 0.5 ngày |
| 5 | Xoá `dto.mjs:32-44` hoặc bổ sung `gioiTinhId`/`xungHoId` | tránh trap mất dữ liệu khi wire lại | 5 dòng |
| 6 | Test gender → chữ trên **mẫu có bật** `Sao`/`Cung mệnh` | hiện chỉ có probe Phúc Thọ (gender tắt) | 0.5 ngày |
| 7 | Commit `tests/golden/expected.json` + `bg.test.mjs` + `regen.mjs` kèm ghi chú "self-generated, không phải oracle" | minh bạch nguồn baseline | 1 commit |

## 9. UNKNOWN / không kiểm được trong phiên này

- **UNVERIFIED**: rule `vls2.templateRules` của mẫu 15/262/504 (không start Mongo). Mọi kết luận "Phúc Thọ không phụ thuộc gender" đang dựa trên doc + `gender-probe.log`, không dựa trên truy vấn của tôi.
- **UNVERIFIED**: hành vi `load` của iframe trên Chromium thật (tần suất race §3.1) — không chạy browser.
- **UNVERIFIED**: `parseProperNoun` vendor vs gốc giống nhau đến đâu (không chạy 2 bên để so).
- **UNVERIFIED**: `packages/engine/dist/engine.cjs` có được build lại trong CI/deploy không (dist không tracked; hiện chỉ có bản local 09:58).
- **UNVERIFIED**: 9 case còn lại của golden có thực sự render đúng sau khi thêm nền (chỉ đọc `expected.json`, không chạy `render.mjs`).
- **Không kiểm**: có module nào khác trong bundle lệch sourcemap ngoài `template.js` (U18 của `REF-STALENESS.md` vẫn mở).
