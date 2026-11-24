// Read-only: check verdicts for the proposed sample ids and whether the loose 743.json equals 743.zip's payload.
import fs from 'fs';
import { readZipJson } from './zipread.mjs';

const DIR = 'C:/Users/THHTP/Downloads/vlso247/x/VLSo247/longsogoc';
const audit = JSON.parse(fs.readFileSync('docs/audit/data-audit.json', 'utf8'));
const v = new Map(audit.perId.map((p) => [p.id, p.verdict]));
for (const id of [22, 512, 270, 119, 8, 1, 601, 565, 743, 732, 102, 245]) console.log(`#${id} ${v.get(id)}`);
const loose = fs.readFileSync(`${DIR}/743.json`, 'utf8');
const inner = readZipJson(`${DIR}/743.zip`).text;
console.log('743.json bytes', loose.length, 'zip payload bytes', inner.length, 'identical', loose === inner, 'jsonEqual', JSON.stringify(JSON.parse(loose)) === JSON.stringify(JSON.parse(inner)));
