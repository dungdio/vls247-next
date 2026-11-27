"""Đếm tỷ lệ pixel vàng trên PDF (rasterize bằng PyMuPDF) để kiểm chứng printBackground.
Usage: python scripts/dev/analyze-pdf-bg.py docs/product/evidence/bg-true.pdf docs/product/evidence/bg-false.pdf
"""
import json
import sys

import pymupdf


def analyze(path, dpi=72):
    doc = pymupdf.open(path)
    page = doc[0]
    zoom = dpi / 72
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
    data = pix.samples
    n = pix.width * pix.height
    yellow = white = dark = other = 0
    for i in range(0, len(data), pix.n):
        r, g, b = data[i], data[i + 1], data[i + 2]
        if r > 200 and g > 200 and b > 200:
            white += 1
        elif r > 180 and g > 150 and b < 160 and (r - b) > 40:
            yellow += 1
        elif r < 90 and g < 90 and b < 90:
            dark += 1
        else:
            other += 1
    return {
        "file": path,
        "pdfBytes": __import__("os").path.getsize(path),
        "pages": len(doc),
        "widthPx": pix.width,
        "heightPx": pix.height,
        "yellowShare": round(yellow / n, 4),
        "whiteShare": round(white / n, 4),
        "darkShare": round(dark / n, 4),
        "otherShare": round(other / n, 4),
    }


if __name__ == "__main__":
    out = {"dpi": 72, "results": [analyze(p) for p in sys.argv[1:]]}
    print(json.dumps(out, ensure_ascii=False, indent=2))
