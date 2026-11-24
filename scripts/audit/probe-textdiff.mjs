#!/usr/bin/env node
/** In các khác biệt text đầu tiên giữa ref và cand cho 1 id. Chỉ đọc artifact đã capture. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const [id, refDir = 'docs/audit/ref', candDir = 'docs/audit/cand-cold'] = process.argv.slice(2);
const load = (dir) => JSON.parse(readFileSync(path.join(repo, dir, `${id}.json`), 'utf8'));

const pages = (worships) => {
    const out = [];
    for (const w of worships) {
        const h = w.lshtml;
        if (Array.isArray(h)) out.push(...h);
        else if (typeof h === 'string') out.push(h);
        else if (h && typeof h === 'object' && Array.isArray(h.pages)) out.push(...h.pages);
        else if (h && typeof h === 'object' && typeof h.html === 'string') out.push(h.html);
    }
    return out;
};
const textOf = (html) => html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, '\u0001')
    .split('\u0001').map((s) => s.trim()).filter(Boolean);

const r = pages(load(refDir).result.worships);
const c = pages(load(candDir).result.worships);
console.log(`trang: ref=${r.length} cand=${c.length}`);
const rt = textOf(r[0]);
const ct = textOf(c[0]);
let i = 0;
let shown = 0;
while (i < Math.max(rt.length, ct.length) && shown < 12) {
    if (rt[i] !== ct[i]) {
        console.log(`[${i}] ref=${JSON.stringify(rt[i])} cand=${JSON.stringify(ct[i])}`);
        shown += 1;
        // resync: nếu lệch do thiếu/thừa 1 phần tử
        if (rt[i + 1] === ct[i]) { i += 1; continue; }
        if (rt[i] === ct[i + 1]) { i += 1; continue; }
    }
    i += 1;
}
console.log(`tổng text node: ref=${rt.length} cand=${ct.length}`);
