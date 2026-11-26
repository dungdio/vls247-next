// Decode the original NewTabTinChu config (renderer source is CP1252-mojibake) and print the column definition block.
import fs from 'node:fs';

const file = 'C:\\Users\\THHTP\\vls247\\src-renderer\\app\\containers\\ThongTinSo\\NewTabTinChu\\config.js';
const raw = fs.readFileSync(file);
let text;
try {
  text = new TextDecoder('windows-1252').decode(raw);
} catch (e) {
  text = raw.toString('utf8');
}
const lines = text.split(/\r?\n/);
console.log('lines', lines.length);
lines.forEach((l, i) => {
  if (/HOTEN|NAMSINH|GIOITINH|NGAYSINH|THANGSINH|CHUHO|XUNGHO|required|type:|id:/.test(l)) {
    console.log(String(i + 1).padStart(4), l.trim().slice(0, 200));
  }
});
