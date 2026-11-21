/*
 * P2.0 — tách schema.methods (dùng `this` là Document) thành hàm thuần nhận `doc` plain-data.
 *
 * Vì sao: render core phải chạy được trên snapshot JSON, không cần Mongoose Document.
 * Cách làm: sinh `vendor/server/data/methods/<model>.js` chứa các hàm thuần; model file chỉ còn
 * delegate 1 dòng `return M.<name>(this, ...)` nên legacy path giữ nguyên hành vi.
 *
 * Chạy: node scripts/dev/extract-methods.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SERVER = path.join(ROOT, 'packages/engine/vendor/server');
const OUT_DIR = path.join(SERVER, 'data/methods');

const MODELS = ['TinChu', 'ChinhTien', 'GiaTien', 'DiaChiCung', 'ThongTinCung'];

/** quét 1 chuỗi JS, trả về index ngay sau dấu `}` đóng block mở tại `openIndex` */
const matchBrace = (src, openIndex) => {
    let depth = 0;
    let i = openIndex;
    let str = null;
    while (i < src.length) {
        const c = src[i];
        if (str) {
            if (c === '\\') { i += 2; continue; }
            if (c === str) str = null;
            i += 1;
            continue;
        }
        if (c === '/' && src[i + 1] === '/') {
            const nl = src.indexOf('\n', i);
            i = nl === -1 ? src.length : nl + 1;
            continue;
        }
        if (c === '/' && src[i + 1] === '*') {
            const end = src.indexOf('*/', i + 2);
            i = end === -1 ? src.length : end + 2;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') { str = c; i += 1; continue; }
        if (c === '{') depth += 1;
        else if (c === '}') {
            depth -= 1;
            if (depth === 0) return i + 1;
        }
        i += 1;
    }
    throw new Error('unbalanced braces');
};

const parseModel = (file) => {
    const src = fs.readFileSync(file, 'utf8');
    const re = /^([A-Za-z_]\w*Schema)\.methods\.(\w+)\s*=\s*(?:async\s+)?function\s*(\w*)\s*\(([^)]*)\)\s*\{/gm;
    const methods = [];
    let m;
    while ((m = re.exec(src))) {
        const bodyStart = m.index + m[0].length;
        const bodyEnd = matchBrace(src, bodyStart - 1);
        methods.push({
            schema: m[1],
            name: m[2],
            async: /async/.test(m[0]),
            paramsRaw: m[4].trim(),
            body: src.slice(bodyStart, bodyEnd - 1),
            start: m.index,
            end: src[bodyEnd] === ';' ? bodyEnd + 1 : bodyEnd,
        });
    }
    return { src, methods };
};

const splitParams = (paramsRaw) => {
    if (!paramsRaw) return [];
    return paramsRaw.split(',').map(s => s.trim().split('=')[0].trim()).filter(Boolean);
};

const rewriteBody = (body, siblings) => {
    let out = body.replace(/\bthis\b/g, 'doc');
    // các biến cục bộ chỉ là bí danh của chính doc (vd `const tinchu = doc;`)
    const aliases = new Set(['doc']);
    for (const alias of out.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*doc\b/g)) aliases.add(alias[1]);

    for (const name of siblings) {
        for (const alias of aliases) {
            out = out.replace(new RegExp(`\\b${alias}\\.${name}\\(`, 'g'), `${name}(${alias}, `);
            out = out.replace(new RegExp(`\\b${name}\\(${alias}, \\)`, 'g'), `${name}(${alias})`);
        }
    }
    out = out.replace(
        /([A-Za-z_$][\w$.]*(?:\([^()]*\))?)\s+instanceof\s+mongoose\.Types\.ObjectId/g,
        (_, expr) => `isObjectRef(${expr})`,
    );
    // `x.toObject()` -> `toPlain(x)`: với snapshot plain trả bản sao nông, giữ ngữ nghĩa cũ
    out = out.replace(/\b([A-Za-z_$][\w$]*)\.toObject\(\)/g, 'toPlain($1)');
    return out;
};

const fixPath = p => (p.startsWith('./') ? `../../models/${p.slice(2)}` : `../../${p.slice(3)}`);

