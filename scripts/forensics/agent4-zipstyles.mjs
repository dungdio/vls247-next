// Agent 4: quét sâu 763 zip longsogoc — key style của cell + mọi key chứa bg/màu/nền
import fs from 'node:fs';
import path from 'node:path';
import { readZipJson } from '../../scripts/audit/zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const files = fs.readdirSync(DIR).filter((f) => f.toLowerCase().endsWith('.zip'));
const styleKeys = new Map();
const otherKeys = new Map();
const hits = new Map();
let docs = 0, cells = 0, parseErr = 0;
const bgish = /(^|\.)(bg|background|backdrop|paper|pattern|texture|image|img|watermark|hoa|nen|nền|frame|khung|border|stamp|seal|logo)/i;

function walk(obj, prefix, depth) {
  if (!obj || typeof obj !== 'object' || depth > 6) return;
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (depth <= 2) otherKeys.set(p, (otherKeys.get(p) || 0) + 1);
    if (bgish.test(k) || (typeof v === 'string' && /data:image|\.png|\.jpe?g/i.test(v))) {
      hits.set(`${p} :: ${String(v).slice(0, 60)}`, (hits.get(`${p} :: ${String(v).slice(0, 60)}`) || 0) + 1);
    }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`, depth + 1));
    else if (typeof v === 'object') walk(v, p, depth + 1);
  }
}

for (const f of files) {
  try {
    const { text } = readZipJson(path.join(DIR, f));
    const doc = JSON.parse(text);
    docs++;
    for (const tpl of Object.values(doc.template || {})) {
      for (const c of tpl.cells || []) {
        cells++;
        for (const k of Object.keys(c.style || {})) styleKeys.set(k, (styleKeys.get(k) || 0) + 1);
      }
    }
    walk(doc, '', 0);
  } catch (e) {
    parseErr++;
  }
}
console.log('zips:', files.length, 'parsed:', docs, 'cells:', cells, 'parseErr:', parseErr);
console.log('style keys:', [...styleKeys.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' | '));
console.log('bg/image-like hits:', hits.size ? [...hits.entries()].slice(0, 20).map(([k, v]) => `${k} (${v})`).join('\n  ') : 'NONE');
console.log('top-level keys:', [...otherKeys.entries()].filter(([k]) => !k.includes('.')).map(([k, v]) => `${k}:${v}`).join(' | '));
