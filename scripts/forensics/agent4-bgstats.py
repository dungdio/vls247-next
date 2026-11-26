# Agent 4: phân tích pixel 5 ảnh nền (màu chủ đạo + độ lệch chuẩn để phát hiện hoa văn)
import glob, os, json
from PIL import Image
import numpy as np

out = {}
for f in sorted(glob.glob(r'C:\Users\THHTP\vls247-next\scripts\forensics\agent4-assets\bg-*.jpg')):
    im = Image.open(f).convert('RGB')
    a = np.asarray(im).astype(np.float32)
    # viền 5% mỗi cạnh = vùng "giấy", giữa = vùng chữ
    h, w, _ = a.shape
    def stats(x):
        m = x.reshape(-1, 3).mean(axis=0)
        s = x.reshape(-1, 3).std(axis=0)
        return [round(float(v), 1) for v in m], [round(float(v), 1) for v in s]
    mt, st = stats(a)
    # góc trên-trái 200x200 (nơi thường có hoa văn/viền)
    corner = a[:200, :200]
    mc, sc = stats(corner)
    # tần số cạnh (gradient) -> mật độ hoa văn
    g = a.mean(axis=2)
    gx = np.abs(np.diff(g, axis=1)).mean()
    gy = np.abs(np.diff(g, axis=0)).mean()
    out[os.path.basename(f)] = {
        'size': [im.width, im.height],
        'meanRGB': mt, 'stdRGB': st,
        'cornerMean': mc, 'cornerStd': sc,
        'edge_x': round(float(gx), 2), 'edge_y': round(float(gy), 2),
        'uniqueColors(1/64 quant)': int(len(np.unique((a // 8).astype(np.uint8).reshape(-1, 3), axis=0))),
    }
print(json.dumps(out, indent=2, ensure_ascii=False))