/** toàn bộ câu lệnh `import ... from '...'` của model (1 dòng hoặc nhiều dòng) */
const importLines = (src) => (src.match(/^import\s+[\s\S]*?from\s+'[^']+';?/gm) || [])
    .filter(s => !/from\s+'(mongoose|mongoose-explain|\.\.\/plugins\/db\/paginate)'/.test(s))
    .map(s => s.replace(/from\s+'(\.[^']+)'/g, (_, p) => `from '${fixPath(p)}'`))
    .join('\n');

/** câu lệnh bắt đầu tại `index`, kết thúc ở `;` khi độ sâu ngoặc = 0 */
const statementAt = (src, index) => {
    let depth = 0;
    let str = null;
    for (let i = index; i < src.length; i += 1) {
        const c = src[i];
        if (str) {
            if (c === '\\') { i += 1; continue; }
            if (c === str) str = null;
            continue;
        }
        if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i === -1) return src.length; continue; }
        if (c === '"' || c === "'" || c === '`') { str = c; continue; }
        if (c === '(' || c === '{' || c === '[') depth += 1;
        else if (c === ')' || c === '}' || c === ']') depth -= 1;
        else if (c === ';' && depth === 0) return i + 1;
    }
    return src.length;
};

/** định nghĩa const/function ở module scope mà các hàm thuần còn dùng (vd `isMale`) */
const helperDefs = (src, fnsText) => {
    const found = [];
    const re = /^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm;
    let m;
    while ((m = re.exec(src))) {
        const name = m[1];
        if (['mongoose', 'explain', 'paginate', 'Schema'].includes(name)) continue;
        if (!new RegExp(`\\b${name}\\b`).test(fnsText)) continue;
        found.push(src.slice(m.index, statementAt(src, m.index)));
        re.lastIndex = m.index + 1;
    }
    return found.join('\n');
};

const HEADER = name => [
    '/*',
    ` * Sinh tự động từ models/${name}.js bằng scripts/dev/extract-methods.mjs.`,
    ' * Bản thuần (plain-data) của các schema method: tham số đầu là `doc` — object thường,',
    ' * có thể là kết quả JSON round-trip, KHÔNG cần Mongoose Document.',
    ' * Không sửa tay: sửa model rồi chạy lại script.',
    ' */',
].join('\n');

const run = () => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const summary = [];
    for (const name of MODELS) {
        const file = path.join(SERVER, 'models', `${name}.js`);
        const { src, methods } = parseModel(file);
        if (!methods.length) continue;
        const siblings = methods.map(x => x.name);

        const fns = methods.map(m => {
            const params = ['doc', m.paramsRaw].filter(Boolean).join(', ');
            const asyncPrefix = m.async ? 'async ' : '';
            return `export ${asyncPrefix}function ${m.name}(${params}) {\n${rewriteBody(m.body, siblings)}\n}`;
        }).join('\n\n');
        const helpers = helperDefs(src, fns);
        fs.writeFileSync(
            path.join(OUT_DIR, `${name}.js`),
            `${HEADER(name)}\nimport { isObjectRef, toPlain } from '../helpers';\n${importLines(src)}\n\n`
            + `${helpers ? `${helpers}\n\n` : ''}${fns}\n`,
            'utf8',
        );

        // model file: thay thân method bằng delegate sang hàm thuần
        let next = '';
        let cursor = 0;
        for (const m of methods) {
            next += src.slice(cursor, m.start);
            const args = splitParams(m.paramsRaw).join(', ');
            next += `${m.schema}.methods.${m.name} = function ${m.name}(${m.paramsRaw}) `
                + `{ return METHODS.${m.name}(this${args ? `, ${args}` : ''}); };`;
            cursor = m.end;
        }
        next += src.slice(cursor);
        fs.writeFileSync(
            file,
            `import * as METHODS from '../data/methods/${name}';\n${next}`,
            'utf8',
        );
        summary.push(`${name}: ${methods.length} methods -> data/methods/${name}.js`);
    }
    console.log(summary.join('\n'));
};

run();
