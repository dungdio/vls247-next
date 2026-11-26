import fs from 'node:fs';
const p = 'packages/engine/vendor/server/vlstpl_engine/template.js';
const s = fs.readFileSync(p, 'utf8');
const i = s.indexOf('exportToHTMLv2(');
console.log('line', s.slice(0, i).split('\n').length);
console.log(s.slice(i - 80, i + 700));
