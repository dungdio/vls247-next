// Agent 4: liệt kê nội dung app.asar (chỉ đọc header), tập trung ảnh/CSS/HTML ngoài node_modules.
import fs from 'node:fs';

const ASAR = process.argv[2] || 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/resources/app.asar';
const fd = fs.openSync(ASAR, 'r');
const head = Buffer.alloc(16);
fs.readSync(fd, head, 0, 16, 0);
const headerSize = head.readUInt32LE(12);
const hbuf = Buffer.alloc(headerSize);
fs.readSync(fd, hbuf, 0, headerSize, 16);
const header = JSON.parse(hbuf.toString('utf8').replace(/\0+$/, ''));
fs.closeSync(fd);

const files = [];
(function walk(node, base) {
  for (const [name, v] of Object.entries(node.files || {})) {
    const p = base ? `${base}/${name}` : name;
    if (v.files) walk(v, p);
    else files.push({ p, size: v.size || 0 });
  }
})(header, '');

const IMG = /\.(png|jpe?g|gif|webp|bmp|ico|svg|tiff?)$/i;
const DOC = /\.(html?|css|woff2?|ttf|otf)$/i;
const outside = files.filter((f) => !/node_modules/i.test(f.p));
console.log('total entries:', files.length, '| outside node_modules:', outside.length);
console.log('\n== IMAGES outside node_modules ==');
for (const f of outside.filter((f) => IMG.test(f.p))) console.log(f.size.toString().padStart(8), f.p);
console.log('\n== HTML/CSS/FONT outside node_modules ==');
for (const f of outside.filter((f) => DOC.test(f.p))) console.log(f.size.toString().padStart(8), f.p);
console.log('\n== top-level dirs (file counts) ==');
const counts = new Map();
for (const f of files) {
  const top = f.p.split('/').slice(0, 2).join('/');
  counts.set(top, (counts.get(top) || 0) + 1);
}
for (const [k, v] of [...counts].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(String(v).padStart(6), k);
console.log('\n== any path matching background/pattern/paper/texture/hoa ==');
for (const f of files.filter((f) => /background|pattern|paper|texture|hoa-van|hoavan|nen/i.test(f.p) && !/node_modules/i.test(f.p))) console.log(f.size.toString().padStart(8), f.p);
const out = process.argv[3];
if (out) fs.writeFileSync(out, JSON.stringify(files, null, 0));
