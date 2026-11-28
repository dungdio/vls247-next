// D3 UI E2E: chọn nhiều hộ → xuất PDF hàng loạt trong workspace, tải 1 PDF về máy.
// Dùng hộ thật đang có (không seed), dọn lượt xuất ở cuối.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const OUT = path.join('docs', 'uat', 'd3');

const say = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);

const login = async () => {
    const res = await fetch(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, password: PASS }),
    });
    if (!res.ok) throw new Error(`login ${res.status}`);
    return res.json();
};

const main = async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const auth = await login();
    const token = auth.token;
    const user = auth.user || { email: EMAIL };
    const hh = await fetch(`${BASE}/v1/households?limit=5&hasPersons=1&sort=updated`, {
        headers: { authorization: `Bearer ${token}` },
    }).then((r) => r.json());
    const picked = (hh.items || []).slice(0, 2);
    if (picked.length < 2) throw new Error('cần ít nhất 2 hộ có tín chủ');
    say('picked', picked.map((h) => h.name));

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: true,
        serviceWorkers: 'block',
    });
    await ctx.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
        },
        [token, user],
    );
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
    });

    const t0 = Date.now();
    await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ws-row', { timeout: 20000 });
    await page.waitForFunction(
        () => document.querySelectorAll('.ws-row .ws-pick').length >= 2,
        null,
        { timeout: 20000 },
    );
    say('listLoadedMs', Date.now() - t0);

    // chọn 2 hộ đầu
    const picks = page.locator('.ws-row .ws-pick');
    await picks.nth(0).check();
    await picks.nth(1).check();
    const selText = await page.locator('#ws-seltext').innerText();
    say('selText', selText.trim());

    await page.locator('#ws-bulk').click();
    await page.waitForSelector('#b-start', { timeout: 10000 });
    say('sheetTitle', (await page.locator('dialog h2, .sheet h2').first().innerText()).trim());
    await page.screenshot({ path: path.join(OUT, '01-batch-setup.png') });

    const tStart = Date.now();
    await page.locator('#b-start').click();
    await page.waitForFunction(
        () => /Đã có PDF\s*2\/2/.test(document.querySelector('#ws-batch-counts')?.textContent || ''),
        null,
        { timeout: 60000 },
    );
    say('batchMs', Date.now() - tStart);
    say('counts', (await page.locator('#ws-batch-counts').innerText()).replace(/\s+/g, ' ').trim());
    say('chips', await page.locator('.chip-rendered').count());
    await page.screenshot({ path: path.join(OUT, '02-batch-done.png') });

    // tải 1 PDF về đĩa để kiểm thật
    const dl = page.locator('[data-dl]').first();
    const [download] = await Promise.all([page.waitForEvent('download'), dl.click()]);
    const file = path.join(OUT, 'batch-item-01.pdf');
    await download.saveAs(file);
    const buf = fs.readFileSync(file);
    say('downloadName', download.suggestedFilename());
    say('downloadBytes', buf.length);
    say('isPdf', buf.subarray(0, 5).toString() === '%PDF-');

    // dừng/tiếp tục thật trên lượt đang chạy (dùng 3 hộ để còn cửa sổ thời gian)
    await page.locator('[data-close]').first().click();
    await page.waitForSelector('dialog[open]', { state: 'detached', timeout: 5000 }).catch(() => {});
    const picks3 = page.locator('.ws-row .ws-pick');
    const n = await picks3.count();
    if (n >= 3) await picks3.nth(2).check();
    await page.locator('#ws-bulk').click();
    await page.waitForSelector('#b-start', { timeout: 10000 });
    await page.locator('#b-start').click();
    await page.waitForSelector('#ws-batch-counts', { timeout: 20000 });
    await page.locator('.ws-batch-actions [data-act="pause"]').click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(500);
    const afterPause = await page.evaluate(() => ({
        chip: document.querySelector('#b-progress .chip')?.textContent || '',
        hasResume: !!document.querySelector('.ws-batch-actions [data-act="resume"]'),
        counts: document.querySelector('#ws-batch-counts')?.textContent || '',
    }));
    say('afterPause', afterPause);
    if (afterPause.hasResume) {
        await page.locator('.ws-batch-actions [data-act="resume"]').click();
        say('resumed', true);
    }
    const total2 = await page.evaluate(
        () => (document.querySelector('#ws-batch-counts')?.textContent || '').match(/\/(\d+)/)?.[1] || '0',
    );
    await page.waitForFunction(
        (t) => new RegExp(`Đã có PDF\\s*${t}/${t}`).test(document.querySelector('#ws-batch-counts')?.textContent || ''),
        total2,
        { timeout: 90000 },
    );
    say('secondBatchDone', (await page.locator('#ws-batch-counts').innerText()).replace(/\s+/g, ' ').trim());

    const batchId = await page.evaluate(async () => {
        const r = await fetch('/v1/print/batches?limit=1', {
            headers: { authorization: `Bearer ${localStorage.getItem('vls.token')}` },
        });
        const j = await r.json();
        return (j.items || [])[0]?.id || '';
    });
    say('batchId', batchId);
    if (batchId) {
        const del = await page.evaluate(async (id) => {
            const r = await fetch(`/v1/print/batches/${id}`, {
                method: 'DELETE',
                headers: { authorization: `Bearer ${localStorage.getItem('vls.token')}` },
            });
            return r.status;
        }, batchId);
        say('cleanupStatus', del);
    }

    say('errors', errors);
    await browser.close();
    console.log('OK d3-ui');
};

main().catch((e) => {
    console.error('FAIL d3-ui:', e.message);
    process.exit(1);
});
