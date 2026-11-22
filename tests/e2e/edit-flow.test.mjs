/**
 * E2E thật cho P2.3 — không mock engine, không mock DB, không mock PDF.
 *
 * Luồng: đăng nhập → chọn mẫu + hộ → sửa tín chủ → lưu → tải lại (persistence)
 *        → sửa chữ trên sớ (override 1 cell) → preview → PDF → print job
 *        → đổi dữ liệu nguồn rồi kiểm job PDF KHÔNG đổi (immutability).
 *
 * Chạy: node --test tests/e2e/   (cần VLS_FONTS_DIR + mongod 7102)
 *
 * Ghi chú kiểm nội dung: HTML của sớ song ngữ đã render chứa chữ của từng cell,
 * nhưng tên tín chủ được dịch sang Hán/Nôm theo cell nên KHÔNG grep được họ tên
 * đầy đủ. Vì vậy nội dung "đã sửa" được kiểm bằng cell override (chữ literal
 * người dùng gõ) — đúng cơ chế sửa chữ của bản gốc — và kiểm ở lớp HTML đầu vào
 * của PDF, vì PDF nhúng font subset + Identity-H nên không trích text được.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';

process.env.VLS_DEFAULT_TENANT = 'legacy';
process.env.VLS_SINGLE_TENANT = 'true';

const URI = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
const FONTS = process.env.VLS_FONTS_DIR;
const require = createRequire(import.meta.url);

const { ObjectId } = mongoose.mongo;
const { connect } = await import('../../packages/api/src/db.mjs');
const { buildApp } = await import('../../packages/api/src/app.mjs');
const { renderPdf, closePdfRenderer, readMediaBox, mmToPt } = await import('../../packages/api/src/pdf.mjs');

const MARKER = 'ZZE2E';

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

test('P2.3 E2E: sửa dữ liệu + sửa chữ trên sớ -> preview/PDF/job dùng đúng nội dung', { skip: !FONTS && 'cần VLS_FONTS_DIR' }, async (t) => {
    const engine = require('../../packages/engine/dist/engine.cjs');
    const db = await connect(URI);
    const access = await engine.createModelsAccess({ uri: URI });
    await engine.init({ access });

    // makePdf thật, nhưng ghi lại HTML đầu vào để kiểm nội dung (PDF nhúng font subset).
    const seen = [];
    const makePdf = async (html, opts) => {
        seen.push(html);
        return renderPdf(html, { ...opts, fontsDir: FONTS });
    };
    const app = buildApp({ db, engine, jwtSecret: 'e2e-secret', makePdf, agentToken: 'e2e-agent' });
    await app.ready();

    const email = `e2e-${Date.now()}@p23.local`;
    let token = null;
    let householdId = null;
    let legacyId = null;
    let personId = null;
    let personRev = 0;
    let jobId = null;

    const call = async (method, url, payload, headers = {}) => {
        const res = await app.inject({ method, url, payload, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
        return res;
    };
    const json = (res) => { try { return res.json(); } catch { return null; } };

    t.after(async () => {
        if (db) {
            if (jobId) await db.collections.printJobs.deleteMany({ _id: new ObjectId(String(jobId)) });
            if (householdId) {
                await db.db.collection('soOverrides').deleteMany({ householdId: String(householdId) });
                if (legacyId) {
                    const lid = legacyId instanceof ObjectId ? legacyId : new ObjectId(String(legacyId));
                    await db.db.collection('tinchus').deleteMany({ hoGiaDinh: lid });
                    await db.db.collection('diachicungs').deleteMany({ hoGiaDinh: lid });
                    await db.db.collection('thongtincungs').deleteMany({ hoGiaDinh: lid });
                    await db.db.collection('khachhangs').deleteMany({ _id: lid });
                }
                await db.collections.households.deleteMany({ _id: new ObjectId(String(householdId)) });
            }
            await db.collections.users.deleteMany({ email });
        }
        await app.close();
        await closePdfRenderer();
        await access.close();
        await db.close();
    });

    await t.test('đăng nhập', async () => {
        const res = await call('POST', '/v1/auth/register', { email, password: 'matkhau123' });
        assert.equal(res.statusCode, 201);
        token = json(res).token;
        assert.ok(token);
        assert.equal(json(res).user.tenantId, 'legacy', 'tenant dùng chung dữ liệu migrate');
    });

    let templateId = null;
    await t.test('chọn mẫu sớ + tạo hộ', async () => {
        const list = await call('GET', '/v1/templates?limit=200');
        assert.equal(list.statusCode, 200);
        const items = json(list).items;
        const tradition = items.find((x) => x.kind === 'tradition');
        assert.ok(tradition, 'phải có mẫu tradition để sửa chữ');
        templateId = Number(tradition.id);
        assert.ok(items.some((x) => x.id === '1'), 'mẫu 1 phải có trong dữ liệu migrate');

        const made = await call('POST', '/v1/households', { name: 'Hộ E2E P2.3' });
        assert.equal(made.statusCode, 201);
        householdId = json(made).id;
        // API không lộ legacyId (id nội bộ của render store); test lấy từ DB ở bước sau.
    });

    await t.test('thêm tín chủ -> 201, rev 0, ghi vào render store', async () => {
        const res = await call('POST', `/v1/households/${householdId}/persons`, {
            properName: { surname: 'Trần', midname: 'Minh', lastname: 'Bảo' },
            dob: { year: '1990' },
            vaiTro: 'chủ hộ',
            isHead: true,
            printable: true,
        });
        assert.equal(res.statusCode, 201);
        const p = json(res);
        personId = p.id;
        assert.equal(p.rev, 0);
        assert.equal(p.isHead, true, 'người đầu tiên tự là chủ hộ');
        assert.equal(p.properName.lastname, 'Bảo');

        const doc = await db.db.collection('tinchus').findOne({ _id: new ObjectId(String(personId)) });
        assert.ok(doc, 'phải ghi thẳng vào collection engine đọc');
        assert.equal(doc.hoh, true);
    });

    await t.test('sửa tín chủ: rev tăng, rev cũ -> 409, reload giữ thay đổi', async () => {
        const patched = await call('PATCH', `/v1/persons/${personId}`, { rev: 0, properName: { surname: 'Trần', midname: 'Minh', lastname: 'Bảo Châu' } });
        assert.equal(patched.statusCode, 200);
        personRev = json(patched).rev;
        assert.equal(json(patched).rev, 1);

        const stale = await call('PATCH', `/v1/persons/${personId}`, { rev: 0, lastname: 'Sai' });
        assert.equal(stale.statusCode, 409);
        assert.equal(json(stale).error.code, 'CONFLICT');
        assert.equal(json(stale).current.rev, 1, 'trả bản hiện tại để client merge tay');

        const reload = await call('GET', `/v1/households/${householdId}/persons`);
        assert.equal(reload.statusCode, 200);
        const p = json(reload).items.find((x) => x.id === personId);
        assert.equal(p.properName.lastname, 'Bảo Châu', 'tải lại phải thấy nội dung đã lưu');
        assert.equal(p.rev, 1);
    });

    await t.test('lấy id legacy của hộ từ DB (API không lộ id nội bộ)', async () => {
        const doc = await db.collections.households.findOne({ _id: new ObjectId(String(householdId)) });
        legacyId = doc.legacyId;
        assert.ok(legacyId, 'hộ mới phải có doc legacy để engine đọc được');
        const person = await db.db.collection('tinchus').findOne({ _id: new ObjectId(String(personId)) });
        assert.equal(String(person.hoGiaDinh), String(legacyId), 'tín chủ phải nằm dưới hộ legacy này');
        const kd = await db.db.collection('khachhangs').findOne({ _id: legacyId });
        assert.ok(kd, 'phải có doc khachhangs tương ứng');
        assert.ok((kd.giaQuyen || []).some((id) => String(id) === String(personId)), 'giaQuyen phải chứa tín chủ mới');
    });

    let cellId = null;
    await t.test('liệt kê ô chữ sửa được của mẫu', async () => {
        const res = await call('GET', `/v1/households/${householdId}/templates/${templateId}/cells?lang=songngu`);
        assert.equal(res.statusCode, 200);
        const body = json(res);
        assert.ok(body.worships.length >= 1);
        const w = body.worships[0];
        assert.equal(w.editable, true, 'phải là mẫu tradition mới sửa chữ được');
        const cell = w.cells.find((c) => c.qn || c.nom);
        assert.ok(cell, 'phải có ô chữ để sửa');
        cellId = String(cell.id);
    });

    await t.test('lưu chữ sửa trên MỘT bản sớ (override, không ghi template dùng chung)', async () => {
        const templateBefore = await db.db.collection('longsos').findOne({ _id: templateId });
        const res = await call('PUT', `/v1/households/${householdId}/overrides/${templateId}`, {
            rev: 0,
            cells: { [cellId]: { content: { update: { after: { qn: MARKER, nom: MARKER } } } } },
        });
        assert.equal(res.statusCode, 200);
        assert.equal(json(res).rev, 0);

        const stored = await db.db.collection('soOverrides').findOne({ tenantId: 'legacy', templateId, householdId: String(householdId) });
        assert.ok(stored, 'override phải lưu vào soOverrides');
        assert.equal(stored.cells[cellId].content.update.after.qn, MARKER);

        const templateAfter = await db.db.collection('longsos').findOne({ _id: templateId });
        const before = JSON.stringify(templateBefore.template.A3s.cells).length;
        const after = JSON.stringify(templateAfter.template.A3s.cells).length;
        assert.equal(after, before, 'template dùng chung KHÔNG được bị ghi đè');
    });

    await t.test('preview phản ánh chữ đã lưu', async () => {
        const res = await call('POST', '/v1/render/preview', { templateId, householdId, lang: 'songngu' });
        assert.equal(res.statusCode, 200, `preview ${res.statusCode}: ${JSON.stringify(json(res))}`);
        const body = json(res);
        assert.ok(body.htmlLength > 1000);
        assert.ok(body.html.includes(MARKER), 'bản render phải chứa chữ người dùng vừa sửa');
    });

    let pdfSha = null;
    await t.test('xuất PDF đúng khổ A3s và HTML đầu vào có chữ đã sửa', async () => {
        seen.length = 0;
        const res = await call('POST', '/v1/render/pdf', { templateId, householdId, lang: 'songngu' }, { 'x-vls-paper': 'A3s' });
        assert.equal(res.statusCode, 200, `pdf ${res.statusCode}: ${res.headers['content-type']}`);
        assert.match(res.headers['x-vls-paper'], /^A3s 470x300mm$/);
        const pdf = res.rawPayload;
        assert.ok(pdf.length > 100000, `PDF quá nhỏ: ${pdf.length}`);
        assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
        const box = readMediaBox(pdf);
        assert.ok(box, 'PDF phải có MediaBox');
        assert.ok(Math.abs(box.widthPt - mmToPt(470)) <= 1, `rộng ${box.widthPt}pt lệch quá 1pt`);
        assert.ok(Math.abs(box.heightPt - mmToPt(300)) <= 1, `cao ${box.heightPt}pt lệch quá 1pt`);
        assert.ok(seen.length >= 1, 'makePdf phải được gọi');
        assert.ok(seen[0].includes(MARKER), 'nội dung đưa vào PDF phải có chữ đã sửa');
        pdfSha = sha(pdf);
        assert.equal(pdfSha.length, 64);
    });

    await t.test('tạo print job -> đóng băng nội dung, đổi dữ liệu nguồn không làm đổi job', async () => {
        const created = await call('POST', '/v1/print/jobs', { templateId, householdId, lang: 'songngu', paper: 'A3s' });
        assert.equal(created.statusCode, 201, `job ${created.statusCode}: ${JSON.stringify(json(created))}`);
        const job = json(created);
        jobId = job.id;
        assert.equal(job.status, 'queued');
        assert.match(job.contentSha256, /^[0-9a-f]{64}$/);

        const first = await call('GET', `/v1/print/jobs/${jobId}/pdf`, null, { 'x-agent-token': 'e2e-agent', 'x-agent-tenant': 'legacy', 'x-agent-id': 'e2e' });
        assert.equal(first.statusCode, 200);
        // PDF do Chrome sinh có CreationDate/ID riêng nên so byte là sai; đóng băng nội dung
        // phải so ở lớp HTML mà job dùng để render (makePdf nhận chính html đó).
        const jobHtmlSha = sha(seen.at(-1));

        // Đổi dữ liệu nguồn sau khi user đã xác nhận in.
        const patched = await call('PATCH', `/v1/persons/${personId}`, { rev: personRev, properName: { surname: 'Trần', midname: 'Minh', lastname: 'Bảo Châu Khác' } });
        assert.equal(patched.statusCode, 200);
        personRev = json(patched).rev;

        const second = await call('GET', `/v1/print/jobs/${jobId}/pdf`, null, { 'x-agent-token': 'e2e-agent', 'x-agent-tenant': 'legacy', 'x-agent-id': 'e2e' });
        assert.equal(second.statusCode, 200);
        assert.equal(sha(seen.at(-1)), jobHtmlSha, 'job đã tạo phải render đúng nội dung đã xác nhận');

        // Job mới sau khi sửa dữ liệu phải có nội dung khác -> chứng minh sửa nguồn có tác dụng.
        const created2 = await call('POST', '/v1/print/jobs', { templateId, householdId, lang: 'songngu', paper: 'A3s' });
        assert.equal(created2.statusCode, 201);
        assert.notEqual(json(created2).contentSha256, job.contentSha256, 'nội dung job mới phải khác job cũ sau khi sửa nguồn');

        const reported = await call('POST', `/v1/print/jobs/${jobId}/result`, { ok: true, dryRun: false, pages: 1 }, { 'x-agent-token': 'e2e-agent', 'x-agent-tenant': 'legacy', 'x-agent-id': 'e2e' });
        assert.equal(reported.statusCode, 200);
        assert.equal(json(reported).status, 'printed');
    });

    await t.test('xoá override -> bản render trở lại như cũ', async () => {
        const del = await call('DELETE', `/v1/households/${householdId}/overrides/${templateId}?rev=0`);
        assert.equal(del.statusCode, 200);
        const res = await call('POST', '/v1/render/preview', { templateId, householdId, lang: 'songngu' });
        assert.equal(res.statusCode, 200);
        assert.equal(json(res).html.includes(MARKER), false, 'không còn override thì không còn chữ sửa');
    });

    await t.test('xoá tín chủ = soft delete, hộ rỗng -> preview 422', async () => {
        const del = await call('DELETE', `/v1/persons/${personId}?rev=${personRev}`);
        assert.equal(del.statusCode, 200);
        const doc = await db.db.collection('tinchus').findOne({ _id: new ObjectId(String(personId)) });
        assert.equal(doc.active, false, 'xoá mềm, không xoá cứng dữ liệu nguồn');

        const empty = await call('POST', '/v1/render/preview', { templateId, householdId, lang: 'songngu' });
        assert.equal(empty.statusCode, 422);
        assert.equal(json(empty).error.code, 'HOUSEHOLD_EMPTY');
    });
});
