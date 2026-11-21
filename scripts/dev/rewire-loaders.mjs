/*
 * P2.0 — chuyển các điểm truy vấn rải rác trong renderls.js sang seam `data/loaders`.
 * Chạy 1 lần: node scripts/dev/rewire-loaders.mjs
 */
import fs from 'node:fs';

const TARGET = 'packages/engine/vendor/server/utils/renderls.js';
let src = fs.readFileSync(TARGET, 'utf8').replace(/\r\n/g, '\n');

const pairs = [
    [
        `// Dữ liệu lấy qua seam \`data/access\` (mặc định trỏ legacy models, có thể inject).
import { access } from '../data/access';`,
        `// Dữ liệu lấy qua seam \`data/loaders\` (mặc định đọc legacy models, có thể thay bằng snapshot).
import { loaders as Loaders } from '../data/loaders';`,
    ],
    [
        `const readLongsoById = (...args) => access.readLongsoById(...args);
const readKhachhangById = (...args) => access.readKhachhangById(...args);
const countNoTinChuPrintable = (...args) => access.countNoTinChuPrintable(...args);
const readCustomerHasTienMaKinh = (...args) => access.readCustomerHasTienMaKinh(...args);
const readTinchuPopById = (...args) => access.readTinchuPopById(...args);
const readDCCPopById = (...args) => access.readDCCPopById(...args);
const readTTCPopById = (...args) => access.readTTCPopById(...args);
const readChinhtienPopById = (...args) => access.readChinhtienPopById(...args);
const readGiatienPopById = (...args) => access.readGiatienPopById(...args);
const loadSettings = (...args) => access.loadSettings(...args);
const readSoSetings = (...args) => access.readSoSetings(...args);
const getThayCung = (...args) => access.getThayCung(...args);
const readByShortUID = (...args) => access.readByShortUID(...args);
`,
        '',
    ],
    ['const settings = await loadSettings();', 'const settings = await Loaders.settings();'],
    ['const { isTranslateNumber = false } = await loadSettings();', 'const { isTranslateNumber = false } = await Loaders.settings();'],
    ['const tinchu = await readTinchuPopById(tinchuId).where({ printable: true, active: true }).exec();',
        'const tinchu = await Loaders.tinchu(tinchuId);'],
    ['const thongTinDiaChi = await readDCCPopById(dccId).where({ active: true }).exec();',
        'const thongTinDiaChi = await Loaders.diaChiCung(dccId);'],
    ['const ttc = await readTTCPopById(ttcId).where({ active: true }).exec();',
        'const ttc = await Loaders.thongTinCung(ttcId);'],
    ['const chinhtien = await readChinhtienPopById(chinhtienId).where({ active: true }).exec();',
        'const chinhtien = await Loaders.chinhTien(chinhtienId);'],
    ['const giatien = await readGiatienPopById(giatienId).where({ printable: true, active: true }).exec();',
        'const giatien = await Loaders.giaTien(giatienId);'],
    ['const { loaiThayCung } = await getThayCung();', 'const { loaiThayCung } = await Loaders.thayCung();'],
    ['const { tenThayCung } = await getThayCung();', 'const { tenThayCung } = await Loaders.thayCung();'],
    ['} = await readCustomerHasTienMaKinh(hoGiaDinhId);', '} = await Loaders.customer(hoGiaDinhId);'],
    ['countNoTinChuPrintable(customerId)', 'Loaders.countPrintable(customerId)'],
    ['readByShortUID(shortUID))', 'Loaders.liemLuatConfig(shortUID))'],
];

for (const [from, to] of pairs) {
    if (!src.includes(from)) {
        console.error(`KHÔNG TÌM THẤY: ${from.split('\n')[0].slice(0, 70)}`);
        process.exit(1);
    }
    src = src.replace(from, to);
}

// renderLongso: chuỗi select/lean nhiều dòng -> loader
const longsoQuery = `readLongsoById(longsoId).select({
                template: 1,
                placeholders: 1,
                lang: 1,
                name: 1,
                kind: 1,
                shortUID: 1,
            }).lean().exec()`;
if (!src.includes(longsoQuery)) {
    console.error('KHÔNG TÌM THẤY: khối select longso trong renderLongso');
    process.exit(1);
}
src = src.replace(longsoQuery, 'Loaders.longso(longsoId)');
src = src.replace('const { config: llsConfig } = await readByShortUID(shortUID);',
    'const { config: llsConfig } = await Loaders.liemLuatConfig(shortUID);');

const leftovers = src.match(/readLongsoById|readKhachhangById|countNoTinChuPrintable|readCustomerHasTienMaKinh|readTinchuPopById|readDCCPopById|readTTCPopById|readChinhtienPopById|readGiatienPopById|loadSettings\(|getThayCung\(|readByShortUID\(/g);
fs.writeFileSync(TARGET, src, 'utf8');
console.log('rewired loader call sites; leftovers:', leftovers ? [...new Set(leftovers)] : 'none');
