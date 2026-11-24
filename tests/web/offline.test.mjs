/**
 * Mất máy chủ (nhưng máy vẫn có mạng LAN) phải:
 *  1. hiện thanh "Không kết nối được máy chủ" thay vì im lặng;
 *  2. vẫn điều hướng được trong app shell đã tải;
 *  3. tự ẩn thanh khi máy chủ sống lại, không cần F5.
 *
 * Dùng route abort thay vì tắt server thật để không phá các test khác trong cùng tiến trình.
 *
 * Chạy: npm run test:web   (cần Chrome, mongod 7102, VLS_FONTS_DIR)
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

process.env.VLS_DEFAULT_TENANT = 'legacy';
process.env.VLS_SINGLE_TENANT = 'true';
process.env.VLS_JWT_SECRET = process.env.VLS_JWT_SECRET || 'test-secret-p3';

const STAMP = Date.now();
const EMAIL = `offline${STAMP}@p3.local`;

let server;
let browser;
let db;

before(async () => {
    assert.ok(process.env.VLS_FONTS_DIR, 'cần VLS_FONTS_DIR (fonts bản gốc) để render');
    const { startServer } = await import('../../packages/api/src/server.mjs');
    server = await startServer({ port: 0, jwtSecret: process.env.VLS_JWT_SECRET, quiet: true });
    db = server.db;
    browser = await chromium.launch({ channel: 'chrome' });
});

after(async () => {
    if (browser) await browser.close();
    if (db) await db.db.collection('users').deleteMany({ email: EMAIL });
    if (server) await server.close();
});

const seedSession = async (page) => {
    const out = await page.evaluate(async (email) => {
        const res = await fetch('/v1/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email, password: 'Offline2026!' }),
        });
        return res.json();
    }, EMAIL);
    await page.evaluate(
        ({ token, user }) => {
            localStorage.setItem('vls.token', token);
            localStorage.setItem('vls.user', JSON.stringify(user));
        },
        out,
    );
};

test('mất máy chủ → hiện thanh offline, vẫn điều hướng, tự hết khi server trở lại', async () => {
    const page = await browser.newPage();
    await page.goto(server.url);
    await seedSession(page);
    await page.goto(`${server.url}/#/households`);
    await page.waitForSelector('#shell:not([hidden])');
    await page.waitForSelector('#offline-bar', { state: 'hidden' });

    // Máy chủ "chết": mọi request API và /health đều bị cắt.
    await page.route('**/v1/**', (r) => r.abort());
    await page.route('**/health', (r) => r.abort());

    // Một thao tác bất kỳ chạm API (đổi route) phải bật thanh cảnh báo.
    await page.evaluate(() => {
        location.hash = '#/templates';
    });
    await page.waitForSelector('#offline-bar:not([hidden])', { timeout: 5000 });
    const text = await page.textContent('#offline-bar');
    assert.match(text, /máy chủ/i, 'thanh cảnh báo phải nói rõ mất máy chủ');

    // Khung ứng dụng vẫn dùng được: điều hướng không ném lỗi trang trắng.
    await page.evaluate(() => {
        location.hash = '#/jobs';
    });
    await page.waitForSelector('#main', { timeout: 3000 });
    assert.equal(await page.isVisible('#offline-bar'), true);

    // Máy chủ sống lại: tự ẩn trong ~1 chu kỳ thăm dò (5 s) + biên.
    await page.unroute('**/v1/**');
    await page.unroute('**/health');
    await page.waitForSelector('#offline-bar', { state: 'hidden', timeout: 15000 });

    await page.close();
});
