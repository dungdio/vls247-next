// Tìm nơi renderer dựng khung xem trước lòng sớ (lshtml) và CSS giấy/nền đi kèm. Chỉ đọc.
import { readFileSync } from 'node:fs';

const s = readFileSync('analysis/renderer.prod.js', 'utf8');
const radius = Number(process.argv[2] || 300);

function show(kw, max = 3) {
    let i = -1;
    let hits = 0;
    console.log(`\n######## ${kw} ########`);
    while ((i = s.indexOf(kw, i + 1)) !== -1 && hits < max) {
        hits++;
        console.log(`--- @${i} ---`);
        console.log(s.slice(Math.max(0, i - radius), i + radius).replace(/\s+/g, ' '));
    }
    console.log(`(tổng: ${(s.split(kw).length - 1)})`);
}

show('lshtml', 4);
show('ls-paper', 2);
show('worship-paper', 2);
show('paperPreview', 2);
show('page-sheet', 2);
