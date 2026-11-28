/**
 * E2E D8 — chọn Nơi cúng + Ngạch sớ cho hộ, lưu thật và sớ render lại.
 *
 * Kiểm: chọn trong UI → API ceremony đổi → preview đổi; chọn lại giá trị cũ → hoàn tác bằng Ctrl+Z.
 * Chạy: node scripts/dev/d8-context.mjs
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';

const hdr = (token) => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' });
const j = async (r) => {
    const t = await r.text();
    try {
        return JSON.parse(t);
    } catch {
        throw new Error(`${r.status()}: ${t.slice(0, 200)}`);
    }
};

async function main() {
    const login = await j(
        await fetch(`${BASE}/v1/auth/login`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ email: EMAIL, password: PASS }),
        }),
    );
    const token = login.token;
    const H = hdr(token);

    const list = await j(await fetch(`${BASE}/v1/households?hasPersons=1&sort=updated&limit=20`, { headers: H }));
    const hh = (list.items || [])[0];
    if (!hh) throw new Error('không có hộ nào có tín chủ để test');

    const dict = async (kind) => (await j(await fetch(`${BASE}/v1/dict/${kind}`, { headers: H }))).items || [];
    const noi = await dict('NoiCung');
    const ngach = await dict('NgachSo');
    if (!noi.length || !ngach.length) throw new Error('thiếu từ điển NoiCung/NgachSo');

    const before = await j(await fetch(`${BASE}/v1/households/${hh.id}/ceremony`, { headers: H }));
    const pvBefore = await j(
        await fetch(`${BASE}/v1/render/preview`, {
            method: 'POST',
            headers: H,
            body: JSON.stringify({ templateId: 504, householdId: hh.id, lang: 'qn' }),
        }),
    ).catch(() => ({ html: '' }));

    const pickNoi = noi.find((d) => String(d.id) !== String(before.noiCungId)) || noi[0];
    const pickNgach = ngach.find((d) => String(d.id) !== String((before.ngachSoIds || [])[0])) || ngach[0];

    const out = { household: hh.name, before: { noiCungId: before.noiCungId, ngachSoIds: before.ngachSoIds } };
    const errors = [];
    const http4xx = [];

    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('response', (r) => {
        if (r.status() >= 400) http4xx.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
    });
    await page.addInitScript(
        ({ token, user }) => {
            try {
                localStorage.setItem('vls.token', token);
                localStorage.setItem('vls.user', JSON.stringify(user));
            } catch {}
        },
        { token, user: login.user || {} },
    );

    const waitSaved = async (label) => {
        try {
            await page.waitForFunction(() => /Đã (lưu|hoàn tác|hoàn tác xong)/.test(document.querySelector('#ws-save')?.textContent || ''), null, { timeout: 20000 });
        } catch (e) {
            const chip = await page.evaluate(() => document.querySelector('#ws-save')?.textContent || '');
            throw new Error(`${label}: chip="${chip}" errors=${JSON.stringify(errors)} http4xx=${JSON.stringify(http4xx)}`);
        }
    };

    try {
        await page.goto(`${BASE}/#/w/${hh.id}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#ws-cere-noi', { timeout: 20000 });
        await page.waitForFunction(() => /sẵn sàng/.test(document.querySelector('#ws-status')?.textContent || ''), null, { timeout: 30000 });

        out.optionCounts = await page.evaluate(() => ({
            noi: document.querySelectorAll('#ws-cere-noi option').length,
            ngach: document.querySelectorAll('#ws-cere-ngach option').length,
        }));

        await page.selectOption('#ws-cere-noi', String(pickNoi.id));
        await waitSaved('lưu nơi cúng');
        const afterNoi = await j(await fetch(`${BASE}/v1/households/${hh.id}/ceremony`, { headers: H }));
        out.noiCungId = afterNoi.noiCungId;
        out.noiSaved = String(afterNoi.noiCungId) === String(pickNoi.id);
        out.noiLabel = pickNoi.qn || pickNoi.nom;

        await page.selectOption('#ws-cere-ngach', String(pickNgach.id));
        await waitSaved('lưu ngạch sớ');
        const afterNgach = await j(await fetch(`${BASE}/v1/households/${hh.id}/ceremony`, { headers: H }));
        out.ngachSoIds = afterNgach.ngachSoIds;
        out.ngachSaved = String((afterNgach.ngachSoIds || [])[0] || '') === String(pickNgach.id);
        out.ngachLabel = pickNgach.qn || pickNgach.nom;

        // sớ phải dựng lại theo ngữ cảnh mới
        await page.waitForTimeout(1800);
        const pvAfter = await j(
            await fetch(`${BASE}/v1/render/preview`, {
                method: 'POST',
                headers: H,
                body: JSON.stringify({ templateId: 504, householdId: hh.id, lang: 'qn' }),
            }),
        );
        out.previewChanged = Boolean(pvBefore.html) && pvAfter.html !== pvBefore.html;
        out.htmlBefore = (pvBefore.html || '').length;
        out.htmlAfter = (pvAfter.html || '').length;

        // hoàn tác cả 2 thay đổi
        await page.evaluate(() => document.activeElement?.blur());
        await page.click('#ws-status');
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(900);
        await page.keyboard.press('Control+z');
        await waitSaved('hoàn tác');
        const undone = await j(await fetch(`${BASE}/v1/households/${hh.id}/ceremony`, { headers: H }));
        out.undone = { noiCungId: undone.noiCungId, ngachSoIds: undone.ngachSoIds };
        out.undoOk =
            String(undone.noiCungId || '') === String(before.noiCungId || '') &&
            String((undone.ngachSoIds || [])[0] || '') === String((before.ngachSoIds || [])[0] || '');

        await page.screenshot({ path: 'docs/uat/d8/01-context.png' });
    } finally {
        out.http4xx = http4xx;
        out.errors = errors;
        await browser.close();
        console.log(JSON.stringify(out, null, 2));
    }
}

main().catch((e) => {
    console.error('FAIL', e?.message || e);
    process.exit(1);
});
