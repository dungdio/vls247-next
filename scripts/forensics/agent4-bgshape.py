# Agent 4: mô tả cấu trúc ảnh nền giấy (chỉ đọc)
from PIL import Image
import sys, os
base = os.path.join(os.path.dirname(__file__), 'agent4-assets')
for name in ['bg-a3s.jpg', 'bg-a2.jpg']:
    im = Image.open(os.path.join(base, name)).convert('RGB')
    w, h = im.size
    px = im.load()
    # lưới 6x6 mean RGB
    print(f'== {name} {w}x{h}')
    for gy in range(6):
        row = []
        for gx in range(6):
            x0, y0 = gx * w // 6, gy * h // 6
            x1, y1 = (gx + 1) * w // 6, (gy + 1) * h // 6
            n = r = g = b = 0
            for y in range(y0, y1, 7):
                for x in range(x0, x1, 7):
                    pr, pg, pb = px[x, y]
                    r += pr; g += pg; b += pb; n += 1
            row.append(f'({r//n:3d},{g//n:3d},{b//n:3d})')
        print('  ' + ' '.join(row))
    # phân lớp màu
    cls = {'vang': 0, 'trang': 0, 'dam': 0, 'khac': 0}
    for y in range(0, h, 5):
        for x in range(0, w, 5):
            pr, pg, pb = px[x, y]
            mx, mn = max(pr, pg, pb), min(pr, pg, pb)
            if mx > 235 and mn > 225: cls['trang'] += 1
            elif mx < 110: cls['dam'] += 1
            elif pr > 200 and pg > 170 and pb < 160: cls['vang'] += 1
            else: cls['khac'] += 1
    tot = sum(cls.values())
    print('  lớp màu %:', {k: round(v * 100 / tot, 1) for k, v in cls.items()})
    # viền: phương sai theo 40px sát biên
    def band_var(bx0, by0, bx1, by1):
        vals = []
        for y in range(by0, by1, 3):
            for x in range(bx0, bx1, 3):
                pr, pg, pb = px[x, y]
                vals.append(pr + pg + pb)
        m = sum(vals) / len(vals)
        return round((sum((v - m) ** 2 for v in vals) / len(vals)) ** 0.5, 1)
    print('  std viền trên/dưới/trái/phải:', band_var(0, 0, w, 40), band_var(0, h - 40, w, h), band_var(0, 0, 40, h), band_var(w - 40, 0, w, h))
    print('  std giữa:', band_var(w // 3, h // 3, 2 * w // 3, 2 * h // 3))
