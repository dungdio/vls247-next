// Lead verify: how original wires Undo/Redo to UI (TinChu tab).
import fs from 'node:fs';

const p = String.raw`C:\Users\THHTP\vls247\src-renderer\app\containers\ThongTinSo\NewTabTinChu\index.js`;
const s = fs.readFileSync(p).toString('latin1');
for (const m of s.matchAll(/undo|redo/gi)) {
  const a = Math.max(0, m.index - 220);
  console.log('---', m.index, JSON.stringify(s.slice(a, m.index + 220)));
}
