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
const agentHdr = (tenant = tenantA) => ({ 'x-agent-token': AGENT_TOKEN, 'x-agent-tenant': tenant, 'x-agent-id': 'test-agent', 'x-agent-protocol': '2' });

async function cleanup() {
    const users = await db.collections.users.find({ email: /@print\.local$/ }).toArray();
    const ids = [...new Set(users.map(u => u.tenantId))];
    if (ids.length) {
        for (const c of Object.values(db.collections)) {
            if (c === db.collections.templatePayloads) continue;
            await c.deleteMany({ tenantId: { $in: ids } });
        }
    }
    for (const name of ['paperProfiles', 'printRuns']) {
        await db.db.collection(name).deleteMany({ tenantId: { $in: ids } });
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
        method: 'POST', url: `/v1/print/jobs/${jobId}/result`, headers: { ...agentHdr(), 'x-claim-token': claim.json().claimToken },
        payload: { ok: false, error: 'máy in không phản hồi' },
    });
    assert.equal(failed.statusCode, 200);
    assert.equal(failed.json().status, 'failed');
    assert.equal(failed.json().error, 'máy in không phản hồi');
});

test('print jobs: dedupe theo ý định và nhận lại chỉ khi chưa gửi driver', async () => {
    const profileReq = await app.inject({
        method: 'POST', url: '/v1/print/paper-profiles', headers: auth(tokenA),
        payload: { name: 'Giấy thử', printer: 'HP Test', paper: 'A3s', mode: 'preprinted' },
    });
    assert.equal(profileReq.statusCode, 201, profileReq.body);
    const paperProfileId = profileReq.json().id;
    const profileUrl = `/v1/print/paper-profiles/${paperProfileId}`;
    const testPayload = { templateId: TEMPLATE_ID, householdId, paperProfileId };
    const create = (payload) => app.inject({
        method: 'POST', url: '/v1/print/jobs',
        headers: { ...auth(tokenA), 'idempotency-key': payload.calibrationPrint ? 'calibration' : 'unverified-profile' }, payload,
    });
    assert.equal((await create(testPayload)).statusCode, 409);
    const calibration = await create({ ...testPayload, calibrationPrint: true });
    assert.equal(calibration.statusCode, 201, calibration.body);
    const calibrationId = calibration.json().id;
    const verify = () => app.inject({
        method: 'POST', url: profileUrl + '/verify', headers: auth(tokenA), payload: { testJobId: calibrationId },
    });
    assert.equal((await verify()).statusCode, 409);

    const calibrationClaim = (await app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: agentHdr() })).json();
    assert.equal(calibrationClaim.id, calibrationId);
    const calibrationLease = { ...agentHdr(), 'x-claim-token': calibrationClaim.claimToken };
    const calibrationUrl = `/v1/print/jobs/${calibrationId}`;
    assert.equal((await app.inject({ method: 'POST', url: calibrationUrl + '/spool', headers: calibrationLease })).statusCode, 200);
    const spooled = await app.inject({
        method: 'POST', url: calibrationUrl + '/result', headers: calibrationLease, payload: { ok: true },
    });
    assert.equal(spooled.json().status, 'spooled-unknown');
    assert.equal((await verify()).statusCode, 409);
    const confirmed = await app.inject({
        method: 'POST', url: calibrationUrl + '/resolve', headers: auth(tokenA), payload: { printed: true },
    });
    assert.equal(confirmed.json().status, 'printed');
    assert.equal((await verify()).statusCode, 200);

    const requests = { ...testPayload, copies: 3 };
    const headers = { ...auth(tokenA), 'idempotency-key': 'same-print-intent' };
    const enqueue = (payload) => app.inject({ method: 'POST', url: '/v1/print/jobs', headers, payload });
    const [first, second] = await Promise.all([enqueue(requests), enqueue(requests)]);
    assert.deepEqual([first.statusCode, second.statusCode].sort(), [200, 201]);
    const id = first.json().id;
    const url = `/v1/print/jobs/${id}`;
    assert.equal(second.json().id, id);
    assert.equal(first.json().copies, 3);
    assert.equal((await enqueue({ ...requests, copies: 2 })).statusCode, 409);

    const claim = () => app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: agentHdr() });
    const firstClaim = (await claim()).json();
    assert.equal(firstClaim.id, id);
    const firstLease = { ...agentHdr(), 'x-claim-token': firstClaim.claimToken };
    const expire = () => db.collections.printJobs.updateOne(
        { _id: new ObjectId(id) }, { $set: { leaseUntil: new Date(0) } },
    );
    await expire();

    const secondClaim = (await claim()).json();
    assert.equal(secondClaim.id, id);
    assert.equal(secondClaim.attempts, 2);
    const secondLease = { ...agentHdr(), 'x-claim-token': secondClaim.claimToken };
    const spool = (lease) => app.inject({ method: 'POST', url: url + '/spool', headers: lease });
    assert.equal((await spool(firstLease)).statusCode, 409);
    assert.equal((await spool({ ...secondLease, 'x-agent-id': 'unrelated-agent' })).statusCode, 409);
    assert.equal((await spool(secondLease)).statusCode, 200);
    assert.equal((await spool(secondLease)).statusCode, 409);

    await expire();
    assert.equal((await claim()).statusCode, 204);
    const status = await app.inject({ method: 'GET', url, headers: auth(tokenA) });
    assert.equal(status.json().status, 'spooled-unknown');
    assert.equal(status.json().claimToken, undefined);
    const reprint = () => app.inject({
        method: 'POST', url: url + '/reprint', headers: { ...auth(tokenA), 'idempotency-key': 'intent-reprint' }, payload: {},
    });
    assert.equal((await reprint()).statusCode, 409);

    const resolution = await app.inject({
        method: 'POST', url: url + '/resolve', headers: auth(tokenA), payload: { printed: false },
    });
    assert.equal(resolution.json().status, 'failed');
    const newJob = await reprint();
    assert.equal(newJob.statusCode, 201, newJob.body);
    assert.equal(newJob.json().reprintOf, id);
    assert.equal(newJob.json().copies, 3);
    assert.equal(newJob.json().contentSha256, first.json().contentSha256);
    assert.notEqual(newJob.json().id, id);
    assert.equal((await reprint()).statusCode, 200);
    const updatedProfile = await app.inject({
        method: 'PATCH', url: profileUrl, headers: auth(tokenA), payload: { rev: 0, offsetXMm: 1.5 },
    });
    assert.equal(updatedProfile.statusCode, 200);
    assert.equal(updatedProfile.json().verifiedAt, null);
    assert.equal((await verify()).statusCode, 409);
    const staleJob = (await claim()).json();
    assert.equal(staleJob.id, newJob.json().id);
    assert.equal((await app.inject({
        method: 'POST', url: `/v1/print/jobs/${staleJob.id}/spool`,
        headers: { ...agentHdr(), 'x-claim-token': staleJob.claimToken },
    })).statusCode, 409);
});

