import fs from 'node:fs';
const s = fs.readFileSync('analysis/main.prod.js', 'utf8');
for (const p of ['1760', 'super_long', 'PAPER_A3S']) {
  let i = -1, n = 0;
  while ((i = s.indexOf(p, i + 1)) >= 0 && n < 6) {
    n++;
    console.log(`[${p}] line`, s.slice(0, i).split('\n').length, '::', s.slice(i - 200, i + 240).replace(/\n/g, ' '));
  }
}
