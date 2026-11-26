// A7: extract webpack modules from main.prod.js for license/service audit (read-only source).
const fs = require('fs');
const path = require('path');
const SRC = 'C:/Users/THHTP/vls247-next/analysis/main.prod.js';
const OUT = 'C:/Users/THHTP/vls247-next/scripts/forensics/_a7';
const s = fs.readFileSync(SRC, 'utf8');
const re = /"\.\/([^"]+\.js)":function\(/g;
const marks = [];
let m;
while ((m = re.exec(s))) marks.push({ key: m[1], start: m.index, bodyStart: m.index + m[0].length });
marks.push({ key: '__EOF__', start: s.length, bodyStart: s.length });
fs.mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
const idx = new Map(marks.map((x, i) => [x.key, i]));
for (const w of wanted) {
  const i = idx.get(w);
  if (i === undefined) { console.log('MISSING', w); continue; }
  const body = s.slice(marks[i].bodyStart, marks[i + 1].start);
  const file = path.join(OUT, w.replace(/[\/\\]/g, '__'));
  fs.writeFileSync(file, body);
  console.log(w, body.length, file);
}
