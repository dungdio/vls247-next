#!/usr/bin/env node
/** Kiểm tra phụ thuộc thứ tự: render cùng một mẫu trước/sau mẫu khác trong CÙNG tiến trình. */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = path.resolve(import.meta.dirname, '..', '..');
const FAMILY = '5e77f928cbd52004309293d1';
const ids = process.argv.slice(2).map(Number);
if (!ids.length) throw new Error('cần id');

process.env.MONGODB_URI = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls2';
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = '0';
const engine = await import(pathToFileURL(path.join(repo, 'packages/engine/dist/engine.cjs')).href);
const api = engine.default ?? engine;
const access = await api.createModelsAccess({ uri: process.env.MONGODB_URI });
await api.init({ access });
const sha = (w) => createHash('sha256').update(JSON.stringify(w)).digest('hex').slice(0, 12);

const order = [...ids, ids[0]];
for (const id of order) {
    const r = await api.render(String(id), FAMILY);
    console.log(`id=${id} sha=${sha(r.worships)} len=${JSON.stringify(r.worships).length}`);
}
await api.close?.();
process.exit(0);
