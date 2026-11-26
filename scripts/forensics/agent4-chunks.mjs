// Agent 4: rút các chunk renderer trong asar ra thư mục tạm để grep (chỉ đọc app gốc)
import fs from 'node:fs';
import path from 'node:path';
const ASAR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const OUT = 'C:/Users/THHTP/vls247-next/scripts/forensics/agent4-assets/asar-dist';
fs.mkdirSync(OUT, { recursive: true });
const fd = fs.openSync(ASAR, 'r');
const h = Buffer.alloc(16);
fs.readSync(fd, h, 0, 16, 0);
const size = h.readUInt32LE(4);
const strLen = h.readUInt32LE(12);
const hb = Buffer.alloc(size);
fs.readSync(fd, hb, 0, size, 8);
const hdr = JSON.parse(hb.slice(8, 8 + strLen).toString('utf8').replace(/\0+$/, ''));
const base = 8 + size;
let count = 0;
for (let i = 0; i <= 15; i++) {
  const name = `${i}.renderer.prod.js`;
  const node = hdr.files.dist?.files?.[name];
  if (!node) { console.log('missing', name); continue; }
  const buf = Buffer.alloc(node.size);
  fs.readSync(fd, buf, 0, node.size, base + Number(node.offset || 0));
  fs.writeFileSync(path.join(OUT, name), buf);
  count++;
  console.log(name, node.size, 'contains vlscontent=', buf.includes('vlscontent'), 'dangerously=', buf.includes('dangerouslySetInnerHTML'), 'iframe=', buf.includes('iframe'));
}
fs.closeSync(fd);
console.log('extracted', count);
