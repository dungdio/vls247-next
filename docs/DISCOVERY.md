# Discovery Package — Việt Lạc Sớ 24.7 → sản phẩm mới

Tài liệu này gói các deliverable **trước khi code** mà Phase 0/1 yêu cầu. Bằng chứng gốc nằm trong
`docs/re/` (đọc từ mã nguồn đã khôi phục 100% + bản cài thật 768 MB), không phải suy đoán.

- `docs/re/RE-SUMMARY.md` — feature inventory F1–F18, 12 điểm yếu đã xác minh, hiệu năng đo được
- `docs/re/re-backend.md` — 106 route, model, workflow, validation, lỗi
- `docs/re/re-uiux.md` — màn hình, IA, journey, audit UX, mức sẵn sàng mobile
- `docs/re/re-runtime.md` — boot order, native deps, chi phí khởi động, điểm gắn kết
- `docs/re/db-samples.md` — dữ liệu thật (16 collection, shape, index)
- `docs/re/ARCHITECTURE.md` — kiến trúc được duyệt + roadmap + rủi ro

## 1. Skill Selection Report

Kiểm kê thực tế trên máy (không giả định theo tên):

| Nguồn | Skill tìm thấy |
|---|---|
| `~/.dsh/skills` | `impeccable`, `laya`, `mixamo`, `taste-skill` |
| `~/.claude/skills` | `leanrea`, `lean-ctx`, `cli-anything`, `cli-hub-meta-skill`, gsap×8, `img2threejs`, `laya` |
| catalog của harness | superpowers (`brainstorming`, `writing-plans`, `systematic-debugging`, `test-driven-development`, `verification-before-completion`, `dispatching-parallel-agents`), `ponytail`, `caveman`, `office*`, `impeccable`, `ui-ux-pro-max`, `design-taste-frontend`, `diagnose-windows-sandbox-acl`… |

Đã dùng / chưa dùng và lý do:

| Skill | Trạng thái | Lý do |
|---|---|---|
| `leanrea` | đã áp dụng phương pháp (không load file) | RE đã xong từ source map + asar; nội dung skill chỉ là hướng dẫn công cụ, không thêm thông tin cho giai đoạn đang làm |
| `brainstorming` | **đã load** | HARD-GATE: không build khi chưa được duyệt mô tả → đúng với Phase 1 |
| `writing-plans` | sẽ load ở đầu Phase 2 | lập kế hoạch thi công có kiểm chứng cho từng phase |
| `test-driven-development` | dùng một phần | engine là code legacy: golden/parity test đóng vai "test trước" cho hành vi phải giữ |
| `verification-before-completion` | **đang dùng** | mọi báo cáo hoàn thành đều kèm lệnh test + output thật |
| `systematic-debugging` | đã dùng | 4 lỗi P2.0 (mảng→object, virtual mất, circular, bí danh method) đều theo chuỗi giả thuyết → thí nghiệm cô lập → sửa |
| `ponytail` (full) | **đang bật** | chuẩn chọn giải pháp: YAGNI, không abstraction sớm, diff nhỏ nhất đúng |
| `caveman` | đang bật | báo cáo ngắn, không lặp context |
| `laya` | **không dùng được** | bridge local lỗi (`warm server did not come up`, exit 1, >120 s) → dùng rubric + test thật thay thế |
| `impeccable` / `ui-ux-pro-max` / `taste-skill` | chưa dùng | chỉ bật ở Phase 3 (UI/UX), hiện chưa có UI để thiết kế |
| `dispatching-parallel-agents` | đã dùng ở Phase 0 | 3 agent RE song song trên 3 mảng độc lập |

Xung đột đã gặp: `brainstorming` (không code trước khi duyệt) vs yêu cầu "đừng dừng ở lập kế hoạch" của P1/P2.0
→ giải: approval gate áp cho **quyết định sản phẩm/kiến trúc**, các bước kỹ thuật trong phạm vi đã duyệt thì
làm liền, không hỏi lại từng bước.

## 2. Sub-agent Budget Plan

Ngân sách: **5 lời gọi khởi tạo / phiên**. Đã dùng: **4**.

| # | Mục đích | Trạng thái |
|---|---|---|
| 1 | `mongo-data` — phục hồi DB mẫu từ `vlsdb.gz` | dùng (P0) |
| 2 | `re-backend` — RE API/model/workflow | dùng (Phase 0) |
| 3 | `re-frontend` — RE UI/UX/journey | dùng (Phase 0) |
| 4 | `re-runtime` — RE boot/native/perf | dùng (Phase 0) |
| 5 | còn **1** — để dành cho independent QA/review cuối (không dùng cho việc đọc file, tóm tắt) | chưa dùng |

Từ đây trở đi Lead tự làm (đúng thực tế P1/P2.0 đã chạy: 0 sub-agent, 33 test + 10 golden case).

## 3. Verified / Inferred / Unknown (điều gì đã chắc)

- **VERIFIED**: 106 route; 16 collection + shape + index; 744 mẫu (qn/tradition 249, nom/tradition 242,
  songngu/tradition 221, qn/modern 32); `longsos` trung bình 1,54 MB/doc; mongod 3.4.15 cold start 8,2 s;
  boot order 1 handler `ready` → license HTTP 30 s → express → mongo → dict → Chromium → `listen 10012`;
  Chromium r588429 không đi kèm → app quit ngay trên máy này; license prod **không** chặn cứng;
  engine render chạy headless được và cho output byte-for-byte (10 golden case).
