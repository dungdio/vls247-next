// Lead: pin down (1) original PDF options, (2) how the original paints the paper background,
// (3) which TinChu fields are required in the original grid.
import fs from 'node:fs';

const OUT = [];
const say = (...a) => { const line = a.join(' '); OUT.push(line); console.log(line); };

// 1. original html2pdf options
const h2p = fs.readFileSync('C:/Users/THHTP/vls247/src/server/utils/html2pdf.js', 'utf8');
const i = h2p.indexOf('page.pdf(');
say('=== original page.pdf(');
say(h2p.slice(i - 200, i + 500));

// 2. editor.min.js background application (dist bundle)
const distr = fs.readFileSync('C:/Users/THHTP/vls247-next/analysis/renderer.prod.js', 'latin1');
for (const needle of ['VLS_BG_BASE64', 'backgroundImage', 'background-size', 'vlscontent']) {
  let n = 0, k = -1;
  while ((k = distr.indexOf(needle, k + 1)) !== -1 && n < 3) {
    n++;
    say(`=== renderer ${needle} @${k}`);
    say(distr.slice(Math.max(0, k - 400), k + 400).replace(/\s+/g, ' '));
  }
  say(`>>> ${needle} hits(capped): ${n}`);
}

// 3. original TinChu grid config: required markers
const cfgPath = 'C:/Users/THHTP/vls247/src-renderer/app/containers/ThongTinSo/NewTabTinChu/config.js';
if (fs.existsSync(cfgPath)) {
  const raw = fs.readFileSync(cfgPath, 'latin1');
  const utf8 = Buffer.from(raw, 'latin1').toString('utf8');
  say('=== NewTabTinChu/config.js (decoded)');
  say(utf8.split('\n').slice(0, 120).join('\n'));
} else {
  say('MISSING config:', cfgPath);
}

fs.writeFileSync('C:/Users/THHTP/vls247-next/docs/forensics/lead-b4-snippets.txt', OUT.join('\n'), 'utf8');
