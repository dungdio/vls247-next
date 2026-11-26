// Agent 4: liệt kê entry trong app.asar theo tiền tố (mặc định dist/).
import fs from 'node:fs';
const ASAR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const prefix = process.argv[2] || 'dist/';
const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hbuf = Buffer.alloc(headerSize);
fs.readSync(fd, hbuf, 0, headerSize, 16);
fs.closeSync(fd);
const header = JSON.parse(hbuf.toString('utf8').replace(/\0+$/, ''));
const files = [];
(function walk(node, base) {
  for (const [name, v] of Object.entries(node.files || {})) {
    const p = base ? `${base}/${name}` : name;
    if (v.files) walk(v, p); else files.push({ p, size: v.size || 0 });
  }
})(header, '');
const sel = files.filter((f) => f.p.startsWith(prefix)).sort((a, b) => a.p.localeCompare(b.p));
for (const f of sel) console.log(String(f.size).padStart(9), f.p);
console.log('count:', sel.length);
