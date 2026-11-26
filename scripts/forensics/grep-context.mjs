// In ngữ cảnh quanh các dấu hiệu "giấy sớ vàng/hoa văn" trong bundle gốc. Chỉ đọc.
import { readFileSync } from 'node:fs';

const targets = [
    { file: 'analysis/main.prod.js', kw: ['debf81', 'bgColor', 'background-image', 'backgroundColor'] },
    { file: 'analysis/renderer.prod.js', kw: ['debf81', 'background-image', 'pattern', 'hoa'] },
];
const radius = Number(process.argv[2] || 220);

for (const t of targets) {
    const s = readFileSync(t.file, 'utf8');
    console.log(`\n########## ${t.file} ##########`);
    for (const kw of t.kw) {
        let i = -1;
        let hits = 0;
        while ((i = s.indexOf(kw, i + 1)) !== -1 && hits < 4) {
            hits++;
            const from = Math.max(0, i - radius);
            const snippet = s.slice(from, i + radius).replace(/\s+/g, ' ');
            console.log(`\n--- "${kw}" @${i} ---\n${snippet}`);
        }
        console.log(`("${kw}" tổng hits: ${(s.match(new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length})`);
    }
}
