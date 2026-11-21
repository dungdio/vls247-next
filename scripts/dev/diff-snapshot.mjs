/*
 * Debug: tìm khác biệt giữa render legacy và render từ snapshot cho một template.
 * Chạy: node scripts/dev/diff-snapshot.mjs <longsoId> <familyId> [lang]
 */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const [longsoId = '1', familyId = '5e77f928cbd52004309293d1', lang = 'songngu'] = process.argv.slice(2);

const sha = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');

const access = await engine.createModelsAccess({ uri: process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls' });
await engine.init({ access });

const { snapshot, output: legacy } = await engine.buildSnapshot({ longsoId, familyId, lang });
const replay = await engine.renderSnapshot(JSON.parse(JSON.stringify(snapshot)));

console.log('legacy  sha', sha(legacy.worships), 'worships', legacy.worships.length);
console.log('replay  sha', sha(replay.worships), 'worships', replay.worships.length);

for (let i = 0; i < Math.max(legacy.worships.length, replay.worships.length); i += 1) {
    const a = legacy.worships[i];
    const b = replay.worships[i];
    if (!a || !b) { console.log(`worship #${i}: chỉ có một bên`); continue; }
    const ha = engine.html(a.lshtml);
    const hb = engine.html(b.lshtml);
    if (ha === hb) { console.log(`worship #${i}: GIỐNG (${ha.length})`); continue; }
    let k = 0;
    while (k < Math.min(ha.length, hb.length) && ha[k] === hb[k]) k += 1;
    console.log(`worship #${i}: KHÁC tại ${k}/${ha.length} vs ${hb.length}`);
    console.log('  legacy:', JSON.stringify(ha.slice(Math.max(0, k - 90), k + 90)));
    console.log('  replay:', JSON.stringify(hb.slice(Math.max(0, k - 90), k + 90)));
}

await access.close();
