# PHÚC THỌ — hồ sơ nghiệm thu (Next ↔ gốc)

> Phạm vi: **chỉ** lòng sớ Phúc Thọ + workflow liên quan (m06542). Mọi mục dưới đây gắn nhãn
> VERIFIED / INFERRED / UNVERIFIED / CONFLICT. Không tuyên bố "khớp gốc 100%".
> **Trạng thái nghiệm thu: CHƯA CÓ.** Tài liệu này tổng hợp bằng chứng kỹ thuật (mức F1–F2 theo
> `docs/product/A. PRODUCT-PRINCIPLES.md` §2bis); chỉ anh mới chuyển được sang mức F6. Đọc thêm
> `docs/product/H. DESIGN-REVIEW.md` §0.4 trước khi trích dẫn bất kỳ dòng nào ở đây.
> Bằng chứng sống: `docs/uat/phuctho4/` (ảnh + `report.json`), tái lập bằng
> `node scripts/dev/capture-phuctho.mjs --out docs/uat/phuctho-N`.

## 1. Mẫu gốc được chọn (VERIFIED)

| Mẫu | `_id` longso | Lang | Kind | shortUID | Số ô A3s |
|---|---|---|---|---|---|
| Phúc Thọ (quốc ngữ) | `504` | `qn` | tradition | `yQONbRNmL1` | 459 |
| Phúc Thọ (Nôm) | `262` | `nom` | tradition | `R63Vg66KX9` | 459 |
| Phúc Thọ (song ngữ) | `15` | `songngu` | tradition | `BdZj26jNPK` | 459 |

- 459 ô A3s = 440 static + 8 "faked" (index 86, 88, 96, 98, 119, 121, 124, 126) + 11 placeholder:
  `<địa chỉ>`, `<nơi cúng>`, `<ngạch sớ cố định>`, `<danh sách tín chủ>`, `<can năm cúng>`,
  `<dấu triện>`, `<chi năm cúng>`, `<tháng cúng>`, `<ngày cúng>`, `<tên sớ>`, `<tên chủ hộ>`.
- `bosos: ["6a5df6cd18e51569e8057a85"]` = **Bộ Sớ Tết**; `cacBoSo` có 1 phần tử.
- Rule mẫu: `Xưng hô: true`, `Sao/Cung mệnh/Động bàng lâm: false`.
- 5 khổ đều tồn tại (`A2, A3, A3s, long, super_long`); paper subdoc **không** có width/height
  (744/744 mẫu) — kích thước do `printingConfig × dpi` + alias trong `SettingsSo.js:44-119`.

## 2. Form nhập theo gốc (VERIFIED bằng file:line + runtime)

| Trục | Gốc | Next hiện tại | Trạng thái |
|---|---|---|---|
| Họ tên | một ô `HOTEN` `type:null` (`src-renderer/.../NewTabTinChu/config.js:37`) | một ô `#pf-name` → `fullName` → `parseProperNoun` → `{surname,midname,lastname}` + `nameRaw` | **EXACT** (dữ liệu), khác cách tương tác (lưới Handsontable autosave ↔ form có nút Lưu) |
| Giới tính | auto-complete `GIOITINH` id 5, dict `GioiTinh` (`nam/男`, `nữ/女`, `tăng/僧`, `ni/尼`) | `select#pf-gender` nạp `GET /v1/dict/GioiTinh`, lưu `tinchus.gender` | **EXACT** (dữ liệu) |
| Xưng hô | auto-complete `XUNGHO` id 3, dict `XungHo` | `select#pf-xungho` → `tinchus.xungHo` → `<danh sách tín chủ>` | **EXACT** — chữ "Cháu" xuất hiện trong sớ (`report.json` vị trí 1557) |
| Sinh | 3 cột `Năm sinh (Tuổi âm)` / `Ngày sinh` / `Tháng sinh` | `#pf-year` / `#pf-day` / `#pf-month`, không bắt buộc | **PARTIAL** — gốc gửi `dob` chuỗi `YYYY-MM-DD` (`mod-00` cho ngày/tháng trống), Next gửi object `{day,month,year}` |
| Bắt buộc | chỉ họ tên (`index.js:231`) | chỉ họ tên (`if (!body.fullName)`) | **EXACT** |

## 3. Nền giấy vàng + hoa văn (VERIFIED **trên preview màn hình**; KHÔNG có trong PDF/in)

- 5 asset gốc trích từ module `./app/server/vlstpl_engine/bg_base64_map.js` của
  `analysis/main.prod.js` → `docs/forensics/assets/paper/*.jpg` (md5 trong `index.json`).
- Engine phát `window.VLS_BG_BASE64` trong `<script id="vlsscript">`; editor gán
  `background-image` cho `#vlscontent` (đúng cơ chế `editor.min.js` @char 39.247).
- Bằng chứng runtime: `report.json` → `bgBase64=130307` ký tự base64, CSS thực tế
  `url("data:image/jpeg;base64,/9j/4AAQSkZJ…")`, `#vlscontent = 1760×1106px`.
- Ảnh chụp `04-so-phuc-tho-only.png`: **35,5%** điểm ảnh vàng, 2,8% tối
  (`node scripts/dev/pixel-audit.mjs`). Test khoá: `tests/golden/bg.test.mjs`.
- **Ranh giới quan trọng (đo 2026-11-27)**: nền vàng là **lớp client**, không nằm trong PDF.
  Hai PDF sinh từ cùng HTML, khác mỗi `printBackground`, đều có `yellowShare = 0,0` và
  `computedBackgroundImage = "none"` (`docs/product/print-background-test.json`,
  `evidence/bg-true.pdf`, `bg-false.pdf`). Muốn in nền lên giấy trắng phải chèn CSS
  server-side — là năng lực mới, xem `docs/product/E. PRINT-SCALE-DESIGN.md` §2.
