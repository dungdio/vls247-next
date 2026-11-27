/**
 * E2E D0 — hành trình thật: mở bàn làm việc → chọn hộ → xem sớ → xuất PDF.
 *
 * Đo thật (không tự ước lượng):
 *  - số click có chủ đích (không tính gõ tìm kiếm),
 *  - số lần đổi route,
 *  - số modal mở ra,
 *  - thời gian render preview và thời gian tạo PDF.
 *
 * Chạy: node scripts/dev/e2e-d0.mjs
 * Yêu cầu: API ở VLS_BASE (mặc định http://127.0.0.1:3110), Chrome cài sẵn.
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const OUT = process.env.VLS_OUT || 'docs/uat/d0';

const ensure = (d) => fs.mkdirSync(d, { recursive: true });
const now = () => Date.now();

async function apiLogin() {
    const res = await fetch(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, password: PASS }),
    });
    if (!res.ok) throw new Error(`login ${res.status}: ${await res.text()}`);
    return res.json();
}

async function main() {
    ensure(OUT);
    const { token, user } = await apiLogin();

    // Chọn hộ demo có tín chủ thật.
    const hhRes = await fetch(`${BASE}/v1/households?limit=200`, { headers: { authorization: `Bearer ${token}` } });
    const hhList = await hhRes.json();
    let demo = null;
    for (const h of hhList.items || []) {
        const p = await fetch(`${BASE}/v1/households/${h.id}/persons`, { headers: { authorization: `Bearer ${token}` } });
        const pj = await p.json();
        if ((pj.items || []).length) {
            demo = h;
            break;
        }
    }
    if (!demo) throw new Error('không có hộ nào có tín chủ để demo');

    const metrics = { clicks: 0, routeChanges: 0, modals: 0, navs: [], timings: {} };
    const browser = await chromium.launch({ channel: 'chrome' });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();

    page.on('framenavigated', (f) => {
        if (f === page.mainFrame()) {
            metrics.routeChanges++;
            metrics.navs.push(f.url().replace(BASE, ''));
        }
    });
    // Đếm click thật của người dùng (chuột) trên trang, trừ ô tìm kiếm.
    await page.exposeFunction('__d0click', (tag) => {
        metrics.clicks++;
        metrics.navs.push(`click:${tag}`);
    });
    await page.addInitScript(() => {
        document.addEventListener(
            'click',
            (e) => {
                const t = e.target.closest('button, a, select, .ws-row');
                if (!t || t.tagName === 'INPUT') return;
                window.__d0click((t.id || t.className || t.tagName).toString().slice(0, 40));
            },
            true,
        );
        // modal = dialog mở qua <dialog> hoặc .sheet
        const mo = new MutationObserver(() => {
            if (document.querySelector('dialog[open], .sheet')) window.__d0click('MODAL');
        });
        mo.observe(document.documentElement, { childList: true, subtree: true });
    });

    // Token vào localStorage trước khi app boot (đăng nhập UI là thao tác của người dùng, không tính vào D0).
    await page.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
        },
        [token, user],
    );

    const t0 = now();
    await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ws-row', { timeout: 20000 });
    metrics.timings.shellMs = now() - t0;
    await page.screenshot({ path: path.join(OUT, '01-workspace-empty.png'), fullPage: false });

    // 1) chọn hộ
    const row = page.locator(`.ws-row[data-id="${demo.id}"]`);
    await row.click();
    await page.waitForSelector('#ws-iframe', { timeout: 60000 });
    await page.waitForFunction(() => {
        const f = document.querySelector('#ws-iframe');
        try {
            return !!(f && f.contentDocument && f.contentDocument.getElementById('vlscontent'));
        } catch {
            return false;
        }
    }, { timeout: 60000 });
    const statusTxt = await page.locator('#ws-status').innerText();
    const statusTitle = await page.locator('#ws-status').getAttribute('title');
    const m = /(\d+)\s*ms/.exec(statusTitle || '');
    metrics.timings.previewMs = m ? Number(m[1]) : null;
    metrics.statusLine = statusTxt;
    await page.screenshot({ path: path.join(OUT, '02-household-selected.png') });

    // 2) đổi mẫu (chọn mẫu khác mẫu mặc định nếu có) — thao tác có chủ đích
    const sel = page.locator('#ws-tpl');
    const opts = await sel.locator('option').evaluateAll((els) => els.map((e) => e.value));
    if (opts.length > 1) {
        await sel.selectOption(opts.find((v) => v !== '504') || opts[1]);
        await page.waitForFunction(() => document.querySelector('#ws-status')?.textContent.includes('sẵn sàng'), {
            timeout: 60000,
        });
    }
    await page.screenshot({ path: path.join(OUT, '03-template-changed.png') });

    // 3) xuất PDF thật
    const tPdf = now();
    const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: 120000 }),
        page.locator('#ws-pdf').click(),
    ]);
    const pdfPath = path.join(OUT, 'phuc-tho-d0.pdf');
    await download.saveAs(pdfPath);
    metrics.timings.pdfMs = now() - tPdf;
    metrics.pdf = { file: pdfPath, bytes: fs.statSync(pdfPath).size, name: download.suggestedFilename() };
    await page.screenshot({ path: path.join(OUT, '04-after-pdf.png') });

    // 4) đổi hộ khác → vẫn trong cùng workspace (không remount), dữ liệu và preview đổi
    const other = page.locator(`.ws-row:not([data-id="${demo.id}"])`).first();
    if (await other.count()) {
        const before = await page.locator('#ws-mid-body').innerText();
        const rowsBefore = await page.locator('.ws-row').count();
        await other.click();
        await page.waitForFunction(
            (prev) => document.querySelector('#ws-mid-body')?.innerText !== prev,
            before,
            { timeout: 30000 },
        );
        const after = await page.locator('#ws-mid-body').innerText();
        metrics.contextKept =
            before !== after && (await page.locator('.ws').count()) === 1 && (await page.locator('.ws-row').count()) === rowsBefore;
        metrics.urlAfterSwitch = page.url().replace(BASE, '');
        await page.screenshot({ path: path.join(OUT, '05-household-switched.png') });
    }

    metrics.household = { id: demo.id, name: demo.name };
    metrics.statusLine = statusTxt;
    fs.writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(metrics, null, 2));

    console.log(JSON.stringify(metrics, null, 2));
    await browser.close();

    // Tiêu chí C: tối đa 6 thao tác có chủ đích tới PDF (không tính gõ tìm kiếm).
    if (metrics.clicks > 6) {
        console.error(`FAIL: ${metrics.clicks} click > 6`);
        process.exit(2);
    }
    if (!metrics.pdf.bytes) {
        console.error('FAIL: PDF rỗng');
        process.exit(3);
    }
    console.log('OK');
}

main().catch((e) => {
    console.error('FAIL', e);
    process.exit(1);
});
