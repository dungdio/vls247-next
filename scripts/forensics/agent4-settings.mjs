// Agent 4: settingssos + grep vlscontent trong Next
import fs from 'node:fs';
import mongodb from 'mongodb';
const { MongoClient } = mongodb;
const c = new MongoClient('mongodb://127.0.0.1:7102', { serverSelectionTimeoutMS: 5000 });
await c.connect();
for (const dbName of ['vls', 'vls2']) {
  const d = await c.db(dbName).collection('settingssos').findOne({});
  console.log('##', dbName, d ? JSON.stringify(d).slice(0, 600) : 'none');
}
await c.close();

const hits = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = `${d}/${e.name}`;
    if (e.isDirectory()) walk(p);
    else if (/\.(js|mjs|css|html)$/.test(e.name)) {
      const s = fs.readFileSync(p, 'utf8');
      for (const k of ['vlscontent', 'vlscontainer', 'vlswsseal', 'VlsEditor']) {
        const i = s.indexOf(k);
        if (i >= 0) hits.push(`${p}:${s.slice(0, i).split('\n').length} ${k}`);
      }
    }
  }
};
for (const r of ['packages/engine', 'packages/api', 'packages/web']) walk(r);
console.log('grep vls* hits:', hits.length ? hits.join('\n') : 'NONE');
