/**
 * Print agent tests — chạy API thật trên port tạm (agent gọi HTTP thật), PDF thay bằng
 * buffer giả để test không cần Chromium/font.
 *
 * Kiểm: claim nguyên tử, sai token -> 401, dry-run ghi PDF + job JSON, kết quả -> printed,
 * hàng đợi rỗng -> null, cách ly tenant.
 *
 * Chạy: node --test tests/print/agent.test.mjs (cần mongod trên 7102).
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import mongoose from 'mongoose';

process.env.VLS_DEFAULT_TENANT = 'test';
process.env.VLS_SINGLE_TENANT = 'false';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const { ObjectId } = mongoose.mongo;
const AGENT_TOKEN = 'agent-secret';
const TEMPLATE_ID = 999201;

const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');
const { processOne } = await import('../../packages/print-agent/src/agent.mjs');

let db;
let app;
let baseUrl;
let tokenA;
let tokenB;
let tenantA;
let householdId;
let outDir;

// PDF giả: đủ để agent coi là file PDF và ghi ra đĩa.
const FAKE_PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
const FAKE_OUTPUT = { worships: [{ lshtml: '<div>x</div>' }] };
const fakeEngine = {
    // Print job đóng băng nội dung tại lúc tạo: snapshot được lưu vào job, PDF render từ đó.
    buildSnapshot: async () => ({ snapshot: { v: 1, longsoId: TEMPLATE_ID, records: {} }, output: FAKE_OUTPUT }),
    renderSnapshot: async () => FAKE_OUTPUT,
    html: (v) => (typeof v === 'string' ? v : v.html),
};
const makePdf = async (_html, { paper }) => ({ pdf: FAKE_PDF, widthMm: 470, heightMm: 300, paper });

const auth = (t) => ({ authorization: `Bearer ${t}` });
// Agent luôn khai tenant: một máy in chỉ phục vụ một thầy.
const agentHdr = (tenant = tenantA) => ({ 'x-agent-token': AGENT_TOKEN, 'x-agent-tenant': tenant });

async function cleanup() {
    const users = await db.collections.users.find({ email: /@print\.local$/ }).toArray();
    const ids = [...new Set(users.map(u => u.tenantId))];
    if (ids.length) {
        for (const c of Object.values(db.collections)) {
            if (c === db.collections.templatePayloads) continue;
            await c.deleteMany({ tenantId: { $in: ids } });
        }
    }
    await db.collections.users.deleteMany({ email: /@print\.local$/ });
    await db.collections.templates.deleteMany({ _id: { $in: [TEMPLATE_ID, 999202] } });
}

async function register(email) {
    const res = await app.inject({ method: 'POST', url: '/v1/auth/register', payload: { email, password: 'matkhau123' } });
    assert.equal(res.statusCode, 201, res.body);
    return res.json();
}

before(async () => {
    db = await connect(URI);
    await cleanup();
    app = buildApp({ db, engine: fakeEngine, jwtSecret: 'test-secret', agentToken: AGENT_TOKEN, makePdf });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    const a = await register('in-an@print.local');
    tokenA = a.token;
    tenantA = a.user.tenantId;
    const b = await register('khac@print.local');
    tokenB = b.token;

    await db.collections.templates.insertOne({ _id: TEMPLATE_ID, tenantId: tenantA, name: 'Sớ test', lang: 'qn', kind: 'modern' });
    // Ẩn dụ hộ: API đọc tín chủ từ render store (legacyId -> khachhangs/tinchus), không dùng
    // collection domain `persons` nữa.
    const legacyId = new ObjectId();
    await db.db.collection('khachhangs').insertOne({ _id: legacyId, active: true, giaQuyen: [], cacDiaChiCung: [], cacThongtinCung: [], hoCung: 'Nguyễn' });
    await db.db.collection('tinchus').insertOne({
        _id: new ObjectId(), hoGiaDinh: legacyId, printable: true, active: true, hoh: true,
        properName: { surname: 'Nguyễn', midname: 'Văn', lastname: 'A' }, nameRaw: 'Nguyễn Văn A',
    });
    const hh = await db.collections.households.insertOne({
        tenantId: tenantA, name: 'Hộ in test', active: true, legacyId, personCount: 1, createdAt: new Date(),
    });
    householdId = String(hh.insertedId);

    outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vls-spool-'));
});

after(async () => {
    await cleanup();
    await app.close();
    await db.close();
    await fs.rm(outDir, { recursive: true, force: true });
});

test('print agent: claim -> PDF -> dry-run -> result', async () => {
    const created = await app.inject({
        method: 'POST', url: '/v1/print/jobs', headers: auth(tokenA),
        payload: { templateId: TEMPLATE_ID, householdId, paper: 'A3s', printer: 'HP Test' },
    });
    assert.equal(created.statusCode, 201, created.body);
    const jobId = created.json().id;
    assert.equal(created.json().status, 'queued');

    // Hàng đợi có job nhưng agent dùng sai token -> 401, job vẫn queued.
    const bad = await app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: { 'x-agent-token': 'sai' } });
    assert.equal(bad.statusCode, 401);
    // Token đúng nhưng không khai tenant -> 400 (không được nhặt job của thầy khác).
    const noTenant = await app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: { 'x-agent-token': AGENT_TOKEN } });
    assert.equal(noTenant.statusCode, 400);
    // Tenant khác -> 204 (không thấy job của tenant A, kể cả job rác còn sót trong DB).
    const otherTenant = await app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: agentHdr('t_khong_ton_tai') });
    assert.equal(otherTenant.statusCode, 204);
    const stillQueued = await app.inject({ method: 'GET', url: `/v1/print/jobs/${jobId}`, headers: auth(tokenA) });
    assert.equal(stillQueued.json().status, 'queued');

    const done = await processOne({ api: baseUrl, token: AGENT_TOKEN, tenant: tenantA, out: outDir, dryRun: true, printer: '' });
    assert.ok(done, 'phải xử lý được job');
    assert.equal(done.id, jobId);
    assert.equal(done.dryRun, true);

    // dry-run: có PDF + job JSON, chứng minh đúng nội dung đã nhận.
    const pdfBytes = await fs.readFile(path.join(outDir, `job-${jobId}.pdf`));
    assert.equal(pdfBytes.subarray(0, 4).toString('latin1'), '%PDF');
    const meta = JSON.parse(await fs.readFile(path.join(outDir, `job-${jobId}.json`), 'utf8'));
    assert.equal(meta.dryRun, true);
    assert.equal(meta.paper, 'A3s');
    assert.equal(meta.printer, 'HP Test');
    assert.equal(meta.bytes, FAKE_PDF.length);

    const after = await app.inject({ method: 'GET', url: `/v1/print/jobs/${jobId}`, headers: auth(tokenA) });
    // dry-run = giả lập, KHÔNG phải đã in giấy thật.
    assert.equal(after.json().status, 'simulated');
    assert.equal(after.json().dryRun, true);
    assert.equal(after.json().error, null);
    assert.match(after.json().contentSha256 || '', /^[0-9a-f]{64}$/);

    // Hàng đợi rỗng -> null (không vòng lặp vô hạn).
    const empty = await processOne({ api: baseUrl, token: AGENT_TOKEN, tenant: tenantA, out: outDir, dryRun: true, printer: '' });
    assert.equal(empty, null);
});

test('print agent: tenant khác không thấy job, agent báo lỗi thì job failed', async () => {
    const created = await app.inject({
        method: 'POST', url: '/v1/print/jobs', headers: auth(tokenA),
        payload: { templateId: TEMPLATE_ID, householdId },
    });
    const jobId = created.json().id;

    const other = await app.inject({ method: 'GET', url: `/v1/print/jobs/${jobId}`, headers: auth(tokenB) });
    assert.equal(other.statusCode, 404);

    const claim = await app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: agentHdr() });
    assert.equal(claim.statusCode, 200);
    assert.equal(claim.json().id, jobId);

    const failed = await app.inject({
        method: 'POST', url: `/v1/print/jobs/${jobId}/result`, headers: agentHdr(),
        payload: { ok: false, error: 'máy in không phản hồi' },
    });
    assert.equal(failed.statusCode, 200);
    assert.equal(failed.json().status, 'failed');
    assert.equal(failed.json().error, 'máy in không phản hồi');
});
