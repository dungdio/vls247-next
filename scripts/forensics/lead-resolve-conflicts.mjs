// Lead: resolve conflicts B1 / B10 / C1 between MATRIX.md and ORIGINAL-UI-MAP.md
import fs from 'node:fs';

const ROOT = 'C:\\Users\\THHTP\\vls247\\src-renderer\\app';
const LATIN1_AS_CP1252 = (buf) => buf.toString('latin1'); // then re-map? use TextDecoder for windows-1252
const dec = new TextDecoder('windows-1252');

function read(rel) {
  const p = `${ROOT}\\${rel}`;
  const buf = fs.readFileSync(p);
  return dec.decode(buf);
}

function show(rel, patterns, ctx = 2) {
  const text = read(rel);
  const lines = text.split('\n');
  console.log(`\n===== ${rel} (${lines.length} lines) =====`);
  const hit = new Set();
  lines.forEach((l, i) => {
    if (patterns.some((r) => r.test(l))) for (let k = i - ctx; k <= i + ctx; k++) hit.add(k);
  });
  [...hit].sort((a, b) => a - b).forEach((i) => {
    if (lines[i] === undefined) return;
    console.log(`${i + 1}: ${lines[i].slice(0, 220)}`);
  });
}

// B1: table columns + sorting/filtering on household list
show('components\\ThongTinSo\\TableAllCustomer.js', [/columns/, /sorting/, /filter/, /IntegratedSorting|IntegratedFiltering/, /title:/, /name:/]);
// B10: sub-tab labels inside a household
show('components\\ThongTinSo\\TabContainer.js', [/label|title|uppercase|name:/, /Tab|tab/]);
// C1: print page tabs
show('containers\\PrintPage\\index.js', [/tabs|Tab|label|title:/]);
