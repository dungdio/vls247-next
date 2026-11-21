/*
 * Cô lập nguyên nhân lệch giữa render legacy và render từ snapshot:
 *   A) legacy                      — đọc DB trực tiếp
 *   B) legacy + codec(encode→decode) — mọi dữ liệu đi qua codec nhưng vẫn là object sống
 *   C) renderSnapshot              — dữ liệu lấy từ records đã encode
 * Nếu A == B thì codec không mất mát; nếu B == C thì snapshotLoaders tra đúng.
 *
 * Chạy: node scripts/dev/probe-codec.mjs <longsoId> <familyId> [lang]
 */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const [longsoId = '1', familyId = '5e77f928cbd52004309293d1', lang = 'songngu'] = process.argv.slice(2);
const sha = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

const access = await engine.createModelsAccess({ uri: process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls' });
await engine.init({ access });

const a = await engine.render(longsoId, familyId, { lang });

// B: mọi giá trị đọc từ DB được encode rồi decode ngay (bỏ mọi thứ không JSON-safe nhưng giữ nguyên cấu trúc)
const wrapped = {};
for (const key of Object.keys(engine.modelsLoaders)) {
    const original = engine.modelsLoaders[key];
    wrapped[key] = async (...args) => engine.decode(engine.encode(await original(...args)));
}
const restore = engine.setLoaders(wrapped);
const b = await engine.render(longsoId, familyId, { lang });
restore();

const { snapshot, output: c0 } = await engine.buildSnapshot({ longsoId, familyId, lang });
const c = await engine.renderSnapshot(snapshot);

const rows = [
    ['A legacy', a],
    ['B legacy+codec', b],
    ['C snapshot', c],
    ['C0 build (legacy)', c0],
];
for (const [label, out] of rows) {
    console.log(`${label.padEnd(20)} sha=${sha(out.worships)} html=${engine.html(out.worships[0].lshtml).length}`);
}
console.log('A==B:', sha(a.worships) === sha(b.worships), '| B==C:', sha(b.worships) === sha(c.worships));

await access.close();
