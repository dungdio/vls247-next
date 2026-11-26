import fs from 'node:fs';
const s = fs.readFileSync('analysis/main.prod.js', 'utf8');
for (const p of ['includeBackground', 'printBackground', 'Puppeteer', 'vlscontent']) {
  let n = 0, i = -1;
  while ((i = s.indexOf(p, i + 1)) >= 0) n++;
  console.log(p, n);
}
// ngữ cảnh gọi pdf của app (không phải lib): tìm 'includeBackground:' 
let i = -1;
while ((i = s.indexOf('includeBackground', i + 1)) >= 0) {
  console.log('---', s.slice(0, i).split('\n').length, s.slice(i - 160, i + 120).replace(/\n/g, ' '));
}
