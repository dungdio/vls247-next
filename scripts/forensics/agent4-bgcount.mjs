import fs from 'node:fs';
const s = fs.readFileSync('analysis/main.prod.js', 'utf8');
let i = -1, n = 0;
while ((i = s.indexOf('VLS_BG_BASE64', i + 1)) >= 0) {
  n++;
  console.log(n, 'line', s.slice(0, i).split('\n').length, 'char', i, '::', s.slice(i - 90, i + 70).replace(/\n/g, ' '));
}
console.log('total', n);
const r = fs.readFileSync('C:/Users/THHTP/vls247-next/analysis/renderer.prod.js', 'utf8');
console.log('renderer VLS_BG:', r.includes('VLS_BG_BASE64'), 'vlsscript:', r.includes('vlsscript'));
