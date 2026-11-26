# VLS247 — FEATURE INVENTORY (bản gốc)

> Read-only. Bổ trợ `DATA-MODEL.md`. Mọi mục ghi file:line; nhãn VERIFIED / INFERRED.
> Phạm vi: `C:\Users\THHTP\vls247\src` (Electron + Express server), bundle `analysis\main.prod.js` chưa dùng cho file này.

## 0. Số liệu

- **60 route HTTP** trong `src/server/router/router.js:36-141` (đếm `app.*`).
- **~60 model Mongoose** trong `src/server/models/` (xem danh sách bên dưới).
- **1 Socket.IO channel** (`src/server/socket-io/index.js`, 6KB).
- **Engine render sớ** `src/server/vlstpl_engine/` (~200KB: `engine.js`, `template.js`, `cell.js`, `style.js`, `constant.js`, `exceptions.js`).
- **Engine render HTML sớ** `src/server/utils/renderls.js` (146KB — file lớn nhất backend).
- **Translator QN↔Nôm** `src/server/translator/` (~100KB, 11 file).

## 1. Nhóm model (60 file)

| Nhóm | Model | Ghi chú |
|---|---|---|
| Nghiệp vụ lõi | `KhachHang, TinChu, ChinhTien, GiaTien, ThongTinCung, DiaChiCung, NhomKhachHang, LongSo, BoSo, LiemLuatSo, SettingsSo, DiaChi` | xem DATA-MODEL.md |
| Từ điển (BaseDict discriminator) | `NomDict, GioiTinh, XungHo, TenMa, TenKinh, NgachSo, NoiCung, TuanCung, DonViMa, DonViHanhChinh, DiaDiem, PhapDanhThayCung, NguoiDungCung, YNghe, HoTen, CungMenh, Sao, Han` | 1 collection `BaseDict`, `__t` phân biệt |
| Thần linh / sao hạn (mỗi thực thể 1 model!) | `BacDau, HanhBinh, HanhKhien, KimDongNgocNu, KinhTriTung, NamTao, NamThuongThanh, NuThienTao, PhatTru, SuGiaCongTao, TaoPhanQuan, TaoQuan* (14 file), TienMa, TenRieng, BoKinh` | `TaoQuanBanMenh, TaoQuanChau, ...` mỗi vị 1 schema riêng |
| Tiện ích | `Date, DCItem, BaseVlsDictionary, TienMa` | sub-document |

> **Điểm đáng chú ý**: 60 model nhưng chỉ **~18 collection**; phần lớn là discriminator của `BaseDict`. `TaoQuan*` (14 model) là các vị thần trong sớ — mỗi vị có field riêng, không gộp.

## 2. Luồng render sớ (quan trọng nhất)

```
POST /render-template (router.js:121)
  → controllers/swagger/RenderTemplate.renderTemplate
  → services/swagger/RenderTemplateService
  → utils/renderls.js renderLongso(longSoId, familyId, ...)
      loadConfigDefault()            // settingssos + cauHinhIn
      fetchCacDiaChiCung / ThongtinCung / ChinhTien / GiaTien / TinChu   // populate từ hộ
      buildDiaChi / buildDanhSachTinChu / buildDanhSachChinhTien / ...   // shape theo liemluatsos.config
      vlstpl_engine/template.js     // template JSON (LongSo.template) → cell/word/style
      → HTML (utils/html2pdf.js để xuất PDF)
```
**VERIFIED** theo tên hàm export trong `utils/renderls.js` + `vlstpl_engine/*`; thứ tự gọi là **INFERRED** (chưa đọc thân `renderLongso`).

- `LiemLuatSo.config` điều khiển **in/không in** từng mục (Lòng sớ / Địa chỉ / Tín chủ ...) — chính là "layout rules" của render.
- `settingssos.cauHinhIn` điều khiển khổ giấy, lề, số cột, DPI.
- Preview: `POST /render-preview-mau-so`; đo: `POST /measure-template-num`.

## 3. Luồng in

`POST /print-cac-long-so` → `utils/printing.js:printWorshipPaper` → `utils/printer.js` (25KB, giao tiếp máy in Windows/online) → socket.io báo `printing-status`.
- `getOnlinePrinters/availablePrinters/isPrinterRealyOnline` — phát hiện máy in online.
- `printDanhSachCungLeDauNam`, `printDanhSachDangSaoGiaiHan` — in hàng loạt cho 2 nghi lễ.

