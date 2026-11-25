// Trích một module webpack khỏi bundle (chỉ đọc): node scripts/audit/extract-module.mjs <file> <moduleKeySubstring>
import { readFileSync, writeFileSync } from 'node:fs';

const [, , file, key, out] = process.argv;
if (!file || !key) { console.error('usage: node scripts/audit/extract-module.mjs <file> <moduleKeySubstring> [outFile]'); process.exit(2); }
const text = readFileSync(file, 'utf8');

const start = text.indexOf(key);
if (start < 0) { console.error(`not found: ${key}`); process.exit(1); }
// module ends at the next top-level module key `,"./` after start
let end = text.indexOf(',"./', start + key.length);
if (end < 0) end = text.length;
const body = text.slice(start, end);
if (out) writeFileSync(out, body, 'utf8');
else console.log(body);
console.error(`# ${body.length} chars${out ? ` -> ${out}` : ''}`);
