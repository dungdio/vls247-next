# 04 — QUYẾT ĐỊNH

Cập nhật: 2026-12-01. Ba mức: **[ĐÃ DUYỆT]** (user nói rõ, có hiệu lực) · **[DSH ĐỀ XUẤT]** (đã làm theo hướng này, **user chưa duyệt**) · **[CHƯA QUYẾT ĐỊNH]** (đang treo, cần user chốt).

---

## 1. Bảy nguyên tắc sản phẩm — [ĐÃ DUYỆT]

Do user đặt ra, có hiệu lực cho mọi thay đổi:

1. **Windows desktop là nền tảng ưu tiên** (không phải web-first, không phải mobile-first).
2. **UX desktop-first thực dụng** cho người dùng ít thành thạo máy tính: chữ to, thao tác ít bước, không cần học.
3. **Không sao chép điểm yếu UX của bản gốc** — bản gốc có chỗ dở thì không bắt chước.
4. **In khối lượng rất lớn** là yêu cầu thật; không được giới hạn tuỳ tiện (không hard-code "tối đa 100 hộ").
5. **Giữ chính xác nội dung và bố cục lòng sớ** — đây là văn bản nghi lễ, sai một chữ là sai.
6. **Fidelity 100% là tiêu chuẩn nghiệm thu, KHÔNG phải trạng thái đã đạt.** Không được tuyên bố "đã 100%".
7. **Chỉ user phê duyệt cuối** — DSH không tự coi việc mình làm là đã được chấp nhận.

Hệ quả đã áp dụng: bỏ hướng "mobile-first"; golden test so **byte-level** với bản gốc; mọi tuyên bố fidelity trong tài liệu cũ đã bị hạ cấp thành "VERIFIED cho N mẫu đã đo".

---

## 2. Quyết định kỹ thuật — [ĐÃ DUYỆT hoặc đã thành hiện thực]

| # | Quyết định | Lý do | Trạng thái |
|---|---|---|---|
| K1 | Port engine từ bản gốc thay vì viết lại | Chữ Hán/Nôm + bố cục phải khớp byte; viết lại = sai | [ĐÃ DUYỆT] |
| K2 | Bỏ Electron, dùng web PWA + API Node | Cần chạy trên nhiều máy, không cần shell Electron | [ĐÃ DUYỆT] |
| K3 | Web **không bundler** (ES modules thuần) | Ít bước build, ít lỗi, tải nhanh (shell 129 KB) | [DSH ĐỀ XUẤT] — user chưa phản đối |
| K4 | Giữ **MongoDB 3.4 + driver 3.7.4** của bản gốc | Dữ liệu cũ tương thích; đổi driver = rủi ro dữ liệu | [DSH ĐỀ XUẤT] |
| K5 | Nền vàng làm **bằng 5 JPEG base64** như bản gốc | Đó là cách bản gốc làm; CSS-only không tái tạo được | [ĐÃ DUYỆT] (theo yêu cầu parity) |
| K6 | **`printBackground` của Next là năng lực mới**, không phải "bật lại cờ gốc" | Đo thực tế: bản gốc in ra nền trắng (`printBackground` không được set) | [ĐÃ DUYỆT] |
| K7 | Override chữ trên sớ theo **index cell** | Đơn giản, khớp cấu trúc engine | [DSH ĐỀ XUẤT] |
| K8 | Xoá hộ = **xoá mềm** (`active:false`) | Tránh mất dữ liệu nghi lễ | [DSH ĐỀ XUẤT] |
| K9 | Tự lưu **debounce 700 ms** thay vì lưu từng dòng | Bản gốc lưu từng dòng gây giật; 700 ms là dung hoà | [DSH ĐỀ XUẤT] |
| K10 | Undo **60 bước trong RAM** | Bản gốc chỉ 10 bước; 60 đủ dùng, không cần DB | [DSH ĐỀ XUẤT] |
| K11 | Batch queue chạy **trong process API**, không cần worker riêng | Ít thành phần, đủ cho quy mô hiện tại | [DSH ĐỀ XUẤT] — **có rủi ro khi crash**, xem bugs |
| K12 | Không dùng ElasticSearch (`VLS_SKIP_ES`) | Engine không cần cho luồng Phúc Thọ | [DSH ĐỀ XUẤT] |

