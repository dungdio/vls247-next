// Lead (analysis phase): measure sequential vs parallel PDF throughput. Read-only.
import fs from 'node:fs';

const BASE = process.env.VLS_URL || 'http://127.0.0.1:3110';
const EMAIL = 'uat@vlso247.test', PASS = 'UatTest2026!', TEMPLATE = 504, PAPER = 'A3s';

const tok = async () => {
  const r = await fetch(`${BASE}/v1/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: EMAIL, password: PASS }) });
  const b = await r.json();
  return b.token || b.accessToken;
};

const main = async () => {
  const token = await tok();
  const hl = await (await fetch(`${BASE}/v1/households?limit=25`, { headers: { authorization: `Bearer ${token}` } })).json();
  const hh = hl.items.find((h) => /Hộ Phúc Thọ/.test(h.name)) || hl.items[0];
  const one = async () => {
    const t = process.hrtime.bigint();
    const res = await fetch(`${BASE}/v1/render/pdf`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ templateId: TEMPLATE, householdId: hh.id, lang: 'qn', paper: PAPER }),
    });
    const buf = Buffer.from(await res.arrayBuffer());
    return { ok: res.ok, ms: Math.round(Number(process.hrtime.bigint() - t) / 1e6), bytes: buf.length };
  };
  await one(); // warm

  const N = 8;
  let t = process.hrtime.bigint();
  const seq = [];
  for (let i = 0; i < N; i++) seq.push(await one());
  const seqMs = Math.round(Number(process.hrtime.bigint() - t) / 1e6);

  t = process.hrtime.bigint();
  const par = await Promise.all(Array.from({ length: N }, () => one()));
  const parMs = Math.round(Number(process.hrtime.bigint() - t) / 1e6);

  const out = {
    measuredAt: new Date().toISOString(), household: hh.name, template: TEMPLATE, paper: PAPER, pages: 1,
    sequential: { n: N, totalMs: seqMs, perPageMs: Math.round(seqMs / N), runs: seq.map((r) => r.ms) },
    parallel: { n: N, totalMs: parMs, perPageMs: Math.round(parMs / N), runs: par.map((r) => r.ms).sort((a, b) => a - b) },
    throughputPagesPerMin: { sequential: Math.round((N / seqMs) * 60000), parallel: Math.round((N / parMs) * 60000) },
    ok: seq.every((r) => r.ok) && par.every((r) => r.ok),
    bytes: seq[0].bytes,
  };
  console.log(JSON.stringify(out, null, 2));
  fs.writeFileSync('docs/product/pdf-throughput.json', JSON.stringify(out, null, 2));
};
main().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
