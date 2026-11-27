# UNAPPROVED CHANGES — những gì Next đã tự đổi so với bản gốc

Chỉ liệt kê thay đổi **hành vi/UI** (không liệt kê thay đổi hạ tầng như Node/Fastify/Mongo, vốn là quyết định kiến trúc đã được anh duyệt ở `docs/ARCHITECTURE.md`).
Mỗi mục nêu: gốc làm gì → Next làm gì → hệ quả cho người dùng → bằng chứng.

---

## 1. Luồng nhập liệu bị đổi từ "lưới tự lưu" sang "form + nút Lưu"

- **Gốc**: mọi tab dữ liệu là lưới Handsontable/DevExtreme; sửa ô nào lưu ngay ô đó (`NewTabTinChu/index.js:87-101` gọi `saveTinChu` trong `componentWillReceiveProps`), không có nút Lưu, thêm dòng bằng menu chuột phải.
- **Next**: form modal + nút Lưu; 0 autosave trong toàn bộ web (`NEXT-UI-INVENTORY.md` §10).
- **Hệ quả**: một thao tác sửa ở gốc (click ô → gõ → blur) thành 3 bước (Sửa → gõ → Lưu); **mất Undo/Redo 10 bước** (`core/UndoRedo.js:12`) vì không còn phiên lưới; mất luôn "chèn dòng trên/dưới" (chỉ còn `+ Tín chủ`).
- **Bằng chứng Next**: `packages/web/js/views/households.js:390-460`; `packages/api/src/app.mjs` (không có endpoint autosave ô).

## 2. Luồng in bị đổi từ "chọn trên bảng → 1 màn in" sang "vào từng hộ → 1 mẫu → hàng đợi"

- **Gốc**: tick checkbox trên bảng hộ để đưa hộ vào danh sách in (`PrintDataManager.setListFamilyIdPrint`), mở 1 hộ thì danh sách in bị ghi đè còn 1 hộ, rồi màn `PrintPage` in **tích Descartes hộ × sớ**.
- **Next**: không có selection, không có danh sách in, không có màn `PrintPage`; mỗi hộ phải vào tab Bản sớ → Soạn sớ → chọn 1 mẫu → tab In → tạo lệnh in → sang `#/jobs`.
- **Hệ quả**: mất **in nhiều hộ/nhiều sớ** (C16) và **in danh sách** (C17/C18); số tương tác từ 3 lên ~8 cho một sớ.
- **Bằng chứng**: gốc `TableAllCustomer.js:56-62`, `ThongTinSo/index.js:102,127`, `PrintPage/index.js:130-168`; Next `editor.js:425-460`, `jobs.js`.

## 3. Điều hướng đổi nghĩa 4 tab

| Gốc | Next | Ghi chú |
|---|---|---|
| Danh sách | Hộ | tương đương |
| **In sớ** (màn in) | **Việc in** (hàng đợi job in) | khác bản chất, không phải nơi soạn/in |
| **Tài nguyên** (mẫu/bộ sớ/từ điển) | **Lòng sớ** (chỉ mẫu) | mất bộ sớ/từ điển ở tab này |
| Cài đặt | — | màn cài đặt biến mất |
| *(không có)* | Tài khoản | ADDED: đăng nhập, PWA, tenant |

Bằng chứng: gốc `VlsToolBar.js:179-203`; Next `packages/web/js/nav.js:52-53`, `main.js:18-31`.

## 4. Thao tác một bước ở gốc nay nhiều bước

| Việc | Gốc | Next |
|---|---|---|
| Sửa 1 ô dữ liệu | 1 (click ô, gõ, blur tự lưu) | 3 (Sửa → gõ → Lưu) |
| Sửa 1 chữ trên sớ | 1 (click ô trong preview, gõ) | 4+ (bấm ô → modal → sửa → Lưu) — `editor.js:279-330` |
| Đổi khổ giấy | 1 (select trong tab Cài đặt in) | 2 (vào tab In → chọn khổ) |
| Xem dữ liệu hộ khi đang soạn sớ | 0 (đã có tab Dữ liệu sửa được) | phải Thoát → vào Hộ → sửa (`editor.js:352-384` chỉ đọc) |
| In 1 sớ | 3 (tick hộ → tab In → In) | ~8 (Soạn sớ → chọn mẫu → tab Ô chữ → chọn tờ → bấm ô → Lưu → tab In → Tạo lệnh in → `#/jobs`) |

