#!/usr/bin/env node
/** Build the engine bundle (CJS) used by tests and, later, by the render worker. */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

const external = [
    'electron',
    'ffi',
    'edge-js',
    'electron-edge-js',
    'pdfium',
    'printer',
    'ghostscript4js',
    'puppeteer',
    'chrome-headless-render-pdf',
];

mkdirSync('packages/engine/dist', { recursive: true });

await build({
    entryPoints: ['packages/engine/src/index.js'],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'cjs',
    outfile: 'packages/engine/dist/engine.cjs',
    external,
    logLevel: 'warning',
    sourcemap: false,
    // vendor/server chạy code ES-connect lúc import; path ES với version npm hiện tại nổ
    // (defaultTypes undefined). Bật skip ES mặc định, vẫn override được bằng env.
    banner: {
        js: "process.env.VLS_SKIP_ES = process.env.VLS_SKIP_ES || 'true';",
    },
});

console.log('engine bundle: packages/engine/dist/engine.cjs');
