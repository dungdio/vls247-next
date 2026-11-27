// Lead: B10 tab labels + B1 original filter/sort wiring + Next list capabilities
import fs from 'node:fs';
const dec = new TextDecoder('windows-1252');
const ORIG = 'C:\\Users\\THHTP\\vls247\\src-renderer\\app';
const NEXT = 'C:\\Users\\THHTP\\vls247-next\\packages\\web';

function show(p, patterns, ctx = 3, enc = 'cp1252') {
  const buf = fs.readFileSync(p);
  const text = enc === 'cp1252' ? dec.decode(buf) : buf.toString('utf8');
  const lines = text.split('\n');
  console.log(`\n===== ${p.split('\\').slice(-2).join('/')} (${lines.length} lines) =====`);
  const hit = new Set();
  lines.forEach((l, i) => { if (patterns.some((r) => r.test(l))) for (let k = i - ctx; k <= i + ctx; k++) hit.add(k); });
  [...hit].sort((a, b) => a - b).forEach((i) => { if (lines[i] !== undefined) console.log(`${i + 1}: ${lines[i].slice(0, 200)}`); });
}

// B10: SideNav items for the 6 household tabs
show(`${ORIG}\\containers\\ThongTinSo\\index.js`, [/SideNav|NavItem|icon:|<span|TabContainer/, /tabActive/, /label/i], 2);
// B1: server-side filter/sort/paging wiring
show(`${ORIG}\\containers\\Home\\index.js`, [/filterCustomer|sorting|pageSize|paging|sort|filter/i], 2);
// Next: household list features
show(`${NEXT}\\js\\views\\households.js`, [/sort|filter|search|input type="search"|renderList|listItem|query/i], 2, 'utf8');