## 5. Chức năng gốc bị thay bằng "cách hiện đại hơn"

- Lưới dữ liệu (DevExtreme 5 cột + Handsontable 20 cột) → **card + list**; mất sort, mất chọn cột, mất resize cột, mất panel chi tiết dòng.
- Context menu chuột phải (17 item / 7 bảng) → **nút bấm rời**; gốc có "Chèn dòng trên", "Nhân bản dòng", "Xoá dòng" trong 1 menu.
- Toast + validate tại ô → **toast chung + focus**, thiếu thông báo theo field (`E8`).
- Search hộ: gốc dùng Elasticsearch (2 route), Next dùng query đơn giản trên Mongo.

## 6. Thành phần bị loại vì "mobile-first"

Context menu (E3), bàn phím trong lưới (E5), `<table>` (0 table trong Next), popover "In danh sách" (C18), toolbar con khi re-click tab (A3), zoom preview (C6), menu OS (A11/A12).
Đây là **đánh đổi có chủ ý** khi chọn PWA, nhưng chưa được duyệt như một cắt giảm — và trên desktop nó làm chậm thao tác.

## 7. Backend có nhưng giao diện chưa tích hợp

6 route: `GET /v1/templates/:id/rules` (`app.mjs:762`), `GET /v1/templates/:id/payload` (`:774`), `DELETE /v1/overrides/:templateId` (`:689`), `GET /v1/print/jobs/:id` (`:1049`), `POST /v1/print/agent/claim` (`:1058`), `POST /v1/print/jobs/:id/result` (`:1098`).
4 hàm client chết: `api.js:195` `dropOverride`, `:229` `rules`, `:230` `payload`, `:270` `print.job`.
Dữ liệu nhận nhưng không hiển thị: `phapDanh`, `ngachSoRieng` (B17), `astro` (D4), `ngachSoRieng` (C21).

## 8. Chức năng gốc bị xếp "ít quan trọng" rồi hoãn (có bằng chứng trong mã)

| Chức năng | Cách Next đã hoãn | Bằng chứng |
|---|---|---|
| Nhóm khách hàng | hard-code rỗng | `packages/api/src/app.mjs:151` `groupIds: []` |
| Sửa/tạo mẫu sớ | khoá ghi engine | `packages/engine/src/index.js` `allowTemplateWrite = false` |
| License / dùng thử / gia hạn | bỏ hẳn, không có route/không có UI | không có file `*license*` trong `packages/` |
| Màn Cài đặt 6 khối | bỏ hẳn | không có view settings; `main.js:18-31` không có route |
| Quản trị từ điển | bỏ hẳn; web khai 10/12 kind | `api.js` vs `app.mjs:636` |
| Tìm kiếm ES | bỏ, thay bằng query Mongo | `app.mjs` `GET /v1/households?q=` |
| In nhiều hộ | bỏ khỏi scope từ P3, ghi "backlog" | `docs/PHASE3.md` / báo cáo P3 |

> Những mục ở §8 **không phải bug** — chúng là quyết định cắt scope có thật trong mã, nhưng chưa từng được anh duyệt như một thay đổi hành vi người dùng.

---

## Những thay đổi đã được duyệt (để khỏi nhầm là "chưa duyệt")

Đăng nhập + tenant + PWA (D13–D15), job in + tải PDF (C20/C24), print agent (C25), engine khoá ghi template: đều nằm trong `docs/ARCHITECTURE.md`/các chỉ thị P2–P3 và đã được chấp thuận. Nêu ở đây để phân biệt rõ với danh sách trên.
