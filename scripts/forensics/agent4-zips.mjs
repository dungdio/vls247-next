// Agent 4: quét 763 zip longsogoc — liệt kê toàn bộ key top-level (và key lồng cấp 1/2)
// tìm key liên quan nền/ảnh/hoa văn; thống kê giá trị khác rỗng. Chỉ đọc.
import fs from 'node:fs';
import path from 'node:path';
import { readZipJson } from '../audit/zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const files = fs.readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.zip')).sort();
console.log('zip count:', files.length);

const topKeys = new Map();
const nestedKeys = new Map();
const hits = [];
let errors = 0;
const BG = /bg|back|ground|image|img|pattern|hoa|watermark|border|frame|khung|nen|nền|paper|texture|stamp|seal|logo/i;

function typeOf(v) {
  return Array.isArray(v) ? `array(${v.length})` : v === null ? 'null' : typeof v;
}

for (const f of files) {
  let j;
  try {
    j = JSON.parse(readZipJson(path.join(DIR, f)).text);
  } catch (e) {
    errors++;
    console.log('ERR', f, e.message);
    continue;
  }
  if (!j || typeof j !== 'object') { console.log('NONOBJ', f, typeof j); continue; }
  for (const [k, v] of Object.entries(j)) {
    const rec = topKeys.get(k) || { n: 0, types: new Set(), nonEmpty: 0, sample: undefined };
    rec.n++;
    rec.types.add(typeOf(v));
    const empty = v === '' || v === null || v === undefined || (Array.isArray(v) && v.length === 0);
    if (!empty) { rec.nonEmpty++; if (rec.sample === undefined) rec.sample = v; }
    topKeys.set(k, rec);
    if (BG.test(k)) hits.push({ file: f, key: k, type: typeOf(v), value: JSON.stringify(v).slice(0, 160) });
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const [k2, v2] of Object.entries(v)) {
        const rec2 = nestedKeys.get(`${k}.${k2}`) || { n: 0, types: new Set(), nonEmpty: 0, sample: undefined };
        rec2.n++;
        rec2.types.add(typeOf(v2));
        const empty2 = v2 === '' || v2 === null || v2 === undefined || (Array.isArray(v2) && v2.length === 0);
        if (!empty2) { rec2.nonEmpty++; if (rec2.sample === undefined) rec2.sample = v2; }
        nestedKeys.set(`${k}.${k2}`, rec2);
        if (BG.test(k2)) hits.push({ file: f, key: `${k}.${k2}`, type: typeOf(v2), value: JSON.stringify(v2).slice(0, 160) });
      }
    }
    if (Array.isArray(v) && v.length && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])) {
      for (const k2 of Object.keys(v[0])) {
        const rec2 = nestedKeys.get(`${k}[].${k2}`) || { n: 0, types: new Set(), nonEmpty: 0, sample: undefined };
        rec2.n++; rec2.types.add(typeOf(v[0][k2]));
        if (v[0][k2] !== '' && v[0][k2] != null) { rec2.nonEmpty++; if (rec2.sample === undefined) rec2.sample = v[0][k2]; }
        nestedKeys.set(`${k}[].${k2}`, rec2);
        if (BG.test(k2)) hits.push({ file: f, key: `${k}[].${k2}`, type: 'array-item', value: JSON.stringify(v[0][k2]).slice(0, 120) });
      }
    }
  }
}

console.log('\n== TOP-LEVEL KEYS (key | count | types | nonEmpty | sample) ==');
for (const [k, r] of [...topKeys].sort((a, b) => b[1].n - a[1].n)) {
  console.log(`${k} | ${r.n} | ${[...r.types].join(',')} | ${r.nonEmpty} | ${JSON.stringify(r.sample)?.slice(0, 100)}`);
}
console.log('\n== NESTED KEYS cấp 1 ==');
for (const [k, r] of [...nestedKeys].sort((a, b) => b[1].n - a[1].n).slice(0, 80)) {
  console.log(`${k} | ${r.n} | ${[...r.types].join(',')} | ${r.nonEmpty} | ${JSON.stringify(r.sample)?.slice(0, 90)}`);
}
console.log('\n== HITS nền/ảnh/hoa văn ==', hits.length);
for (const h of hits.slice(0, 40)) console.log(`${h.file} | ${h.key} | ${h.type} | ${h.value}`);
console.log('errors:', errors);
