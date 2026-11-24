#!/usr/bin/env node
/** In từ của các cell id liên tiếp trong output ref/cand: node probe-cell-words.mjs 158 nom415 nom416 ... */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const [id, ...cells] = process.argv.slice(2);
const load = (dir) => {
    const j = JSON.parse(readFileSync(path.join(repo, dir, `${id}.json`), 'utf8'));
    const w = j.result.worships[0];
    return typeof w.lshtml === 'string' ? w.lshtml : (w.lshtml.html || JSON.stringify(w.lshtml));
};
const strip = (s) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

for (const [label, dir] of [['ref', 'docs/audit/ref'], ['our', 'docs/audit/cand-cold']]) {
    const h = load(dir);
    const out = [];
    for (const c of cells) {
        const i = h.indexOf(`id="${c}"`);
        if (i < 0) { out.push(`${c}=∅`); continue; }
        const j2 = h.indexOf('</div>', i);
        out.push(`${c}=${strip(h.slice(i, j2)).replace(/^[^>]*>/, '')}`);
    }
    console.log(label, out.join(' | '));
}
