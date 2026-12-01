# 06 — CHATGPT ĐỌC / SỬA / CHẠY TEST NHƯ THẾ NÀO

Cập nhật: 2026-12-01. Nguyên tắc: **DSH không mở thêm quyền ghi hay exec nào.** Mọi phương án dưới đây là để user tự chọn và tự bật.

---

## 1. Hiện trạng quyền (đã kiểm tra)

| Kênh | Trạng thái | Quyền |
|---|---|---|
| **GitHub repo** `github.com/dungdio/vls247-next` | **PUBLIC** (kiểm tra bằng request ẩn danh → HTTP 200) | ChatGPT đọc **toàn bộ code + tài liệu** không cần cấu hình gì |
| **DSH Advisor MCP** (`C:\Users\THHTP\.dsh\dsh-advisor-mcp`, v0.2.0) | đang chạy, có tunnel cloudflared | **read-only**, 8 tool, phạm vi **4 root** (`vls_repo` = cả repo, `vls_docs`, `vls_web`, `workspace`) |
| Ghi file / chạy lệnh trên máy này | **không mở cho bất kỳ ai ngoài DSH** | — |

### Advisor cung cấp gì (đã đọc `policy.json`)

Tool: `dsh_workspace_info`, `dsh_list_files`, `dsh_search_files`, `dsh_read_file`, `dsh_read_image`, `dsh_list_sessions`, `dsh_search_history`, `dsh_read_session`.

- Root **`vls_repo` = `C:/Users/THHTP/vls247-next`** đã thêm → ChatGPT đọc được `packages/api`, `packages/engine`, `tests`, `scripts` qua Advisor (kiểm chứng: `vls_repo:packages/api/src/app.mjs`, `vls_repo:packages/engine/entry.js`, `vls_repo:tests/api/api.test.mjs` đọc thành công; `vls_repo:../secrets.txt` → `OUTSIDE_ROOT`).
- `deny` chặn `.env*`, `*.pem|key|pfx`, `id_rsa*`, `.credentials.yaml`, `.oauth.json`, `.pairing.txt`, và `**/var/**` (log/pid cục bộ).
- Giới hạn: file ≤ 2 000 000 B, ảnh ≤ 8 000 000 B, trích xuất ≤ 200 000 ký tự.
- `state.json` đang **stale** (ghi PID/URL cũ); port thật khác — xem `07-NEXT-ACTIONS.md` #2.

---

## 2. Phương án A — GitHub là kênh chính (khuyến nghị)

**Cho việc đọc:** ChatGPT dùng connector GitHub (hoặc dán URL file) → đọc code, tài liệu, lịch sử commit, issue.

