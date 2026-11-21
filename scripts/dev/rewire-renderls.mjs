/*
 * P2.0 — đổi call site `doc.translateX(...)` trong renderls.js sang hàm thuần
 * `Data<Model>.<name>(doc, ...)` (doc có thể là Mongoose Document hoặc object plain từ snapshot).
 *
 * Chạy 1 lần: node scripts/dev/rewire-renderls.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SERVER = path.join(ROOT, 'packages/engine/vendor/server');
const TARGET = path.join(SERVER, 'utils/renderls.js');

const RECEIVERS = [
    ['tinchu', 'TinChu'],
    ['headOfHouse', 'TinChu'],
    ['thongTinDiaChi', 'DiaChiCung'],
    ['ttc', 'ThongTinCung'],
    ['chinhtien', 'ChinhTien'],
    ['giatien', 'GiaTien'],
];

const methodNames = (model) => {
    const src = fs.readFileSync(path.join(SERVER, 'data/methods', `${model}.js`), 'utf8');
    return [...src.matchAll(/^export function (\w+)\(/gm)].map(m => m[1]);
};

let src = fs.readFileSync(TARGET, 'utf8');
let total = 0;
const usedModels = new Set();

for (const [receiver, model] of RECEIVERS) {
    for (const name of methodNames(model)) {
        const ns = `Data${model}`;
        const re = new RegExp(`\\b${receiver}\\.${name}\\(`, 'g');
        const before = src;
        src = src.replace(re, () => { total += 1; usedModels.add(model); return `${ns}.${name}(${receiver}, `; });
        if (src !== before) {
            src = src.replace(new RegExp(`${ns}\\.${name}\\(${receiver}, \\)`, 'g'), `${ns}.${name}(${receiver})`);
        }
    }
}

const imports = [...usedModels].sort()
    .map(m => `import * as Data${m} from '../data/methods/${m}';`)
    .join('\n');
if (imports && !src.includes(`import * as Data${[...usedModels][0]} from`)) {
    src = src.replace("import { access } from '../data/access';", `import { access } from '../data/access';\n${imports}`);
}
fs.writeFileSync(TARGET, src, 'utf8');
console.log(`rewired ${total} call sites; imports: ${[...usedModels].join(', ')}`);
