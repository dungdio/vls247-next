# 07 — VIỆC CẦN LÀM TIẾP (theo thứ tự ưu tiên)

Cập nhật: 2026-12-01. Thứ tự dưới đây là **khuyến nghị của DSH** — user quyết định lại nếu muốn.

---

## Nhóm A — Chốt trước khi viết thêm code (không tốn code, chặn mọi thứ khác)

| # | Việc | Vì sao trước | Xong khi |
|---|---|---|---|
| A1 | Trả lời 9 câu hỏi treo trong [`04-DECISIONS.md`](./04-DECISIONS.md) §3 — quan trọng nhất **Q1** (in vật lý) và **Q6** (định nghĩa fidelity 100%) | Không có định nghĩa "xong" thì mọi increment sau đều không nghiệm thu được | Có câu trả lời bằng chữ, ghi vào `04` §3 |
| A2 | Quyết **repo public hay private** (Q7) | Đang public, có bundle gốc đã dịch ngược + ảnh app gốc | `git remote` + trạng thái repo đúng ý user |
| A3 | Quyết **ChatGPT có quyền gì** (Q8) — mặc định: đọc + PR, không ghi/exec | Rủi ro máy trạm; xem [`06-CHATGPT-ACCESS.md`](./06-CHATGPT-ACCESS.md) §4 | User ghi rõ "chỉ đọc", hoặc duyệt một phương án có giới hạn |
| A4 | Ai chạy `npm test` và ai merge PR (Q9) | Sau khi DSH rút, không ai chạy test = không ai biết code có hỏng | Có tên người + lịch chạy |

## Nhóm B — Sửa P0 (mất dữ liệu / in sai)

| # | Việc | File | Ghi chú |
|---|---|---|---|
| B1 | **Autosave ghi sai hộ** (bug B1 trong [`03`](./03-BUGS-AND-RISKS.md)) | `packages/web/js/views/workspace.js:912`, `:973-1000`, `:1011-1016` | Đóng gói `hhId` vào job + `await flushSaves()` trước khi đổi hộ. Đây là bug nghiêm trọng nhất về dữ liệu người dùng |
| B2 | **Lỗi lưu làm mất thay đổi** (B2) | `workspace.js:973-1006` | Chỉ xoá `pending` sau khi thành công; 409 → xử lý phần còn lại, không `return` giữa vòng lặp |
| B3 | **Job in kẹt `claimed`** (B3) | `packages/api/src/app.mjs:1108-1117` | Thêm lease + sweeper `claimed`→`queued`, tối đa 3 lần → `failed` |
| B4 | **Không idempotency** (B4, B5) | `app.mjs:1083`, `:1171`, `:1237` | `Idempotency-Key` + unique index; hoặc bỏ field `copies` nếu không định làm |
| B5 | Test hồi quy cho B1/B2 | `tests/` | Một test: sửa hộ A → đổi hộ ngay → assert hộ B không đổi. Phải đỏ trước khi sửa, xanh sau |

## Nhóm C — Làm rõ "in" (theo Q1)

| # | Việc | Ghi chú |
|---|---|---|
| C1 | Chốt mẫu in thật: khổ giấy, in 1 mặt/2 mặt, máy in mặc định, ai cấp quyền | Không có cái này thì print-agent không thể tiến |
| C2 | Chạy 1 lần in giấy thật với 1 hộ, chụp ảnh bản in, lưu vào thư mục mới `docs/uat/print` | Đây là bằng chứng duy nhất được coi là "in được" |
| C3 | Nối `batches` (PDF hàng loạt) vào `printJobs` nếu muốn in cả lô | Hiện là 2 đường rời nhau |

## Nhóm D — Mở rộng độ phủ (sau khi B xong)

| # | Việc | Ghi chú |
|---|---|---|
| D1 | Mở rộng golden từ 10 → toàn bộ 744 mẫu (hoặc theo nhóm bố cục) | Bug B10; đây là cách duy nhất biến "fidelity" thành con số |
| D2 | Thêm CI chạy `npm test` trên PR (GitHub Actions + service mongodb) | §3 trong [`06`](./06-CHATGPT-ACCESS.md); cần xem test nào chạy được trên Linux |
| D3 | Thêm root `vls_repo` cho Advisor (đọc cả `packages/api|engine`) | §5 trong [`06`](./06-CHATGPT-ACCESS.md); **vẫn read-only** |
| D4 | Increment còn treo từ trước: chính tiến/gia tiên **trong ngữ cảnh**, xuất/nhập hộ, tìm nhanh | Đã bị chặn bởi A1 |
| D5 | Màn hình "đã xoá" (khôi phục hộ xoá mềm) | Bug B15 |

## Nhóm E — Dọn nợ (khi rảnh)

`T1`–`T10` trong [`03`](./03-BUGS-AND-RISKS.md). Ưu tiên `T3` (CI) và `T5` (log/metric) vì chúng làm mọi việc khác dễ hơn.

---

## Việc ĐẦU TIÊN nên làm

> Mở [`03-BUGS-AND-RISKS.md`](./03-BUGS-AND-RISKS.md), đọc B1–B2, viết **một test đỏ** tái hiện "sửa hộ A rồi đổi sang hộ B trong 700 ms → hộ B bị ghi", rồi mới sửa.

Lý do: đó là bug duy nhất có thể **âm thầm làm sai dữ liệu nghi lễ của hộ khác** — loại lỗi tệ nhất trong sản phẩm này. Mọi việc khác đều có thể chờ.

---

## Cách tự kiểm chứng trước khi tin bất cứ báo cáo nào

```powershell
cd C:\Users\THHTP\vls247-next
git status --short          # có gì chưa commit?
git log --oneline -15       # commit nào tồn tại thật?
npm test                    # fail 0 chưa?
npm start                   # UI có mở được không?
```

Mở thử một hộ, sửa 1 chữ, xem preview, xuất PDF. Nếu 4 bước đó chạy đúng thì môi trường đang lành.