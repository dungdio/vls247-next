// 12 mẫu đã được duyệt (m04851) — dùng cho đối chiếu L1/L2 với harness gốc.
// Mỗi mẫu phủ một nhánh render khác nhau; KHÔNG dùng 12 mẫu để kết luận cho 744.
export const FAMILY = process.env.AUDIT_FAMILY || '5e77f928cbd52004309293d1';

export const SAMPLES = [
    { id: 22, cover: 'songngữ + 943 cell (nhiều trang)' },
    { id: 512, cover: 'qn thuần + 943 cell' },
    { id: 270, cover: 'nôm thuần + 943 cell' },
    { id: 119, cover: '24 placeholder + autoAlign 360 ô' },
    { id: 8, cover: '23 placeholder + songngữ' },
    { id: 1, cover: 'fontSize null (dùng mặc định)' },
    { id: 601, cover: '2 bộ sớ (mismatch ZIP↔DB loại C)' },
    { id: 565, cover: '724 cell qn' },
    { id: 743, cover: 'modern HTML blob 7664 (mismatch loại E)' },
    { id: 732, cover: 'modern HTML blob 3827' },
    { id: 102, cover: 'super_long phóng chữ 26.95→30.8' },
    { id: 245, cover: 'super_long thu chữ 44→35' },
];