- **UNVERIFIED**: so khớp pixel 1:1 với ảnh chụp app gốc (chưa có reference do người dùng cung cấp);
  chưa đo vị trí hoa văn so với gốc; chưa in thử giấy thật.

## 4. Nội dung sớ sinh ra (VERIFIED bằng text trích từ preview)

Sớ `504` (qn) render từ dữ liệu thật do UI tạo:

- Ngày âm đúng: `丙 Bính 午 Ngọ 年 Niên 十 Thập 二 Nhị 月 Nguyệt 初 Sơ 八 Bát 日 Nhật`
  (`ngayCung: 2026-12-08`).
- Ngạch sớ cố định + mùa cúng: `佛 Phật 聖 Thánh 供 Cúng 養 Dưỡng 冬 Đông 天 Thiên 進 Tiến 禮 Lễ 祈 Kỳ 安 An
  解 Giải 限 Hạn 送 Tống 厄 Ách 除 Trừ 災 Tai …` (`docs/uat/phuctho6/report.json` → `preview.text`).
  **Đã sửa 2026-11-26**: trước đó `<ngạch sớ cố định>` **không hề render** (port thiếu constant +
  switch ở `_preprocessDataFillup`); nay port đủ 4 mắt: `constant.js:407`, `loaders.js` (projection
  `ngachCoDinh:1`), `renderls.js:1517 buildNgachSoCoDinh` + case `:3141`, `template.js:369` +
  `:2196`; `<mùa cúng>` thay bằng `冬` lấy từ `thongtincung` của hộ.
- `<danh sách tín chủ>`: `Cháu … 生 壬 寅 年 六 十 五 歲` (xưng hô + can chi + tuổi).
- `<địa chỉ>`: `越 南 國 社 Xã 辐 Phúc 授 Thọ 邨 Thôn 鞍 Yên 赋 Phú 12` ⇒ địa chỉ **đã điền và đã dịch Hán–Nôm**
  (tìm chuỗi quốc ngữ "Yên Phú" trong text sẽ không thấy — phải tìm dạng Nôm).
- Không còn placeholder thô: `placeholdersLeft: []`; `PDF: HTTP 200`.
- Console error duy nhất `Cannot read properties of null (reading 'focus')` — **đã sửa**
  (`households.js:487` trỏ `#pf-name`, có `?.`), cần chụp lại để xác nhận 0 error.

## 5. Còn khác gốc — cần người dùng quyết

1. **In/PDF**: gốc `page.pdf()` **không** `printBackground` + sớ luôn `pageRanges:[1]` ⇒ bản in gốc
   **không có nền vàng** và **chỉ 1 trang**. Next `printBackground:true`, không `pageRanges`.
   → Chọn: (a) theo gốc (nền trắng, cắt trang 1), (b) theo nền vàng đầy đủ, (c) nền vàng + cắt trang 1.
   **Chưa chốt ⇒ không được coi print parity đã đạt.**
2. **Tương tác nhập liệu**: gốc là lưới Handsontable sửa tại chỗ, thêm dòng bằng chuột phải,
   **autosave từng ô**; Next là form + nút Lưu. Đây là khác biệt UX có chủ ý (mobile-first) —
   cần xác nhận chấp nhận.
3. **Triện (`<dấu triện>`)**: mẫu có ô triện + `seal {cpos,offset,width,height,x,y}`; ảnh chụp chưa
   xác nhận triện đỏ có hiển thị đúng vị trí/kích thước.
4. **Warm drift** của engine gốc (margin teo dần khi render nhiều lần) — Next tắt write-back
   (`packages/engine/src/index.js:35`); hiện tượng này **không** tái hiện, nhưng nghĩa là bản Next
   không "giống hệt hành vi lâu dài" của gốc (gốc tự làm hỏng dữ liệu, Next thì không).

## 6. Chưa kiểm chứng (UNVERIFIED — không được tính là đạt)

- So sánh pixel với app gốc (cần reference): U1.
- In ra máy in thật (A3s/A2 qua print agent): chưa có thiết bị; mới dry-run + PDF.
- Android thật / PWA cài: chưa test trên máy thật.
- Font nhúng trong PDF (6 `/FontFile2` ở P2.2, chưa đối chiếu với PDF gốc cho mẫu Phúc Thọ).
- Tính hợp lệ của `tests/golden/expected.json` sau khi regen — đang giao `re-runtime` kiểm chứng độc lập
  (nếu là self-generated thì PASS chỉ chứng minh "không đổi so với chính nó", **không** chứng minh khớp gốc).

## 7. Cách mở để nghiệm thu

- URL: `https://agree-dresses-glance-empty.trycloudflare.com` (tunnel cloudflared → API `127.0.0.1:3110`).
- Tài khoản: `uat@vlso247.test` / `UatTest2026!` (`C:\Users\THHTP\vls247-uat\accounts.txt`).
- Đường đi: đăng nhập → **Hộ gia đình** → *Thêm hộ* → *Thêm tín chủ* (một ô Họ tên, chọn Giới tính,
  chọn Xưng hô, nhập Năm sinh) → tab **Sớ** → **Phúc Thọ** → xem preview (nền vàng) → **Tải PDF**.
- Nếu tunnel hết hạn: `cloudflared tunnel --url http://127.0.0.1:3110` rồi lấy URL mới.