- **INFERRED**: thời gian render trên máy khách thật; RSS/RAM khi 10k hộ; chất lượng từ điển Hán–Nôm.
- **UNKNOWN**: giao thức `printer.dll` (DLL có trong bản cài nhưng không có source); ngữ nghĩa nhị phân đầy
  đủ của `template` (Mixed 1,54 MB) — chỉ biết phần render đọc tới; dữ liệu `autoincrements/recentusages`
  thuộc build cũ.

## 4. PRD (rút gọn — chỉ điều đã được duyệt)

- **Người dùng**: nhiều thầy cúng độc lập, mỗi người một tập dữ liệu riêng (multi-tenant).
- **Nền tảng**: Web (trình duyệt) + Android/PWA; in qua **print agent Windows** trong LAN.
- **Máy in**: khổ lớn A3s/A2 cuộn, nối LAN với PC.
- **Online-first**: cloud là chính; không yêu cầu offline đầy đủ.
- **Template**: đọc/ghi được định dạng cũ, import 1 lần rồi chuyển sang format mới; **bắt buộc tương thích**
  với 744 mẫu hiện có (1,54 MB/doc).
- **Mobile**: phải sửa được chữ trong sớ trên điện thoại (form-driven theo 4 nhóm `liemluatsos`).
- **Bỏ**: license server/`vlslicense.dll`, embedded MongoDB, autoUpdater, ad slot, ES.
- **Chất lượng**: giữ đúng output render (golden), test tự động cho mọi luồng core, đo hiệu năng trước khi
  nói "nhanh hơn".

## 5. Core Feature Priority Matrix (theo giá trị/chi phí đã đo)

| Ưu tiên | Hạng mục | Trạng thái trong repo | Vì sao thứ tự này |
|---|---|---|---|
| **P0** | Engine render (server-side, không Electron) | ✅ 10 golden case, snapshot plain-data | không có nó thì mọi thứ khác vô nghĩa |
| **P1** | API + auth + multi-tenant + migrate dữ liệu cũ | ✅ 21 test | dữ liệu thật phải chuyển được trước khi thêm tính năng |
| **P2.0** | Engine tách khỏi Mongoose (snapshot) | ✅ 33 test | quyết định tính khả thi của "cloud-first + chạy nền" |
| **P2.1** | Template + bộ sớ + liêm luật qua API (metadata, không payload) | ⛔ chưa | đường dẫn bắt buộc để soạn/in |
| **P2.2** | PDF + **print agent** (printer.dll, job queue có persist) | ⛔ chưa | là "core" theo nghĩa nghiệp vụ: không in được thì không dùng được |
| **P2.3** | Sửa nội dung sớ (form-driven) + autosave | ⛔ chưa | thay editor jQuery không undo/save |
| **P3** | UI/UX redesign + mobile editing | ⛔ chưa | chỉ polish sau khi core chạy end-to-end |
| **P4** | Tìm kiếm FTS, thống kê, import CSV, backup | ⛔ chưa | mở rộng, không chặn core |

Bỏ ngay từ đầu (đã duyệt): license, Mongo nhúng, autoUpdater, ad slot, 2 chiều `bosos`,
`recentusages/checkrestores/duplicateds`.

## 6. Implementation Plan (còn lại)

| Phase | Nội dung | Cửa hoàn thành |
|---|---|---|
| P2.1 | API template/bộ sớ/liêm luật (metadata + payload streaming), test contract | test CRUD + phân quyền tenant + mở payload đúng |
| P2.2 | PDF render (Playwright) + print agent Windows (job queue persist, retry, trạng thái) | in thử 1 sớ ra PDF đúng mm; agent nhận job, báo trạng thái; test không cần máy in thật |
| P2.3 | Sửa chữ trong sớ: form theo placeholder + autosave + undo | sửa → render lại khớp; test round-trip |
| P3 | UI/UX + mobile | usability check + đo interaction latency |
| P4 | Mở rộng | theo yêu cầu mới |

Rủi ro đã biết, chưa giải: (1) IP template/từ điển/font thuộc vietlacso.com — chưa có câu trả lời từ bạn;
(2) `printer.dll` chỉ có binary, protocol phải dịch ngược bằng thực nghiệm; (3) PDF fidelity phụ thuộc font
+ Chromium version.

## 7. Interview record (đã hỏi, đã trả lời)

| Câu hỏi | Trả lời của bạn |
|---|---|
| Nền tảng đích | Web + Android/PWA, in qua print agent Windows |
| Máy in | Khổ lớn A3s/A2 cuộn, nối LAN với PC |
| Người dùng | Nhiều thầy độc lập, mỗi người 1 dữ liệu riêng |
| Offline | Online-first, cloud là chính |
| Template cũ | Có — đọc/ghi được định dạng cũ, import 1 lần rồi chuyển format mới |
| Sửa chữ trên mobile | Có |
| Duyệt kiến trúc | "Duyệt — làm P0 ngay" |
| Bản quyền nội dung | "Chưa rõ — cứ làm phần kỹ thuật trước" |
