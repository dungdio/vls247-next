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
let personId;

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
    // Dọn dữ liệu render store do test tạo: xác định qua `legacyId` của hộ test TRƯỚC khi
    // xoá households, rồi xoá đúng các doc legacy đó (không đụng dữ liệu migrate).
    const hhs = ids.length
        ? await db.collections.households.find({ tenantId: { $in: ids } }, { projection: { legacyId: 1 } }).toArray()
        : [];
    const legacyIds = hhs.map(h => h.legacyId).filter(Boolean).map(h => (h instanceof ObjectId ? h : new ObjectId(String(h))));
    if (legacyIds.length) {
        await db.db.collection('khachhangs').deleteMany({ _id: { $in: legacyIds } });
        await db.db.collection('tinchus').deleteMany({ hoGiaDinh: { $in: legacyIds } });
        await db.db.collection('diachicungs').deleteMany({ hoGiaDinh: { $in: legacyIds } });
        await db.db.collection('thongtincungs').deleteMany({ hoGiaDinh: { $in: legacyIds } });
        await db.db.collection('chinhtiens').deleteMany({ hoGiaDinh: { $in: legacyIds } });
        await db.db.collection('giatiens').deleteMany({ hoGiaDinh: { $in: legacyIds } });
        await db.db.collection('soOverrides').deleteMany({ householdId: { $in: hhs.map(h => String(h._id)) } });
    }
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

test('thêm tín chủ -> 201, ghi vào render store, personCount đúng', async () => {
    const res = await app.inject({
        method: 'POST', url: `/v1/households/${householdId}/persons`, headers: auth(),
        payload: { properName: { surname: 'Trần', midname: 'Văn', lastname: 'B' }, isHead: true, vaiTro: 'chủ hộ' },
    });
    assert.equal(res.statusCode, 201, res.body);
    assert.equal(res.json().properName.lastname, 'B');
    assert.equal(res.json().nameRaw, 'Trần Văn B');
    assert.equal(res.json().isHead, true);
    assert.equal(res.json().rev, 0);
    personId = res.json().id;

    // Đã ghi vào render store (tinchus) chứ không phải collection domain `persons`.
    const hhDoc = await db.collections.households.findOne({ _id: new ObjectId(householdId) });
    assert.ok(hhDoc.legacyId, 'hộ phải có legacyId');
    const legacy = await db.db.collection('tinchus').findOne({ _id: new ObjectId(personId) });
    assert.equal(legacy.hoGiaDinh.toHexString(), hhDoc.legacyId.toHexString());
    const kh = await db.db.collection('khachhangs').findOne({ _id: hhDoc.legacyId });
    assert.equal(kh.giaQuyen.map(String).includes(personId), true, 'giaQuyen phải có tín chủ mới');

    const list = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/persons`, headers: auth() });
    assert.equal(list.json().total, 1);

    const hh = await app.inject({ method: 'GET', url: `/v1/households/${householdId}`, headers: auth() });
    assert.equal(hh.json().personCount, 1);
});

test('sửa tín chủ: rev tăng, rev cũ -> 409 kèm bản hiện tại', async () => {
    const ok = await app.inject({
        method: 'PATCH', url: `/v1/persons/${personId}`, headers: auth(),
        payload: { rev: 0, properName: { surname: 'Trần', midname: 'Văn', lastname: 'C' } },
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().properName.lastname, 'C');
    assert.equal(ok.json().nameRaw, 'Trần Văn C', 'nameRaw tự ghép lại từ properName');
    assert.equal(ok.json().rev, 1);

    // Ghi lại bằng rev cũ: phải 409 và KHÔNG ghi đè.
    const conflict = await app.inject({
        method: 'PATCH', url: `/v1/persons/${personId}`, headers: auth(),
        payload: { rev: 0, properName: { surname: 'Trần', midname: 'Văn', lastname: 'D' } },
    });
    assert.equal(conflict.statusCode, 409);
    assert.equal(conflict.json().error.code, 'CONFLICT');
    assert.equal(conflict.json().current.properName.lastname, 'C');

    // Unicode Hán/Nôm round-trip qua DB và API.
    const uni = await app.inject({
        method: 'PATCH', url: `/v1/persons/${personId}`, headers: auth(),
        payload: { rev: 1, properName: { surname: '陳', midname: '文', lastname: '𠀾' } },
    });
    assert.equal(uni.statusCode, 200, uni.body);
    assert.equal(uni.json().properName.lastname, '𠀾');
    const readBack = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/persons`, headers: auth() });
    assert.equal(readBack.json().items[0].properName.surname, '陳');
});

