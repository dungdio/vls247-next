/*
 * P2.2 — PDF đúng khổ giấy in thật, font Hán Nôm nhúng.
 *
 * Chứng minh:
 *   1. POST /v1/render/pdf trả PDF thật (magic %PDF) cho mẫu + hộ có dữ liệu
 *   2. MediaBox = đúng khổ mm yêu cầu (A3s 470x300mm, A2 600x420mm) — sai số < 1pt
 *   3. Font được NHÚNG vào PDF (có /FontFile2) — không phụ thuộc font cài trên máy
 *   4. Tenant khác không in được template của mình (404)
 *
 * Cần: mongod 127.0.0.1:7102 (vls2), VLS_FONTS_DIR, Chromium của Playwright.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');
const { renderPdf, readMediaBox, mmToPt, closePdfRenderer } = await import('../../packages/api/src/pdf.mjs');

const fontsDir = process.env.VLS_FONTS_DIR;
const mongoUri = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';

const TEMPLATE_ID = 1; // Hà Bá Thủy Quan, songngu/tradition
const HOUSEHOLD_ID = '5e77f928cbd52004309293d1'; // hộ 8 tín chủ, dùng cho golden

test('pdf: đúng khổ mm, font nhúng, cách ly tenant', {
    skip: !fontsDir ? 'cần VLS_FONTS_DIR' : false,
}, async (t) => {
    const access = await engine.createModelsAccess({ uri: mongoUri });
    await engine.init({ access });
    const db = await connect(mongoUri);
    const app = buildApp({
        db, engine, jwtSecret: 'pdf-secret',
        makePdf: (html, opts) => renderPdf(html, { ...opts, fontsDir }),
    });
    await app.ready();

    const token = app.jwt.sign({ sub: 'pdf', email: 'pdf@test.local', tenantId: 'legacy', role: 'owner' });
    const auth = { authorization: `Bearer ${token}` };
    const otherToken = app.jwt.sign({ sub: 'x', email: 'x@test.local', tenantId: 't_pdfother', role: 'owner' });

    await t.test('A3s: MediaBox 470x300mm, PDF thật, font nhúng', async () => {
        const res = await app.inject({
            method: 'POST', url: '/v1/render/pdf', headers: auth,
            payload: { templateId: TEMPLATE_ID, householdId: HOUSEHOLD_ID, paper: 'A3s' },
        });
        assert.equal(res.statusCode, 200);
        assert.equal(res.headers['content-type'], 'application/pdf');
        assert.equal(res.headers['x-vls-paper'], 'A3s 470x300mm');
        assert.match(res.headers['x-vls-pages'], /^[1-9]\d*$/, 'phải có ít nhất 1 trang sớ');

        const pdf = res.rawPayload;
        assert.equal(pdf.subarray(0, 4).toString('latin1'), '%PDF', 'phải là PDF thật');
        assert.ok(pdf.length > 100_000, `PDF quá nhỏ: ${pdf.length} byte`);

        const box = readMediaBox(pdf);
        assert.ok(box, 'không đọc được MediaBox');
        assert.ok(Math.abs(box.widthPt - mmToPt(470)) < 1, `rộng ${box.widthPt}pt != ${mmToPt(470)}pt`);
        assert.ok(Math.abs(box.heightPt - mmToPt(300)) < 1, `cao ${box.heightPt}pt != ${mmToPt(300)}pt`);

        const text = pdf.toString('latin1');
        assert.ok(text.includes('/FontFile2'), 'font phải được nhúng (FontFile2)');
        assert.ok((text.match(/\/FontFile2/g) || []).length >= 1);
    });

    await t.test('A2: MediaBox 600x420mm', async () => {
        const res = await app.inject({
            method: 'POST', url: '/v1/render/pdf', headers: auth,
            payload: { templateId: TEMPLATE_ID, householdId: HOUSEHOLD_ID, paper: 'A2' },
        });
        assert.equal(res.statusCode, 200);
        const box = readMediaBox(res.rawPayload);
        assert.ok(Math.abs(box.widthPt - mmToPt(600)) < 1, `rộng ${box.widthPt}pt`);
        assert.ok(Math.abs(box.heightPt - mmToPt(420)) < 1, `cao ${box.heightPt}pt`);
    });

    await t.test('tenant khác -> 404, template không tồn tại -> 404', async () => {
        const other = await app.inject({
            method: 'POST', url: '/v1/render/pdf',
            headers: { authorization: `Bearer ${otherToken}` },
            payload: { templateId: TEMPLATE_ID, householdId: HOUSEHOLD_ID },
        });
        assert.equal(other.statusCode, 404);

        const noTpl = await app.inject({
            method: 'POST', url: '/v1/render/pdf', headers: auth,
            payload: { templateId: 999999, householdId: HOUSEHOLD_ID },
        });
        assert.equal(noTpl.statusCode, 404);
    });

    await app.close();
    await closePdfRenderer();
    await access.close();
    await db.close();
});
