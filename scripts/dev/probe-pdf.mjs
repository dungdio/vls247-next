// Probe: render PDF trực tiếp (không qua HTTP) để thấy lỗi thật
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const engine = require('../../packages/engine/dist/engine.cjs');
const { renderPdf, readMediaBox, mmToPt, closePdfRenderer } = await import('../../packages/api/src/pdf.mjs');

const fontsDir = process.env.VLS_FONTS_DIR;
const uri = process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2';
console.log('fontsDir:', fontsDir, 'uri:', uri);

const access = await engine.createModelsAccess({ uri });
await engine.init({ access });
const { output } = await engine.buildSnapshot({ longsoId: 1, familyId: '5e77f928cbd52004309293d1' });
console.log('worships:', output.worships.length);
const parts = output.worships.map(w => engine.html(w.lshtml)).filter(Boolean);
console.log('parts:', parts.length, 'firstLen:', parts[0] && parts[0].length);

const r = await renderPdf(parts.join('<div style="page-break-before:always"></div>'), { paper: 'A3s', fontsDir });
console.log('pdf bytes:', r.pdf.length, 'paper:', r.paper, 'fonts:', r.families);
const box = readMediaBox(r.pdf);
console.log('mediabox pt:', box, 'expected:', mmToPt(470), mmToPt(300));
const text = r.pdf.toString('latin1');
console.log('FontFile2 count:', (text.match(/\/FontFile2/g) || []).length);
await closePdfRenderer();
await access.close();
