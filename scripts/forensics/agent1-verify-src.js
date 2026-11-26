// agent1: verify recovered src files are byte-identical to sourcesContent
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const SRC = 'C:\\Users\\THHTP\\vls247\\src';
const norm = s => s.replace(/^webpack:\/\/\//, '').replace(/^\.\//, '');
const maps = ['C:\\Users\\THHTP\\vls247\\main.prod.js.map', 'C:\\Users\\THHTP\\vls247\\dist\\renderer.prod.js.map'];
const h = b => crypto.createHash('sha256').update(b).digest('hex');
let same = 0, diff = 0, absent = 0, checked = 0;
const diffList = [];
for (const mp of maps) {
  const j = JSON.parse(fs.readFileSync(mp, 'utf8'));
  for (let i = 0; i < j.sources.length; i++) {
    const n = norm(j.sources[i]);
    if (!n.startsWith('app/') || n.startsWith('app/node_modules/')) continue;
    const p = path.join(SRC, n.slice(4).replace(/\//g, '\\'));
    if (!fs.existsSync(p)) { absent++; continue; }
    checked++;
    const a = h(fs.readFileSync(p));
    const b = h(Buffer.from(j.sourcesContent[i] == null ? '' : j.sourcesContent[i], 'utf8'));
    if (a === b) same++; else { diff++; diffList.push(n); }
  }
}
console.log(`checked=${checked} identical=${same} different=${diff} mapSourceMissingOnDisk=${absent}`);
if (diffList.length) console.log('different: ' + diffList.join(' | '));
