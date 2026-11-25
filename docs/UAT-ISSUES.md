# UAT — Sổ vấn đề (nghiệm thu người dùng)

Buổi nghiệm thu P3, repo `C:\Users\THHTP\vls247-next`, commit `3fe2946`.
Ứng dụng chạy tại `http://127.0.0.1:3100`, tài khoản thử `uat@vlso247.test` / `UatTest2026!`.

Phân loại: Bug · Missing feature · UX weakness · Performance issue · Improvement idea.
Mức độ: Critical · High · Medium · Low.
Nguồn bằng chứng: `agent` = agent tự chạy headless (`scripts/uat/cli.mjs`), `user` = người dùng báo.

## Tóm tắt

| # | Loại | Mức | Vấn đề | Nguồn |
|---|------|-----|--------|-------|
| 1 | UX weakness | Medium | Thẻ hộ ghi "Chưa có địa chỉ" dù tab Địa chỉ đã có địa chỉ | agent |
| 2 | UX weakness | Low | Trang hộ có hai khái niệm "địa chỉ" (ô chữ tự do + danh sách địa chỉ) | agent |
| 3 | UX weakness | Low | Nhiều vùng bấm cao 36–40px, dưới ngưỡng 44px trên điện thoại | agent |

## Chi tiết

### 1. Thẻ hộ ghi "Chưa có địa chỉ" dù đã thêm địa chỉ

- Loại / mức: UX weakness / Medium
- Các bước tái hiện:
  1. Đăng nhập, tạo hộ "Hộ UAT01".
  2. Vào hộ → tab **Địa chỉ** → **+ Địa chỉ** → nhập "Xã Nghiệm Thu" / "Thôn UAT01, số 1" → Lưu.
  3. Quay lại danh sách hộ.
- Kết quả hiện tại: thẻ hộ hiện `Chưa có địa chỉ · 1 tín chủ` (đọc trường văn bản `households.address`), trong khi tab Địa chỉ có 1 dòng địa chỉ đầy đủ; API `/v1/households/{id}/addresses` trả `total: 1`.
- Kết quả mong đợi: thẻ hộ phản ánh địa chỉ thật đang dùng cho sớ (dòng địa chỉ đầu tiên), hoặc bỏ hẳn dòng "Chưa có địa chỉ".
- Bằng chứng: `docs/uat/UAT01-w1.json`, `docs/uat/UAT01-w1-05-sau-reload.png`; API trả `householdId` theo `legacyId` còn thẻ đọc `address`.
- Đề xuất: khi dựng DTO danh sách, lấy `rows[0]` của địa chỉ đang `printable` làm phụ đề; giữ trường văn bản chỉ làm ghi chú. Cần người dùng chốt: có giữ cả hai hay bỏ ô chữ tự do.

### 2. Hai khái niệm "địa chỉ" trên cùng một trang

- Loại / mức: UX weakness / Low
- Các bước tái hiện: mở `#/households/{id}` → phần đầu có ô **Địa chỉ** (văn bản tự do) và bên dưới có tab **Địa chỉ** (danh sách dòng: đơn vị hành chính, địa chỉ, nghề).
- Kết quả hiện tại: hai nơi nhập cùng tên "Địa chỉ", chỉ danh sách được engine dùng làm "nơi cư trú" trong sớ; ô phía trên không ảnh hưởng nội dung sớ.
- Kết quả mong đợi: người mới hiểu ngay cái nào vào sớ.
- Đề xuất: đổi nhãn ô phía trên thành "Ghi chú địa chỉ (không in vào sớ)" hoặc gộp hẳn vào danh sách. Chờ người dùng quyết.

### 3. Vùng bấm nhỏ hơn 44px trên mobile

- Loại / mức: UX weakness / Low
- Các bước tái hiện: mở danh sách hộ và trang hộ ở 390×844, đo phần tử bấm được.
- Kết quả hiện tại: nút `+ Hộ mới` cao 36px, liên kết `Soạn sớ` cao 36px, liên kết "Bỏ qua điều hướng" 40px.
- Kết quả mong đợi: ≥ 44px theo hướng dẫn chạm.
- Đề xuất: tăng `min-height` cho `.btn-sm` và link trên thanh trên cùng.

## Chưa kiểm chứng

- Cài PWA trên Android thật (xem `docs/BACKLOG.md` #1).
- Độ dễ dùng với người dùng thật (cần người thật, không phải agent).
