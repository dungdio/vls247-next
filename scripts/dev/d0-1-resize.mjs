/**
 * D0.1: kiểm tay kéo đổi bề rộng phần chi tiết hộ (grip nằm giữa chi tiết hộ và bản sớ).
 * Đo thật: kéo chuột 80px, kéo bằng bàn phím, và kiểm danh sách hộ không đổi bề rộng.
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';

const login = async () => {
    const r = await fetch(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'uat@vlso247.test', password: 'UatTest2026!' }),
    });
    return r.json();
};

const w = async (page, sel) => {
    const box = await page.locator(sel).boundingBox();
    return box ? Math.round(box.width) : null;
};

const main = async () => {
    const { token, user } = await login();
    const browser = await chromium.launch({ channel: 'chrome' });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(
        ([t, u]) => {
            localStorage.setItem('vls.token', t);
            localStorage.setItem('vls.user', JSON.stringify(u));
        },
        [token, user],
    );
    await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ws-row', { timeout: 20000 });
    await page.locator('.ws-row').first().click();
    await page.waitForSelector('#ws-iframe', { timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('#ws-status')?.textContent.includes('sẵn sàng'), {
        timeout: 60000,
    });

    const before = {
        list: await w(page, '.ws-list'),
        mid: await w(page, '.ws-mid'),
        stage: await w(page, '.ws-stage'),
        preview: await w(page, '#ws-iframe'),
    };

    const grip = await page.locator('#ws-grip').boundingBox();
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(grip.x + grip.width / 2 + 80, grip.y + grip.height / 2, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(200);

    const afterDrag = {
        list: await w(page, '.ws-list'),
        mid: await w(page, '.ws-mid'),
        stage: await w(page, '.ws-stage'),
        preview: await w(page, '#ws-iframe'),
    };

    await page.locator('#ws-grip').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(150);
    const afterKeys = { mid: await w(page, '.ws-mid'), stage: await w(page, '.ws-stage') };

    const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1 || document.querySelector('.ws-stage').scrollWidth > document.querySelector('.ws-stage').clientWidth + 1,
    );

    const out = { before, afterDrag, afterKeys, overflowX: overflow, errors };
    console.log(JSON.stringify(out, null, 2));

    const problems = [];
    if (Math.abs(afterDrag.list - before.list) > 1) problems.push('bề rộng danh sách hộ bị đổi khi kéo');
    if (Math.abs(afterDrag.mid - before.mid - 80) > 6) problems.push(`kéo 80px nhưng chi tiết hộ đổi ${afterDrag.mid - before.mid}px`);
    if (!(afterDrag.stage < before.stage)) problems.push('không có vùng sớ nở ra khi chi tiết hộ hẹp lại');
    if (afterDrag.preview < 200) problems.push('preview quá nhỏ sau khi kéo');
    if (Math.abs(afterKeys.mid - (afterDrag.mid - 32)) > 6) problems.push('bàn phím không đổi bề rộng 16px/lần');
    if (overflow) problems.push('tràn ngang');
    if (errors.length) problems.push('lỗi console: ' + errors.join('; '));

    await browser.close();
    if (problems.length) {
        console.error('FAIL\n - ' + problems.join('\n - '));
        process.exit(2);
    }
    console.log('OK');
};

main().catch((e) => {
    console.error('FAIL', e);
    process.exit(1);
});
