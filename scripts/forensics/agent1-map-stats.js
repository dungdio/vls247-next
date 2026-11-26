// agent1: read-only sourcemap stats
const fs = require('fs');
const files = process.argv.slice(2);
for (const f of files) {
  try {
    const st = fs.statSync(f);
    const raw = fs.readFileSync(f, 'utf8');
    const m = JSON.parse(raw);
    const sc = (m.sources || []).filter((s, i) => m.sourcesContent && m.sourcesContent[i] != null);
    const prefixes = new Map();
    for (const s of m.sources || []) {
      const mm = s.match(/^(webpack:\/\/[^/]*\/)/) || s.match(/^([^/]+\/)/);
      const k = mm ? mm[1] : '(none)';
      prefixes.set(k, (prefixes.get(k) || 0) + 1);
    }
    console.log([f, st.size, 'ver=' + m.version, 'file=' + (m.file || ''), 'sources=' + (m.sources || []).length, 'withContent=' + sc.length, 'names=' + ((m.names || []).length), 'srcRoot=' + JSON.stringify(m.sourceRoot || null)].join(' | '));
    console.log('  prefixes: ' + [...prefixes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(e => e[0] + '=' + e[1]).join(', '));
    if (process.argv.includes('--list')) console.log('  first: ' + (m.sources || []).slice(0, 6).join(' ; '));
  } catch (e) { console.log(f + ' ERROR ' + e.message); }
}
