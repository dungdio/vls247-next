// Agent 4: grep file lớn/minified với ngữ cảnh ngắn, in offset + line nếu đếm được.
import fs from 'node:fs';
const file = process.argv[2];
const pattern = process.argv[3];
const ctx = Number(process.argv[4] || 90);
const max = Number(process.argv[5] || 60);
const s = fs.readFileSync(file, 'utf8');
const re = new RegExp(pattern, 'gi');
let m, n = 0;
while ((m = re.exec(s)) && n < max) {
  n++;
  const a = Math.max(0, m.index - ctx);
  const b = Math.min(s.length, m.index + m[0].length + ctx);
  const line = s.slice(0, m.index).split('\n').length;
  console.log(`\n--- #${n} off=${m.index} line=${line} ---`);
  console.log(s.slice(a, b).replace(/\s+/g, ' '));
}
console.log(`\nTOTAL SHOWN ${n} (limit ${max}) | file chars ${s.length}`);
