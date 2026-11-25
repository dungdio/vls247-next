// In ngữ cảnh quanh từ khoá trong bundle JS (chỉ đọc).
// Dùng: node scripts/audit/snippets.mjs <file> <keyword> [radius]
import { readFileSync } from 'node:fs';

const [, , file, kw, radArg] = process.argv;
if (!file || !kw) { console.error('usage: node scripts/audit/snippets.mjs <file> <keyword> [radius]'); process.exit(2); }
const rad = Number(radArg) || 400;
const text = readFileSync(file, 'utf8');

let i = -1; let n = 0;
while ((i = text.indexOf(kw, i + 1)) !== -1) {
    n += 1;
    const from = Math.max(0, i - rad);
    const to = Math.min(text.length, i + kw.length + rad);
    console.log(`\n===== #${n} @${i} =====`);
    console.log(text.slice(from, to).replace(/\s+/g, ' '));
}
console.error(`# ${n} occurrences of ${kw}`);
