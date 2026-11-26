// A7 helper: print contexts of literal needles in a large bundle.
const fs = require('fs');
const file = process.argv[2];
const needles = process.argv.slice(3);
const s = fs.readFileSync(file, 'utf8');
for (const q of needles) {
  let i = 0, idx = -1;
  while ((idx = s.indexOf(q, idx + 1)) !== -1) {
    i++;
    if (i <= 8) console.log('[' + q + '] @' + idx + ': ' + s.slice(Math.max(0, idx - 180), idx + 180).replace(/\n/g, ' '));
  }
  console.log('[' + q + '] total=' + i);
}
