/**
 * Render HTML (output của engine) -> PDF đúng khổ giấy, font Hán Nôm nhúng từ thư mục
 * font của bản cài gốc.
 *
 * Vì sao phải prepend @font-face: HTML của engine chỉ ghi `font-family: 'Chu Nom Khai'`,
 * còn font trên máy chủ KHÔNG được cài (bản gốc cài font lúc setup). Không nhúng thì
 * Chromium thay bằng font hệ thống -> sai chữ Hán Nôm.
 *
 * Mỗi lần render dùng một page riêng; tối ưu pool/context khi có số đo
 * cho thấy đây là điểm nghẽn. Chromium dùng lại 1 instance cho cả process.
 */
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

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
    if (!browserPromise) {
        const executablePath = process.env.VLS_CHROMIUM_PATH;
        const launching = executablePath
            ? chromium.launch({ executablePath })
            : chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch({ channel: 'chromium' }));
        browserPromise = launching.catch((err) => {
            browserPromise = null;
            throw err;
        });
    }
    return browserPromise;
};

const toFileUrl = (p) => pathToFileURL(p).href;

const escapeFamily = (s) => s.replace(/['"\\]/g, '');

/**
 * CSS @font-face cho mọi .ttf/.otf trong <fontsDir>/<sub>.
 * Tên family = tên file (không đuôi) — đúng quy ước engine dùng trong HTML.
 */
export async function fontFaceCss(fontsDir, urlFor = toFileUrl) {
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
            const url = urlFor(path.join(dir, name));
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
export async function renderPdf(html, { fontsDir, paper = 'A3s', widthMm, heightMm, printBackground = true } = {}) {
    if (!html) throw new Error('renderPdf: thiếu html');
    if (!fontsDir) throw new Error('renderPdf: thiếu fontsDir');
    const size = PAPER_MM[paper] || PAPER_MM.A3s;
    const width = widthMm || size.width;
    const height = heightMm || size.height;

    const origin = 'https://vls-render.invalid';
    const documentUrl = origin + '/sheet.html';
    const fonts = new Map();
    const { css, families } = await fontFaceCss(fontsDir, (file) => {
        const url = `${origin}/fonts/${fonts.size}`;
        fonts.set(url, file);
        return url;
    });
    const full = `<!doctype html><html><head><meta charset="utf-8"><style>${css}\nhtml,body{margin:0;padding:0;}</style></head><body>${html}</body></html>`;

    const browser = await getBrowser();
    const page = await browser.newPage();
    try {
        // Trang tạm và font được cấp từ bộ nhớ/process theo đúng danh sách font đã cấu hình.
        await page.route('**/*', (route) => {
            const url = route.request().url();
            if (url === documentUrl) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: full });
            if (fonts.has(url)) return route.fulfill({ path: fonts.get(url) });
            return route.abort();
        });
        await page.goto(documentUrl, { waitUntil: 'load' });
        await page.evaluate(() => (document.fonts ? document.fonts.ready : true));
        await page.emulateMedia({ media: 'print' });
        const pdf = await page.pdf({
            width: `${width}mm`,
            height: `${height}mm`,
            margin: { top: 0, right: 0, bottom: 0, left: 0 },
            printBackground,
            preferCSSPageSize: false,
        });
        return { pdf, widthMm: width, heightMm: height, paper, families: families.length };
    } finally {
        await page.close();
    }
}

/** Áp cấu hình giấy đã chốt lên từng lá sớ, không sửa template dùng chung. */
export function applyPrintProfile(html, profile) {
    if (!profile) return html;
    let output = html;
    if (profile.mode === 'blank') {
        // Dữ liệu nền hợp lệ có mặt sẵn trong HTML do engine sinh, không cần truy cập nguồn ngoài.
        const background = html.match(/window\.VLS_BG_BASE64\s*=\s*"(data:image\/jpeg;base64,[A-Za-z0-9+/=]+)"/)?.[1];
        if (!background || !/id="vlscontent"\s+style="/.test(html)) {
            throw Object.assign(new Error('Mẫu này chưa có nền tương thích giấy trắng'), { status: 422, code: 'PAPER_BACKGROUND_UNAVAILABLE' });
        }
        output = html.replace(/id="vlscontent"\s+style="/,
            `id="vlscontent" style="background-image:url('${background}');background-size:cover;background-position:center;`);
    }
    const { offsetXMm = 0, offsetYMm = 0, scale = 1 } = profile;
    if (offsetXMm || offsetYMm || scale !== 1) {
        if (!/id="vlscontent"\s+style="/.test(output)) {
            throw Object.assign(new Error('Mẫu này chưa hỗ trợ hiệu chuẩn vị trí'), { status: 422, code: 'PAPER_CALIBRATION_UNAVAILABLE' });
        }
        output = output.replace(/id="vlscontent"\s+style="/,
            `id="vlscontent" style="transform:translate(${offsetXMm}mm,${offsetYMm}mm) scale(${scale});transform-origin:top left;`);
    }
    return output;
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
