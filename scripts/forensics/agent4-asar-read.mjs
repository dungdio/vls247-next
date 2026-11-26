// Agent 4: đọc 1 entry trong app.asar và in ra stdout (không ghi file).
import fs from 'node:fs';

const ASAR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const target = process.argv[2];

const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hbuf = Buffer.alloc(headerSize);
fs.readSync(fd, hbuf, 0, headerSize, 16);
const header = JSON.parse(hbuf.toString('utf8').replace(/\0+$/, ''));

let node = header;
for (const part of target.split('/')) {
  node = node.files?.[part];
  if (!node) { console.error('NOT FOUND:', target); process.exit(2); }
}
const dataOff = 16 + headerSize + Number(node.offset || 0);
const size = node.size;
const buf = Buffer.alloc(size);
fs.readSync(fd, buf, 0, size, dataOff);
fs.closeSync(fd);
const out = process.argv[3];
if (out) fs.writeFileSync(out, buf); else process.stdout.write(buf);
