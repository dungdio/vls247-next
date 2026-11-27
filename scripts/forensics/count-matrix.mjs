import fs from 'node:fs';

const p = 'docs/forensics/UI-PARITY/MATRIX.md';
const lines = fs.readFileSync(p, 'utf8').split('\n');
const valid = ['EXACT', 'MODIFIED', 'PARTIAL', 'MISSING', 'BROKEN', 'HIDDEN', 'ADDED', 'UNVERIFIED'];
const rows = [];
for (const l of lines) {
  if (!/^\| [A-E]\d+ \|/.test(l)) continue;
  const cells = l.split('|').slice(1, -1).map((s) => s.trim());
  rows.push({ id: cells[0], status: cells[4], diff: cells[5] });
}
const counts = {};
const bad = [];
for (const r of rows) {
  const parts = r.status.split('/').map((s) => s.trim());
  if (parts.length !== 1 || !valid.includes(parts[0])) bad.push(r);
  else counts[parts[0]] = (counts[parts[0]] || 0) + 1;
}
console.log('rows', rows.length);
console.log(JSON.stringify(counts, null, 2));
console.log('bad', bad.length);
for (const r of bad) console.log(' ', r.id, '->', r.status);
