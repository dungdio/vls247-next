// D6 E2E: sửa ngày cúng + giờ cúng tại panel giữa, tự lưu, hoàn tác, sớ render lại.
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const ensure = (c, m) => {
    if (!c) throw new Error(`FAIL: ${m}`);
};

async function api(token, path, init = {}) {
    const res = await fetch(`${BASE}${path}`, {
        ...init,
        headers: {
            'content-type': 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
            ...(init.headers || {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const t = await res.text();
    let b = null;
    try {
        b = t ? JSON.parse(t) : null;
    } catch {
        b = t;
    }
    return { status: res.status, body: b };
}

const main = async () => {
    const login = await api('', '/v1/auth/login', { method: 'POST', body: { email: EMAIL, password: PASS } });
    ensure(login.status === 200, `login ${login.status}`);
    const token = login.body.token;

    const list = await api(token, '/v1/households?limit=50&hasPersons=1&sort=updated');
    const hh = list.body.items[0];
    ensure(hh, 'không có hộ');

    const before = (await api(token, `/v1/households/${hh.id}/ceremony`)).body;
    const pvBefore = await api(token, '/v1/render/preview', { method: 'POST', body: { templateId: 15, householdId: hh.id, lang: 'songngu' } });
    ensure(pvBefore.status === 200, `preview trước ${pvBefore.status}`);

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
    await page.waitForSelector('#ws-cere-date', { timeout: 45000 });
    await page.waitForFunction(() => document.querySelector('#ws-status')?.textContent?.includes('sẵn sàng'), null, { timeout: 60000 });
    const pvBeforeHtml = await page.evaluate(() => document.querySelector('#ws-iframe').srcdoc?.length || 0);

    // chọn ngày khác ngày đang có, để phép thử luôn có thay đổi thật
    const NEW_DATE = before.ngayCung === '2026-12-09' ? '2026-12-08' : '2026-12-09';
    const waitSaved = async (label) => {
        try {
            await page.waitForFunction(() => /Đã lưu/.test(document.querySelector('#ws-save')?.textContent || ''), null, { timeout: 20000 });
        } catch {
            const chip = await page.evaluate(() => document.querySelector('#ws-save')?.textContent || '');
            throw new Error(`${label}: chip="${chip}" errors=${errors.join(' | ')}`);
        }
    };
    await page.fill('#ws-cere-date', NEW_DATE);
    await page.dispatchEvent('#ws-cere-date', 'change');
    await waitSaved('lưu ngày cúng');

    const afterDate = (await api(token, `/v1/households/${hh.id}/ceremony`)).body;
    ensure(afterDate.ngayCung === NEW_DATE, `ngày cúng chưa lưu: ${afterDate.ngayCung}`);

    await page.fill('#ws-cere-time', '9h sáng');
    await page.dispatchEvent('#ws-cere-time', 'change');
    await waitSaved('lưu giờ cúng');
    const afterTime = (await api(token, `/v1/households/${hh.id}/ceremony`)).body;
    ensure(afterTime.gioCung === '9h sáng', `giờ cúng chưa lưu: ${afterTime.gioCung}`);

    // sớ phải render lại với ngày mới
    await page.waitForTimeout(1600);
    const pvAfter = await api(token, '/v1/render/preview', { method: 'POST', body: { templateId: 15, householdId: hh.id, lang: 'songngu' } });
    ensure(pvAfter.status === 200, `preview sau ${pvAfter.status}`);
    const changed = pvAfter.body.html !== pvBefore.body.html;
    ensure(changed, 'sớ không đổi sau khi sửa ngày cúng');

    // hoàn tác: 2 bước (giờ cúng rồi ngày cúng), bỏ focus khỏi ô nhập để phím tắt toàn cục bắt được
    await page.evaluate(() => document.activeElement?.blur());
    await page.click('#ws-status', { force: true }).catch(() => {});
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(800);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(1200);
    const undone = (await api(token, `/v1/households/${hh.id}/ceremony`)).body;
    ensure(undone.ngayCung === before.ngayCung, `hoàn tác chưa trả ngày cũ: ${undone.ngayCung} vs ${before.ngayCung}`);

    await page.screenshot({ path: 'docs/uat/d6/01-ceremony.png' });
    await browser.close();
    ensure(errors.length === 0, `console errors: ${errors.join(' | ')}`);

    console.log(
        JSON.stringify(
            {
                household: hh.name,
                beforeDate: before.ngayCung,
                afterDate: afterDate.ngayCung,
                gioCung: afterTime.gioCung,
                previewChanged: changed,
                htmlBefore: pvBeforeHtml,
                undoneDate: undone.ngayCung,
                errors,
            },
            null,
            2,
        ),
    );
    console.log('OK d6-ceremony');
};

main().catch((e) => {
    console.error(e?.message || e);
    process.exit(1);
});
