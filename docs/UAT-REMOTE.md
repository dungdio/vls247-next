# Remote UAT — môi trường thử nghiệm ngoài LAN

Cập nhật: 2026-11-25 15:20 (+07). Mục đích: nhiều người ở mạng khác nhau (Wi-Fi/4G/5G, Windows/macOS/Android/iOS) cùng đăng nhập bản Web của VLS247 Next qua HTTPS công khai, mỗi người một tenant riêng.

## Đang chạy

| Thành phần | Giá trị |
|---|---|
| URL công khai | https://agree-dresses-glance-empty.trycloudflare.com |
| App/API nội bộ | `http://127.0.0.1:3110` (chỉ loopback, không mở LAN) |
| Server job | `pwsh-19537bc780f24112` (PID 42152) |
| Tunnel job | `pwsh-225bf83a7c3c4212` (cloudflared 2026.11.2, `--protocol http2`) |
| DB | `mongodb://127.0.0.1:7102/vls2` (mongod bind 127.0.0.1, PID 13860) |
| Tài khoản/mật khẩu | `C:\Users\THHTP\vls247-uat\accounts.txt` (**ngoài repo**, không commit) |

Bảo vệ đang bật:
- `VLS_ALLOWED_EMAILS` — chỉ 3 email được duyệt mới đăng nhập/đăng ký được (`403 EMAIL_NOT_ALLOWED`); đăng ký email lạ bị chặn.
- Mỗi tài khoản một tenant riêng (`t_...`), dữ liệu nghiệp vụ không thấy chéo (đã kiểm).
- Server + MongoDB chỉ nghe loopback; tunnel là kết nối **outbound** của cloudflared, không mở port nào từ Internet vào máy.
- Print agent không chạy; route agent yêu cầu token riêng (claim không token → 401).
- Quick Tunnel **không** có Cloudflare Access (cần domain): nếu sau này có domain, chuyển sang named tunnel + Access email OTP.

## Tài khoản UAT

| Email | Tenant |
|---|---|
| linhntt@gameestudio.com | `t_6b069737ad34a5a4a89f26fd` |
| ruazupi@gmail.com | `t_6b069737ad34a5a4a89f26ff` |
| duongtandung288@gmail.com | `t_6b069737ad34a5a4a89f2701` |

Mật khẩu: xem file local ở trên (mỗi người một mật khẩu riêng, không dùng chung, không phải admin).

## Đã kiểm thử (qua URL công khai, không phải localhost)

`node scripts/dev/uat-remote.mjs <url>` → **19/19 PASS**:

- `/health` 200, app shell 200, `/w/index.html` 200
- email ngoài allowlist → 403 `EMAIL_NOT_ALLOWED`
- 3 tài khoản đăng nhập **song song** 200, tenant khác nhau
- mỗi tài khoản tạo hộ riêng; mỗi tài khoản chỉ thấy hộ của mình (tenant isolation)
- tạo tín chủ 201 · đọc thư viện mẫu 200 (744 mẫu dùng chung)
- render preview 200 (676 ms, 575 066 ký tự HTML)
- xuất PDF 200 (2 513 472 B, `application/pdf`, paper `A3s 470x300mm`)
- không token → 401 · print agent claim không token → 401

Browser thật (Playwright + Chrome, viewport 390×844 isMobile/hasTouch) qua URL công khai:
`{ok:true, dclMs:1301, loginMs:1804, householdNodes:1, errors:[]}`

**Chưa kiểm trên thiết bị thật**: iOS Safari, Android Chrome thật, macOS Safari — chỉ mới Chrome trên Windows (desktop) + Chrome headless giả lập mobile.

## Hướng dẫn cho tester

1. Mở https://agree-dresses-glance-empty.trycloudflare.com trên trình duyệt (điện thoại hoặc máy tính).
2. Đăng nhập bằng email đã đăng ký + mật khẩu riêng (được gửi ngoài kênh này).
3. Dữ liệu bắt đầu trống: tạo hộ → thêm tín chủ → chọn mẫu sớ → Xem trước → Xuất PDF.
4. Gửi phản hồi: chụp màn hình + mô tả thao tác; ghi vào `docs/UAT-REMOTE.md` mục "Lỗi tester báo" hoặc nhắn trực tiếp.

## Vận hành

Khởi động lại (khi máy reboot hoặc tunnel chết):

```powershell
# 1) server
cd C:\Users\THHTP\vls247-next
$env:VLS_PORT='3110'; $env:VLS_HOST='127.0.0.1'
$env:VLS_ALLOWED_EMAILS='linhntt@gameestudio.com,ruazupi@gmail.com,duongtandung288@gmail.com'
$env:VLS_JWT_SECRET='<chuỗi ngẫu nhiên>'
node packages/api/src/server.mjs

# 2) tunnel
& "$env:LOCALAPPDATA\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:3110 --no-autoupdate --protocol http2
```

- **JWT secret đổi mỗi lần khởi động** ⇒ mọi session cũ hết hiệu lực (đăng nhập lại).
- Quick Tunnel **đổi URL mỗi lần restart** ⇒ phải gửi URL mới cho tester.
- Dừng: `job_kill` hai job trên (hoặc `Stop-Process` đúng PID đã ghi).
- Xoá dữ liệu test của một tài khoản: `node scripts/uat/reset-tenant.mjs <email>` (thử khô) rồi thêm `--yes`. Từ chối chạy với tenant `legacy`.

## Vấn đề còn tồn tại

1. **Windows Firewall đang TẮT** (cả 3 profile) và **không bật được từ phiên này**: `Set-NetFirewallProfile` → `Access is denied` (không có quyền admin). Giảm thiểu hiện tại: server + MongoDB chỉ bind `127.0.0.1`, không có port-forward. Bật bằng PowerShell **chạy quyền Administrator**:
   `Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True`
2. Chưa có Cloudflare Access/email OTP (cần domain). Bảo vệ hiện tại là allowlist ở tầng app + mật khẩu riêng.
3. Chưa có rate-limit đăng nhập (nằm trong security backlog).
4. Chưa kiểm trên thiết bị thật (iOS/Android/macOS); PWA cài đặt cần HTTPS ổn định + kiểm riêng.
5. Chưa có dashboard UAT (theo mục 6 của directive: làm ở increment sau, không mở phase ngay).

## Lỗi tester báo

(chưa có — điền khi tester gửi)