test('đợt in vật lý: chuẩn bị trước, start/pause/resume/cancel theo đợt', async () => {
    const profile = await db.db.collection('paperProfiles').insertOne({
        tenantId: tenantA, name: 'Hồ sơ mẫu test', printer: 'HP Test', paper: 'A3s', mode: 'preprinted',
        rev: 0, verifiedAt: new Date(),
    });
    const createRun = () => app.inject({
        method: 'POST', url: '/v1/print/runs', headers: { ...auth(tokenA), 'idempotency-key': 'run-one' },
        payload: { name: 'Đợt kiểm tra', paperProfileId: String(profile.insertedId) },
    });
    const created = await createRun();
    assert.equal(created.statusCode, 201, created.body);
    assert.equal((await createRun()).statusCode, 200);
    const runId = created.json().id;
    const run = `/v1/print/runs/${runId}`;
    const action = (name) => app.inject({ method: 'POST', url: run + '/' + name, headers: auth(tokenA) });
    const add = (key) => app.inject({
        method: 'POST', url: '/v1/print/jobs', headers: { ...auth(tokenA), 'idempotency-key': key },
        payload: { templateId: TEMPLATE_ID, householdId, runId },
    });
    const claim = () => app.inject({ method: 'POST', url: '/v1/print/agent/claim', headers: agentHdr() });
    assert.equal((await action('start')).statusCode, 409, 'đợt trống');
    const first = await add('run-one-a');
    const second = await add('run-one-b');
    assert.equal(first.statusCode, 201, first.body);
    assert.equal(second.statusCode, 201, second.body);
    assert.equal((await add('run-one-a')).statusCode, 200);
    assert.equal((await claim()).statusCode, 204, 'đợt đang chuẩn bị');
    assert.equal((await action('start')).json().status, 'running');
    assert.equal((await add('run-one-late')).statusCode, 409);
    assert.equal((await action('pause')).json().status, 'paused');
    assert.equal((await claim()).statusCode, 204);
    assert.equal((await action('resume')).json().status, 'running');
    const claimed = (await claim()).json();
    assert.equal(claimed.id, first.json().id);
    const job = `/v1/print/jobs/${claimed.id}`;
    const lease = { ...agentHdr(), 'x-claim-token': claimed.claimToken };
    assert.equal((await app.inject({ method: 'POST', url: job + '/spool', headers: lease })).statusCode, 200);
    const cancelled = (await action('cancel')).json();
    assert.equal(cancelled.status, 'cancelled');
    assert.deepEqual(cancelled.counts, { spooling: 1, cancelled: 1 });
    assert.equal((await claim()).statusCode, 204);
    const result = await app.inject({
        method: 'POST', url: job + '/result', headers: lease, payload: { ok: true },
    });
    assert.equal(result.json().status, 'spooled-unknown');

    const cross = await app.inject({ method: 'GET', url: run, headers: auth(tokenB) });
    assert.equal(cross.statusCode, 404);
});
