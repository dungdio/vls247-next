import fs from 'node:fs';

const file = 'C:\\Users\\THHTP\\vls247\\dist\\editor\\editor.min.js';
const s = fs.readFileSync(file, 'utf8');
console.log('length', s.length);

for (const needle of ['background-image', 'VLS_BG_BASE64', 'vlscontent', 'backgroundSize', 'previewWorship', 'inject']) {
  const hits = [];
  let i = -1;
  while ((i = s.indexOf(needle, i + 1)) !== -1) hits.push(i);
  console.log(`\n=== ${needle}: ${hits.length} hit(s) @ ${hits.join(', ')}`);
  for (const h of hits.slice(0, 3)) {
    console.log('---', h, '---');
    console.log(s.slice(Math.max(0, h - 320), h + 320).replace(/\s+/g, ' '));
  }
}
