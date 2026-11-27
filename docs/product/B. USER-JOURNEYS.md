# B. USER-JOURNEYS — VLS247 Next

> Trạng thái: **đề xuất để duyệt**. Chưa sửa code/DB.
> Cột "Nguồn": `GỐC` = tình huống đã xác nhận từ nghiệp vụ/mã app gốc; `MỚI` = đề xuất chưa được anh kiểm chứng.
> Số thao tác hiện tại lấy từ `docs/forensics/UI-PARITY/NEXT-UI-INVENTORY.md` + đếm lại trong mã; số mục tiêu là **thiết kế cần đạt**, sẽ đo lại khi làm.

---

## 0. Bảng tổng hợp

| UC | Tình huống | Gốc | Next hiện tại | Mục tiêu Next (số thao tác) | Nguồn |
|---|---|---|---|---|---|
| UC1 | Khách quen, 1 sớ | 5–6 click, 2 màn | ~8 tương tác, 3 route | **≤4**, 1 ngữ cảnh | GỐC |
| UC2 | Khách vãng lai, in 1 sớ | *không có* (phải tạo hộ) | *không có* (phải tạo hộ) | **≤6**, không tạo hồ sơ | MỚI |
| UC3 | 1 hộ, 1 nhu cầu | 5–6 click | ~8 | ≤4 | GỐC |
| UC4 | 1 hộ, nhiều mẫu/nghi lễ | tick nhiều sớ → In ngay | tạo từng lệnh in | 3 thao tác cho N sớ | GỐC |
| UC5 | 1 hộ, nhiều nơi cúng | sửa "Tùy chỉnh cúng" từng lần | sửa tab Cúng (dùng chung) | 2 thao tác/nơi cúng | GỐC |
| UC6 | Kết hợp: nhiều nơi cúng × nhiều mẫu × nhiều nhóm tín chủ | làm thủ công từng lần | làm thủ công | 1 đợt in, cấu hình theo dòng | MỚI |
| UC7 | Nhiều hộ, cùng 1 việc | tick N hộ → In sớ | tạo N lệnh in | **3** thao tác cho N hộ | GỐC |
| UC8 | Nhiều hộ, nhiều việc riêng | tick từng nhóm, in từng lượt | tạo từng lệnh | 1 đợt, N dòng, 1 lần bấm in | MỚI |
| UC9 | Sửa gấp khi xem trước | sửa ô trên preview → lưu → in | rời preview về editor | **2** (sửa + in lại) | GỐC |
| UC10 | Gián đoạn (mất điện, kẹt giấy, job lỗi) | không có theo dõi | job kẹt `claimed` vĩnh viễn | 0 thao tác để phục hồi; 1 để in lại phần thiếu | MỚI |

Ghi chú quan trọng: **UC2 và UC6/UC8/UC10 chưa từng có trong app gốc**, nên không thể "khôi phục" — phải thiết kế mới và anh nghiệm thu.

---

## UC1 — Khách quen: tìm hộ, chọn nhu cầu, in nhanh

- **Mục tiêu**: in 1 lá sớ cho hộ đã có dữ liệu trong < 60 giây, không phải nhập lại gì.
- **Đầu vào**: tên hộ/chủ hộ/số điện thoại; nhu cầu (1 mẫu sớ hoặc 1 nhóm nghi lễ); khổ giấy đã lưu mặc định.
- **Bước thiết kế (mục tiêu 4)**:
  1. Ô tìm kiếm ở đầu màn hình → gõ tên (gõ tới đâu lọc tới đó).
  2. Chọn hộ trong danh sách (1 click) → panel bên phải hiện tóm tắt hộ + danh sách mẫu sớ hay dùng.
  3. Chọn mẫu sớ/nghi lễ (1 click, có thể chọn nhiều).
  4. Bấm **In** (1 click) → vào đợt in đã cấu hình sẵn khổ/máy in.
- **Đầu ra**: lệnh in hiện trong "Đợt in" với trạng thái; bản xem trước mở được ngay cạnh.
- **Điểm dễ sai**: chọn nhầm hộ cùng tên (cần hiện địa chỉ + số tín chủ + lần cúng gần nhất); mẫu sớ cùng tên khác ngôn ngữ (qn/nom/songngữ) — bắt buộc hiện nhãn ngôn ngữ.
- **Hiện trạng**: gốc = tick hộ trên bảng → nút "In sớ" trên toolbar → chọn lòng sớ → Xem trước → In ngay → xác nhận `[V]` (`PrintPage/index.js:130-168`). Next = mở hộ → tab Bản sớ → Soạn sớ → picker → editor → tab In → tạo lệnh in → `#/jobs` `[V]`.

## UC2 — Khách vãng lai: in một lần, không tạo hồ sơ (MỚI)

