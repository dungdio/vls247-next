/**
 * API contract tests — node:test + fastify.inject, không cần HTTP port.
 *
 * Chạy: node --test tests/api/
 * Cần: mongod đang chạy (VLS_TEST_URI, mặc định db vls2 trên 7102).
 *
 * Fixture dùng tenant riêng `test` và dọn sạch trước/sau, nên dữ liệu migrate
 * (tenant `legacy`) không bị ảnh hưởng.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.VLS_DEFAULT_TENANT = 'test';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const TENANT = 'test';
const { ObjectId } = mongoose.mongo;

const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');

let db;
let app;
let token;
let householdId;

const auth = () => ({ authorization: `Bearer ${token}` });

before(async () => {
    db = await connect(URI);
    for (const c of Object.values(db.collections)) await c.deleteMany({ tenantId: TENANT });
    app = buildApp({ db, engine: null, jwtSecret: 'test-secret' });
    await app.ready();
});

after(async () => {
    for (const c of Object.values(db.collections)) await c.deleteMany({ tenantId: TENANT });
    await app.close();
    await db.close();
});

test('health trả 200 và biết engine chưa có', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().ok, true);
    assert.equal(res.json().engine, false);
});

test('register tạo user + token', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'owner@test.local', password: 'matkhau123' },
    });
    assert.equal(res.statusCode, 201);
    const body = res.json();
    assert.ok(body.token);
    assert.equal(body.user.email, 'owner@test.local');
    assert.equal(body.user.tenantId, TENANT);
    assert.equal(body.user.passwordHash, undefined, 'không được lộ hash');
    token = body.token;
});

test('register trùng email -> 409', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'owner@test.local', password: 'matkhau123' },
    });
    assert.equal(res.statusCode, 409);
    assert.equal(res.json().error.code, 'EMAIL_TAKEN');
});

test('register mật khẩu ngắn -> 400 VALIDATION', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'x@test.local', password: 'short' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error.code, 'VALIDATION');
});

test('login sai mật khẩu -> 401', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/auth/login',
        payload: { email: 'owner@test.local', password: 'saibet123' },
    });
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error.code, 'BAD_CREDENTIALS');
});

test('login đúng -> token dùng được cho /v1/me', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/auth/login',
        payload: { email: 'owner@test.local', password: 'matkhau123' },
    });
    assert.equal(res.statusCode, 200);
    token = res.json().token;

    const me = await app.inject({ method: 'GET', url: '/v1/me', headers: auth() });
    assert.equal(me.statusCode, 200);
    assert.equal(me.json().user.email, 'owner@test.local');
});

test('không có token -> 401', async () => {
    for (const url of ['/v1/me', '/v1/households', '/v1/templates']) {
        const res = await app.inject({ method: 'GET', url });
        assert.equal(res.statusCode, 401, url);
        assert.equal(res.json().error.code, 'UNAUTHENTICATED');
    }
});

test('tạo hộ -> 201, đọc lại được', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/households', headers: auth(),
        payload: { name: 'Hộ Nguyễn Văn A', address: 'Gió số 84' },
    });
    assert.equal(res.statusCode, 201);
    const body = res.json();
    assert.equal(body.name, 'Hộ Nguyễn Văn A');
    assert.equal(body.personCount, 0);
    assert.equal(body.active, true);
    householdId = body.id;

    const got = await app.inject({ method: 'GET', url: `/v1/households/${householdId}`, headers: auth() });
    assert.equal(got.statusCode, 200);
    assert.equal(got.json().id, householdId);
});

test('tạo hộ thiếu name -> 400', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/households', headers: auth(), payload: { address: 'x' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error.code, 'VALIDATION');
});

test('id không hợp lệ -> 400 BAD_ID', async () => {
    const res = await app.inject({ method: 'GET', url: '/v1/households/khong-phai-objectid', headers: auth() });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error.code, 'BAD_ID');
});

test('patch hộ đổi tên', async () => {
    const res = await app.inject({
        method: 'PATCH', url: `/v1/households/${householdId}`, headers: auth(), payload: { name: 'Hộ Trần Văn B' },
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().name, 'Hộ Trần Văn B');
});

test('list hộ có phân trang + lọc q', async () => {
    const all = await app.inject({ method: 'GET', url: '/v1/households?limit=5', headers: auth() });
    assert.equal(all.statusCode, 200);
    assert.equal(all.json().items.length, 1);
    assert.equal(all.json().total, 1);

    const found = await app.inject({ method: 'GET', url: '/v1/households?q=Trần', headers: auth() });
    assert.equal(found.json().total, 1);

    const none = await app.inject({ method: 'GET', url: '/v1/households?q=không-có', headers: auth() });
    assert.equal(none.json().total, 0);
});

test('thêm tín chủ -> 201 và personCount tăng', async () => {
    const res = await app.inject({
        method: 'POST', url: `/v1/households/${householdId}/persons`, headers: auth(),
        payload: { nameRaw: 'Trần Văn B', isHead: true, role: 'chủ hộ' },
    });
    assert.equal(res.statusCode, 201);
    assert.equal(res.json().nameRaw, 'Trần Văn B');
    assert.equal(res.json().isHead, true);
    assert.equal(res.json().householdId, householdId);

    const list = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/persons`, headers: auth() });
    assert.equal(list.json().total, 1);

    const hh = await app.inject({ method: 'GET', url: `/v1/households/${householdId}`, headers: auth() });
    assert.equal(hh.json().personCount, 1);
});

test('xoá hộ là xoá mềm (active=false), dữ liệu còn', async () => {
    const res = await app.inject({ method: 'DELETE', url: `/v1/households/${householdId}`, headers: auth() });
    assert.equal(res.statusCode, 200);
    assert.equal(res.json().active, false);

    const persons = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/persons`, headers: auth() });
    assert.equal(persons.json().total, 1);
});

test('cách ly tenant: không đọc được hộ của tenant khác', async () => {
    const foreign = { _id: new ObjectId(), tenantId: 'legacy', name: 'Hộ tenant khác', active: true };
    await db.collections.households.insertOne(foreign);
    try {
        const res = await app.inject({ method: 'GET', url: `/v1/households/${foreign._id}`, headers: auth() });
        assert.equal(res.statusCode, 404);

        const list = await app.inject({ method: 'GET', url: '/v1/households?limit=100', headers: auth() });
        assert.equal(list.json().items.some(i => i.id === String(foreign._id)), false);
    } finally {
        await db.collections.households.deleteOne({ _id: foreign._id });
    }
});

test('templates: list + get + id sai', async () => {
    await db.collections.templates.insertOne({
        _id: 999001, tenantId: TENANT, name: 'Mẫu test', lang: 'qn', kind: 'modern', placeholders: [], placeholdersCount: 0,
    });
    const list = await app.inject({ method: 'GET', url: '/v1/templates', headers: auth() });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().total, 1);

    const one = await app.inject({ method: 'GET', url: '/v1/templates/999001', headers: auth() });
    assert.equal(one.statusCode, 200);
    assert.equal(one.json().name, 'Mẫu test');

    const missing = await app.inject({ method: 'GET', url: '/v1/templates/999002', headers: auth() });
    assert.equal(missing.statusCode, 404);

    const bad = await app.inject({ method: 'GET', url: '/v1/templates/abc', headers: auth() });
    assert.equal(bad.statusCode, 400);
});

test('render khi engine chưa nạp -> 503', async () => {
    const res = await app.inject({
        method: 'POST', url: '/v1/render/preview', headers: auth(),
        payload: { templateId: 999001, householdId },
    });
    assert.equal(res.statusCode, 503);
    assert.equal(res.json().error.code, 'ENGINE_UNAVAILABLE');
});
