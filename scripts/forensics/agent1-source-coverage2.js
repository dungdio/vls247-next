// agent1 v2: exact app-source coverage (excludes app/node_modules)
const fs = require('fs'), path = require('path');
const SRC = 'C:\\Users\\THHTP\\vls247\\src';
const norm = s => s.replace(/^webpack:\/\/\//, '').replace(/^\.\//, '');
const isAppReal = n => n.startsWith('app/') && !n.startsWith('app/node_modules/');
const exists = n => fs.existsSync(path.join(SRC, n.replace(/^app\//, '').replace(/\//g, '\\')));
const mainMap = JSON.parse(fs.readFileSync('C:\\Users\\THHTP\\vls247\\main.prod.js.map', 'utf8'));
const distDir = 'C:\\Users\\THHTP\\vls247\\dist';
const rendMaps = fs.readdirSync(distDir).filter(f => f.endsWith('.map') && f !== 'style.css.map');
const runt = s => norm(s).match(/^webpack\/bootstrap|^\(webpack\)|^webpack\/buildin/);
function stat(name, sources) {
  const all = [...new Set(sources.map(norm))];
  const appReal = all.filter(isAppReal);
  const appNm = all.filter(n => n.startsWith('app/node_modules/'));
  const nm = all.filter(n => n.startsWith('node_modules/'));
  const other = all.filter(n => !isAppReal(n) && !n.startsWith('app/node_modules/') && !n.startsWith('node_modules/') && !runt(n));
  const present = appReal.filter(exists);
  console.log(`${name}: unique=${all.length} appReal=${appReal.length} appNodeModules=${appNm.length} nodeModulesTop=${nm.length} runtime=${all.filter(runt).length} other=${other.length} -> inSrc=${present.length} missing=${appReal.length - present.length}`);
  return { appReal, missing: appReal.filter(n => !exists(n)) };
}
const m = stat('main', mainMap.sources);
const u = new Set();
for (const f of rendMaps) for (const s of JSON.parse(fs.readFileSync(path.join(distDir, f), 'utf8')).sources || []) u.add(s);
const r = stat('renderer(union of ' + rendMaps.length + ')', [...u]);
const unionApp = [...new Set([...m.appReal, ...r.appReal])];
const presentUnion = unionApp.filter(exists);
console.log(`UNION appReal=${unionApp.length} inSrc=${presentUnion.length} missing=${unionApp.length - presentUnion.length}`);
const byDir = new Map();
for (const n of unionApp.filter(n => !exists(n))) {
  const seg = n.split('/').slice(1, 2)[0];
  byDir.set(seg, (byDir.get(seg) || 0) + 1);
}
console.log('missing by dir: ' + [...byDir.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0] + '=' + e[1]).join(', '));
fs.writeFileSync('C:\\Users\\THHTP\\vls247-next\\scripts\\forensics\\agent1-src-gaps.txt',
  'MISSING_APP_REAL_UNION (' + (unionApp.length - presentUnion.length) + ')\n' + unionApp.filter(n => !exists(n)).join('\n') + '\n');