## 4. Nghi lễ đặc biệt

| Nghi lễ | Sinh dữ liệu | Render | In |
|---|---|---|---|
| Cúng lễ đầu năm | `utils/GenCungLeDauNam.js:genCungLeDauNam(families)` | `POST /render-cung-le-dau-nam` | `POST /print-cung-le-dau-nam` |
| Dâng sao giải hạn | `utils/GenDangSaoGiaiHan.js:genDangSaoGiaiHan(families)` | `POST /render-dang-sao-giai-han` | `POST /print-dang-sao-giai-han` |

Danh sách hộ đầu vào là **mảng familyId**; `settingssos` giữ bộ `_id` sớ mặc định cho từng nghi lễ.

## 5. Import dữ liệu cũ

`utils/import_old_versions.js:importData(filepath, progress)`:
- Đọc Excel (`loadSheet`, `export2Json`), map sheet → `prepareTinChu / prepareDiaChiCung / prepareThongtinCung / prepareChinhTien / prepareGiaTien`, `storeCustomer`, `store2Mongodb`, `updateNoicungDict`.
- Có `errorsTrack` + `progress` callback → UI hiển thị tiến trình.
- **VERIFIED** tên hàm; format cột Excel **UNVERIFIED**.

## 6. Search / index

- `plugins/es/vlses.js` (Mongoose plugin `es_indexed`, `es_type`, `es_value`) — đánh index tự động khi save (khai báo rải rác trên schema: `properName`, `anTangText`, `cellphone`, `address`, `notes`, `ngayDangKiCung`, ...).
- `es/services.js`: `searchDocument`, `searchCustomers`, `deleteDocument`, `deleteIndex`, `deleteIndexes`.
- `es/indexing.js` (12KB) — reindex toàn bộ.
- `POST /search`, `POST /search-customers`.
- Fallback khi ES down: **UNVERIFIED**.

## 7. Từ điển & dữ liệu mồi

`utils/vlsresources.js` (38KB) — seed/CRUD cho từ điển: `addNewDicEntry`, `addNewNgachso`, `addNewNoicung`, `addNewDvhc`, `dataSuggestionTypes`, `dataSuggestion(...dicTypes)`, `loadDicByPage`, `countDic`, ...
- Đây là nguồn autocomplete của `GET /suggestion-data` + `GET /suggestion-data-type`.
- Dữ liệu mồi (seal) có `origin: 'seal'`, xóa hàng loạt bằng `removeAllBuiltin()` (xem `models/GioiTinh.js:103-105`).

## 8. License / bản quyền

`src/license/index.js` (10.4KB), `config.js`, `constant.js` — kiểm tra bản quyền máy/khách hàng. **Chưa đọc** → INFERRED: chặn chạy nếu sai license. Next **không port** module này (không thấy trong `packages/`).

## 9. Tính năng gốc KHÔNG có trong Next (tóm tắt, chi tiết DATA-MODEL.md §5.3)

1. Search/ES + autocomplete/suggestion.
2. Nhóm khách hàng (2 chiều) + 6 route.
3. Settings (45 cờ in) + danh sách sao + máy in.
4. Cúng lễ đầu năm / dâng sao giải hạn (render + in hàng loạt).
5. Ghi template / bộ sớ / liêm luật sớ (Next chỉ đọc; thay bằng override).
6. Import Excel phiên bản cũ + backup/restore.
7. Socket.IO realtime (Next dùng polling print jobs).
8. License.
9. `measure-template-num` (đo số ô để phân trang in).
10. Dịch địa chỉ QN→Nôm qua endpoint (`/preprocess-address`) và gợi ý địa chỉ.

## 10. UNVERIFIED

- Thứ tự/chi tiết pipeline `renderLongso` (146KB) — mới đọc danh sách hàm.
- `vlstpl_engine/template.js` (116KB) — cú pháp template, placeholder nào bắt buộc.
- `printer.js` — giao thức máy in (Windows spooler? online service?).
- `license/index.js` — cơ chế khóa.
- `es/indexing.js` — chiến lược reindex.
