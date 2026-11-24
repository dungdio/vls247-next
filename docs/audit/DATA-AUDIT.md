# Kiểm toán dữ liệu lõi sớ (read-only) — 763 ZIP ↔ 744 bản ghi DB

Charter: m04672. Phạm vi: chỉ đọc. Không sửa code ứng dụng, không sửa DB, không migration, không UI, không thêm feature, không sub-agent.
Script sinh ra dữ liệu này nằm trong `scripts/audit/`; artifact nằm trong `docs/audit/`.

## 1. Nguồn

| Nguồn | Đường dẫn | Ghi chú |
|---|---|---|
| ZIP gốc | `C:\Users\THHTP\Downloads\vlso247\x\VLSo247\longsogoc` | 764 entry: 763 `.zip` (id 1..763) + `743.json` |
| DB | `mongodb://127.0.0.1:7102` → `vls.longsos` | 744 document |
| Nguồn gốc dữ liệu | session `session-f6c1b03a-cefb-460f-82d3-a1b4ec6a3fd4` seq 680/887 + `vls247\logs\db.log` | đã chấp nhận có điều kiện ở m04672 |

`743.json` (rời) **byte-identical** với payload trong `743.zip` (42 271 B, so sánh chuỗi và JSON đều bằng nhau) — kiểm bằng `scripts/audit/check-samples.mjs`.

## 2. Coverage

| Chỉ số | Giá trị |
|---|---|
| File trong thư mục | 764 (763 zip + 1 json rời) |
| Bản ghi DB | 744 |
| ID DB không có ZIP | **0** |
| ZIP không có bản ghi DB | **19** (id 9, 82–99) |
| exact | **726** |
| mismatch | **18** |
| orphan-zip (kiểm riêng) | **19** |
| equivalent-by-verified-transformation (nhóm zip↔DB) | 0 |
| R3 (ObjectID ↔ hex string) chấp nhận | 10 cặp, đều nằm trong doc còn sai khác khác |
| R2 (Date ↔ ISO string) chấp nhận | 0 |

Mọi cặp khớp đã so **toàn bộ field** của document (trừ `_id`), và **cả 5 khổ giấy** riêng biệt.

## 3. Chứng minh mapping `n.zip ↔ _id = n`

Không dựa vào tên file. `scripts/audit/mapping-check.mjs` đối chiếu 744 cặp:

| Field | Khớp |
|---|---|
| `name` | 744/744 |
| `shortUID` | 744/744 |
| `kind` | 744/744 |
| `lang` | 744/744 |
| `createdAt` | 744/744 |

19 ZIP còn lại không có bản ghi `_id` tương ứng (xem §6).

## 4. Quy tắc so sánh (không chuẩn hoá nội dung)

1. Không trim, không NFC/NFD, không gộp khoảng trắng; so từng code unit UTF-8.
2. Thứ tự key của object không tính; **thứ tự array có tính**.
3. **R1**: ZIP không có `_id` → loại `_id` khỏi phép so (mapping chứng minh ở §3).
4. **R2**: `Date` (DB) ↔ chuỗi ISO (ZIP) chỉ được coi là bằng khi **cùng mili-giây**.
5. **R3**: `ObjectID` (DB) ↔ chuỗi hex 24 ký tự (ZIP) chỉ bằng khi hex trùng khít.
6. Mọi khác biệt khác là mismatch, ghi path + kind; với text ghi **offset ký tự đầu tiên khác** + ngữ cảnh hai bên.

Kết quả kiểm ký tự trên 744 doc (ZIP và DB): `notNFC = 0`, `hasCR = 0`, `hasTab = 0`, `hasControl = 0`.
→ Dữ liệu sạch; việc "không chuẩn hoá" không che giấu khác biệt nào.

## 5. 18 mismatch — tất cả theo hướng DB mới hơn ZIP

ZIP là bản export ngày 2026-07-20; DB đã được sửa tới 2026-08-21…2026-11-13. Không có trường hợp ZIP mới hơn DB.

