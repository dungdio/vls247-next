// Đo hiệu năng thật của UI P3 (không dùng số ước lượng).
// Chạy: node scripts/dev/measure-web.mjs
// In JSON: thời gian tải shell, số request, byte CSS/JS, thời gian preview lần đầu và lần cache.
import { chromium } from 'playwright';
import { startServer } from '../../packages/api/src/server.mjs';

const srv = await startServer({ port: 3199, quiet: true });
const base = srv.url;
const browser = await chromium.launch({ channel: 'chrome' });

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();

const reqs = [];
page.on('response', async (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/w/') || url.pathname === '/' || url.pathname === '/sw.js') {
        const len = Number(r.headers()['content-length'] || 0);
        reqs.push({ path: url.pathname, status: r.status(), bytes: len, type: r.headers()['content-type'] || '' });
    }
});

// 1) Đăng ký tài khoản qua API để bỏ qua form, rồi nạp lại shell đã đăng nhập.
const reg = await fetch(`${base}/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: `perf${Date.now()}@p3.local`, password: 'p3-mat-khau-123' }),
});
const { token, user } = await reg.json();

const shell = await page.goto(`${base}/`, { waitUntil: 'load' });
await page.evaluate(([t, u]) => {
    localStorage.setItem('vls.token', t);
    localStorage.setItem('vls.user', JSON.stringify(u));
}, [token, user]);

const t0 = Date.now();
reqs.length = 0;
await page.goto(`${base}/`, { waitUntil: 'networkidle' });
const loadMs = Date.now() - t0;
const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] || {};
    return { domContentLoaded: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0) };
});
const shellBytes = reqs.reduce((s, r) => s + r.bytes, 0);

// 2) Hộ + tín chủ để có dữ liệu render.
const post = (path, body) =>
    fetch(base + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
    });
const hh = await (await post('/v1/households', { name: 'Hộ đo hiệu năng' })).json();
await post(`/v1/households/${hh.id}/persons`, { properName: { surname: 'Trần', midname: 'Văn', lastname: 'Perf' }, isHead: true });

// 3) Preview lần đầu (snapshot + render + HTML) và lần hai (đã cache trong trang).
await page.goto(`${base}/#/so/${hh.id}/1`, { waitUntil: 'domcontentloaded' });
const tPrev0 = Date.now();
await page.waitForSelector('#ed-iframe', { timeout: 120000 });
const previewFirstMs = Date.now() - tPrev0;

const tPrev1 = Date.now();
await page.click('.tab[data-tab="data"]');
await page.click('.tab[data-tab="preview"]');
await page.waitForSelector('#ed-iframe', { timeout: 120000 });
const previewSecondMs = Date.now() - tPrev1;

const domNodes = await page.evaluate(() => document.getElementsByTagName('*').length);
const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));

const result = {
    base,
    shell: { loadMs, ...nav, requests: reqs.length, bytes: shellBytes, top: reqs.sort((a, b) => b.bytes - a.bytes).slice(0, 6) },
    preview: { firstMs: previewFirstMs, secondMs: previewSecondMs },
    dom: { shellNodes: domNodes, heapMb: heap },
};
const { writeFileSync } = await import('node:fs');
writeFileSync('p3-perf.json', JSON.stringify(result, null, 2), 'utf8');
console.log(JSON.stringify(result, null, 2));

await browser.close();
await srv.close();
process.exit(0);
