# Phương pháp thu reference từ app VLS247 gốc

Mục đích: đối chiếu engine port (`packages/engine`) với **ứng dụng gốc**, không tự lấy bản port làm chuẩn.
Bất biến (m04851): mọi lòng sớ phải khớp 100% với app gốc; 12 mẫu chỉ để mở các nhánh render, **không**
dùng 12/12 PASS để kết luận cho 744 lòng sớ; thiếu bằng chứng ⇒ `UNVERIFIED`, không `PASS`.

## 1. Bốn đường lấy reference, và cái nào chạy được ở đây

| # | Nguồn | Chứng minh được | Trạng thái trên máy này |
|---|-------|-----------------|--------------------------|
| A | App gốc chạy thật (Electron) | L1–L4 | **BLOCKED** — cần admin cài service mongod (`docs/re/re-runtime.md:29-30`: `mongod --install` + `net start`), cổng 10012 đóng, không có process `VLSo247` |
| B | Harness chạy **code gốc** headless (`C:\Users\THHTP\vls247\tools\golden\golden-make.js` → `entry.bundle.js` bundle từ `src\server`) | L1, L2 | **CHẠY ĐƯỢC** — dùng cho báo cáo này |
| C | HTTP app gốc (`POST :10012/render-template`) trên máy chạy được app | L1–L4 | **BLOCKED** cùng lý do A |
| D | Bản in gốc trên giấy (scan) | L4 | Không có — chỉ dùng cho mẫu thầy đã in thật |

Chi tiết vì sao A/C bị chặn: ngoài việc boot cần admin, riêng nhánh PDF của app gốc chỉ bật **một** đường
Chrome: `%LOCALAPPDATA%\Chromium\Application\chrome.exe` (`src\server\utils\html2pdf.js:18-23`, các path
Google Chrome bị comment). Máy này không có thư mục đó ⇒ kể cả có boot được app thì `POST /print-cac-long-so`
vẫn không sinh được PDF. Đó là lý do L4 không thể tự chứng minh ở đây.

## 2. Vì sao B vẫn là "reference độc lập"

`golden-make.js` không dùng code của ta. Nó `require` `tools/golden/entry.bundle.js`, bản esbuild bundle
từ `src\server` của app gốc (chính cây `src` trích từ `main.prod.js.map`), rồi gọi đúng hàm server gốc:
`renderLongso(longSoId, familyId, formatCellsCRT({}, lang), {}, isPreview)` — cùng đường mà
`RenderTemplateService.renderTemplate` dùng. Dữ liệu đọc từ DB `vls` (bản restore `vlsdb.gz`), tức **cùng
nguồn dữ liệu app gốc dùng**.

Giới hạn phải ghi rõ: B chứng minh **HTML do code gốc sinh ra** (nội dung + cấu trúc + khai báo style).
Nó **không** chứng minh hình ảnh cuối (Chromium version, khử răng cưa, kerning) và **không** chứng minh PDF/máy in.
Vì vậy với B: L1/L2 = xác minh được; L3/L4 = `UNVERIFIED`.

## 3. Điều khiển tính tất định

Hai bên phải cùng đầu vào, nếu không diff vô nghĩa:

- **Cùng hộ**: `5e77f928cbd52004309293d1` (8 tín chủ, hộ chuẩn của golden).
- **Cùng template id, cùng `lang`** (`songngu`), cùng `cellsConfigRuntime` (`formatCellsCRT({}, lang)`), cùng `isPreview=false`.
- **Cùng font**: `VLS_FONTS_DIR=<bản cài>\fonts` cho cả hai bên; ghi lại danh sách file + sha256 vào manifest
  (đổi font ⇒ đổi L3, mà hiện chưa có cách so sánh L3 nên phải chặn từ đầu vào).
- **Cùng thời điểm**: engine sinh chữ theo **năm hiện tại** (Can/Chi năm cúng). Reference và candidate phải
  render trong cùng năm; nếu chạy quanh Tết, ghi ngày giờ vào artifact. Xem mục 7 về ảnh hưởng lên 3 template.
- **Cùng khổ giấy**: HTML sinh ra đã chứa cả 5 khổ trong payload? Không — HTML là 1 tờ theo khổ request.
  Hiện harness gốc không truyền khổ (dùng mặc định của `renderLongso`). Với L3/L4 phải ghi rõ khổ +
  `padding` (super_long có padding riêng `17.638265611349638 / 7.055306244539855 / 0 / 7.055306244539855`).