- **Mục tiêu**: phục vụ người đến in một lá rồi đi; **không** sinh bản ghi hộ rỗng, không bắt đặt tên hộ.
- **Đầu vào**: họ tên, năm sinh (tuổi âm), giới tính, xưng hô, địa chỉ, nơi cúng, ngày cúng, mẫu sớ.
- **Bước thiết kế (mục tiêu ≤6)**: bấm **In nhanh** → form 1 cột (các trường trên, chỉ họ tên + mẫu sớ là bắt buộc) → xem trước ngay bên cạnh → In.
- **Đầu ra**: đợt in có dòng "khách vãng lai" (lưu snapshot dữ liệu tại thời điểm in), **không** xuất hiện trong danh sách hộ.
- **Điểm dễ sai**: người dùng muốn lưu lại sau đó → phải có nút "Lưu thành hộ" (1 click) ngay trên dòng đợt in; ngược lại dữ liệu khách vãng lai bị bỏ, in lại lần sau phải nhập lại.
- **Vì sao cần**: gốc bắt tạo hộ trước khi in `[V]` (`ThongTinSo/index.js:97-111` tạo bản ghi ngay khi mở "hộ mới") ⇒ hộ rỗng tồn tại vĩnh viễn trong DB (đo được: 19.963/21.160 người mồ côi, nhiều hộ rỗng `[V]`). Đây là lỗi dữ liệu cần tránh, không phải mô hình để sao chép.

## UC3 — Một hộ, một nhu cầu (luồng đơn giản nhất phải thật nhanh)

- **Mục tiêu**: không bị ép qua các bước dành cho trường hợp phức tạp (đợt in, nhiều mẫu, nhiều nơi cúng).
- **Bước (mục tiêu ≤4)**: tìm hộ → chọn mẫu → In → (tuỳ chọn) Xem trước.
- **Điểm dễ sai**: nếu tách "cấu hình đợt in" thành bước bắt buộc thì UC3 bị chậm; cấu hình phải có mặc định theo hộ/lần dùng trước và sửa được tại chỗ.
- **Nguyên tắc**: mọi trường không bắt buộc phải **ẩn sau "Tuỳ chọn"**, không đẩy lên luồng chính.

## UC4 — Một hộ, nhiều nhu cầu (nhiều mẫu/nghi lễ)

- **Mục tiêu**: in N mẫu cho cùng 1 hộ, không tạo N lệnh in rời.
- **Bước (mục tiêu 3)**: chọn hộ → tick N mẫu (giữ được thứ tự kéo–thả) → In.
- **Đầu ra**: 1 đợt gồm N dòng; trạng thái từng dòng; sửa 1 dòng không đổi các dòng khác.
- **Điểm dễ sai**: mẫu cùng tên khác ngôn ngữ; mẫu thuộc bộ sớ khác (Bộ Sớ Tết) dễ bị chọn nhầm — cần nhóm theo bộ sớ, không chỉ danh sách phẳng.

## UC5 — Một hộ, nhiều địa điểm cúng

- **Mục tiêu**: cùng dữ liệu hộ, in cho nhiều đền/chùa/địa chỉ khác nhau mà không sửa dữ liệu gốc.
- **Bước (mục tiêu 2/nơi cúng)**: mở đợt in → thêm dòng "nơi cúng" (chọn từ sổ địa chỉ đã lưu hoặc nhập mới) → In.
- **Điều bắt buộc**: địa chỉ/nơi cúng dùng cho lần in là **override của đợt**, không ghi vào hộ.
- **Hiện trạng**: gốc có "Tùy chỉnh cúng" cho từng lần in, bị disable khi đang xem trước `[V]` (`PrintPage/index.js:255`); Next lưu địa chỉ ở tab Địa chỉ của hộ (dùng chung) `[V]` ⇒ chưa có override theo lần in.

## UC6 — Nhu cầu kết hợp (MỚI)

- **Ví dụ thật**: một hộ cúng ở 2 nơi; nơi A cần 3 mẫu cho 4 tín chủ; nơi B cần 1 mẫu cho 2 tín chủ; mỗi nơi 2 bản.
- **Mục tiêu**: một đợt in chứa các dòng khác nhau về (nơi cúng × mẫu × nhóm tín chủ × số bản), không tạo tích Descartes mù.
- **Bước**: chọn hộ → "Thêm dòng" (mặc định copy dòng trước) → sửa nơi cúng/mẫu/nhóm tín chủ/số bản → In.
- **Điểm dễ sai**: nếu mô hình đợt in yêu cầu chọn "tất cả mẫu cho tất cả nơi cúng", sẽ in thừa (đúng lỗi cần tránh: gốc in `families × longSoIds` `[V]`, không có ngoại lệ).

## UC7 — Nhiều hộ, cùng một công việc

- **Mục tiêu**: 100 hộ cùng 1 mẫu, 3 thao tác, không lặp cấu hình.
- **Bước (mục tiêu 3)**: ở danh sách hộ tick nhiều hộ (hoặc "chọn tất cả kết quả lọc") → chọn mẫu ở thanh hành động → In.
- **Đầu ra**: 1 đợt trăm dòng; tiến độ tổng + theo dòng; huỷ được cả đợt.
- **Hiện trạng**: gốc **đã có** đúng mô hình này (tick trên bảng tự đẩy danh sách in `[V]` — `TableAllCustomer.js:56-62`), Next **mất** (chỉ tạo lệnh in từng hộ).