| Nhóm | ID | Khác biệt cụ thể |
|---|---|---|
| A. Đổi tên placeholder | 23, 271, 513 (Tất Niên) | `placeholders[4]` `<can năm trước>` → `<can năm cúng>`; `placeholders[6]` `<chi năm trước>` → `<chi năm cúng>`; cùng đổi ở `cells[437].cellType`, `cells[439].cellType` trên **cả 5 khổ**; `latestModified` DB mới hơn |
| B. DB có `latestSelected`, ZIP không có | 504, 602, 725, 601, 603, 604, 605, 606 | `latestSelected` missing-in-zip; `latestModified` DB mới hơn |
| C. `cacBoSo` DB thêm 1 bộ | 601, 603, 604, 605, 606, 607, 683, 684, 685, 686 | `cacBoSo.length` 1 → 2 (bộ thứ hai được gán sau export) |
| D. Metadata mới hơn (kiểu string) | 497, 743 | `latestModified` 2026-07-20 → 2026-08-21; `latestSelected` missing-in-zip |

Chỉ **một** doc có thay đổi layout thật: **#743 Vu Lan 2**

| Path | ZIP | DB |
|---|---|---|
| `template.<5 khổ>.cells` (HTML blob) | `margin-top:50px` | `margin-top:80px` — ký tự khác đầu tiên @3545/7664 |
| `template.{A3s,A2,A3,long}.paddingBottom/.paddingLeft` | `7.559055110399999` | `7.5590551104` |
| `template.super_long.paddingTop` | `17.638265611349638` | `17.6382656113496` |
| `template.super_long.paddingBottom/.paddingRight` | `7.055306244539855` | `7.05530624453985` |

Đây là **mismatch thật** (sửa tay + lệch số thực ~1e-13), không phải lỗi làm tròn khi đọc.

### Kiểu dữ liệu lưu trữ bị lệch (dữ kiện schema, không phải chuẩn hoá)