- **Cùng Chrome** (chỉ L3/L4): cùng `--headless`, cùng DPI (`--force-device-scale-factor=1`), cùng
  `--font-render-hinting`, cùng color profile; ghi `chrome --version` vào manifest.

## 4. Định dạng artifact

```
docs/audit/ref/<id>.json        # {report, result:{worships:[{lshtml,tinchu}]}} từ harness gốc
docs/audit/ref/manifest.json    # nguồn, uri, family, fonts, capturedAt, từng dòng ok/lỗi + sha256
docs/audit/cand/<id>.json       # cùng shape, từ engine port của ta
docs/audit/cand/manifest.json
docs/audit/compare-l1l2.json    # kết quả so + diff đầu tiên của mỗi mẫu
docs/audit/l3/<id>/{ref,cand}.png, docs/audit/l4/<id>/{ref,cand}.pdf   # chỉ khi có nguồn A/C/D
```

`report` luôn có: `longSoId, familyId, lsname, lslang, worshipCount, kind, pages, htmlLength, outSha256`.

## 5. Các cấp và cái gì chứng minh cái gì

- **L1 nội dung**: text của từng tờ (chữ Quốc ngữ + chữ Nôm), thứ tự, placeholder đã thay, `ngachCoDinh`, `cacBoSo`.
  So ở mức token text, **không** chuẩn hoá Unicode/whitespace ngoài việc gộp khoảng trắng do HTML.
- **L2 template**: thứ tự & số lượng ô, tag, `class`, `style` (font-family/size/weight/style, margin, padding,
  text-align, line-height), `cellType`, `anchor`, `seal`, `cellsPerColumn`.
- **L3 hình ảnh**: ảnh rasterize cùng bề rộng CSS, so pixel — chỉ có nghĩa khi **cả hai ảnh** đến từ Chromium
  của app gốc / bản in gốc. Cấm dùng 2 ảnh đều do bản port sinh ra.
- **L4 in**: `/MediaBox` theo mm, số trang, font nhúng, vị trí triện, và bản in thật.

## 6. Quy trình chạy

```powershell
cd C:\Users\THHTP\vls247-next

# 1) tự kiểm bộ so (bắt được đổi 1 ký tự, đổi font-size; không bắt nhầm thứ tự attr)
node scripts/audit/compare-html.mjs --self-test

# 2) reference từ code gốc (đọc DB vls)
node scripts/audit/capture-ref.mjs

# 3) candidate từ engine của ta (đọc DB vls2)
$env:VLS_FONTS_DIR='C:\Users\THHTP\Downloads\vlso247\x\VLSo247\fonts'
node scripts/audit/capture-ours.mjs

# 4) so
node scripts/audit/compare-html.mjs
```

Muốn lấy L3/L4: chạy app gốc trên máy có quyền admin **và** có
`%LOCALAPPDATA%\Chromium\Application\chrome.exe`; sau đó `POST /render-template` (L1/L2 + chụp iframe = L3)
và `POST /print-cac-long-so` rồi vớt file PDF trong thư mục tạm của app (L4) — xem
`docs/audit/REFERENCE-METHOD-app.md` (chưa viết, chờ có máy chạy được app).

## 7. Vấn đề phải xử lý trước khi đối chiếu toàn thư viện

1. **18 mismatch ZIP↔DB**: ZIP là export 2026-07-20, DB đã sửa tới 2026-11-13. App gốc đọc **Mongo**, không
   đọc `longsogoc/*.zip` (không có code path nào trong `src\server` mở thư mục đó) ⇒ bản app gốc đang chạy
   dùng **bản DB**. Hệ quả: candidate phải khớp DB, và ZIP chỉ là bằng chứng lịch sử. Vẫn phải kiểm bằng
   reference (đang làm) chứ không suy luận suông.
2. **19 ZIP mồ côi** (`9, 82–99`): 13/19 khớp tuyệt đối cặp nom/qn ⇒ ZIP là bản song ngữ bị tách khi export.
   6 ZIP lệch (9, 83, 89, 90, 91, 92) ⇒ `UNVERIFIED`, cần quyết định nghiệp vụ (giữ/khôi phục/bỏ) — không
   tự thêm vào DB.
3. **Ngày giờ**: 3 template `23/271/513` ("Tất Niên") đã đổi placeholder `<can năm trước>/<chi năm trước>`
   thành `<can năm cúng>/<chi năm cúng>` trong DB. Reference chạy hôm nay sẽ ra chữ theo năm nay; nếu so
   với ZIP cũ thì lệch — đó là lệch **dữ liệu có chủ đích**, phải ghi nhận chứ không "sửa cho khớp".
