import fs from 'node:fs';
const s = fs.readFileSync('analysis/main.prod.js', 'utf8');
const i = s.indexOf('{key:"a3s"');
console.log('char', i, 'line', s.slice(0, i).split('\n').length);
console.log(s.slice(i - 40, i + 1050));
