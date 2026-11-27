/**
 * Kiểm bố cục D0 bằng số đo DOM (không dựa vào ảnh chụp).
 * Chạy: node scripts/dev/d0-layout-probe.mjs
 */
import { chromium } from 'playwright';

const BASE = process.env.VLS_BASE || 'http://127.0.0.1:3110';

const login = async () => {
    const r = await fetch(`${BASE}/v1/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'uat@vlso247.test', password: 'UatTest2026!' }),
    });
    if (!r.ok) throw new Error(`login ${r.status}`);
    return r.json();
};

const main = async () => {
    const { token, user } = await login();
    const browser = await chromium.launch({ channel: 'chrome' });
    for (const vp of [
        { width: 1920, height: 1080 },
        { width: 1440, height: 900 },
        { width: 1366, height: 768 },
        { width: 1280, height: 800 },
        { width: 1024, height: 768 },
    ]) {
        const ctx = await browser.newContext({ viewport: vp, serviceWorkers: 'block' });
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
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
        await page.waitForFunction(
            () => {
                const f = document.querySelector('#ws-iframe');
                return !!(f && f.contentDocument && f.contentDocument.getElementById('vlscontent'));
            },
            { timeout: 60000 },
        );
        await page.waitForTimeout(300);

        const m = await page.evaluate(() => {
            const box = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x) };
            };
            const f = document.querySelector('#ws-iframe');
            const doc = f && f.contentDocument;
            const vls = doc && doc.getElementById('vlscontent');
            let bg = null;
            let inner = null;
            if (vls) {
                const cs = doc.defaultView.getComputedStyle(vls);
                bg = (cs.backgroundImage || '').slice(0, 40);
                const pr = vls.getBoundingClientRect();
                inner = { w: Math.round(pr.width), h: Math.round(pr.height), scrollH: vls.scrollHeight };
            }
            const stage = document.querySelector('.ws-stage');
            const bb = (sel) => {
                const el = document.querySelector(sel);
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { w: Math.round(r.width), x: Math.round(r.x) };
            };
            return {
                viewport: { w: innerWidth, h: innerHeight },
                shell: bb('.shell'),
                body: bb('.shell .body'),
                side: bb('.shell .side'),
                mainEl: bb('.shell .main'),
                ws: bb('.ws'),
                list: box('.ws-list'),
                mid: box('.ws-mid'),
                stage: box('.ws-stage'),
                iframe: box('#ws-iframe'),
                docOverflowX: document.documentElement.scrollWidth > innerWidth + 1,
                stageOverflowX: stage ? stage.scrollWidth > stage.clientWidth + 1 : null,
                status: document.querySelector('#ws-status')?.textContent?.trim() || null,
                info: document.querySelector('#ws-stage-info')?.textContent?.trim() || null,
                paperBgApplies: bg ? bg.startsWith('url("data:image/jpeg') : false,
                paperBgPrefix: bg,
                engineDoc: inner,
                pdfDisabled: null,
                printDisabled: document.querySelector('#ws-print')?.disabled ?? null,
                printTitle: document.querySelector('#ws-print')?.title || null,
                pdfText: document.querySelector('#ws-pdf')?.textContent?.trim(),
                navCount: document.querySelectorAll('.nav a, nav a').length,
                fontFamily: getComputedStyle(document.body).fontFamily.split(',')[0],
            };
        });
        m.errors = errors;
        console.log(JSON.stringify(m, null, 2));
        await ctx.close();
    }
    await browser.close();
};

main().catch((e) => {
    console.error('FAIL', e);
    process.exit(1);
});
