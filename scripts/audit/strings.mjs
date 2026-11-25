// Trích chuỗi ASCII/UTF-16 in được từ file nhị phân để đọc export/API (chỉ đọc, không sửa file).
// Dùng: node scripts/audit/strings.mjs <file> [minLen] [--grep regex]
import { readFileSync } from 'node:fs';

const [, , file, minArg, ...rest] = process.argv;
if (!file) { console.error('usage: node scripts/audit/strings.mjs <file> [minLen] [--grep regex]'); process.exit(2); }
const min = Number(minArg) || 4;
const gi = rest.indexOf('--grep');
const re = gi >= 0 ? new RegExp(rest[gi + 1], 'i') : null;

const buf = readFileSync(file);
const out = new Set();
const push = (s) => { if (s.length >= min && (!re || re.test(s))) out.add(s); };

// ASCII
let cur = '';
for (const b of buf) {
    if (b >= 0x20 && b < 0x7f) cur += String.fromCharCode(b);
    else { push(cur); cur = ''; }
}
push(cur);

// UTF-16LE
for (let i = 0; i + 1 < buf.length; i += 2) {
    let j = i; let s = '';
    while (j + 1 < buf.length) {
        const code = buf[j] | (buf[j + 1] << 8);
        if (code >= 0x20 && code < 0x7f) { s += String.fromCharCode(code); j += 2; } else break;
    }
    if (s.length >= min) push(s);
}

for (const s of [...out].slice(0, 4000)) console.log(s);
console.error(`# ${out.size} strings, min=${min}${re ? `, grep=/${re.source}/` : ''}`);
