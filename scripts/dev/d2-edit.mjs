/**
 * E2E D2 — sửa hộ/tín chủ tại chỗ, tự lưu, hoàn tác.
 *
 * Kiểm bằng chứng thật (không mock):
 *  - sửa họ tên trong bảng → DB đổi (đọc lại qua API) + sớ đổi (so HTML render server-side),
 *  - Ctrl+Z trả về giá trị cũ (UI + DB), Ctrl+Shift+Z làm lại,
 *  - thêm tín chủ, nhập năm sinh chỉ nhận số, đổi giới tính lưu được,
 *  - xoá hộ test cuối bài.
 *
 * Chạy: node scripts/dev/d2-edit.mjs
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const TPL = Number(process.env.VLS_TPL || 504);

const out = {};
const h = (token) => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' });
const j = async (r) => {
    const t = await r.text();
    try {
        return JSON.parse(t);
    } catch {
        throw new Error(`${r.status}: ${t.slice(0, 200)}`);
    }
};

async function main() {
    const login = await j(await fetch(`${BASE}/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) }));
    const token = login.token;
    const H = h(token);

    const hh = await j(await fetch(`${BASE}/v1/households`, { method: 'POST', headers: H, body: JSON.stringify({ name: 'ZZD2 Hộ test' }) }));
    const hhId = hh.id;
    const p1 = await j(await fetch(`${BASE}/v1/households/${hhId}/persons`, { method: 'POST', headers: H, body: JSON.stringify({ fullName: 'Nguyễn Văn An', isHead: true, printable: true }) }));
    const p2 = await j(await fetch(`${BASE}/v1/households/${hhId}/persons`, { method: 'POST', headers: H, body: JSON.stringify({ fullName: 'Trần Thị Bình', printable: true }) }));
    out.created = { hhId, persons: 2 };

    const persons = async () => (await j(await fetch(`${BASE}/v1/households/${hhId}/persons`, { headers: H }))).items || [];
    const previewHtml = async () =>
        (await j(await fetch(`${BASE}/v1/render/preview`, { method: 'POST', headers: H, body: JSON.stringify({ templateId: TPL, householdId: hhId, lang: 'qn' }) }))).html || '';
    const nameOfFirst = async () => (await persons())[0]?.nameRaw || '';

    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await (
        await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    ).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    // Đăng nhập sẵn cho UI bằng token API vừa lấy (không lái form login cho nhanh).
    await page.addInitScript(
        ({ token, user }) => {
            try {
                localStorage.setItem('vls.token', token);
                localStorage.setItem('vls.user', JSON.stringify(user));
            } catch {}
        },
        { token, user: login.user || {} },
    );

    await page.goto(`${BASE}/#/w/${hhId}`, { waitUntil: 'domcontentloaded' });
    try {
        await page.waitForSelector('#ws-hh-name', { timeout: 20000 });
    } catch (e) {
        out.debugErrors = errors;
        out.debugMid = (await page.evaluate(() => document.querySelector('#ws-mid-body')?.innerHTML?.slice(0, 400))) || 'NONE';
        out.debugStatus = await page.evaluate(() => document.querySelector('#ws-status')?.textContent);
        console.log(JSON.stringify(out, null, 2));
        throw e;
    }
    await page.waitForFunction(() => document.querySelectorAll('.ws-edit-name').length >= 2, null, { timeout: 20000 });

    const nameInput = page.locator('.ws-edit-name').first();
    out.uiNameBefore = await nameInput.inputValue();
    const htmlBefore = await previewHtml();

    // 1) sửa họ tên → tự lưu
    await nameInput.click();
    await nameInput.fill('Nguyễn Văn Ân');
    await page.waitForFunction(() => (document.querySelector('#ws-save')?.textContent || '').startsWith('Đã lưu'), null, { timeout: 20000 });
    out.savedChip = (await page.locator('#ws-save').textContent())?.trim();
    out.dbNameAfterEdit = await nameOfFirst();
    const htmlAfter = await previewHtml();
    out.previewChanged = htmlBefore !== htmlAfter;
    out.previewLen = [htmlBefore.length, htmlAfter.length];

    // 2) Ctrl+Z → về giá trị cũ
    await page.locator('.ws-stage').click({ position: { x: 40, y: 40 } });
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => (document.querySelector('.ws-edit-name')?.value || '') === 'Nguyễn Văn An', null, { timeout: 20000 });
    await page.waitForFunction(() => (document.querySelector('#ws-save')?.textContent || '').includes('hoàn tác'), null, { timeout: 20000 });
    out.undoChip = (await page.locator('#ws-save').textContent())?.trim();
    out.dbNameAfterUndo = await nameOfFirst();

    // 3) Ctrl+Shift+Z → làm lại
    await page.keyboard.press('Control+Shift+z');
    await page.waitForFunction(() => (document.querySelector('.ws-edit-name')?.value || '') === 'Nguyễn Văn Ân', null, { timeout: 20000 });
    out.redoValue = await page.locator('.ws-edit-name').first().inputValue();
    out.dbNameAfterRedo = await nameOfFirst();

    // trả về trạng thái đầu
    await page.keyboard.press('Control+z');
    await page.waitForFunction(() => (document.querySelector('.ws-edit-name')?.value || '') === 'Nguyễn Văn An', null, { timeout: 20000 });

    // 4) năm sinh chỉ nhận số
    const yearInput = page.locator('.ws-edit-year').first();
    await yearInput.click();
    await yearInput.fill('');
    await yearInput.type('ab19cd85x');
    out.yearSanitized = await yearInput.inputValue();
    await page.waitForFunction(() => (document.querySelector('#ws-save')?.textContent || '').startsWith('Đã lưu'), null, { timeout: 20000 });
    out.dbYearAfter = (await persons())[0]?.dob?.year;

    // 5) giới tính
    const sel = page.locator('.ws-edit[data-field="gioiTinhId"]').first();
    const optVal = await sel.locator('option').nth(1).getAttribute('value');
    if (optVal) {
        await sel.selectOption(optVal);
        await page.waitForFunction(() => (document.querySelector('#ws-save')?.textContent || '').startsWith('Đã lưu'), null, { timeout: 20000 });
        out.dbGenderAfter = (await persons())[0]?.gioiTinhId;
        out.genderSet = String(out.dbGenderAfter || '') === String(optVal);
    }

    // 6) thêm tín chủ
    const rowsBefore = await page.locator('.ws-edit-name').count();
    await page.click('#ws-addperson');
    await page.waitForFunction((n) => document.querySelectorAll('.ws-edit-name').length === n + 1, rowsBefore, { timeout: 20000 });
    out.rowsBefore = rowsBefore;
    out.rowsAfter = await page.locator('.ws-edit-name').count();
    out.personsInDb = (await persons()).length;

    out.errors = errors;
    await page.screenshot({ path: 'docs/uat/d2/01-edit-inline.png' }).catch(() => {});

    await browser.close();

    // dọn: xoá tín chủ thêm + hộ test
    for (const p of await persons()) {
        await fetch(`${BASE}/v1/persons/${p.id}?rev=${p.rev || 0}&force=true`, { method: 'DELETE', headers: H });
    }
    await fetch(`${BASE}/v1/households/${hhId}?force=true`, { method: 'DELETE', headers: H });
    out.cleaned = true;

    console.log(JSON.stringify(out, null, 2));
    const ok =
        out.previewChanged === true &&
        out.dbNameAfterEdit === 'Nguyễn Văn Ân' &&
        out.dbNameAfterUndo === 'Nguyễn Văn An' &&
        out.redoValue === 'Nguyễn Văn Ân' &&
        out.yearSanitized === '1985' &&
        out.rowsAfter === out.rowsBefore + 1 &&
        (out.genderSet === undefined || out.genderSet === true) &&
        errors.length === 0;
    console.log(ok ? 'OK d2-edit' : 'FAIL d2-edit');
    process.exit(ok ? 0 : 1);
}

main().catch((e) => {
    console.error('FAIL', e.message);
    process.exit(1);
});
