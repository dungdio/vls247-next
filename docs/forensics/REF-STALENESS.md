# REF-STALENESS — nguồn tham chiếu "gốc" KHÔNG phải engine đã ship (phát hiện 2026-11-26)

## Kết luận

Bản sourcemap `main.prod.js.map` (23,7 MB, 1 954 source, 100% có `sourcesContent`) là **STALE** so với
`main.prod.js` đã biên dịch, ít nhất ở module `vlstpl_engine/template.js`.

| Bằng chứng | Chi tiết |
|---|---|
| VERIFIED | `analysis/main.prod.js` (bản đã ship) chứa `window.VLS_BG_BASE64 = ${JSON.stringify(T)}` tại char **2 540 629** và map chọn ảnh nền tại char **2 539 749** (5 khổ: a3s 1760×1106, a3 1571×1095, long 2063×1106, super_long 2959×1109, a2 2252×1559; xa quá 600px → a3s). |
| VERIFIED | `C:\Users\THHTP\vls247\main.prod.js.map` → `sourcesContent` của `./app/server/vlstpl_engine/template.js` (**109 822 ký tự, 2 184 dòng**) **KHÔNG** có `VLS_BG_BASE64` và **không** import `bg_base64_map.js`. Quét toàn bộ 1 954 source: **0** file chứa chuỗi này. |
| VERIFIED | `C:\Users\THHTP\vls247\src\server\vlstpl_engine\template.js` (116 054 B, trích từ map) cũng không có dòng đó. |
| VERIFIED | Bản port của Next (`packages/engine/vendor/server/vlstpl_engine/template.js`) thừa hưởng đúng phần thiếu này ⇒ Next không có nền vàng, đúng như người dùng báo. |
| INFERRED | Người dùng đã thấy nền vàng trên app gốc ⇒ nền do **bundle đã ship** phát, không phải do sourcemap. |

## Hệ quả cho kiểm toán

1. **"Golden 10/10" và L1/L2 so với reference harness `C:\Users\THHTP\vls247\tools\golden\golden-make.js`
   chỉ đúng với phần mã có trong sourcemap.** Với `template.js`, harness đó thiếu khối nền ⇒ baseline cũ
   (htmlLength 625 971 cho mẫu 1) **không phải** HTML mà người dùng thật nhận được (bản thật dài hơn
   ~130 370 ký tự do base64).
2. Vì vậy `tests/golden/expected.json` đã được **sinh lại** (`tests/golden/regen.mjs`) sau khi khôi phục
   khối nền, và thêm `tests/golden/bg.test.mjs` để khoá hành vi nền (JPEG a3s 97 711 B).
3. Không được dùng "PASS" của golden/L1L2 làm bằng chứng visual parity. Đây là lý do C1 trong
   `ORIGINAL-VS-NEXT.md` phải là **CRITICAL**, không phải "nice to have".

## Việc còn phải làm (UNVERIFIED)

- **U18**: map/bundle còn lệch ở module nào khác? Cần so từng module đã biên dịch với `sourcesContent`
  (chưa có công cụ; hiện chỉ chứng minh được `template.js`).
- **U19**: `bg_base64_map.js` có trong bundle nhưng **không** có trong sourcemap ⇒ asset này chỉ tồn tại
  ở dạng biên dịch. Đã trích 5 JPEG (`docs/forensics/assets/paper/`, md5 trong `index.json`) và sinh
  `packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js` từ đó.