---

## 3. [CHƯA QUYẾT ĐỊNH] — đang treo, cần user chốt

Đây là các mục **DSH đã hỏi nhưng chưa được duyệt**, và cũng là lý do nhiều việc không được làm tiếp:

| # | Câu hỏi treo | Ảnh hưởng nếu không chốt |
|---|---|---|
| Q1 | **Hồ sơ giấy (profile giấy) + in vật lý** dùng mẫu nào, khổ nào, ai ký? | Toàn bộ đường in thật bị chặn — không thể "production ready" |
| Q2 | **Migration/schema production**: có đổi cấu trúc collection không, có giữ tương thích với DB 3.4 không? | Không dám tối ưu schema; batch scale bị giới hạn |
| Q3 | **Idempotency**: nếu user bấm xuất 2 lần thì tạo 2 bản hay 1? | Nguy cơ in trùng (đã ghi trong bugs) |
| Q4 | **Chính sách khách vãng lai** (không có tài khoản) có được dùng không? | Không thiết kế được luồng cho người ngoài |
| Q5 | **Quyền sửa từ điển** (12–13 loại): ai được sửa, có audit không? | Chỉ đọc; nếu sửa sai xưng hô thì sai toàn bộ sớ |
| Q6 | **Fidelity 100%**: nghiệm thu theo tiêu chí nào (byte? mắt người? 744 mẫu?) | Không có định nghĩa "xong" — mọi báo cáo đều thiếu chuẩn |
| Q7 | **Repo public hay private** (hiện PUBLIC, có chứa bundle gốc đã dịch ngược + ảnh app gốc) | Rủi ro pháp lý/bản quyền của app gốc |
| Q8 | **Có mở quyền ghi/exec cho ChatGPT không** | Nếu không, ChatGPT chỉ đọc + tạo PR (xem `06`) |
| Q9 | **Ai vận hành** khi DSH rút (m12251)? Ai chạy `npm test`, ai merge? | Không có người nhận trách nhiệm |

---

## 4. Điều DSH đã từ chối làm (và lý do)

| Việc | Lý do từ chối |
|---|---|
| Sửa app gốc, DB gốc, license | User cấm rõ; app gốc là bằng chứng đối chiếu, đụng vào là mất chuẩn |
| Bật license / crack | Trái pháp luật + phá bằng chứng |
| Tự tuyên bố "RE 100%" / "fidelity 100%" | Không đủ bằng chứng; mâu thuẫn nguyên tắc 6 |
| Chạy nâng quyền (admin/elevation) | Không được phép; môi trường approval disabled |
| Mở quyền ghi/exec cho agent ngoài (ChatGPT) | Rủi ro máy trạm; xem `06` §4 |
| Commit secret, `.env`, dữ liệu khách hàng | Đã chặn bằng `.gitignore` + Advisor `deny` |
| Xoá/`reset --hard` thay đổi chưa commit | Cấm trong chỉ thị bàn giao |

---

## 5. Nguyên tắc khi ChatGPT tiếp nhận

1. **Đừng tin "đã xong"** trong bất kỳ tài liệu nào — kể cả file này. Kiểm lại bằng `git log` + `npm test` + mở UI.
2. **Đừng đánh đồng** "có code" / "test pass" / "demo chạy" / "production ready". Bốn mức khác nhau (xem `02` §0).
3. **Đừng sửa `packages/engine/vendor/**`** mà không chạy golden — đó là bản port byte-identical, sửa là lệch bản gốc.
4. **Mọi thay đổi UI phải bump** `packages/web/sw.js`, nếu không sẽ test nhầm JS cũ.
5. **`familyId` gửi engine phải là `household.legacyId`**, không phải `_id`.
6. Câu hỏi nào trong §3 chưa được user trả lời thì **không được tự quyết** — hỏi lại.