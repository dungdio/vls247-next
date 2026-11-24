/**
 * Kiểm thật kịch bản "server tắt, web vẫn chạy, báo offline": service worker phục vụ app shell
 * từ cache, app hiện thanh cảnh báo, và tự hết khi server sống lại. Không mock API.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

process.env.VLS_SINGLE_TENANT = 'true';
const { startServer } = await import('../../packages/api/src/server.mjs');

const PORT = 3199;
const EMAIL = `live${Date.now()}@p3.local`;
const profile = mkdtempSync(join(tmpdir(), 'vls-offline-'));
const out = [];

const step = (name, ok, detail = '') => {
    out.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
    if (!ok) throw new Error(`FAIL ${name} ${detail}`);
};

let server = await startServer({ port: PORT, jwtSecret: 'live-secret', quiet: true });
const url = `http://127.0.0.1:${PORT}/`;
const ctx = await chromium.launchPersistentContext(profile, { channel: 'chrome' });
const page = await ctx.newPage();
page.on('console', (m) => console.log(`CONSOLE[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => console.log(`PAGEERROR ${e.message}`));
page.on('requestfailed', (r) => console.log(`REQFAIL ${r.url()} ${r.failure()?.errorText}`));

try {
    await page.goto(url);
    const reg = await page.evaluate(async (email) => {
        const res = await fetch('/v1/auth/register', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email, password: 'Live2026!' }),
        });
        return res.json();
    }, EMAIL);
    await page.evaluate(
        ({ token, user }) => {
            localStorage.setItem('vls.token', token);
            localStorage.setItem('vls.user', JSON.stringify(user));
        },
        reg,
    );
    await page.goto(`${url}#/households`);
    await page.waitForSelector('#shell:not([hidden])');
    await page.evaluate(() => navigator.serviceWorker.ready);
    step('server sống: app mở được, SW đã cài', true, await page.title());

    await server.close();
    server = null;
    step('đã tắt server', true);

    await page.reload({ waitUntil: 'domcontentloaded' });
    try {
        await page.waitForSelector('#offline-bar:not([hidden])', { timeout: 10000 });
    } catch (err) {
        const diag = await page.evaluate(async () => ({
            sw: !!navigator.serviceWorker.controller,
            cacheKeys: await caches.keys(),
            cached: await (async () => {
                const names = await caches.keys();
                const all = [];
                for (const n of names) {
                    const c = await caches.open(n);
                    all.push([n, (await c.keys()).map((r) => new URL(r.url).pathname)]);
                }
                return all;
            })(),
            matched: !!(await caches.match('/w/js/main.js')),
            swFetch: await fetch('/w/js/main.js')
                .then((r) => r.status)
                .catch((e) => `ERR ${e.message}`),
            bar: document.querySelector('#offline-bar')?.outerHTML?.slice(0, 200),
            boot: document.querySelector('#boot')?.hidden,
            shell: document.querySelector('#shell')?.hidden,
            login: document.querySelector('#view-login')?.hidden,
            token: !!localStorage.getItem('vls.token'),
            text: document.body.innerText.slice(0, 300),
        }));
        console.log('DIAG', JSON.stringify(diag, null, 1));
        throw err;
    }
    const bar = (await page.textContent('#offline-bar')).trim();
    const shellVisible = await page.isVisible('#shell');
    step('server tắt: app shell vẫn tải từ cache', shellVisible);
    step('server tắt: thanh offline hiện đúng nội dung', /máy chủ/i.test(bar), bar);
    step('server tắt: URL vẫn là app, không phải trang lỗi', page.url().startsWith(url), page.url());

    server = await startServer({ port: PORT, jwtSecret: 'live-secret', quiet: true });
    await page.waitForSelector('#offline-bar', { state: 'hidden', timeout: 20000 });
    step('server sống lại: thanh offline tự ẩn, không cần F5', true);
} finally {
    await ctx.close();
    if (server) await server.close();
    rmSync(profile, { recursive: true, force: true });
    console.log(out.join('\n'));
}
