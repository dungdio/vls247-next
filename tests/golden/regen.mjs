#!/usr/bin/env node
/**
 * Sinh lại `tests/golden/expected.json` từ output hiện tại của engine.
 *
 * CẢNH BÁO (re-runtime kiểm chứng độc lập, TEAM-re-runtime.md Q4): đây là baseline
 * **SELF-GENERATED** — pin chống hồi quy, KHÔNG phải reference của bản gốc.
 * PASS golden chỉ chứng minh "output không đổi so với chính nó", không chứng minh khớp
 * app gốc; đừng trích nó làm bằng chứng parity.
 *
 * Chỉ dùng khi thay đổi là CÓ CHỦ Ý và đã có bằng chứng (ghi vào docs/forensics).
 * Lần dùng đầu tiên: khôi phục `window.VLS_BG_BASE64` — map của bản gốc là STALE so với
 * `main.prod.js` đã ship (xem docs/forensics/REF-STALENESS.md), nên baseline cũ thiếu khối nền.
 *
 * Cách chạy: VLS_FONTS_DIR=… node tests/golden/regen.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const file = new URL('./expected.json', import.meta.url);
const cases = JSON.parse(readFileSync(file, 'utf8'));

const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';
if (!process.env.VLS_FONTS_DIR) {
    console.error('VLS_FONTS_DIR chưa đặt');
    process.exit(2);
}
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = process.env.VLS_LOGLEVEL || '0';

const engine = require('../../packages/engine/dist/engine.cjs');
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
const out = [];
try {
    for (const c of cases) {
        const res = await engine.render(c.longSoId, c.familyId);
        const first = res.worships[0];
        const info = engine.describe(first ? first.lshtml : null);
        out.push({
            ...c,
            lsname: res.lsname,
            lslang: res.lslang,
            kind: info.kind,
            pages: info.pages ?? c.pages,
            htmlLength: info.htmlLength,
            outSha256: sha256(JSON.stringify(res.worships)),
        });
        console.log('updated', c.longSoId, info.htmlLength);
    }
} finally {
    await access.close();
}
writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log('wrote', shortPath());
function shortPath() {
    return 'tests/golden/expected.json';
}
process.exit(0);
