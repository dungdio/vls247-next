/**
 * D1 — danh sách hộ có thể dùng với dữ liệu lớn: sắp xếp, lọc, chọn nhiều, chọn cả kết quả.
 * Seed 520 hộ tạm (tiền tố ZZD1), đo UI thật rồi DỌN SẠCH.
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const PREFIX = 'ZZD1 ';
const N = 520;

const api = async (path, { method = 'GET', body, token } = {}) => {
    const r = await fetch(BASE + path, {
        method,
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    const txt = await r.text();
    let json = null;
    try {
        json = txt ? JSON.parse(txt) : null;
    } catch {
        json = { raw: txt.slice(0, 200) };
    }
    if (!r.ok) throw new Error(`${method} ${path} → ${r.status} ${txt.slice(0, 200)}`);
    return json;
};

const main = async () => {
    const { token, user } = await api('/v1/auth/login', {
        method: 'POST',
        body: { email: 'uat@vlso247.test', password: 'UatTest2026!' },
    });
    const seeded = [];
    // dọn rác của lần chạy trước (nếu có) trước khi seed
    const cleanupPrefix = async () => {
        const r = await api(`/v1/households?idsOnly=1&q=${encodeURIComponent(PREFIX.trim())}`, { token });
        let n = 0;
        for (const id of r.ids || []) {
            try {
                await api(`/v1/households/${id}`, { method: 'DELETE', token });
                n++;
            } catch {
                /* bỏ qua */
            }
        }
        return n;
    };
    const leftover = await cleanupPrefix();
    const t0 = Date.now();
    for (let i = 0; i < N; i++) {
        const h = await api('/v1/households', {
            method: 'POST',
            token,
            body: { name: `${PREFIX}${String(i).padStart(3, '0')}`, address: `Xóm thử ${i % 7}` },
        });
        seeded.push(h.id);
        // mỗi hộ có 1 tín chủ để render được sớ (hộ trống thì engine không sinh sớ)
        await api(`/v1/households/${h.id}/persons`, {
            method: 'POST',
            token,
            body: { fullName: 'Nguyễn Văn Thử', nameRaw: 'Thử', dob: { year: 1960 + (i % 30) }, isHead: true },
        });
    }
    const seedMs = Date.now() - t0;

    const t1 = Date.now();
    const allIds = await api('/v1/households?idsOnly=1', { token });
    const idsMs = Date.now() - t1;

    const browser = await chromium.launch({ channel: 'chrome' });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
            sessionStorage.clear();
        },
        [token, user],
    );
    await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ws-row', { timeout: 30000 });

    const countText = async () => (await page.locator('#ws-count').innerText()).trim();
    const selText = async () => (await page.locator('#ws-seltext').innerText()).trim();

    const out = { seedMs, idsMs, leftover, serverIds: allIds.ids.length, serverTotal: allIds.total };

    // 1) sắp xếp theo tên A→Z
    await page.locator('#ws-sort').selectOption('name');
    await page.waitForTimeout(600);
    const firstNames = await page.locator('.ws-row-name').evaluateAll((els) => els.slice(0, 5).map((e) => e.textContent));
    out.sortedAsc = firstNames;

    await page.locator('#ws-sort').selectOption('name-desc');
    await page.waitForTimeout(600);
    const descNames = await page.locator('.ws-row-name').evaluateAll((els) => els.slice(0, 3).map((e) => e.textContent));
    out.sortedDesc = descNames;

    // 2) lọc "có tín chủ" là mặc định; bỏ lọc để thấy toàn bộ
    const totalHas = await countText();
    await page.locator('#ws-hasp').uncheck();
    await page.waitForTimeout(700);
    const totalAll = await countText();
    await page.locator('#ws-hasp').check();
    await page.waitForTimeout(700);
    out.countAll = totalAll;
    out.countHasPersons = totalHas;

    // 3) chọn tất cả kết quả (bộ lọc hiện tại)
    await page.locator('.ws-pick').first().check();
    await page.waitForTimeout(150);
    await page.locator('#ws-selall').click();
    await page.waitForFunction(() => /Đã chọn \d+/.test(document.querySelector('#ws-seltext')?.textContent || ''), {
        timeout: 15000,
    });
    await page.waitForTimeout(400);
    out.selectedAfterAll = await selText();
    out.totalWithFilter = totalHas;

    // 3b) xem danh sách: đúng số dòng như số đã chọn
    await page.locator('#ws-selview').click();
    await page.waitForSelector('#selview-list table', { timeout: 30000 });
    await page.waitForFunction(
        (n) => document.querySelectorAll('#selview-list tbody tr').length === n,
        Number((totalHas.match(/(\d+)\s*hộ/) || [])[1] || 0),
        { timeout: 60000 },
    );
    out.selViewRows = await page.locator('#selview-list tbody tr').count();
    await page.locator('dialog [data-close]').click();
    await page.waitForTimeout(150);

    // 4) bỏ chọn rồi shift-range 10 hộ
    await page.locator('#ws-selclear').click();
    await page.waitForTimeout(150);
    await page.locator('#ws-hasp').uncheck();
    await page.waitForTimeout(600);
    const picks = page.locator('.ws-pick');
    await picks.nth(0).check();
    await picks.nth(9).click({ modifiers: ['Shift'] });
    await page.waitForTimeout(200);
    out.selectedRange = await selText();

    // 5) chọn hộ có tín chủ để xem sớ: click dòng (không phải checkbox) vẫn mở đúng hộ
    await page.locator('#ws-hasp').check();
    await page.waitForTimeout(700);
    await page.locator('.ws-row .ws-row-main').first().click();
    await page.waitForSelector('#ws-iframe', { timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('#ws-status')?.textContent.includes('sẵn sàng'), {
        timeout: 60000,
    });
    out.previewOk = true;
    out.selectionKeptAfterOpen = await selText();
    out.errors = errors;

    await page.screenshot({ path: 'docs/uat/d1/01-list-520.png' });
    await browser.close();

    // dọn dẹp
    let deleted = 0;
    for (const id of seeded) {
        try {
            await api(`/v1/households/${id}`, { method: 'DELETE', token });
            deleted++;
        } catch {
            /* bỏ qua */
        }
    }
    out.deleted = deleted;
    await cleanupPrefix();
    out.remainingAfterCleanup = (await api('/v1/households?idsOnly=1', { token })).total;

    console.log(JSON.stringify(out, null, 2));

    const problems = [];
    if (out.serverIds !== out.serverTotal) problems.push('idsOnly không trả hết id');
    const num = (t) => Number(String(t).match(/(\d+)\s*hộ/)?.[1] || 0);
    if (!num(out.countAll)) problems.push('không hiện tổng số hộ');
    if (!(num(out.countHasPersons) < num(out.countAll))) problems.push(`lọc "có tín chủ" không thu hẹp (${out.countHasPersons} vs ${out.countAll})`);
    if (!out.selectedAfterAll.includes(String(num(out.totalWithFilter)))) problems.push(`chọn tất cả không đúng số kết quả: ${out.selectedAfterAll} vs ${out.totalWithFilter}`);
    if (!/Đã chọn 10 hộ/.test(out.selectedRange)) problems.push(`shift-range sai: ${out.selectedRange}`);
    if (!out.previewOk) problems.push('không render được sớ');
    if (out.deleted !== N) problems.push(`dọn dẹp thiếu: ${out.deleted}/${N}`);
    if (errors.length) problems.push('lỗi console: ' + errors.join('; '));

    if (problems.length) {
        console.error('FAIL\n - ' + problems.join('\n - '));
        process.exit(2);
    }
    console.log('OK');
};

main().catch((e) => {
    console.error('FAIL', e.message);
    process.exit(1);
});
