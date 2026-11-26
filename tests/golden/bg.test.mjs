#!/usr/bin/env node
/**
 * Nền giấy: HTML render phải mang `window.VLS_BG_BASE64` đúng ảnh theo khổ (a3s).
 * Bản gốc: `main.prod.js` @2540629 phát biến này; CSS do editor phía client gán.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');

const uri = process.env.VLS_MONGO_URI || 'mongodb://127.0.0.1:7102/vls';
if (!process.env.VLS_FONTS_DIR) {
    console.error('VLS_FONTS_DIR chưa đặt');
    process.exit(2);
}
process.env.MONGODB_URI = uri;
process.env.VLS_SKIP_ES = 'true';
process.env.VLS_LOGLEVEL = '0';

const A3S = { width: 1776, height: 1134, bytes: 97711 };

const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
let failed = 0;
try {
    const out = await engine.render('1', '5e77f928cbd52004309293d1');
    const html = out.worships[0].lshtml.html;
    const m = html.match(/window\.VLS_BG_BASE64 = "(data:image\/jpeg;base64,[^"]+)"/);
    const checks = [];
    checks.push(['có VLS_BG_BASE64', Boolean(m)]);
    if (m) {
        const buf = Buffer.from(m[1].split(',')[1], 'base64');
        checks.push(['là JPEG (ffd8ff)', buf.subarray(0, 3).toString('hex') === 'ffd8ff']);
        checks.push([`đúng ảnh a3s (${A3S.bytes} B)`, buf.length === A3S.bytes]);
        const w = buf.readUInt16BE(0);
        checks.push(['byte đầu hợp lệ', w === 0xffd8]);
    }
    for (const [name, ok] of checks) {
        if (!ok) failed += 1;
        console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
    }
} finally {
    await access.close();
}
console.log(failed === 0 ? '\nBG OK' : `\nBG FAILED — ${failed} check(s)`);
process.exit(failed === 0 ? 0 : 1);
