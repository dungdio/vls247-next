// Sinh module nền giấy từ 5 JPEG đã trích từ bundle gốc.
// Nguồn: docs/forensics/assets/paper/*.jpg (md5 ghi trong index.json)
// Đích: packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'docs/forensics/assets/paper';
const OUT = 'packages/engine/vendor/server/vlstpl_engine/bg_base64_map.js';
const KEYS = ['a3s', 'a3', 'a2', 'long', 'super_long'];

const parts = [];
for (const k of KEYS) {
  const p = path.join(SRC, `${k}.jpg`);
  if (!fs.existsSync(p)) throw new Error(`thiếu ${p}`);
  const b64 = fs.readFileSync(p).toString('base64');
  parts.push(`    ${k}:\n        'data:image/jpeg;base64,${b64}',`);
}

const out = `/**
 * Ảnh nền giấy của lòng sớ (JPEG base64) — trích từ bundle gốc
 * \`app/server/vlstpl_engine/bg_base64_map.js\` (5 khổ: a3s, a3, a2, long, super_long).
 *
 * Sinh tự động bởi scripts/forensics/gen-bg-base64-map.mjs — KHÔNG sửa tay.
 */
export default {
${parts.join('\n')}
};
`;

fs.writeFileSync(OUT, out, 'utf8');
console.log('wrote', OUT, (out.length / 1024).toFixed(1) + ' KB');