- Ưu: không cần mở gì thêm trên máy; có lịch sử commit làm ngữ cảnh; PR review tự nhiên.
- Nhược: **repo đang public** — toàn bộ code, bundle gốc đã dịch ngược (`scripts/forensics/agent4-assets/asar-main.prod.js`, 20,2 MB), và ảnh UI của app gốc đang công khai. Nếu đây là vấn đề → chuyển private (xem việc #1 trong `07-NEXT-ACTIONS.md`), nhưng khi đó ChatGPT cần connector đã authorize.

**Cho việc sửa:** ChatGPT tạo **branch + PR** trên GitHub. Không ai chạy code trên máy user. User tự merge rồi tự pull.

- Ưu: mọi thay đổi có diff, review được, revert được; không có đường nào để lệnh lạ chạy trên máy.
- Nhược: ChatGPT **không tự chạy được test** — phải chờ user chạy `npm test` rồi dán log lại (hoặc CI).

## 3. Phương án B — CI trên GitHub Actions (bù điểm yếu "không chạy được test")

Thêm workflow chạy `npm test` trên PR (ubuntu + service mongodb). Khi đó ChatGPT biết PR có phá test hay không mà không cần máy user.

- Ưu: tự động, không mở quyền máy; là cách duy nhất để "kiểm chứng" mà vẫn an toàn.
- Nhược: **chưa có workflow này trong repo** (chưa tạo); test PDF/golden có thể phụ thuộc font/Chromium trên Windows → phải xem test nào chạy được trên Linux, test nào phải skip.
- Việc cần làm nếu chọn: xem `07-NEXT-ACTIONS.md` #3.

## 4. Phương án C — MCP bridge có ghi (RỦI RO CAO — chưa mở, cần user duyệt rõ ràng)

Nếu user thật sự muốn ChatGPT sửa file và chạy test **trực tiếp trên máy Windows này**, cần một MCP server có quyền ghi/exec. Hiện **không có** và **DSH đã không tạo**.

Nếu vẫn muốn, tối thiểu phải:

1. Tạo MCP server **riêng**, chỉ root `C:\Users\THHTP\vls247-next`, không phải cả ổ đĩa.
2. Chỉ cho phép một tập lệnh cố định (`npm test`, `node --test`, `git status/diff`), không cho shell tuỳ ý.
3. Không cho đọc `.env`, credentials, SSH key, browser profile.
4. Yêu cầu phê duyệt từng lệnh ghi/xoá (allowlist path + confirmation).
5. Ghi log mọi thao tác ra file để user soát.
6. Tắt được bằng một lệnh, và tunnel phải có auth (hiện tunnel cloudflared là public URL).

**Rủi ro cụ thể nếu mở:** ChatGPT có thể xoá file, `git reset --hard`, chạy `npm install` (chạy postinstall script lạ), đọc dữ liệu khách hàng trong `C:\Users\THHTP\vls247\data`, hoặc dùng máy này làm bàn đạp mạng. Không có cách "hạn chế nhẹ" nào đáng tin — hoặc read-only, hoặc full tin cậy.

**Khuyến nghị:** giữ read-only + PR. Chỉ mở ghi khi user ngồi trước máy và chấp nhận rủi ro bằng văn bản.

## 5. Advisor: root đọc cả repo (**đã thực hiện**, 2026-12-01)

`policy.json` → `roots` đã có thêm:

```jsonc
"vls_repo": "C:/Users/THHTP/vls247-next"
```

và `deny` thêm `**/var/**`. Không cần restart: `files.mjs:91` gọi `loadPolicy()` trong mỗi lần gọi tool nên policy có hiệu lực ngay.

- Vẫn **read-only**: 8 tool hiện có không có tool ghi file hay chạy lệnh; `deny` giữ nguyên + chặn `var/`.
- Đã kiểm chứng thực tế (§1): đọc được API/engine/tests/docs, chặn `../` (`OUTSIDE_ROOT`) và file secret (`NOT_FOUND`).
- `vls_repo` bao trùm `vls_docs`/`vls_web`; 2 root cũ để nguyên, không ảnh hưởng.
- **Chưa mở** bất kỳ quyền ghi/thực thi nào — việc đó vẫn là câu hỏi Q8 trong `04-DECISIONS.md`, chỉ user được quyết.

## 6. Tóm tắt: ChatGPT làm được gì ngay hôm nay

| Việc | Được? | Cách |
|---|---|---|
| Đọc toàn bộ code + tài liệu | ✅ | repo public, hoặc Advisor (root `vls_repo`, đã mở) |
| Đọc lịch sử commit, diff | ✅ | GitHub |
| Đề xuất/sửa code | ✅ | PR trên GitHub (không chạy được trên máy) |
| Chạy test | ❌ | phải user chạy, hoặc thêm CI (§3) |
| Đọc DB thật / dữ liệu khách hàng | ❌ | không có kênh nào; đúng như mong muốn |
| Ghi file trên máy này | ❌ | chưa mở, xem §4 |
| Đọc `docs/handoff/` | ✅ | trong repo + Advisor root `vls_docs` |