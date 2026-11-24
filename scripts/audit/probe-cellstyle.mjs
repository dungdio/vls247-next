#!/usr/bin/env node
/** In font-size của một cell + length/sha của worships cho các file capture. */
import { readFileSync } from 'node:fs';

const [, , cell = 'cell555', ...files] = process.argv;
for (const f of files) {
    try {
        const j = JSON.parse(readFileSync(f, 'utf8'));
        const html = JSON.stringify(j.result.worships);
        const at = html.indexOf(`id=\"${cell}\"`);
        const window = at >= 0 ? html.slice(at, at + 400) : '';
        const m = /font-size: (\d+)px/.exec(window);
        console.log(`${f.padEnd(36)} font-size=${m ? m[1] : '?'}px  len=${html.length}  sha=${String(j.report.outSha256).slice(0, 12)}`);
    } catch (e) {
        console.log(`${f.padEnd(36)} LỖI: ${e.message}`);
    }
}
