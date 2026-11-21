/*
 * Kiểm tra các hàm thuần còn gọi method kiểu `something.<method>(` — tức là vẫn phụ thuộc
 * Mongoose Document instance method. In ra từng chỗ để xử lý (mapping alias hoặc cross-model).
 *
 * Chạy: node scripts/dev/check-methods.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const dir = 'packages/engine/vendor/server/data/methods';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.js'));

const methodsOf = {};
for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    methodsOf[f] = [...src.matchAll(/^export (?:async )?function (\w+)\(/gm)].map(m => m[1]);
}

let hits = 0;
for (const f of files) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const name of methodsOf[f]) {
        const re = new RegExp(`([A-Za-z_$][\\w$]*)\\.${name}\\(`, 'g');
        for (const m of src.matchAll(re)) {
            hits += 1;
            const line = src.slice(0, m.index).split('\n').length;
            console.log(`${f}:${line}  ${m[1]}.${name}(`);
        }
    }
}
console.log(`tổng call dạng receiver.method(: ${hits}`);
