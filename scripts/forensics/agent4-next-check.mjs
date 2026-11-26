// Agent 4: đếm field nền trong DB + grep Next (chỉ đọc)
import fs from 'node:fs';
import path from 'node:path';
import mongodb from 'mongodb';
const { MongoClient } = mongodb;

const c = new MongoClient('mongodb://127.0.0.1:7102', { serverSelectionTimeoutMS: 5000 });
await c.connect();
for (const dbName of ['vls', 'vls2']) {
  const col = c.db(dbName).collection('longsos');
  for (const p of [
    'template.A3.cells.style.bgColor',
    'template.A3.cells.style.background',
    'template.A3.cells.style.color',
    'template.A3.seal.color',
    'template.A3.seal',
  ]) {
    const n = await col.countDocuments({ [p]: { $exists: true } });
    console.log('DB', dbName, p, n);
  }
}
await c.close();

// grep Next packages
const roots = ['packages/engine', 'packages/api', 'packages/web'];
const pats = [/ModernWorship/, /worshipType/, /VLS_BG_BASE64/, /bg_base64/, /data:image/, /background-image/];
for (const r of roots) {
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(js|mjs|css|html|json)$/.test(e.name) && fs.statSync(p).size < 3e6) {
        const s = fs.readFileSync(p, 'utf8');
        for (const pat of pats) {
          let i = -1, n = 0;
          while ((i = s.search(new RegExp(pat.source, 'g'))) >= 0 && n < 2) { n++; break; }
          const idx = s.search(pat);
          if (idx >= 0) console.log('HIT', p, pat.source, 'line', s.slice(0, idx).split('\n').length, '::', s.slice(idx, idx + 80).replace(/\n/g, ' '));
        }
      }
    }
  };
  walk(r);
}
// ảnh trong web (ngoài node_modules)
for (const r of ['packages/web']) {
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules') continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(png|jpe?g|svg|webp|gif)$/i.test(e.name)) console.log('IMG', p, fs.statSync(p).size);
    }
  };
  walk(r);
}
