// Lead (analysis phase): measure PDF pipeline latency. Read-only: renders PDF, writes nothing to DB.
import fs from 'node:fs';

const BASE = process.env.VLS_URL || 'http://127.0.0.1:3110';
const EMAIL = 'uat@vlso247.test';
const PASS = 'UatTest2026!';
const TEMPLATE = Number(process.env.VLS_TPL || 504); // Phúc Thọ qn
const PAPER = process.env.VLS_PAPER || 'A3s';

const t0 = (t) => `${(Number(t) / 1e6).toFixed(0)}ms`;

async function main() {
  let t = process.hrtime.bigint();
  const login = await fetch(`${BASE}/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASS }),
  });
  const lb = await login.json();
  if (!login.ok) throw new Error(`login ${login.status} ${JSON.stringify(lb)}`);
  const token = lb.token || lb.accessToken;
  console.log('login', t0(process.hrtime.bigint() - t));

  const list = await fetch(`${BASE}/v1/households?limit=50`, { headers: { authorization: `Bearer ${token}` } });
  const lb2 = await list.json();
  const items = lb2.items || [];
  console.log('households', items.length);
  let target = null;
  for (const hh of items) {
    const r = await fetch(`${BASE}/v1/households/${hh.id}/persons`, { headers: { authorization: `Bearer ${token}` } });
    const pb = await r.json();
    const n = (pb.items || []).length;
    if (n > 0) { target = { id: hh.id, name: hh.name, n }; break; }
  }
  if (!target) throw new Error('no household with persons');
  console.log('target', target.id, target.name, 'persons', target.n);

  const runs = [];
  for (let i = 0; i < 4; i++) {
    t = process.hrtime.bigint();
    const res = await fetch(`${BASE}/v1/render/pdf`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ templateId: TEMPLATE, householdId: target.id, lang: 'qn', paper: PAPER }),
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    runs.push({ ok: res.ok, status: res.status, bytes: buf.length, ms: Math.round(ms), paper: res.headers.get('x-vls-paper'), pages: res.headers.get('x-vls-pages') });
    if (!res.ok) console.log('ERR body', buf.toString('utf8').slice(0, 300));
  }
  console.log(JSON.stringify({ template: TEMPLATE, paper: PAPER, runs }, null, 2));
  const ok = runs.filter((r) => r.ok);
  if (ok.length) {
    const sorted = ok.map((r) => r.ms).sort((a, b) => a - b);
    fs.writeFileSync('docs/product/pdf-latency.json', JSON.stringify({ measuredAt: new Date().toISOString(), base: BASE, template: TEMPLATE, paper: PAPER, household: target, runs }, null, 2));
    console.log('median ms', sorted[Math.floor(sorted.length / 2)], 'min', sorted[0], 'max', sorted[sorted.length - 1]);
  }
}

main().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
