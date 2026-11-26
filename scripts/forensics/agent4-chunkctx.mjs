import fs from 'node:fs';
for (const f of ['9', '10', '14']) {
  const p = `scripts/forensics/agent4-assets/asar-dist/${f}.renderer.prod.js`;
  const s = fs.readFileSync(p, 'utf8');
  let i = -1;
  while ((i = s.indexOf('vlsscript', i + 1)) >= 0) {
    console.log(`--- chunk ${f} @${i}`);
    console.log(s.slice(Math.max(0, i - 500), i + 400).replace(/\s+/g, ' '));
  }
}
