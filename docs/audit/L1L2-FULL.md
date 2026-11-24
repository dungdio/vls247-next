# L1/L2 toàn bộ thư viện lòng sớ — đối chiếu với code gốc

Ngày chạy: 2026-11-25 · Phạm vi: 744 lòng sớ trong DB gốc `vls` (763 ZIP gốc: 744 có doc + 19 ZIP mồ côi, xem `DATA-AUDIT.md`).

## 1. Kết quả

| Trạng thái | Số lượng | Ý nghĩa |
|---|---|---|
| PASS | **737** | `sha256(JSON.stringify(worships))` trùng byte với code gốc |
| FAIL | **0** | — |
| ERROR | 0 | ta lỗi, gốc không lỗi |
| ERROR-PARITY | **7** | cả hai bên cùng lỗi, thông điệp trùng byte |
| TIMEOUT | 0 | — |
| NOT TESTED | 0 | — |
| **Tổng** | **744** | |

737 PASS không phải "744/744 PASS": 7 mẫu không sinh được lòng sớ ở **cả** app gốc, nên không có gì để so. Đó là khiếm khuyết của chính thư viện mẫu, không phải sai khác của bản port.

## 2. Phương pháp

- **Reference**: code gốc chưa sửa (`C:\Users\THHTP\vls247\src\server`) chạy headless qua `tools/golden/golden-make.js`, DB gốc `vls` tại `mongodb://127.0.0.1:7102`.
- **Candidate**: `packages/engine/dist/engine.cjs` (bản port) qua `scripts/audit/render-one.mjs`, DB `vls2`.
- **Cùng**: hộ `5e77f928cbd52004309293d1`, `lang='songngu'`, `isPreview=false`, `cellsConfigRuntime=formatCellsCRT({},'songngu')`, `groupPrintingConfig={}`.
- **Cấu hình in** (từ `settingssos`, hash giống nhau ở hai DB): `paper=A3s 470×300 mm`, `dpi=96`, `cpc/cpcsn/cpcqn=20`, font mặc định `Chu Nom Khai 16`, `printingPriority=customer`.
- **Cô lập tiến trình**: mỗi mẫu render trong tiến trình riêng (`cold`), đúng như reference (mỗi mẫu một `node golden-make.js`). Lý do ở §4.
- **So sánh**: SHA-256 của toàn bộ cấu trúc render (`worships[]` = `{lshtml, tinchu}`), không chỉ text hay độ dài HTML. So sánh byte trước, nếu lệch mới hạ xuống mức token (text L1 + tag/thuộc tính/style đã sắp xếp L2) để tìm khác biệt đầu tiên.

## 3. 7 ERROR-PARITY

Cùng một thông điệp, cùng stack, ở cả hai engine — nghĩa là bản port tái hiện đúng hành vi lỗi của bản gốc:

- 737, 738, 741, 754, 755, 758: `Error: Không thể sinh lòng sớ … do thiếu placeholder <danh sách tín chủ (quốc ngữ)> hoặc không phải sớ khoán`
- 763: `TypeError: Cannot destructure property 'config' of '(intermediate value)' as it is null.`

Đây là **lỗi dữ liệu mẫu** (6 mẫu `qn` không có placeholder danh sách tín chủ; 1 mẫu trỏ tới rule không tồn tại). Không sửa dữ liệu, không sửa engine để chúng PASS.

## 4. Vì sao phải render "cold" — phát hiện cold↔warm drift trong chính engine gốc

Lượt chạy đầu render 744 mẫu trong **một** tiến trình (warm): PASS=672, FAIL=65. Render lại cùng engine/DB/font nhưng mỗi mẫu một tiến trình (cold): chỉ còn 9 FAIL ⇒ 56 FAIL là artefact của chế độ warm.

Bằng chứng cơ chế: render `2` rồi `252` trong cùng tiến trình cho `252` = `2c41fb162feb`, còn render `252` một mình = `c10d7c3afa1b`. Chạy **code gốc** theo đúng hai cách đó (`tools/golden/golden-warm.js` vs `golden-make.js`) cho **cùng hai hash đó**. Tức:

> Engine gốc bị nhiễm state giữa các lần render (`scaleCell` sửa trực tiếp `cellStyle.fontSize` / `cellStyle.margin`, `packages/engine/vendor/server/vlstpl_engine/template.js:1453-1479`), và bản port tái hiện y hệt.

Hệ quả thực tế: cùng một lòng sớ, render sau một mẫu khác, có thể ra `font-size: 27px` thay vì `28px`, `margin: 101px` thay vì `102px`. Đây là **rủi ro của sản phẩm kế thừa từ bản gốc**, phải xử lý ở tầng gọi engine (mỗi lần render một template mới, hoặc reset state) nếu muốn in ổn định — ghi nhận, chưa sửa.

## 5. 9 FAIL thật và nguyên nhân đã xác minh

9 mẫu: 158, 160, 188, 407, 409, 437, 649, 651, 679 — 3 gia đình × 3 ngôn ngữ (`An Bản Mệnh`, `Di Cung Hoán Số`, `Sổ Tào Quan`), tất cả `tradition`, 0 placeholder.

Triệu chứng: bản port **thiếu đúng 1 từ** — mất cặp cell `太`/`陽` ("Thái Dương"), số cell 624 thay vì 626.

