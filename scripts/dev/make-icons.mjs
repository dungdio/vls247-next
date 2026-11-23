/**
 * Sinh icon PWA bằng Chrome sẵn có (không thêm dependency, không cần System.Drawing).
 * Dùng: node scripts/dev/make-icons.mjs
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../../packages/web/icons/', import.meta.url));
await mkdir(out, { recursive: true });

const page_html = (s) => `<!doctype html><html><body style="margin:0;width:${s}px;height:${s}px;background:#f7f5f0;display:grid;place-items:center">
  <div style="width:${Math.round(s * 0.72)}px;height:${Math.round(s * 0.72)}px;border-radius:50%;background:#8f2d21;display:grid;place-items:center;color:#fdfbf7;font-family:Georgia,'Times New Roman',serif;font-weight:700;font-size:${Math.round(
      s * 0.26,
  )}px;letter-spacing:${Math.round(s * 0.004)}px">VLS</div>
</body></html>`;

const browser = await chromium.launch({ channel: 'chrome' });
for (const size of [192, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(page_html(size));
    const buf = await page.screenshot({ type: 'png' });
    await writeFile(`${out}/icon-${size}.png`, buf);
    await page.close();
    console.log(`icon-${size}.png ${buf.length} bytes`);
}
await browser.close();
