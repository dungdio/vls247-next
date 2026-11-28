// D4 E2E: sửa chữ trên lá sớ của MỘT hộ (override), rồi bỏ sửa đổi.
// Kiểm bằng API (override + preview HTML), không mock.
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const MARK = `ZZD4${Date.now() % 100000}`;

const ensure = (cond, msg) => {
    if (!cond) throw new Error(`FAIL: ${msg}`);
};

async function api(token, path, init = {}) {
    const res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${token}`,
            ...(init.headers || {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    let body = null;
    try {
        body = text ? JSON.parse(text) : null;
    } catch {
        body = text;
    }
    return { status: res.status, body };
}

const main = async () => {
    const login = await api('', '/v1/auth/login', { method: 'POST', body: { email: EMAIL, password: PASS } });
    ensure(login.status === 200, `login ${login.status}`);
    const token = login.body.token;

    const list = await api(token, '/v1/households?limit=50&hasPersons=1&sort=updated');
    ensure(list.status === 200 && list.body.items.length, 'không có hộ có tín chủ');
    const hh = list.body.items[0];

    const tpls = await api(token, '/v1/templates?limit=50&q=Phúc Thọ');
    const tpl = tpls.body.items.find((t) => t.lang === 'songngu') || tpls.body.items[0];
    ensure(tpl, 'không có mẫu Phúc Thọ');

    // trạng thái đầu: không còn override cũ của lần chạy trước
    await api(token, `/v1/households/${hh.id}/overrides/${tpl.id}`, { method: 'DELETE' });

    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
        },
        [token, login.body.user || { email: EMAIL }],
    );

    await page.goto(`${BASE}/#/w/${hh.id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ws-tpl', { timeout: 45000 });
    await page.selectOption('#ws-tpl', String(tpl.id));
    await page.waitForSelector('#ws-edit:not([disabled])', { timeout: 45000 });
    await page.click('#ws-edit');
    await page.waitForSelector('#c-list .ws-cell', { timeout: 30000 });

    const infoText = (await page.textContent('#c-info'))?.trim();
    const rowCount = await page.locator('#c-list .ws-cell').count();
    ensure(rowCount > 0, 'sheet không có ô sửa được');

    const net = [];
    page.on('response', async (res) => {
        const u = res.url();
        if (u.includes('/overrides/')) net.push(`${res.request().method()} ${res.status()} ${u.replace(BASE, '')}`);
    });

    const count = await page.locator('#c-list .ws-cell').count();
    let target = -1;
    for (let i = 0; i < count; i++) {
        const v = await page.locator('#c-list .ws-cell').nth(i).locator('.ws-cell-qn').inputValue();
        if (v.trim()) { target = i; break; }
    }
    ensure(target >= 0, 'không có ô có chữ để sửa');
    const first = page.locator('#c-list .ws-cell').nth(target);
    const idx = await first.getAttribute('data-idx');
    const qnBox = first.locator('.ws-cell-qn');
    await qnBox.fill(MARK);
    const saveDisabled = await page.locator('#c-save').isDisabled();
    const draftCell = await first.getAttribute('class');
    await page.click('#c-save');
    await page.waitForTimeout(1200);
    if (process.env.VLS_D4_DEBUG === '1') console.log({ idx, saveDisabled, draftCell, net });

    const ov = await api(token, `/v1/households/${hh.id}/overrides/${tpl.id}`);
    const after = ov.body?.cells?.[idx]?.content?.update?.after || {};
    ensure(after.qn === MARK, `override không lưu (nhận ${JSON.stringify(after)})`);

    // Engine viết hoa mặt quốc ngữ (capitalismWord) nên phải so không phân biệt hoa/thường.
    const hasMark = (html) => String(html).toLowerCase().includes(MARK.toLowerCase());

    const prev = await api(token, '/v1/render/preview', {
        method: 'POST',
        body: { templateId: Number(tpl.id), householdId: hh.id, lang: 'songngu' },
    });
    ensure(prev.status === 200, `preview ${prev.status}`);
    ensure(hasMark(prev.body.html), 'preview không chứa chữ đã sửa');

    // mở lại: giá trị phải được nạp từ override
    await page.waitForSelector('#ws-edit:not([disabled])');
    await page.click('#ws-edit');
    await page.waitForSelector('#c-list .ws-cell');
    const persisted = await page.locator(`.ws-cell[data-idx="${idx}"] .ws-cell-qn`).inputValue();
    ensure(persisted === MARK, `mở lại không thấy chữ đã sửa (${persisted})`);

    // bỏ sửa đổi
    await page.click('#c-reset');
    await page.waitForTimeout(900);
    const ov2 = await api(token, `/v1/households/${hh.id}/overrides/${tpl.id}`);
    ensure(!Object.keys(ov2.body?.cells || {}).length, 'override vẫn còn sau khi bỏ');

    const prev2 = await api(token, '/v1/render/preview', {
        method: 'POST',
        body: { templateId: Number(tpl.id), householdId: hh.id, lang: 'songngu' },
    });
    ensure(!hasMark(prev2.body.html), 'preview vẫn còn chữ đã sửa sau khi bỏ');

    await page.screenshot({ path: 'docs/uat/d4/01-cells-sheet.png', fullPage: false });
    await browser.close();

    console.log(
        JSON.stringify(
            {
                household: hh.name,
                template: `${tpl.id} ${tpl.name}`,
                infoText,
                rowCount,
                editedCell: idx,
                overrideSaved: after.qn === MARK,
                previewHasMarker: true,
                persisted,
                cleaned: !Object.keys(ov2.body?.cells || {}).length,
                errors,
            },
            null,
            2,
        ),
    );
    ensure(errors.length === 0, `console errors: ${errors.join(' | ')}`);
    console.log('OK d4-cells');
};

main().catch((e) => {
    console.error(e?.message || e);
    process.exit(1);
});
