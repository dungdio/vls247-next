#!/usr/bin/env node
/** Kiểm tra sự hiện diện của các cell id trong output ref/cand của 1 lòng sớ. */
import { readFileSync } from 'node:fs';
import path from 'node:path';

const repo = path.resolve(import.meta.dirname, '..', '..');
const [id, cells = 'nom422,nom423,nom424'] = process.argv.slice(2);
const load = (dir) => {
    const j = JSON.parse(readFileSync(path.join(repo, dir, `${id}.json`), 'utf8'));
    const w = j.result.worships[0];
    return typeof w.lshtml === 'string' ? w.lshtml : (w.lshtml.html || JSON.stringify(w.lshtml));
};

for (const [label, dir] of [['ref', 'docs/audit/ref'], ['our', 'docs/audit/cand-cold']]) {
    const h = load(dir);
    for (const c of cells.split(',')) {
        const needle = `id="${c}"`;
        const i = h.indexOf(needle);
        const info = i >= 0 ? h.slice(i + needle.length, i + needle.length + 60).replace(/\s+/g, ' ') : '';
        console.log(`${label}\t${c}\t${i}\t${info}`);
    }
}
