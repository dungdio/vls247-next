// Agent 4: quét DLL gốc xem có nhúng JPEG/PNG (nền giấy) không — chỉ đọc
import fs from 'node:fs';
const files = [
  'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/vlslicense.dll',
  'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/printer.dll',
  'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/pdfium.dll',
];
const J = Buffer.from([0xff, 0xd8, 0xff]);
const P = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
for (const f of files) {
  if (!fs.existsSync(f)) { console.log(f, 'MISSING'); continue; }
  const b = fs.readFileSync(f);
  let j = 0, p = 0;
  for (let i = 0; i < b.length - 8; i++) {
    if (b[i] === 0xff && b[i + 1] === 0xd8 && b[i + 2] === 0xff) j++;
    if (b.compare(P, 0, 8, i, i + 8) === 0) p++;
  }
  const s = b.toString('latin1');
  console.log(f.split('/').pop(), 'size', b.length, 'jpegMagic', j, 'pngMagic', p,
    'has bg_base64?', /bg_base64|VLS_BG/.test(s), 'has vlscontent?', s.includes('vlscontent'));
}
