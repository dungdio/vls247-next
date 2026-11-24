#!/usr/bin/env node
/** Liệt kê multiset text node bị thiếu/thừa giữa ref và cand cho 1 id. Chỉ đọc artifact. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const [id, refDir = 'docs/audit/ref', candDir = 'docs/audit/cand-cold'] = process.argv.slice(2);
const load = (dir) => JSON.parse(readFileSync(path.join(repo, dir, `${id}.json`), 'utf8'));

const pageHtml = (worships) => {
    for (const w of worships) {
        const h = w.lshtml;
        if (typeof h === 'string') return h;
        if (Array.isArray(h)) return h[0];
        if (h && typeof h === 'object' && typeof h.html === 'string') return h.html;
    }
    return '';
};
const textOf = (html) => html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, '\u0001')
    .split('\u0001').map((s) => s.trim()).filter(Boolean);

const rt = textOf(pageHtml(load(refDir).result.worships));
const ct = textOf(pageHtml(load(candDir).result.worships));

const count = (arr) => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x) || 0) + 1); return m; };
const R = count(rt); const C = count(ct);
const onlyRef = []; const onlyCand = [];
for (const [k, v] of R) if ((C.get(k) || 0) < v) onlyRef.push([k, v - (C.get(k) || 0)]);
for (const [k, v] of C) if ((R.get(k) || 0) < v) onlyCand.push([k, v - (R.get(k) || 0)]);

console.log(`ref=${rt.length} cand=${ct.length} node`);
console.log('thiếu ở cand:', JSON.stringify(onlyRef.slice(0, 25)));
console.log('thừa ở cand:', JSON.stringify(onlyCand.slice(0, 25)));
