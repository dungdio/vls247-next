# G. IMPLEMENTATION-ROADMAP — thứ tự increment

> **SUPERSEDED — 2026-11-27.** Roadmap này đã bị thay bởi `H. DESIGN-REVIEW.md` §D (**Roadmap V2**). Giữ file để tra cứu lịch sử.
> Lý do thay: (1) workspace bị đặt ở increment cuối ⇒ lặp lại lỗi "làm nhiều màn rồi mới gộp"; nay khung W0 nằm ở I1. (2) Profile giấy chỉ xuất hiện sau in hàng loạt ⇒ không thể nghiệm thu luồng in vật lý; nay profile tối thiểu nằm **trong** I3. (3) Thiếu increment bằng chứng fidelity; nay có I0 (thang F1–F6). (4) `printBackground` bị coi là quyết định kỹ thuật; đo lại cho thấy cờ này vô hiệu.
> Đọc `H` §D để biết thứ tự hiện hành (I0 → I1 → I2 → I3 → …) và `H` §E cho các quyết định cần anh chốt.

> Trạng thái: ~~đề xuất để duyệt~~ (đã thay thế). Không bắt đầu cho tới khi anh duyệt Roadmap V2.
> Nguyên tắc: mỗi increment phải **ra một phần ứng dụng có UI kết nối thật, dùng được, kiểm thử được** — không làm backend trước rồi cuối dự án mới dựng UI.

## 0. Ràng buộc thứ tự (không thể đảo)

| Ràng buộc | Hệ quả |
|---|---|
| Chọn nhiều hộ là đầu vào của in hàng loạt | B2 trước B6 |
| Hàng đợi in cần job đã có snapshot freeze | giữ nguyên cơ chế hiện tại, không đổi khi làm B6 |
| Sửa chữ trên preview cần override theo ô đã có | B5 dùng lại API `overrides` sẵn có, không tạo mới |
| Profile giấy ảnh hưởng cả preview và in | B7 phải xong trước khi benchmark in thật |
| Undo/Redo chỉ an toàn khi autosave có trạng thái và `rev` | B3 gộp cả hai, không tách |
| Lịch sử in phân trang độc lập | gộp vào B6 (cùng bảng `printItems`) |

## 1. Thứ tự đề xuất

| # | Increment | Cần trước | Ước lượng | Ra được gì cho người dùng |
|---|---|---|---|---|
| **I1** | **B2 — Danh sách hộ: sort/lọc/chọn nhiều** | — | 1 tuần | Tìm khách nhanh, chọn nhiều hộ (nền của mọi việc hàng loạt) |
| **I2** | **B6 — In hàng loạt + tiến độ + lịch sử** | I1 | 3–4 tuần | In 50–300 lá một lần, thấy tiến độ, dừng/in lại phần thiếu |
| **I3** | **B7 — Cài đặt in + profile giấy** | I2 | 4–5 ngày | In đúng cho giấy trắng và giấy sớ in sẵn; chọn máy in/số bản |
| **I4** | **B3 — Lưới nhập tín chủ + autosave + Undo** | — (song song được với I2) | 2 tuần | Nhập 20 người nhanh gấp ~2,5 lần; không mất dữ liệu; lùi được |
| **I5** | **B5 — Soạn sớ + sửa chữ trên preview** | I4 (dùng chung workspace) | 2 tuần | Sửa 1 chữ: 6 bước → 2 bước |
| **I6** | **B4 — Nơi cúng / địa chỉ / ngạch sớ** | I5 | 1 tuần | Không in sớ thiếu địa chỉ; thấy trước khi in |
| **I7** | **B8 — Khách vãng lai** | I5 | 1 tuần | In cho khách lẻ không tạo rác dữ liệu |
| **I8** | **B1 — Workspace theo nhiệm vụ (hợp nhất)** | I2–I7 | 2–3 tuần | Một màn làm việc, giảm đổi màn; chỉ làm sau khi 3 nhiệm vụ chính đã rõ |

**Đường tới hạn**: I1 → I2 → I3. Nếu chỉ được làm 3 việc, làm đúng 3 việc này: chúng khôi phục năng lực nghiệp vụ mất mát lớn nhất (in hàng loạt) mà **không đụng** nội dung lòng sớ ⇒ rủi ro ritual fidelity = 0.

**Không làm B1 trước**: workspace tổng thể chỉ nên chốt sau khi 3 nhiệm vụ thật (nhập tín chủ / soạn sớ / in hàng loạt) đã có hình dạng. Làm sớm = thiết kế khung cho nhiệm vụ chưa tồn tại.

## 2. Nền tảng theo thứ tự ưu tiên

