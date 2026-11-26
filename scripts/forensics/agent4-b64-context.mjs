// Agent 4: in ngữ cảnh quanh các base64 JPEG nhúng trong main.prod.js
import fs from 'node:fs';
const s = fs.readFileSync('C:/Users/THHTP/vls247-next/analysis/main.prod.js', 'utf8');
const re = /data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]{200,}/g;
let m;
while ((m = re.exec(s))) {
  console.log(`\n==== off=${m.index} len=${m[0].length} head=${m[0].slice(0, 40)} ====`);
  console.log('BEFORE:', s.slice(Math.max(0, m.index - 900), m.index).replace(/\s+/g, ' ').slice(-900));
  console.log('AFTER :', s.slice(m.index + m[0].length, m.index + m[0].length + 300).replace(/\s+/g, ' '));
}