Nguyên nhân gốc: lỗi **TDZ** trong `packages/engine/vendor/server/data/methods/TinChu.js` (sinh ra khi tách schema method thành hàm thuần ở P2.0):

```js
const age = age(tinchu, true); // biến cục bộ che chính hàm age() → ReferenceError
```

`ReferenceError: Cannot access 'age3' before initialization` (esbuild đổi tên) bị nuốt bởi `.catch(() => null)` tại `renderls.js` → `sao = null` → placeholder `sao` không nở cell. Bản gốc không dính vì gọi `tinchu.age(true)`.

Sửa: đổi biến cục bộ thành `tuoiMu` ở `sao()` và `vanHan()` (cùng lỗi, cùng file). Không đổi hành vi khác, không đổi dữ liệu.

Kiểm chứng: 158 → `sha 22d1b39aa3ae`, `htmlLength 624007` = trùng ref; 8 mẫu còn lại MATCH. Sau đó chạy lại **toàn bộ** 744 → bảng ở §1.

## 6. Coverage theo nhánh render

| Nhánh | Tổng | PASS | Còn lại |
|---|---|---|---|
| `lang=songngu` | 221 | 221 | 0 |
| `lang=nom` | 242 | 242 | 0 |
| `lang=qn` | 281 | 274 | 7 (ERROR-PARITY) |
| `kind=tradition` | 712 | 712 | 0 |
| `kind=modern` | 32 | 25 | 7 (ERROR-PARITY) |
| cells 700+ | 60 | 60 | 0 |
| cells 500–699 | 356 | 356 | 0 |
| cells 300–499 | 291 | 291 | 0 |
| cells <300 | 5 | 5 | 0 |
| cells n/a (HTML blob) | 32 | 25 | 7 |
| placeholders ≤10 | 80 | 73 | 7 |
| placeholders 11–20 | 572 | 572 | 0 |
| placeholders >20 | 92 | 92 | 0 |
| bộ sớ 1 | 734 | 727 | 7 |
| bộ sớ 2 | 10 | 10 | 0 |
| seal=null | 744 | 737 | 7 |

Mọi nhánh đều có mẫu và đều PASS, trừ nhóm 7 mẫu không sinh được lòng sớ ở cả hai bên.

## 7. Chưa kiểm chứng (không claim)

- Mỗi mẫu mới render **một lần**, một hộ, một ngôn ngữ, một khổ in (A3s), `cellsConfigRuntime` rỗng, `isPreview=false`. Chưa chứng minh mọi tổ hợp `lang × khổ × hộ × placeholder × ngạch sớ × cờ cài đặt`.
- Chưa thử `isPreview=true`, chưa thử in nhiều hộ một lần (`isPrintAllInOne`), chưa thử các cờ `settingssos` (`isHienVanHan`, `isRutGonSaoTuoi`, …).
- Cold↔warm drift của engine gốc (§4) chưa được xử lý.
- L3 (hình ảnh) và L4 (PDF/in) **BLOCKED** — xem `REFERENCE-L3L4.md`.
- 19 ZIP mồ côi vẫn để riêng (không có doc trong DB để render).

## 8. Artifact

- `docs/audit/ref/` — 744 kết quả code gốc (`checkpoint.json` + `<id>.json`), commit manifest `ref.manifest.json`.
- `docs/audit/cand-cold2/` — 744 kết quả bản port sau khi sửa TDZ.
- `docs/audit/compare-full.json` — bảng đầy đủ từng ID + coverage.
- `docs/audit/ref-all.log`, `docs/audit/cold2-all.log`, `docs/audit/npm-test-after-fix.log`.
- Script: `scripts/audit/{capture-ref,capture-cold,render-one,compare-html,probe-*,warm-batch}.mjs`.

Chạy lại:

```powershell
$env:VLS_FONTS_DIR='C:\Users\THHTP\Downloads\vlso247\x\VLSo247\fonts'
node scripts/audit/capture-ref.mjs --all --concurrency 2 --timeout 180000
$env:VLS_MONGO_URI='mongodb://127.0.0.1:7102/vls2'
node scripts/audit/capture-cold.mjs --all --concurrency 4 --timeout 120000 --out docs/audit/cand-cold2
node scripts/audit/compare-html.mjs --cand docs/audit/cand-cold2 --out docs/audit
```

## 9. Bước cần thiết để kiểm chứng L3/L4

1. Có môi trường chạy được app gốc: Chromium r588429 (hoặc Chrome ở đúng đường dẫn app tìm) + một DB để app trỏ vào — không cần admin nếu chạy `mongod` thủ công cổng 7101 và bỏ qua `initializeMongoService`.
2. Chụp ảnh reference: 744 lòng sớ × 5 khổ ở cùng DPI, cùng viewport 1366×768 (khớp `windowSize` của app).
3. Sinh PDF reference bằng `html2pdf.convert()` với `noMargins:true`, `pageRanges` mặc định `[1]`, kiểm MediaBox theo mm.
4. So ảnh: rasterize cùng bề rộng, so từng ô (không dùng ngưỡng pixel để bỏ qua sai lệch nội dung), ghi mọi sai khác kèm ID + vùng.
5. Nếu không dựng được môi trường đó: L3/L4 giữ nguyên trạng thái BLOCKED và UNVERIFIED — không thay bằng hai output cùng engine port.
