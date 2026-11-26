import fs from 'node:fs';

const buf = fs.readFileSync(process.argv[2] || 'analysis/main.prod.js');
const s = buf.toString('latin1');

function ctx(needle, before = 900, after = 400, max = 5) {
  let i = -1, n = 0;
  while ((i = s.indexOf(needle, i + 1)) !== -1 && n < max) {
    n++;
    console.log('=== ' + needle + ' @' + i + ' ===');
    console.log(s.slice(Math.max(0, i - before), i + after));
    console.log();
  }
  console.log('hits:', n);
}

ctx('a3s.jpg', 1200, 600);
ctx('VLS_BG_BASE64 =', 1400, 200, 1);
