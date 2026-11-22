/**
 * API contract tests — node:test + fastify.inject, không cần HTTP port.
 *
 * Chạy: node --test tests/api/
 * Cần: mongod đang chạy (VLS_TEST_URI, mặc định db vls2 trên 7102).
 *
 * Fixture: mỗi tài khoản tự đăng ký có tenant riêng (`t_<oid>`), nên dọn theo
 * danh sách user email `@test.local` thay vì một tenant cố định. Dữ liệu migrate
 * (tenant `legacy`) không bị ảnh hưởng.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.VLS_DEFAULT_TENANT = 'test';
process.env.VLS_SINGLE_TENANT = 'false';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const { ObjectId } = mongoose.mongo;

const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');

let db;
let app;
let token;
let tenantId;
let householdId;

const auth = () => ({ authorization: `Bearer ${token}` });

// Dọn mọi dữ liệu của các tenant thuộc user test (email @test.local) + fixture P2.1
// (payload `longsos` và tenant giả `t_other` không nằm trong tenant của user test).
const FIXTURE = {
    setId: new ObjectId(),
    ruleId: new ObjectId(),
    otherSetId: new ObjectId(),
    templateIds: [999001, 999003, 999004],
};
const FIXTURE_IDS = [FIXTURE.setId, FIXTURE.ruleId, FIXTURE.otherSetId];

async function cleanupTestTenants() {
    const users = await db.collections.users.find({ email: /@test\.local$/ }).toArray();
    const ids = [...new Set(users.map(u => u.tenantId))];
    for (const c of Object.values(db.collections)) {
        if (ids.length) await c.deleteMany({ tenantId: { $in: ids } });
    }
    await db.collections.users.deleteMany({ email: /@test\.local$/ });
    // Fixture P2.1: payload trong `longsos` không có tenantId, tenant giả 't_other' không
    // thuộc user test -> dọn tường minh để test chạy lại được (idempotent).
    await db.collections.templates.deleteMany({ $or: [{ _id: { $in: FIXTURE.templateIds } }, { tenantId: 't_other' }] });
    await db.collections.templatePayloads.deleteMany({ _id: { $in: FIXTURE.templateIds } });
    await db.collections.templateRules.deleteMany({ $or: [{ _id: { $in: FIXTURE_IDS } }, { tenantId: 't_other' }] });
    await db.collections.templateSets.deleteMany({ $or: [{ _id: { $in: FIXTURE_IDS } }, { tenantId: 't_other' }] });
}

before(async () => {
    db = await connect(URI);
    await cleanupTestTenants();
    app = buildApp({ db, engine: null, jwtSecret: 'test-secret' });
    await app.ready();
});

after(async () => {
    await cleanupTestTenants();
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
    assert.match(body.user.tenantId, /^t_[0-9a-f]{24}$/, 'tự đăng ký phải có tenant riêng');
    assert.equal(body.user.passwordHash, undefined, 'không được lộ hash');
    token = body.token;
    tenantId = body.user.tenantId;
});

test('hai tài khoản đăng ký riêng -> tenant khác nhau, không thấy dữ liệu của nhau', async () => {
    const other = await app.inject({
        method: 'POST', url: '/v1/auth/register',
        payload: { email: 'thay-khac@test.local', password: 'matkhau123' },
    });
    assert.equal(other.statusCode, 201);
    const otherToken = other.json().token;
    const otherTenant = other.json().user.tenantId;
    assert.notEqual(otherTenant, tenantId);

    // B chưa có hộ nào
    const listB = await app.inject({ method: 'GET', url: '/v1/households', headers: { authorization: `Bearer ${otherToken}` } });
    assert.equal(listB.json().total, 0);

    // tạo hộ bên A, B không đọc được
    const made = await app.inject({
        method: 'POST', url: '/v1/households', headers: { authorization: `Bearer ${otherToken}` },
        payload: { name: 'Hộ của thầy khác' },
    });
    assert.equal(made.statusCode, 201);
    const peek = await app.inject({ method: 'GET', url: `/v1/households/${made.json().id}`, headers: auth() });
    assert.equal(peek.statusCode, 404);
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
    await db.collections.templates.replaceOne({ _id: 999001 }, {
        _id: 999001, tenantId, name: 'Mẫu test', lang: 'qn', kind: 'modern', placeholders: [], placeholdersCount: 0,
    }, { upsert: true });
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

// ---------------- P2.1: bộ sớ, liêm luật, payload ----------------
const { setId, ruleId, otherSetId } = FIXTURE;

test('bộ sớ: tạo fixture cho tenant hiện tại và tenant khác', async () => {
    // replaceOne+upsert: chạy lại test không bị E11000 vì id cố định.
    await db.collections.templateSets.replaceOne({ _id: setId }, {
        _id: setId, tenantId, name: 'Bộ test', active: true, templateIds: [999001, 999003], templateCount: 2,
    }, { upsert: true });
    await db.collections.templateRules.replaceOne({ _id: ruleId }, {
        _id: ruleId, tenantId, longSoId: 999001, shortUID: 'TESTSET1', name: 'Mẫu test', lang: 'qn',
        config: { 'Lòng sớ': { 'Chủ hộ': true } }, createdAt: new Date(), updatedAt: new Date(),
    }, { upsert: true });
    await db.collections.templatePayloads.replaceOne({ _id: 999001 }, {
        _id: 999001, name: 'Mẫu test', lang: 'qn', kind: 'modern',
        template: { paperSize: { cells: [{ qn: { word: 'A' } }] } },
    }, { upsert: true });
    // tenant khác: cùng dữ liệu nhưng phải bị 404
    await db.collections.templateSets.replaceOne({ _id: otherSetId }, {
        _id: otherSetId, tenantId: 't_other', name: 'Bộ khác', templateIds: [999001],
    }, { upsert: true });
    assert.ok(setId && ruleId && otherSetId);
});

test('bộ sớ: list + chi tiết có template thành viên', async () => {
    const list = await app.inject({ method: 'GET', url: '/v1/template-sets', headers: auth() });
    assert.equal(list.statusCode, 200);
    const body = list.json();
    assert.equal(body.total, 1, 'chỉ thấy bộ của tenant mình');
    assert.equal(body.items[0].name, 'Bộ test');
    assert.equal(body.items[0].templateCount, 2);

    const one = await app.inject({ method: 'GET', url: `/v1/template-sets/${setId}`, headers: auth() });
    assert.equal(one.statusCode, 200);
    assert.deepEqual(one.json().templates.map(t => t.id), ['999001'], 'chỉ resolve mẫu tồn tại');

    const q = await app.inject({ method: 'GET', url: '/v1/template-sets?q=khong-co', headers: auth() });
    assert.equal(q.json().total, 0);
});

test('bộ sớ: id sai -> 400, của tenant khác -> 404', async () => {
    const bad = await app.inject({ method: 'GET', url: '/v1/template-sets/abc', headers: auth() });
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().error.code, 'BAD_ID');

    const other = await app.inject({ method: 'GET', url: `/v1/template-sets/${otherSetId}`, headers: auth() });
    assert.equal(other.statusCode, 404);
});

test('liêm luật: đọc được config của mẫu, mẫu không có -> 404', async () => {
    const ok = await app.inject({ method: 'GET', url: '/v1/templates/999001/rules', headers: auth() });
    assert.equal(ok.statusCode, 200);
    const body = ok.json();
    assert.equal(body.templateId, '999001');
    assert.equal(body.shortUID, 'TESTSET1');
    assert.equal(body.config['Lòng sớ']['Chủ hộ'], true, 'config giữ nguyên khoá tiếng Việt');

    const none = await app.inject({ method: 'GET', url: '/v1/templates/999003/rules', headers: auth() });
    assert.equal(none.statusCode, 404);
});

test('payload: trả bố cục mẫu, không lộ mẫu của tenant khác', async () => {
    const ok = await app.inject({ method: 'GET', url: '/v1/templates/999001/payload', headers: auth() });
    assert.equal(ok.statusCode, 200);
    const body = ok.json();
    assert.equal(body.templateId, '999001');
    assert.equal(body.template.paperSize.cells[0].qn.word, 'A');
    assert.equal(body._id, undefined, 'không trả document thô');

    // template của tenant khác: fixture tạo ở tenant riêng phải bị 404
    await db.collections.templates.replaceOne({ _id: 999004 }, { _id: 999004, tenantId: 't_other', name: 'Mẫu khác', lang: 'qn', kind: 'modern' }, { upsert: true });
    const other = await app.inject({ method: 'GET', url: '/v1/templates/999004/payload', headers: auth() });
    assert.equal(other.statusCode, 404);
});
