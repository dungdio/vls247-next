/**
 * E2E D7 — CRUD cơ bản trong bàn làm việc: tạo hộ, thêm tín chủ, xoá tín chủ, xoá hộ.
 *
 * Kiểm bằng chứng thật: thao tác trên UI, xác nhận lại qua API (DB).
 *
 * Chạy: node scripts/dev/d7-crud.mjs
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';
const EMAIL = process.env.VLS_EMAIL || 'uat@vlso247.test';
const PASS = process.env.VLS_PASS || 'UatTest2026!';
const NAME = `ZZD7 Hộ ${Date.now().toString().slice(-6)}`;

const out = { name: NAME };
const hdr = (token) => ({ authorization: `Bearer ${token}`, 'content-type': 'application/json' });
const j = async (r) => {
    const t = await r.text();
    try {
        return JSON.parse(t);
    } catch {
        throw new Error(`${r.status}: ${t.slice(0, 200)}`);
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
    const findByName = async () => {
        const q = await j(await fetch(`${BASE}/v1/households?q=${encodeURIComponent(NAME)}&hasPersons=0`, { headers: H }));
        return q.items?.[0] || null;
    };

    const browser = await chromium.launch({ channel: 'chrome' });
    const page = await (
        await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })
    ).newPage();
    const errors = [];
    const http4xx = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('response', (r) => {
        if (r.status() >= 400) http4xx.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
    });
    page.on('dialog', async (d) => {
        if (d.type() === 'prompt') await d.accept(NAME);
        else await d.accept();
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

    let createdId = null;
    try {
        await page.goto(`${BASE}/#/w`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#ws-newhh', { timeout: 20000 });

        // 1) tạo hộ mới
        await page.click('#ws-newhh');
        await page.waitForFunction((n) => [...document.querySelectorAll('.ws-row')].some((r) => r.textContent.includes(n)), NAME, { timeout: 20000 });
        const created = await findByName();
        createdId = created?.id || null;
        out.createdId = createdId;
        out.hhCreated = Boolean(createdId);

        // 2) thêm tín chủ
        await page.waitForSelector('#ws-addperson', { timeout: 20000 });
        await page.click('#ws-addperson');
        await page.waitForFunction(() => document.querySelectorAll('.ws-edit-name').length === 1, null, { timeout: 20000 });
        const afterAdd = await j(await fetch(`${BASE}/v1/households/${createdId}/persons`, { headers: H }));
        out.personAdded = (afterAdd.items || []).length === 1;

        // 3) xoá tín chủ
        await page.click('.ws-del');
        await page.waitForFunction(() => document.querySelectorAll('.ws-edit-name').length === 0, null, { timeout: 20000 });
        const afterDel = await j(await fetch(`${BASE}/v1/households/${createdId}/persons`, { headers: H }));
        out.personDeleted = (afterDel.items || []).length === 0;

        // 4) xoá hộ
        await page.click('#ws-delhh');
        await page.waitForFunction(() => document.querySelector('#ws-status')?.textContent?.includes('Chọn một hộ'), null, { timeout: 20000 });
        // xoá mềm: GET theo id vẫn trả 200 (cố ý, dữ liệu tham chiếu còn), nên kiểm bằng danh sách
        out.hhDeleted = (await findByName()) === null;
        const gone = await fetch(`${BASE}/v1/households/${createdId}`, { headers: H });
        out.afterDeleteStatus = gone.status;
        out.afterDeleteActive = (await j(gone)).active;
        await page.screenshot({ path: 'docs/uat/d7/01-crud.png' });
    } finally {
        // dọn sạch nếu còn
        const left = await findByName();
        if (left) {
            const persons = await j(await fetch(`${BASE}/v1/households/${left.id}/persons`, { headers: H }));
            for (const p of persons.items || []) {
                await fetch(`${BASE}/v1/persons/${p.id}?force=true&rev=${p.rev ?? 0}`, { method: 'DELETE', headers: H });
            }
            await fetch(`${BASE}/v1/households/${left.id}?force=true`, { method: 'DELETE', headers: H });
        }
        out.leftover = Boolean(await findByName());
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
