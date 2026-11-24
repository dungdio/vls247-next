#!/usr/bin/env node
/** So file vendor trong repo với source gốc đã trích, liệt kê file đã bị sửa/thêm/thiếu. */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const repo = path.resolve(import.meta.dirname, '..', '..');
const ours = path.join(repo, 'packages/engine/vendor/server');
const orig = process.argv[2] || 'C:\\Users\\THHTP\\vls247\\src\\server';

const walk = (dir, base = '') => {
    const out = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const rel = base ? `${base}/${e.name}` : e.name;
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...walk(abs, rel));
        else if (/\.(js|json)$/.test(e.name)) out.push(rel);
    }
    return out;
};
const h = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

const oursFiles = new Set(walk(ours));
const origFiles = new Set(walk(orig));
const changed = []; const onlyOurs = []; const onlyOrig = [];
for (const rel of oursFiles) {
    const a = path.join(ours, rel);
    const b = path.join(orig, rel);
    if (!existsSync(b)) { onlyOurs.push(rel); continue; }
    if (h(a) !== h(b)) changed.push(rel);
}
for (const rel of origFiles) if (!oursFiles.has(rel)) onlyOrig.push(rel);
console.log(`vendor=${oursFiles.size} gốc=${origFiles.size}`);
console.log(`đã sửa (${changed.length}):\n  ${changed.join('\n  ')}`);
console.log(`chỉ vendor (${onlyOurs.length}): ${onlyOurs.slice(0, 12).join(', ')}`);
console.log(`chỉ gốc (${onlyOrig.length}): ${onlyOrig.slice(0, 12).join(', ')}`);