| Nền tảng | Khi nào | Ghi chú |
|---|---|---|
| **Windows desktop** | ngay từ I1 | Là môi trường thật: máy in, spooler, driver, file. Mọi số đo hiệu năng lấy ở đây |
| **Web (trình duyệt)** | sau I3 | Phạm vi đơn giản hơn: không in trực tiếp (dùng PDF/agent), không cần workspace dày |
| **macOS** | sau khi I3 ổn định | Mục tiêu cập nhật tiếp theo, không hy sinh trải nghiệm desktop Windows để đạt |
| **Android/PWA** | sau cùng, chỉ phần tra cứu + xem sớ | **Không** hứa in trên Android; in qua agent Windows |

Không đặt mục tiêu "mobile-first" cho công cụ nhập liệu hàng loạt — bàn phím + màn hình lớn là môi trường làm việc thật.

## 3. Tiêu chí nghiệm thu từng increment

Mỗi increment chỉ được coi là xong khi có **đủ 5 loại bằng chứng**:

1. **Chức năng**: kịch bản người dùng thật chạy được trên Windows, có ảnh/video + log.
2. **Không hồi quy**: `npm test` xanh; golden 10/10 (hoặc giải thích nếu đổi); e2e 13/13.
3. **Ritual fidelity**: ít nhất 1 sớ Phúc Thọ render trước/sau giống nhau **từng byte** khi không dùng tính năng mới (hash so sánh).
4. **Hiệu năng**: số đo trước/sau cho thao tác chính (mở danh sách 500 hộ, nhập 20 tín chủ, tạo đợt 100 lá) — không hứa, chỉ đo.
5. **Dữ liệu**: kiểm tra trên bản sao `vls2`, không đụng DB gốc; có script kiểm đếm trước/sau.

## 4. Đo lường (bắt buộc, để không tự lừa mình)

| Chỉ số | Cách đo | Ngưỡng đề xuất |
|---|---|---|
| Số tương tác / nhiệm vụ | đếm thủ công theo kịch bản, ghi vào `docs/product/measure/*.md` | giảm ≥ 50% so với Next hiện tại |
| Thời gian render PDF | `scripts/dev/measure-pdf.mjs` | không xấu hơn 650 ms/lá (warm) |
| Thông lượng in | `scripts/dev/measure-throughput.mjs` | ≥ 80 lá/phút render 1 worker (đã đo 82) |
| RAM khi tạo đợt 500 lá | đo trong lúc chạy | < 700 MB, không tăng tuyến tính theo số lá |
| Lỗi dữ liệu | script kiểm `rev`/`contentSha256`/orphan | 0 bản ghi mới sai |

Chưa benchmark thì **không** được ghi số cam kết vào tài liệu sản phẩm.

## 5. Rủi ro theo increment

| Increment | Rủi ro chính | Giảm thiểu |
|---|---|---|
| I1 | "chọn tất cả theo bộ lọc" in nhầm | hiện số lượng + xem danh sách trước khi tạo đợt |
| I2 | in trùng khi retry; Mongo 3.4 không transaction | `idempotencyKey`, `spooled-unknown`, không auto-retry |
| I3 | người dùng chọn sai profile giấy | preview khác biệt rõ + cảnh báo khi đợt > 20 lá |
| I4 | autosave + undo sinh lỗi dữ liệu | test 3 ca: mất mạng, 2 tab, undo sau khi job freeze |
| I5 | XSS qua iframe `allow-scripts` | chỉ render HTML server tự sinh, CSP, không nhận HTML ngoài |
| I6 | dữ liệu cũ có ngày/tháng không phải số (420/1132) | chuẩn hoá khi nhập + cảnh báo, không sửa DB gốc |
| I7 | dữ liệu vãng lai lẫn vào hộ thật | bảng riêng trong `printItems`, TTL 30 ngày |
| I8 | làm khung quá sớm | chỉ bắt đầu sau I2–I7 |

## 6. Điều kiện dừng (khi nào coi là "đủ tốt để dùng thật")

- I1 + I2 + I3 xong ⇒ **dùng được cho công việc in hàng loạt thật** (đây là mốc tối thiểu để thay app gốc trong công việc in).
- I4 + I5 xong ⇒ **dùng được cho soạn/sửa sớ hàng ngày**.
- I6 + I7 xong ⇒ **dùng được cho khách lẻ và hộ nhiều nơi cúng**.
- I8 xong ⇒ trải nghiệm hợp nhất, bỏ dần các route rời.

Không tuyên bố "thay thế app gốc" trước mốc I1–I3 + nghiệm thu ritual fidelity trên sớ thật.

## 7. Việc phải làm ngay sau khi anh duyệt

1. Chốt 6 câu ở `F. DECISION-MATRIX.md` §4 (đặc biệt `printBackground`).
2. Tạo `docs/product/measure/` + kịch bản đo I1 (đếm tương tác hiện tại trên bản sao).
3. I1: API sort/filter (đã có `q`, thêm `sort`, `phone`, `address`) + UI chọn nhiều + test e2e "chọn 50 hộ".
4. Không đụng `packages/engine/**` trong I1–I3 (bảo toàn ritual fidelity bằng cách không chạm).
