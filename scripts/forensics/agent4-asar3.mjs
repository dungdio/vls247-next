// Agent 4: extract entry asar -> file (base 8+headerSize), read-only trên asar
import fs from 'node:fs';
const ASAR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const OUT = 'scripts/forensics/agent4-assets';
const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const size = head.readUInt32LE(4);
const strLen = head.readUInt32LE(12);
const hbuf = Buffer.alloc(size);
fs.readSync(fd, hbuf, 0, size, 8);
const header = JSON.parse(hbuf.slice(8, 8 + strLen).toString('utf8').replace(/\0+$/, ''));
fs.mkdirSync(OUT, { recursive: true });
const base = 8 + size;
for (const t of process.argv.slice(2)) {
  let node = header;
  for (const part of t.split('/')) node = node.files?.[part];
  if (!node?.size) { console.error('NOT FOUND', t); continue; }
  const buf = Buffer.alloc(node.size);
  fs.readSync(fd, buf, 0, node.size, base + Number(node.offset || 0));
  const out = `${OUT}/${t.replace(/\//g, '_')}`;
  fs.writeFileSync(out, buf);
  console.log('wrote', out, node.size);
}
fs.closeSync(fd);
