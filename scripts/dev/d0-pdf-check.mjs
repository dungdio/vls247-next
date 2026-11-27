import fs from 'node:fs';
import { readMediaBox, mmToPt } from '../../packages/api/src/pdf.mjs';

const buf = fs.readFileSync('docs/uat/d0/phuc-tho-d0.pdf');
const box = await readMediaBox(buf);
const mm = { w: +(box.widthPt / (72 / 25.4)).toFixed(2), h: +(box.heightPt / (72 / 25.4)).toFixed(2) };
console.log(JSON.stringify({ bytes: buf.length, pts: box, mm, expectA3s: { w: 470, h: 300 }, mmToPt: mmToPt(470) }, null, 2));