test('D9: lưu và xoá xưng hô, tuổi chước của tín chủ', async () => {
    const list = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/persons`, headers: auth() });
    const current = list.json().items.find((p) => p.id === personId);
    const xungHoId = String(new ObjectId());
    const update = (payload) => app.inject({
        method: 'PATCH', url: `/v1/persons/${personId}`, headers: auth(), payload,
    });
    const saved = await update({ rev: current.rev, xungHoId, tuoiChuoc: 61 });
    assert.equal(saved.statusCode, 200, saved.body);
    assert.equal(saved.json().xungHoId, xungHoId);
    assert.equal(saved.json().tuoiChuoc, 61);

    const legacy = await db.db.collection('tinchus').findOne({ _id: new ObjectId(personId) });
    assert.equal(String(legacy.xungHo), xungHoId);
    assert.equal(legacy.tuoiChuoc, 61);

    const cleared = await update({ rev: saved.json().rev, xungHoId: null, tuoiChuoc: 0 });
    assert.equal(cleared.statusCode, 200, cleared.body);
    assert.equal(cleared.json().xungHoId, null);
    assert.equal(cleared.json().tuoiChuoc, 0);
});

test('tín chủ: id sai, cross-tenant, thiếu rev, thiếu tên', async () => {
    const badId = await app.inject({ method: 'PATCH', url: '/v1/persons/khong-phai-id', headers: auth(), payload: { rev: 0 } });
    assert.equal(badId.statusCode, 404);

    const noRev = await app.inject({ method: 'PATCH', url: `/v1/persons/${personId}`, headers: auth(), payload: { vaiTro: 'x' } });
    assert.equal(noRev.statusCode, 400);

    const noName = await app.inject({ method: 'POST', url: `/v1/households/${householdId}/persons`, headers: auth(), payload: { vaiTro: 'x' } });
    assert.equal(noName.statusCode, 400);
    assert.equal(noName.json().error.code, 'VALIDATION');

    // Tenant khác không sửa được tín chủ của A (404, không lộ tồn tại).
    const other = await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email: 'xam@test.local', password: 'matkhau123' } });
    const otherToken = other.json().token;
    const cross = await app.inject({
        method: 'PATCH', url: `/v1/persons/${personId}`,
        headers: { authorization: `Bearer ${otherToken}` },
        payload: { rev: 1, vaiTro: 'hack' },
    });
    assert.equal(cross.statusCode, 404);
});

test('địa chỉ: tạo, sửa (rev), xoá mềm, lọc dòng trống', async () => {
    const created = await app.inject({
        method: 'POST', url: `/v1/households/${householdId}/addresses`, headers: auth(),
        payload: { rows: [{ dvhc: 'Gia số', diaChi: '84' }, { dvhc: 'Tổ', diaChi: '  ' }], yNghe: 'Y Vu' },
    });
    assert.equal(created.statusCode, 201, created.body);
    assert.equal(created.json().rows.length, 1, 'dòng trống bị lọc');
    assert.equal(created.json().rows[0].dvhc, 'Gia số');
    const addressId = created.json().id;

    const patched = await app.inject({
        method: 'PATCH', url: `/v1/addresses/${addressId}`, headers: auth(),
        payload: { rev: 0, rows: [{ dvhc: 'Gia số', diaChi: '84' }, { dvhc: 'Tổ', diaChi: '12' }] },
    });
    assert.equal(patched.statusCode, 200, patched.body);
    assert.equal(patched.json().rows.length, 2);
    assert.equal(patched.json().rev, 1);

    const conflict = await app.inject({
        method: 'PATCH', url: `/v1/addresses/${addressId}`, headers: auth(), payload: { rev: 0, yNghe: 'khác' },
    });
    assert.equal(conflict.statusCode, 409);

    const empty = await app.inject({
        method: 'POST', url: `/v1/households/${householdId}/addresses`, headers: auth(), payload: { rows: [{ dvhc: 'x', diaChi: '' }] },
    });
    assert.equal(empty.statusCode, 400);

    const del = await app.inject({ method: 'DELETE', url: `/v1/addresses/${addressId}?rev=1`, headers: auth() });
    assert.equal(del.statusCode, 200);
    const list = await app.inject({ method: 'GET', url: `/v1/households/${householdId}/addresses`, headers: auth() });
    assert.equal(list.json().total, 0, 'xoá mềm nên không còn trong danh sách hiển thị');
    const soft = await db.db.collection('diachicungs').findOne({ _id: new ObjectId(addressId) });
    assert.equal(soft.active, false, 'doc vẫn còn nhưng active=false');
});

test('cung: put tạo mới rồi cập nhật, ngày sai -> 400, rev lệch -> 409', async () => {
    const put = await app.inject({
        method: 'PUT', url: `/v1/households/${householdId}/ceremony`, headers: auth(),
        payload: { ngayCung: '2026-12-02', gioCung: 'thìn' },
    });
    assert.equal(put.statusCode, 200, put.body);
    assert.equal(put.json().ngayCung, '2026-12-02');
    assert.equal(put.json().gioCung, 'thìn');
    assert.equal(put.json().rev, 0);

    const noiCungId = String(new ObjectId());
    const ngachSoId = String(new ObjectId());
    const upd = await app.inject({
        method: 'PUT', url: `/v1/households/${householdId}/ceremony`, headers: auth(),
        payload: { rev: 0, gioCung: 'tỵ', noiCungId, ngachSoIds: [ngachSoId] },
    });
    assert.equal(upd.statusCode, 200, upd.body);
    assert.equal(upd.json().gioCung, 'tỵ');
    assert.equal(upd.json().noiCungId, noiCungId);
    assert.deepEqual(upd.json().ngachSoIds, [ngachSoId]);
    assert.equal(upd.json().rev, 1);

    const badDate = await app.inject({
        method: 'PUT', url: `/v1/households/${householdId}/ceremony`, headers: auth(),
        payload: { ngayCung: '02/12/2026' },
    });
    assert.equal(badDate.statusCode, 400);

    const conflict = await app.inject({
        method: 'PUT', url: `/v1/households/${householdId}/ceremony`, headers: auth(), payload: { rev: 0, gioCung: 'mão' },
    });
    assert.equal(conflict.statusCode, 409);
});

test('override chữ trên MỘT bản sớ: put/get/delete + cách ly tenant', async () => {
    await db.collections.templates.replaceOne({ _id: 999005 }, {
        _id: 999005, tenantId, name: 'Mẫu override', lang: 'qn', kind: 'modern',
    }, { upsert: true });
    const url = `/v1/households/${householdId}/overrides/999005`;
    const cells = { 12: { content: { update: { after: { qn: 'Chữ mới' } } } } };

    const empty = await app.inject({ method: 'GET', url, headers: auth() });
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.json().cells, {});

    const put = await app.inject({ method: 'PUT', url, headers: auth(), payload: { cells } });
    assert.equal(put.statusCode, 200, put.body);
    assert.equal(put.json().rev, 0);
    assert.equal(put.json().cells['12'].content.update.after.qn, 'Chữ mới');

    const got = await app.inject({ method: 'GET', url, headers: auth() });
    assert.deepEqual(got.json().cells, cells);

    const conflict = await app.inject({ method: 'PUT', url, headers: auth(), payload: { cells: { 1: {} }, rev: 5 } });
    assert.equal(conflict.statusCode, 409);

    // Template của tenant khác -> 404 (không cho ghi override lên mẫu không thuộc mình).
    await db.collections.templates.replaceOne({ _id: 999006 }, {
        _id: 999006, tenantId: 't_other', name: 'Mẫu tenant khác',
    }, { upsert: true });
    const notMine = await app.inject({
        method: 'PUT', url: `/v1/households/${householdId}/overrides/999006`, headers: auth(), payload: { cells: {} },
    });
    assert.equal(notMine.statusCode, 404);

    const del = await app.inject({ method: 'DELETE', url, headers: auth() });
    assert.equal(del.statusCode, 200);
    const afterDel = await app.inject({ method: 'GET', url, headers: auth() });
    assert.deepEqual(afterDel.json().cells, {});
});

test('từ điển: chỉ đọc, kind hợp lệ, kind lạ -> 400', async () => {
    const ok = await app.inject({ method: 'GET', url: '/v1/dict/NgachSo?', headers: auth() });
    assert.equal(ok.statusCode, 200);
    assert.equal(Array.isArray(ok.json().items), true);
    const bad = await app.inject({ method: 'GET', url: '/v1/dict/KhongCo', headers: auth() });
    assert.equal(bad.statusCode, 400);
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
    // Các test khác trong file cũng tạo fixture template cho cùng tenant -> chỉ khẳng định
    // mẫu của test này có mặt, không khẳng định tổng tuyệt đối.
    assert.equal(list.json().items.some(t => t.id === '999001'), true);
    assert.ok(list.json().total >= 1);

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

// ---------------- Nhóm A: thông tin chung, chính tiến, gia tiên, sao/hạn ----------------

const newHousehold = async (name) => {
    const made = await app.inject({ method: 'POST', url: '/v1/households', headers: auth(), payload: { name } });
    assert.equal(made.statusCode, 201, JSON.stringify(made.json()));
    return made.json().id;
};

test('thông tin chung: lưu tiền mã + kinh chung, đọc lại và trả kèm khi lấy hộ', async () => {
    const hhId = await newHousehold('Hộ thông tin chung');

    const empty = await app.inject({ method: 'GET', url: `/v1/households/${hhId}/common`, headers: auth() });
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(empty.json(), { tienMaChung: [], kinhChung: [] });

    const tenMa = new ObjectId();
    const donViMa = new ObjectId();
    const kinhId = new ObjectId();
    const put = await app.inject({
        method: 'PUT',
        url: `/v1/households/${hhId}/common`,
        headers: auth(),
        payload: {
            tienMaChung: [{ amount: 2, tenMaId: String(tenMa), donviMaId: String(donViMa) }],
            kinhChung: [{ amount: 3, kinhTriTungId: String(kinhId) }],
        },
    });
    assert.equal(put.statusCode, 200, JSON.stringify(put.json()));
    const body = put.json();
    assert.equal(body.tienMaChung.length, 1);
    assert.equal(body.tienMaChung[0].amount, 2);
    assert.equal(body.tienMaChung[0].tenMaId, String(tenMa));
    assert.equal(body.tienMaChung[0].donviMaId, String(donViMa));
    assert.equal(body.kinhChung[0].kinhTriTungId, String(kinhId));

    const got = await app.inject({ method: 'GET', url: `/v1/households/${hhId}`, headers: auth() });
    assert.equal(got.statusCode, 200);
    assert.equal(got.json().common.tienMaChung[0].amount, 2);
});

test('chính tiến: thêm / sửa có rev / 409 khi rev cũ / không thấy từ hộ khác / xoá mềm', async () => {
    const hhA = await newHousehold('Hộ chính tiến A');
    const hhB = await newHousehold('Hộ chính tiến B');
    const payload = {
        properName: { surname: 'Trần', midname: 'Văn', lastname: 'Nghiệm' },
        yearOfBirth: 1950,
        yearOfDeath: 2020,
        monthOfDeath: 8,
        dayOfDeath: 28,
        hourOfDeath: 'mão',
        anTang: [{ dvhc: 'Xã Nghiệm Thu', diaChi: 'Thôn 1' }],
        tienMa: [],
        kinh: [],
        printable: true,
    };
    const made = await app.inject({ method: 'POST', url: `/v1/households/${hhA}/chinh-tien`, headers: auth(), payload });
    assert.equal(made.statusCode, 201, JSON.stringify(made.json()));
    const rite = made.json();
    assert.equal(rite.householdId, hhA);
    assert.equal(rite.yearOfDeath, 2020);
    assert.equal(rite.anTang[0].diaChi, 'Thôn 1');
    assert.equal(rite.rev, 0);

    const listA = await app.inject({ method: 'GET', url: `/v1/households/${hhA}/chinh-tien`, headers: auth() });
    assert.equal(listA.json().total, 1);
    const listB = await app.inject({ method: 'GET', url: `/v1/households/${hhB}/chinh-tien`, headers: auth() });
    assert.equal(listB.json().total, 0, 'không lộ chéo hộ');

    const ok = await app.inject({
        method: 'PATCH', url: `/v1/households/${hhA}/chinh-tien/${rite.id}`, headers: auth(),
        payload: { ...payload, yearOfDeath: 2021, rev: 0 },
    });
    assert.equal(ok.statusCode, 200, JSON.stringify(ok.json()));
    assert.equal(ok.json().yearOfDeath, 2021);
    assert.equal(ok.json().rev, 1);

    const stale = await app.inject({
        method: 'PATCH', url: `/v1/households/${hhA}/chinh-tien/${rite.id}`, headers: auth(),
        payload: { ...payload, rev: 0 },
    });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().error.code, 'CONFLICT');
    assert.equal(stale.json().current.yearOfDeath, 2021);

    const wrongHh = await app.inject({
        method: 'PATCH', url: `/v1/households/${hhB}/chinh-tien/${rite.id}`, headers: auth(), payload: { ...payload, rev: 1 },
    });
    assert.equal(wrongHh.statusCode, 404);

    const del = await app.inject({ method: 'DELETE', url: `/v1/households/${hhA}/chinh-tien/${rite.id}?rev=1`, headers: auth() });
    assert.equal(del.statusCode, 200, JSON.stringify(del.json()));
    const after = await app.inject({ method: 'GET', url: `/v1/households/${hhA}/chinh-tien`, headers: auth() });
    assert.equal(after.json().total, 0);
    const raw = await db.db.collection('chinhtiens').findOne({ _id: new ObjectId(rite.id) });
    assert.equal(raw.active, false, 'xoá mềm, không xoá dữ liệu');
});

test('gia tiên: dateOfDeath phải DD-MM-YYYY, sai -> 400', async () => {
    const hhId = await newHousehold('Hộ gia tiên');
    const base = { properName: { lastname: 'Nghiệm' }, tienMa: [], kinh: [], anTang: [] };

    const bad = await app.inject({ method: 'POST', url: `/v1/households/${hhId}/gia-tien`, headers: auth(), payload: { ...base, dateOfDeath: '2012-08-20' } });
    assert.equal(bad.statusCode, 400, JSON.stringify(bad.json()));
    assert.equal(bad.json().error.code, 'VALIDATION');

    const ok = await app.inject({ method: 'POST', url: `/v1/households/${hhId}/gia-tien`, headers: auth(), payload: { ...base, dateOfDeath: '20-08-2012' } });
    assert.equal(ok.statusCode, 201, JSON.stringify(ok.json()));
    assert.equal(ok.json().dateOfDeath, '20-08-2012');

    const patchBad = await app.inject({
        method: 'PATCH', url: `/v1/households/${hhId}/gia-tien/${ok.json().id}`, headers: auth(),
        payload: { ...base, dateOfDeath: '20/08/2012', rev: 0 },
    });
    assert.equal(patchBad.statusCode, 400);
});

test('sao/hạn/bát quái: ?astro=1 không lỗi khi engine chưa nạp, giữ nguyên danh sách', async () => {
    const hhId = await newHousehold('Hộ astro');
    const made = await app.inject({
        method: 'POST', url: `/v1/households/${hhId}/persons`, headers: auth(),
        payload: { properName: { lastname: 'Astro' }, vaiTro: 'hoh' },
    });
    assert.equal(made.statusCode, 201, JSON.stringify(made.json()));

    const plain = await app.inject({ method: 'GET', url: `/v1/households/${hhId}/persons`, headers: auth() });
    assert.equal(plain.statusCode, 200);
    assert.equal(plain.json().items.length, 1);
    assert.equal(plain.json().items[0].astro, undefined);

    const withAstro = await app.inject({ method: 'GET', url: `/v1/households/${hhId}/persons?astro=1`, headers: auth() });
    assert.equal(withAstro.statusCode, 200);
    assert.equal(withAstro.json().items.length, 1);
});

test('API trước frontend: nhập/xuất hộ, chính tiến/gia tiên, tìm và khôi phục', async () => {
    const templateId = FIXTURE.templateIds[0];
    const archive = {
        version: 1,
        household: { name: 'Hộ [Sao lưu]', address: 'Địa chỉ thử' },
        persons: [
            { properName: { lastname: 'Nhập' }, isHead: true, printable: true },
            { properName: { lastname: 'Ẩn' }, printable: false },
        ],
        addresses: [{ rows: [{ dvhc: 'Hà Nội', diaChi: 'Địa chỉ thử' }] }],
        ceremony: { ngayCung: '2026-12-03', gioCung: '9h sáng' },
        common: { tienMaChung: [], kinhChung: [] },
        chinhTien: [{ properName: { lastname: 'Tiến' }, yearOfDeath: 2019 }],
        giaTien: [{ properName: { lastname: 'Tiên' }, dateOfDeath: '20-10-2019' }],
        overrides: [{ templateId, cells: { 1: { content: { update: { after: { qn: 'Thử' } } } } } }],
    };
    const importArchive = (payload, key = 'archive-fixture') => app.inject({
        method: 'POST', url: '/v1/households/import', headers: { ...auth(), 'idempotency-key': key }, payload,
    });
    const replies = await Promise.all([importArchive(archive), importArchive(archive)]);
    assert.deepEqual(replies.map((r) => r.statusCode).sort(), [200, 201], replies.map((r) => r.body).join('\n'));
    const saved = replies[0].json();
    const id = saved.id;
    assert.equal(replies[1].json().id, id);
    assert.equal(saved.personCount, 1);
    assert.equal((await importArchive({ ...archive, persons: [] })).statusCode, 409);

    const call = (method, url, payload) => app.inject({ method, url, headers: auth(), payload });
    const ctx = (await call('GET', `/v1/households/${id}/context`)).json();
    assert.equal(ctx.persons.length, 2);
    assert.equal(ctx.persons[0].householdId, id);
    assert.equal(ctx.chinhTien[0].properName.lastname, 'Tiến');
    assert.equal(ctx.giaTien[0].dateOfDeath, '20-10-2019');
    const out = await call('GET', `/v1/households/${id}/export`);
    assert.equal(out.statusCode, 200);
    assert.equal(out.headers['cache-control'], 'no-store');
    assert.equal(out.json().household.id, undefined);
    assert.deepEqual(out.json().overrides, archive.overrides);
    const clone = await importArchive(out.json(), 'archive-clone');
    assert.equal(clone.statusCode, 201, clone.body);
    assert.notEqual(clone.json().id, id);

    const personSearch = await call('GET', '/v1/search?q=' + encodeURIComponent('Nhập'));
    assert.ok(personSearch.json().persons.some((p) => p.householdId === id));
    const findArchive = () => call('GET', '/v1/search?q=' + encodeURIComponent('[Sao lưu]'));
    assert.ok((await findArchive()).json().households.some((h) => h.id === id));
    await call('DELETE', `/v1/households/${id}`);
    assert.ok(!(await findArchive()).json().households.some((h) => h.id === id));
    const trash = await call('GET', '/v1/households?active=deleted');
    assert.ok(trash.json().items.some((h) => h.id === id));
    await call('PATCH', `/v1/households/${id}`, { active: true });
    assert.ok((await findArchive()).json().households.some((h) => h.id === id));

    const invalid = await importArchive({
        ...archive, household: { name: 'Hộ nhập lỗi' }, giaTien: [{ dateOfDeath: 'sai' }],
    }, 'invalid-archive');
    assert.equal(invalid.statusCode, 400, invalid.body);
    assert.equal(await db.db.collection('khachhangs').countDocuments({ hoCung: 'Hộ nhập lỗi' }), 0);

    const other = await app.inject({
        method: 'POST', url: '/v1/auth/register', payload: { email: 'archive-other@test.local', password: 'matkhau123' },
    });
    const otherHeaders = { authorization: `Bearer ${other.json().token}` };
    const deny = await app.inject({ method: 'GET', url: `/v1/households/${id}/export`, headers: otherHeaders });
    assert.equal(deny.statusCode, 404);
    const hidden = await app.inject({ method: 'GET', url: '/v1/search?q=' + encodeURIComponent('Nhập'), headers: otherHeaders });
    assert.equal(hidden.json().persons.length, 0);
});
