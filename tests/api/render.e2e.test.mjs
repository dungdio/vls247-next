/**
 * E2E: API -> engine -> vls2 (dữ liệu đã migrate). Chỉ chạy khi có VLS_FONTS_DIR,
 * vì engine cần font Hán–Nôm để render.
 *
 * Chạy: VLS_FONTS_DIR=<...> node --test tests/api/render.e2e.mjs
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';

const require = createRequire(import.meta.url);
const { ObjectId } = mongoose.mongo;

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const FONTS = process.env.VLS_FONTS_DIR;
const FAMILY = '5e77f928cbd52004309293d1';
const TEMPLATE = 1;
const EMAIL = 'e2e@vls.local';

const skip = FONTS ? false : 'cần VLS_FONTS_DIR để render';

// Dữ liệu migrate nằm ở tenant `legacy` -> chạy chế độ 1 tenant để user test thấy nó.
// Phải set TRƯỚC khi import app.mjs (module đọc env lúc import).
process.env.VLS_DEFAULT_TENANT = 'legacy';
process.env.VLS_SINGLE_TENANT = 'true';

const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');
const engine = require('../../packages/engine/dist/engine.cjs');

let db, app, access, token;

before(async () => {
    if (skip) return;
    db = await connect(URI);
    access = await engine.createModelsAccess({ uri: URI });
    await engine.init({ access });
    await db.collections.users.deleteMany({ email: EMAIL });
    app = buildApp({ db, engine, jwtSecret: 'e2e-secret' });
    await app.ready();
});

after(async () => {
    if (skip) return;
    if (db) await db.collections.users.deleteMany({ email: EMAIL });
    if (app) await app.close();
    if (access) await access.close();
    if (db) await db.close();
});

const auth = () => ({ authorization: `Bearer ${token}` });

test('engine render đúng qua API với dữ liệu đã migrate', { skip }, async () => {
    const reg = await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: EMAIL, password: 'matkhau123' },
    });
    assert.equal(reg.statusCode, 201);
    token = reg.json().token;

    const tpl = await app.inject({ method: 'GET', url: `/v1/templates/${TEMPLATE}`, headers: auth() });
    assert.equal(tpl.statusCode, 200);
    assert.equal(tpl.json().name, 'Hà Bá Thủy Quan');

    const hh = await app.inject({ method: 'GET', url: `/v1/households/${FAMILY}`, headers: auth() });
    assert.equal(hh.statusCode, 200);

    const res = await app.inject({
        method: 'POST', url: '/v1/render/preview', headers: auth(),
        payload: { templateId: TEMPLATE, householdId: FAMILY },
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.lsname, 'Hà Bá Thủy Quan');
    assert.equal(body.kind, 'html+meta');
    // Độ dài cũ (625 971) là HTML THIẾU nền giấy. Bản gốc nhúng ảnh nền A3s
    // (97 711 B -> 130 307 ký tự base64) vào `window.VLS_BG_BASE64`, nên kiểm bằng
    // dấu hiệu thật thay vì một con số cứng dễ trôi.
    assert.equal(body.htmlLength, body.html.length);
    assert.match(body.html, /<script id="vlsscript"/);
    assert.match(body.html, /window\.VLS_BG_BASE64 = "data:image\/jpeg;base64,\/9j\//);
    assert.ok(body.htmlLength > 700000, `html quá ngắn cho bản có nền giấy: ${body.htmlLength}`);
    assert.match(body.html, /<div/);
});

test('render mẫu không tồn tại -> 404 (không lộ dữ liệu tenant khác)', { skip }, async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/render/preview', headers: auth(),
        payload: { templateId: 999777, householdId: FAMILY },
    });
    assert.equal(res.statusCode, 404);
    assert.equal(res.json().error.code, 'NOT_FOUND');
});

test('render hộ chưa có tín chủ -> 422 HOUSEHOLD_EMPTY (không nổ TypeError của engine)', { skip }, async () => {
    const created = await app.inject({
        method: 'POST', url: '/v1/households', headers: auth(), payload: { name: 'Hộ rỗng (test)' },
    });
    assert.equal(created.statusCode, 201);
    const emptyId = created.json().id;
    try {
        const res = await app.inject({
            method: 'POST', url: '/v1/render/preview', headers: auth(),
            payload: { templateId: TEMPLATE, householdId: emptyId },
        });
        assert.equal(res.statusCode, 422);
        assert.equal(res.json().error.code, 'HOUSEHOLD_EMPTY');
    } finally {
        await db.collections.households.deleteOne({ _id: new ObjectId(emptyId) });
    }
});