## UC8 — Nhiều hộ, nhiều việc riêng (MỚI)

- **Mục tiêu**: gom nhiều yêu cầu khác nhau thành một lượt in, kiểm tra một lần, in một lần.
- **Bước**: chọn nhiều hộ → "Thêm vào đợt" → trong đợt, mỗi hộ một dòng, sửa mẫu/nơi cúng/số bản cho từng dòng → In.
- **Điểm dễ sai**: trộn nhầm hộ; cần cột "hộ + tín chủ + mẫu + nơi cúng + số bản + trạng thái" và lọc theo trạng thái.

## UC9 — Sửa gấp khi xem trước

- **Mục tiêu**: thấy sai một chữ Hán–Nôm hoặc sai tên → sửa ngay trên tờ sớ → in lại, không rời ngữ cảnh.
- **Bước (mục tiêu 2)**: bấm đúp vào chữ trên preview → sửa trong ô tại chỗ → "In lại".
- **Bắt buộc**: hiển thị rõ override đó thuộc **lần in này** hay **mẫu dùng chung**; mặc định là lần in này (an toàn), đổi sang mẫu phải là hành động có xác nhận.
- **Hiện trạng**: gốc sửa ô trên preview bằng `editor.min.js` (contenteditable? — không: engine sinh từng ô, editor gán sự kiện) rồi `forceSave()` `[V]`; Next phải chuyển sang editor riêng, preview chỉ đọc `[V]` (`editor.js:352-384`).

## UC10 — Công việc bị gián đoạn (MỚI)

- **Mục tiêu**: đóng app/mất điện/kẹt giấy/job lỗi → mở lại biết chính xác cái gì đã in, cái gì chưa, in lại phần thiếu mà không in trùng.
- **Bước (mục tiêu 0–1)**: mở app → đợt in trước hiện trạng thái từng dòng → bấm "Tiếp tục".
- **Bắt buộc**:
  - Phân biệt 4 trạng thái: **đã render PDF**, **đã gửi spooler**, **spooler đã nhận**, **đã in xong**.
  - Dòng ở trạng thái "đã gửi nhưng chưa xác nhận" **không tự in lại**; phải hỏi người dùng ("đã ra giấy chưa?") và ghi lựa chọn.
  - Job kẹt `claimed` quá N phút phải được thu hồi (hiện Next: không có sweeper `[V]`).
- **Điểm dễ sai**: in lại gây trùng bản; huỷ giữa lúc spooler đang in.

---

## Tổ hợp phát sinh (đề xuất bổ sung, chưa có trong gốc)

| ID | Tổ hợp | Vì sao đáng thiết kế |
|---|---|---|
| UC11 | Khách vãng lai → lưu thành hộ → lần sau in tiếp (UC2 → UC1) | Chuyển đổi tự nhiên; nếu không có, khách vãng lai luôn phải nhập lại |
| UC12 | Một hộ, nhiều nơi cúng, **một số nơi cần danh sách tín chủ khác nhau** (UC5 × UC6) | Cùng hộ nhưng nhóm người cúng khác nhau theo nơi |
| UC13 | In hàng loạt theo **lô nhỏ trong ngày** (UC7 × UC10) | Thầy in 200 lá buổi sáng, 300 buổi chiều; cần tạm dừng/tiếp tục theo lô |
| UC14 | Cùng một hộ in **hai ngôn ngữ** (qn và nom) để đối chiếu | Người mới cần bản quốc ngữ đọc, bản Nôm để cúng |
| UC15 | Sửa dữ liệu hộ **sau khi** đã tạo đợt in (UC9 × UC7) | Phải quyết định: đợt in đã freeze snapshot hay cập nhật theo dữ liệu mới (đề xuất: freeze, có nút "cập nhật lại") |

---

## Điểm chưa xác minh (không được coi là đã hiểu)

- `[?]` Người dùng thật có cần "đợt in" như một thực thể lưu lại (nhiều ngày) hay chỉ cần "chọn nhiều rồi in"? → cần anh trả lời hoặc khảo sát 3–5 thầy.
- `[?]` Tần suất khách vãng lai so với khách quen (quyết định UC2 có phải luồng chính).
- `[?]` Có ai in > 1.000 bản/ngày thường xuyên không, hay chỉ mùa cao điểm.
- `[?]` Có cần in trên nhiều máy in cùng lúc (1 máy A3s + 1 máy A4) trong cùng đợt không.
- `[?]` Quy trình đóng dấu triện tay diễn ra trước hay sau khi in (ảnh hưởng cách xếp bản in).

Mỗi mục trên phải được trả lời trước khi chốt thiết kế chi tiết của UC2/UC6/UC8/UC10.
