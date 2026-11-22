/**
 * Render HTML (output của engine) -> PDF đúng khổ giấy, font Hán Nôm nhúng từ thư mục
 * font của bản cài gốc.
 *
 * Vì sao phải prepend @font-face: HTML của engine chỉ ghi `font-family: 'Chu Nom Khai'`,
 * còn font trên máy chủ KHÔNG được cài (bản gốc cài font lúc setup). Không nhúng thì
 * Chromium thay bằng font hệ thống -> sai chữ Hán Nôm.
 *
 * ponytail: mỗi lần render tạo 1 file tạm + 1 page; tối ưu pool/context khi có số đo
 * cho thấy đây là điểm nghẽn. Chromium dùng lại 1 instance cho cả process.
 */
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Kích thước khổ in (mm) — copy từ bản gốc `vendor/server/models/SettingsSo.js:40-105`
// (getPaperTypeConfig). Không import vendor model để tầng API không phụ thuộc engine.
export const PAPER_MM = {
    A4: { width: 297, height: 210 },
    A3: { width: 420, height: 297 },
    A3s: { width: 470, height: 300 },
    long: { width: 550, height: 300 },
    super_long: { width: 790, height: 300 },
    A2: { width: 600, height: 420 },
};

export const PAPER_NAMES = Object.keys(PAPER_MM);

let browserPromise = null;
const getBrowser = () => {
    // Dùng Chrome hệ thống trước (máy chủ Windows đã có sẵn), fallback bản Chromium của
    // Playwright nếu cài bằng `npx playwright install chromium`.
    // Cần --allow-file-access-from-files để trang file:// tải được font file://.
    if (!browserPromise) {
        const args = ['--allow-file-access-from-files'];
        browserPromise = chromium.launch({ channel: 'chrome', args })
            .catch(() => chromium.launch({ channel: 'chromium', args }));
    }
    return browserPromise;
};

const toFileUrl = (p) => 'file:///' + p.replace(/\\/g, '/').replace(/^\//, '');

const escapeFamily = (s) => s.replace(/['"\\]/g, '');

/**
 * CSS @font-face cho mọi .ttf/.otf trong <fontsDir>/<sub>.
 * Tên family = tên file (không đuôi) — đúng quy ước engine dùng trong HTML.
 */
export async function fontFaceCss(fontsDir) {
    const dirs = [path.join(fontsDir, 'nom'), path.join(fontsDir, 'qn'), fontsDir];
    const seen = new Set();
    const faces = [];
    for (const dir of dirs) {
        let files = [];
        try {
            files = await fs.readdir(dir);
        } catch {
            continue;
        }
        for (const name of files) {
            if (!/\.(ttf|otf)$/i.test(name)) continue;
            const family = escapeFamily(name.replace(/\.(ttf|otf)$/i, ''));
            if (seen.has(family)) continue;
            seen.add(family);
            const url = toFileUrl(path.join(dir, name));
            faces.push(`@font-face{font-family:'${family}';src:url('${url}');font-display:block;}`);
        }
    }
    return { css: faces.join('\n'), families: [...seen] };
}

/**
 * @param {string} html  output của engine (tradition = object.html, modern = string)
 * @param {object} opts  { fontsDir, paper='A3s', widthMm, heightMm }
 * @returns {Promise<{pdf: Buffer, widthMm: number, heightMm: number, paper: string, families: number}>}
 */
export async function renderPdf(html, { fontsDir, paper = 'A3s', widthMm, heightMm } = {}) {
    if (!html) throw new Error('renderPdf: thiếu html');
    if (!fontsDir) throw new Error('renderPdf: thiếu fontsDir');
    const size = PAPER_MM[paper] || PAPER_MM.A3s;
    const width = widthMm || size.width;
    const height = heightMm || size.height;

    const { css, families } = await fontFaceCss(fontsDir);
    const full = `<!doctype html><html><head><meta charset="utf-8"><style>${css}\nhtml,body{margin:0;padding:0;}</style></head><body>${html}</body></html>`;

    const tmp = path.join(os.tmpdir(), `vls247-${process.pid}-${Date.now()}.html`);
    await fs.writeFile(tmp, full, 'utf8');

    const browser = await getBrowser();
    const page = await browser.newPage();
    try {
        await page.goto(toFileUrl(tmp), { waitUntil: 'load' });
        await page.evaluate(() => (document.fonts ? document.fonts.ready : true));
        await page.emulateMedia({ media: 'print' });
        const pdf = await page.pdf({
            width: `${width}mm`,
            height: `${height}mm`,
            margin: { top: 0, right: 0, bottom: 0, left: 0 },
            printBackground: true,
            preferCSSPageSize: false,
        });
        return { pdf, widthMm: width, heightMm: height, paper, families: families.length };
    } finally {
        await page.close();
        await fs.unlink(tmp).catch(() => {});
    }
}

export async function closePdfRenderer() {
    const p = browserPromise;
    browserPromise = null;
    if (p) {
        const b = await p.catch(() => null);
        if (b) await b.close().catch(() => {});
    }
}

/** Đọc MediaBox đầu tiên của PDF (pt) -> dùng cho test khổ giấy. */
export function readMediaBox(pdfBuffer) {
    const text = pdfBuffer.toString('latin1');
    const i = text.indexOf('/MediaBox');
    if (i < 0) return null;
    const sub = text.slice(i, i + 120);
    const m = sub.match(/\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/);
    if (!m) return null;
    const [x1, y1, x2, y2] = m.slice(1).map(Number);
    return { x1, y1, x2, y2, widthPt: x2 - x1, heightPt: y2 - y1 };
}

export const mmToPt = (mm) => (mm * 72) / 25.4;
