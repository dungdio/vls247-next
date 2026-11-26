// Lead B4: where does the yellow background come from, and does it reach the PDF?
import fs from 'node:fs';

const MAIN = 'C:\\Users\\THHTP\\vls247-next\\analysis\\main.prod.js';
const main = fs.readFileSync(MAIN, 'latin1'); // byte-preserving

function ctx(src, idx, before = 700, after = 1400) {
  return src.slice(Math.max(0, idx - before), idx + after);
}

const marks = {
  'VLS_BG_BASE64 emit': 'VLS_BG_BASE64',
  'bg_base64_map module': 'bg_base64_map',
  'vlsscript': 'vlsscript',
};
for (const [label, needle] of Object.entries(marks)) {
  let i = -1, n = 0;
  while ((i = main.indexOf(needle, i + 1)) !== -1 && n < 6) {
    n++;
    console.log('='.repeat(80));
    console.log(`${label} @ ${i} (hit ${n})`);
    console.log(ctx(main, i).replace(/\s+/g, ' ').slice(0, 2000));
  }
  console.log(`>>> total hits for ${needle}: ${n}`);
}

// Does the engine HTML carry <style> for the sheet?
const styleHits = [];
let j = -1;
while ((j = main.indexOf('background-image', j + 1)) !== -1 && styleHits.length < 12) styleHits.push(j);
console.log('\nbackground-image hits in main bundle:', styleHits.length);
for (const h of styleHits) console.log(' @', h, ctx(main, h, 200, 260).replace(/\s+/g, ' '));
