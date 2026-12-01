# 00 — BẮT ĐẦU TỪ ĐÂY

Repo: `https://github.com/dungdio/vls247-next` (đang **public**) · máy tham chiếu: `C:\Users\THHTP\vls247-next` · nhánh `main` · commit bàn giao: `510b1b4`
Cập nhật: 2026-12-01 · DSH đã **rút khỏi vai trò phát triển chính**, ChatGPT tiếp nhận.

---

## 1. Sản phẩm này là gì (3 câu)

Bản viết lại của phần mềm **Việt Lạc Sớ 24.7** (Electron desktop cũ) thành **web app chạy trên Windows desktop**, cùng engine sinh sớ Hán–Nôm đã port nguyên bản từ app gốc.
Người dùng là người làm nghi lễ / thầy cúng: quản lý hộ, tín chủ, chọn mẫu sớ, sửa chữ trên sớ, xem trước, xuất PDF và in khối lượng lớn.
App gốc **không chạy được trên máy này** (license + service thiếu) nên mọi hiểu biết về nó đến từ **dịch ngược sourcemap**, không phải từ chạy thử.

## 2. Trạng thái thật, một đoạn

Đã có một app chạy được đầu-cuối: đăng nhập → danh sách hộ → workspace → sửa tín chủ → xem trước sớ → xuất PDF → hàng đợi xuất hàng loạt → in qua print-agent (`--dry-run`). **Chưa có increment nào ở mức production.** In vật lý chưa từng chạy với máy in thật. Fidelity 100% là **tiêu chuẩn nghiệm thu, không phải trạng thái đã đạt** — golden test chỉ phủ 10 trong 744 mẫu sớ.

## 3. Chạy thử trong 1 lệnh

```powershell
cd C:\Users\THHTP\vls247-next
npm start
```

Script tự: build engine nếu thiếu → khởi động MongoDB (port 7102) → khởi động API (port 3110) → chờ `/health` → mở trình duyệt.
Đăng nhập UAT: `uat@vlso247.test` / `UatTest2026!`.

Kiểm tra toàn bộ: `.\start.ps1 -Test` (≈2 phút, cuối là `GOLDEN OK — 10/10`). Dừng: `npm run stop`.

Chi tiết đầy đủ (từng bước, biến môi trường, 8 sự cố thường gặp): [`05-RUN-AND-TEST.md`](./05-RUN-AND-TEST.md).

## 4. Đọc theo thứ tự này

| Thứ tự | File | Đọc để biết |
|---|---|---|
| 1 | [`01-ARCHITECTURE.md`](./01-ARCHITECTURE.md) | Repo có gì, chạy ra sao, file nào là source of truth, file nào là build output |
| 2 | [`02-IMPLEMENTATION-STATUS.md`](./02-IMPLEMENTATION-STATUS.md) | D0–D9 đã làm gì, bằng chứng ở đâu, cái gì **chưa** nghiệm thu |
| 3 | [`03-BUGS-AND-RISKS.md`](./03-BUGS-AND-RISKS.md) | 5 bug P0 (mất dữ liệu, in trùng, kẹt job) + 16 mục rủi ro |
| 4 | [`04-DECISIONS.md`](./04-DECISIONS.md) | 7 nguyên tắc đã duyệt, 12 quyết định kỹ thuật, **9 câu hỏi chưa ai quyết** |
| 5 | [`06-CHATGPT-ACCESS.md`](./06-CHATGPT-ACCESS.md) | Bạn đọc được gì, sửa được gì, và cái gì **chưa được phép** |
| 6 | [`07-NEXT-ACTIONS.md`](./07-NEXT-ACTIONS.md) | Việc tiếp theo, theo thứ tự ưu tiên |

Không cần đọc lại 79 file trong `docs/` — chúng là **nhật ký điều tra**, hữu ích khi cần tra một chi tiết cụ thể, không phải tài liệu bàn giao. Bản đồ: [`01`](./01-ARCHITECTURE.md) §7.

## 5. Ba điều dễ hiểu sai nhất

1. **"Test pass" ≠ "chạy được" ≠ "production ready".** `npm test` xanh nghĩa là 10 mẫu golden, 36 route API và 13 kịch bản E2E không hỏng — không hơn.
2. **Xuất PDF hàng loạt ≠ in.** Nhánh `batches` chỉ sinh file PDF. Nhánh `printJobs` + `print-agent` mới là in, và mới chỉ chạy `--dry-run`.
3. **Code build không nằm trong Git.** `packages/engine/dist/engine.cjs` (~8,2 MB) được sinh bằng `node packages/engine/build.mjs`; `start.ps1` tự build nếu thiếu. Thấy thiếu file này là bình thường.

## 6. Việc đầu tiên nên làm

Đọc bug **B1** trong [`03`](./03-BUGS-AND-RISKS.md): sửa hộ A rồi đổi sang hộ B trong 700 ms → thay đổi bị ghi vào hộ B. Viết test đỏ tái hiện trước, rồi sửa. Đây là lỗi duy nhất có thể âm thầm làm sai dữ liệu của hộ khác.

## 7. Ràng buộc không được vi phạm

- **Không sửa** app gốc, DB gốc, license của VLS247 (chỉ đọc để đối chiếu).
- **Không mở quyền ghi / chạy lệnh hệ thống** cho công cụ AI khi user chưa duyệt rõ ràng.
- **Không tự phê duyệt** kết quả cuối — chỉ user phê duyệt.
- **Không tuyên bố fidelity 100%** khi chưa có bằng chứng đo.
- Windows desktop là nền tảng ưu tiên; desktop-first, UX thực dụng cho người ít thành thạo công nghệ.

## 8. Nếu bạn chỉ có 10 phút

```powershell
npm start                                   # thấy app chạy thật
git log --oneline -15                       # thấy commit thật
npm test                                    # thấy test thật
```

Rồi mở một hộ, sửa 1 chữ, bấm xem trước, xuất PDF. Bốn bước đó chạy đúng thì môi trường lành và bạn có thể tin phần còn lại của bộ tài liệu này.