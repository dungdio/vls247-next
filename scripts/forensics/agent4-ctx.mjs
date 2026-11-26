// Agent 4: in ngữ cảnh 'lshtml' + dangerouslySetInnerHTML trong chunk renderer
import fs from 'node:fs';

const file = process.argv[2];
const pats = process.argv.slice(3);
const s = fs.readFileSync(file, 'utf8');
for (const p of pats) {
  let i = -1, n = 0;
  console.log(`\n##### ${p} in ${file}`);
  while ((i = s.indexOf(p, i + 1)) >= 0 && n < 8) {
    n++;
    console.log(`-- off${i}: ` + s.slice(Math.max(0, i - 500), i + 400).replace(/\s+/g, ' '));
  }
  console.log(`${p} total=${n}`);
}
