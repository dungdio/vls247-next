// agent1: read-only asar header stats (no extraction)
const fs = require('fs');
const p = process.argv[2];
const buf = fs.readFileSync(p);
const jsonSize = buf.readUInt32LE(12);
const header = JSON.parse(buf.slice(16, 16 + jsonSize).toString('utf8'));
const rows = [];
function walk(node, base) {
  for (const [name, v] of Object.entries(node.files || {})) {
    const path = base ? base + '/' + name : name;
    if (v.files) walk(v, path);
    else rows.push({ path, size: parseInt(v.size || 0, 10), unpacked: !!v.unpacked, link: v.link || null });
  }
}
walk(header, '');
const total = rows.reduce((a, r) => a + r.size, 0);
console.log('ENTRIES=' + rows.length + ' TOTAL_BYTES=' + total + ' UNPACKED=' + rows.filter(r => r.unpacked).length + ' LINKS=' + rows.filter(r => r.link).length);
// group by first segment, then by second if node_modules
const g = new Map();
for (const r of rows) {
  const parts = r.path.split('/');
  let key = parts[0];
  if (key === 'node_modules') key = 'node_modules/' + (parts[1] || '');
  const e = g.get(key) || { n: 0, b: 0, unp: 0 };
  e.n++; e.b += r.size; if (r.unpacked) e.unp++;
  g.set(key, e);
}
const sorted = [...g.entries()].sort((a, b) => b[1].b - a[1].b);
for (const [k, e] of sorted) console.log([k, e.n, e.b, e.unp].join('\t'));
console.log('---TOPLEVEL---');
const t = new Map();
for (const r of rows) {
  const key = r.path.split('/')[0];
  const e = t.get(key) || { n: 0, b: 0 };
  e.n++; e.b += r.size; t.set(key, e);
}
for (const [k, e] of [...t.entries()].sort((a, b) => b[1].b - a[1].b)) console.log([k, e.n, e.b].join('\t'));
if (process.argv[3] === 'dump') for (const r of rows) console.log([r.path, r.size, r.unpacked ? 'U' : '', r.link || ''].join('\t'));
