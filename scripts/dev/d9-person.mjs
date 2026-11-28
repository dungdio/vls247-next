/**
 * E2E D9 — chi tiết tín chủ: xưng hô trong sớ + tuổi chước, lưu thật và sớ dựng lại.
 *
 * Chạy: node scripts/dev/d9-person.mjs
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
    const people = await j(await fetch(`${BASE}/v1/households/${hh.id}/persons`, { headers: H }));
    const person = (people.items || [])[0];
    if (!person) throw new Error('hộ không có tín chủ');
    const xh = (await j(await fetch(`${BASE}/v1/dict/XungHo`, { headers: H }))).items || [];
    if (!xh.length) throw new Error('thiếu từ điển XungHo');
    const pick = xh.find((d) => String(d.id) !== String(person.xungHoId)) || xh[0];

    const out = { household: hh.name, person: person.nameRaw, before: { xungHoId: person.xungHoId, tuoiChuoc: person.tuoiChuoc } };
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

    const personNow = async () =>
        (await j(await fetch(`${BASE}/v1/households/${hh.id}/persons`, { headers: H }))).items.find(
            (p) => String(p.id) === String(person.id),
        );
    const waitSaved = async (label) => {
        try {
            await page.waitForFunction(() => /Đã (lưu|hoàn tác)/.test(document.querySelector('#ws-save')?.textContent || ''), null, { timeout: 20000 });
        } catch {
            const chip = await page.evaluate(() => document.querySelector('#ws-save')?.textContent || '');
            throw new Error(`${label}: chip="${chip}" errors=${JSON.stringify(errors)} 4xx=${JSON.stringify(http4xx)}`);
        }
    };

    try {
        await page.goto(`${BASE}/#/w/${hh.id}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('.ws-more', { timeout: 20000 });
        await page.waitForFunction(() => /sẵn sàng/.test(document.querySelector('#ws-status')?.textContent || ''), null, { timeout: 30000 });

        await page.click('.ws-more');
        await page.waitForSelector('#p-xungho', { timeout: 10000 });
        out.xungHoOptions = await page.evaluate(() => document.querySelectorAll('#p-xungho option').length);

        await page.selectOption('#p-xungho', String(pick.id));
        await waitSaved('lưu xưng hô');
        const afterXh = await personNow();
        out.xungHoId = afterXh.xungHoId;
        out.xungHoLabel = pick.qn || pick.nom;
        out.xungHoSaved = String(afterXh.xungHoId || '') === String(pick.id);

        const newTuoi = String((Number(afterXh.tuoiChuoc) || 0) + 7);
        await page.fill('#p-tuoi', newTuoi);
        await page.locator('#p-tuoi').blur();
        await waitSaved('lưu tuổi chước');
        const afterTuoi = await personNow();
        out.tuoiChuoc = afterTuoi.tuoiChuoc;
        out.tuoiSaved = Number(afterTuoi.tuoiChuoc) === Number(newTuoi);

        // hoàn tác cả 2
        await page.click('[data-close]');
        await page.evaluate(() => document.activeElement?.blur());
        await page.click('#ws-status');
        await page.keyboard.press('Control+z');
        await page.waitForTimeout(900);
        await page.keyboard.press('Control+z');
        await waitSaved('hoàn tác');
        const undone = await personNow();
        out.undone = { xungHoId: undone.xungHoId, tuoiChuoc: undone.tuoiChuoc };
        out.undoOk =
            String(undone.xungHoId || '') === String(person.xungHoId || '') && Number(undone.tuoiChuoc) === Number(person.tuoiChuoc);

        await page.click('.ws-more');
        await page.waitForSelector('#p-xungho', { timeout: 10000 });
        await page.screenshot({ path: 'docs/uat/d9/01-person-sheet.png' });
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
