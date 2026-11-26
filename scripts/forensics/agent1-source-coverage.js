// agent1: compare sourcemap sources vs recovered src tree (read-only)
const fs = require('fs'), path = require('path');
const SRC = 'C:\\Users\\THHTP\\vls247\\src';
const mainMap = JSON.parse(fs.readFileSync('C:\\Users\\THHTP\\vls247\\main.prod.js.map', 'utf8'));
const distDir = 'C:\\Users\\THHTP\\vls247\\dist';
const rendMaps = fs.readdirSync(distDir).filter(f => f.endsWith('.map') && f !== 'style.css.map');
const norm = s => s.replace(/^webpack:\/\/\//, '').replace(/^\.\//, '');
const cat = s => {
  const n = norm(s);
  if (n.startsWith('webpack/bootstrap') || n.startsWith('(webpack)')) return 'webpack-runtime';
  if (n.startsWith('node_modules/')) return 'node_modules';
  if (n.startsWith('app/')) return 'app';
  return 'other';
};
const exists = n => {
  const rel = n.replace(/^app\//, '');
  return fs.existsSync(path.join(SRC, rel.replace(/\//g, '\\')));
};
function report(name, sources) {
  const c = { app: [], nm: [], rt: [], other: [] };
  for (const s of sources) c[cat(s) === 'node_modules' ? 'nm' : cat(s) === 'app' ? 'app' : cat(s) === 'webpack-runtime' ? 'rt' : 'other'].push(norm(s));
  const appMissing = c.app.filter(n => !exists(n));
  console.log(`### ${name}: total=${sources.length} app=${c.app.length} node_modules=${c.nm.length} runtime=${c.rt.length} other=${c.other.length} appPresentInSrc=${c.app.length - appMissing.length} appMissing=${appMissing.length}`);
  if (appMissing.length) console.log('  missing sample: ' + appMissing.slice(0, 15).join(' | '));
  return { app: c.app, missing: appMissing };
}
const m = report('main.prod.js.map', mainMap.sources);
const union = new Set();
for (const f of rendMaps) {
  const j = JSON.parse(fs.readFileSync(path.join(distDir, f), 'utf8'));
  for (const s of j.sources || []) union.add(s);
}
const r = report('renderer maps union (' + rendMaps.length + ' maps)', [...union]);
// per-top-dir breakdown of renderer app sources
const groups = new Map();
for (const n of r.app) {
  const g = n.split('/').slice(1, 2)[0] || '(root)';
  groups.set(g, (groups.get(g) || 0) + 1);
}
console.log('renderer app dirs: ' + [...groups.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0] + '=' + e[1]).join(', '));
const mg = new Map();
for (const n of m.app) {
  const g = n.split('/').slice(1, 2)[0] || '(root)';
  mg.set(g, (mg.get(g) || 0) + 1);
}
console.log('main app dirs: ' + [...mg.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0] + '=' + e[1]).join(', '));
fs.writeFileSync('C:\\Users\\THHTP\\vls247-next\\scripts\\forensics\\agent1-src-gaps.txt',
  'MAIN_MISSING\n' + m.missing.join('\n') + '\nRENDERER_MISSING\n' + r.missing.join('\n') + '\n');