| Field | Kiểu gặp trong DB |
|---|---|
| `createdAt` | `string` (ISO) — 744/744 |
| `latestModified` | `Date` ở phần lớn doc, `string` ở một số (vd #497, #743) |
| `latestSelected` | `Date`, `string`, hoặc không có |
| `cacBoSo[]` | `ObjectID` ở một số doc (#601, #603–#606, #683–#686), `string` ở số khác (#23, #271, #497, #743) |

→ Nếu migrate, phải chuẩn hoá **có chủ đích** hai field này; hiện tại chênh kiểu là thật.

## 6. 19 ZIP không có bản ghi DB (kiểm riêng, không kết luận vô dụng)

Cả 19 đều `lang = songngu`, `kind = tradition`, `active = true`, đủ 5 khổ, đang là **bản song ngữ**. Tên của chúng tồn tại trong DB **hai lần**: một doc `nom` và một doc `qn`.

| ZIP | Tên | Cặp DB (nom / qn) | Kết luận |
|---|---|---|---|
| 9 | Gia Tiên | 256 / 498 | qn face lệch (18 ô, 4 cellType; qn doc 440 ô vs 439) |
| 82 | Khai Phương | 331 / 573 | **khớp tuyệt đối** |
| 83 | Phá Ngục | 332 / 574 | qn lệch 3 ô (vd ô 164: `TỰU` vs rỗng) |
| 84 | Quan Xá | 333 / 575 | **khớp tuyệt đối** |
| 85 | Thỉnh Xá | 334 / 576 | **khớp tuyệt đối** |
| 86 | Tiểu Xá Thư | 335 / 577 | **khớp tuyệt đối** |
| 87 | Trạng Tam Phủ | 336 / 578 | **khớp tuyệt đối** |
| 88 | Điệp Tam Thế | 337 / 579 | **khớp tuyệt đối** |
| 89 | Bán Khoán | 338 / 580 | qn lệch nặng (345 ô; qn doc 658 vs 659; dời −1 còn 98) |
| 90 | Bản Khoán | 339 / 581 | qn lệch nặng (293 ô; dời −1 còn 94) |
| 91 | Chuộc Khoán | 340 / 582 | qn lệch 35 ô (4 cellType) |
| 92 | Khoán Nhà Trần | 341 / 583 | qn lệch 22 ô (qn doc 603 vs 602) |
| 93 | An Tâm Tượng | 342 / 584 | **khớp tuyệt đối** |
| 94 | Cáo Trấn Trạch | 343 / 585 | **khớp tuyệt đối** |
| 95 | Cất Nóc | 344 / 586 | **khớp tuyệt đối** |
| 96 | Gia Tiên Nhập Trạch | 345 / 587 | **khớp tuyệt đối** |
| 97 | Khởi Công Động Thổ | 346 / 588 | **khớp tuyệt đối** |
| 98 | Mua Đất Âm | 347 / 589 | **khớp tuyệt đối** |
| 99 | Phần Sài Trấn Trạch | 348 / 590 | **khớp tuyệt đối** |

Kiểm trên cả 5 khổ, so từng ô: `nom` face của ZIP == doc `nom`, `qn` face == doc `qn`, `cellType` bằng nhau.

Kết luận: **13/19 chứng minh được** phép biến đổi "một template song ngữ bị tách thành hai bản ghi đơn ngữ"; **6/19** (9, 83, 89, 90, 91, 92) khác ở face quốc ngữ — khác biệt nội dung thật, không suy ra được nguyên nhân từ dữ liệu, phải coi là **unverified**.
Giá trị của nhóm này: chúng là **nguồn song ngữ duy nhất** của 19 sớ mà DB chỉ còn bản tách rời.

## 7. Hình dạng dữ liệu template (đo trên 744 doc)

| Thuộc tính | Giá trị |
|---|---|
| Số khổ giấy mỗi doc | 5 (`A3s`, `A2`, `A3`, `long`, `super_long`) |
| `cells` giống nhau ở 4 khổ A3s/A2/A3/long | **744/744** |
| `cells` của `super_long` khác | 712 doc (32 doc modern dùng HTML blob nên giống hệt cả 5) |
| Padding của 4 khổ chuẩn | giống hệt nhau 744/744; `paddingTop = 0`, còn lại `7.559055110399999` |
| Padding `super_long` | `17.638265611349638 / 7.055306244539855 / 0 / 7.055306244539855` (trên/dưới/trái/phải) — 742 doc; 2 doc dùng biến thể đã làm tròn |
| Cỡ chữ `super_long` | là **dữ liệu lưu sẵn**, không tính ra: 18→13 (434 doc), 10.78→10 (170), 44→35 (53), **26.95→30.8 (35, phóng to)**, 25.025→28.8 (10), 21.56→24.8 (2), 25.795→29.6 (1), 10.78→12.4 (1), 23.1→26.4 (1) |
| `cellsPerColumn` | 30 ở 744/744 |
| `seal` | 712 doc: 6 trường; 32 doc modern: 5 trường |
| Font dùng trong cell | chỉ 4 tên: `UVN Bo Quen`, `Han-Nom Kai`, `Chu Nom Khai`, `Arial` (712 doc); 32 doc modern không đặt `fontName` trong cell |
| `lang` | `qn` 281, `nom` 242, `songngu` 221 |
| `kind` | `tradition` 712, `modern` 32 |
| Số cell/khổ | 100–299: 5 doc; 300–499: 291; 500–699: 356; 700+: 60; HTML blob: 32; **max 943** (#22/#270/#512 Trừ Tịch, #150/#399 Sám Hối Khất Đồng) |
| Placeholder | 0–5: 20 doc; 6–10: 60; 11–15: 533; 16–20: 39; 21+: 92; **max 24** (#119/#368/#610 Tấu Âm Độ Âm 6) |
| `fontSize = null` (auto-fit) | 221 doc, tối đa 4 ô/doc |
| `hAlign/vAlign = auto` | 702 doc, cao nhất 360 ô/doc (#8, #119, #173, #205, #232) |
| Số loại `cellType` khác nhau | 12 ở 687 doc; 0 ở 32 doc HTML blob |
| Bộ sớ (`cacBoSo`) | 1 bộ: 734 doc; 2 bộ: 10 doc (#601, #603–#607, #683–#686) |
| Field lạ ngoài `cells/padding*/cellsPerColumn/seal` | không có |

## 8. Đã xác minh / chưa xác minh

**Đã xác minh (bằng máy, có artifact):**
- Mapping `n.zip ↔ _id n` bằng 5 field độc lập, 744/744.
- So từng field + từng khổ cho 763 ZIP; 726 khớp tuyệt đối, 18 khác biệt cụ thể tới offset ký tự.
- Không có bất thường Unicode/CR/tab/control trong 744 doc.
- 19 ZIP mồ côi là bản song ngữ; 13 khớp tuyệt đối với cặp `nom`/`qn`, 6 khác face quốc ngữ.
- Hình dạng 5 khổ: 4 khổ chung layout, `super_long` có padding và cỡ chữ riêng (kể cả nhánh phóng to).
- `743.json` rời trùng khít payload `743.zip`.

**Chưa xác minh (không claim):**
- Việc DB sửa đổi so với ZIP có **đúng ý người dùng** hay không (chỉ biết DB mới hơn).
- 6/19 ZIP mồ côi: vì sao face quốc ngữ lệch (chưa có nguồn thứ ba).
- Parity hiển thị/in (L3/L4) — chưa làm, và **sẽ không làm** cho tới khi được duyệt danh sách mẫu ở `docs/audit/SAMPLES.md`.
- 32 template `modern` dạng HTML blob có render được bằng engine đã port hay không (đây là kiểm code, không phải kiểm dữ liệu).
- Font thực tế trên đĩa: mới so **tên font** trong dữ liệu, chưa kiểm file font tồn tại và đúng phiên bản.

## 9. Nguồn tham chiếu độc lập: bằng chứng lịch sử & giới hạn còn lại

**Đã có bằng chứng (được chấp nhận có điều kiện ở m04672):**
- 17/11/2026, session `session-f6c1b03a-cefb-460f-82d3-a1b4ec6a3fd4`: seq 680 `tar -xf VLSO247.rar` → `Downloads\vlso247\x\VLSo247` (65 file, 139 291 036 B, seq 887); seq 917 khôi phục `vlsdb.gz` (mongodump `--gzip` archive) vào MongoDB 7102; `vls247\logs\db.log` 20:11 ghi phiên `insert` vào `vls.longsos`.
- 24/11/2026 11:58 người dùng giải nén lại thành `Downloads\vlso247\VLSO247\` và `Downloads\vlso247\vlsdb\` (bản thứ hai, không dùng trong audit này).

**Giới hạn còn lại:**
- Chưa có **output của ứng dụng gốc** (ảnh chụp, PDF, hay bản in) cho bất kỳ mẫu nào → L3/L4 không thể PASS, chỉ có thể ghi UNVERIFIED.
- Chưa xác minh bộ font dùng khi app gốc render (`Han-Nom Kai`, `Chu Nom Khai`, …) trùng phiên bản với font trong repo/tài liệu — parity L3 phụ thuộc trực tiếp vào điều này.
- Chưa có nguồn thứ ba cho 6 ZIP mồ côi bị lệch face quốc ngữ.
- Toàn bộ kiểm toán này chứng minh **dữ liệu**, không chứng minh **hình thức tờ sớ** hay **độ đầy đủ workflow** của ứng dụng.

## 10. Artifact & cách chạy lại

| File | Nội dung |
|---|---|
| `docs/audit/data-audit.json` | Toàn bộ kết quả: perId, mismatches (kèm offset), orphans, sampleStats |
| `docs/audit/mapping-check.json` | Chứng minh mapping |
| `docs/audit/orphan-pairs.json` | So 19 ZIP mồ côi với cặp `nom`/`qn` |
| `docs/audit/paper-shape.json` | Thống kê 5 khổ, padding, cỡ chữ, seal |
| `docs/audit/audit-run.log` | Log lần chạy cuối |

```powershell
node scripts/audit/data-audit.mjs       # so 763 ZIP vs DB → data-audit.json
node scripts/audit/mapping-check.mjs    # chứng minh mapping
node scripts/audit/orphan-pairs.mjs     # 19 ZIP mồ côi
node scripts/audit/paper-shape.mjs      # hình dạng 5 khổ
node scripts/audit/summarize.mjs        # in tóm tắt ra console
```
