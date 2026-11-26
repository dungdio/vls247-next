// Agent 4: extractor asar chuẩn (offset 4) + kiểm tra
import fs from 'node:fs';
const ASAR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const size = head.readUInt32LE(4);      // header pickle size
const strLen = head.readUInt32LE(12);   // header json length
const hbuf = Buffer.alloc(size);
fs.readSync(fd, hbuf, 0, size, 8);
const header = JSON.parse(hbuf.slice(8, 8 + strLen).toString('utf8').replace(/\0+$/, ''));
const targets = process.argv.slice(2);
for (const t of targets) {
  let node = header;
  for (const part of t.split('/')) node = node.files?.[part];
  if (!node) { console.error('NOT FOUND', t); continue; }
  // thử cả 2 gốc dữ liệu, chọn cái cho nội dung hợp lý
  for (const base of [8 + size, 14 + strLen, 16 + strLen]) {
    const buf = Buffer.alloc(node.size);
    fs.readSync(fd, buf, 0, node.size, base + Number(node.offset || 0));
    console.log(`${t} base=${base} size=${node.size} head=${JSON.stringify(buf.slice(0, 40).toString('latin1'))}`);
  }
}
fs.closeSync(fd);
