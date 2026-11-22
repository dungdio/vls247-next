/**
 * Smoke P2.2 trên dữ liệu thật: đăng ký user (single-tenant -> tenant `legacy`), tạo job in
 * cho mẫu 1 + hộ 8 tín chủ, chạy agent ở chế độ --dry-run, rồi kiểm PDF nhận được.
 *
 * Chạy: node scripts/dev/smoke-p22.mjs   (API phải đang chạy ở :3111, VLS_AGENT_TOKEN khớp)
 */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readMediaBox, mmToPt, PAPER_MM } from '../../packages/api/src/pdf.mjs';
import { processOne } from '../../packages/print-agent/src/agent.mjs';

const API = process.env.VLS_API || 'http://127.0.0.1:3111';
const AGENT_TOKEN = process.env.VLS_AGENT_TOKEN;
const TEMPLATE = 1;
const HOUSEHOLD = '5e77f928cbd52004309293d1';

const j = async (res) => {
    const text = await res.text();
    try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
};

const email = `smoke-p22-${Date.now()}@smoke.local`;
const reg = await j(await fetch(`${API}/v1/auth/register`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'matkhau123' }),
}));
if (reg.status !== 201) throw new Error(`register ${reg.status}: ${JSON.stringify(reg.body)}`);
const { token, user } = reg.body;
console.log(`user ${email} tenant=${user.tenantId}`);

const created = await j(await fetch(`${API}/v1/print/jobs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ templateId: TEMPLATE, householdId: HOUSEHOLD, paper: 'A3s', printer: 'Smoke Printer' }),
}));
if (created.status !== 201) throw new Error(`job ${created.status}: ${JSON.stringify(created.body)}`);
const jobId = created.body.id;
console.log(`job ${jobId} status=${created.body.status} paper=${created.body.paper}`);

const out = await fs.mkdtemp(path.join(os.tmpdir(), 'vls-smoke-p22-'));
const done = await processOne({ api: API, token: AGENT_TOKEN, out, dryRun: true, printer: '' });
console.log(`agent: ${JSON.stringify({ id: done && done.id, bytes: done && done.bytes, file: done && done.file, dryRun: done && done.dryRun })}`);

const after = await j(await fetch(`${API}/v1/print/jobs/${jobId}`, { headers: { authorization: `Bearer ${token}` } }));
console.log(`job sau agent: status=${after.body.status} error=${after.body.error}`);

const pdf = await fs.readFile(path.join(out, `job-${jobId}.pdf`));
const box = readMediaBox(pdf);
const exp = PAPER_MM.A3s;
const dw = Math.abs(box.widthPt - mmToPt(exp.width));
const dh = Math.abs(box.heightPt - mmToPt(exp.height));
const fonts = (pdf.toString('latin1').match(/\/FontFile2/g) || []).length;
console.log(`pdf bytes=${pdf.length} mediabox=${box.widthPt.toFixed(2)}x${box.heightPt.toFixed(2)}pt ` +
    `lệch=${dw.toFixed(2)}/${dh.toFixed(2)}pt FontFile2=${fonts} magic=${pdf.subarray(0, 4).toString('latin1')}`);

const meta = JSON.parse(await fs.readFile(path.join(out, `job-${jobId}.json`), 'utf8'));
const ok = after.body.status === 'printed' && meta.dryRun === true && meta.bytes === pdf.length
    && pdf.subarray(0, 4).toString('latin1') === '%PDF' && dw < 1 && dh < 1 && fonts >= 1;
console.log(ok ? 'SMOKE P2.2 OK' : 'SMOKE P2.2 FAILED');
await fs.rm(out, { recursive: true, force: true });
process.exit(ok ? 0 : 1);
