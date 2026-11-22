// In cấu trúc payload thật của template 1 (chỉ tên khoá, không in dữ liệu nặng)
const { connect } = await import('../../packages/api/src/db.mjs');
const db = await connect(process.env.VLS_TEST_URI || 'mongodb://127.0.0.1:7102/vls2');
const doc = await db.collections.templatePayloads.findOne({ _id: 1 }, { projection: { template: 1 } });
const t = doc.template || {};
console.log('template keys:', Object.keys(t).join(',') || '(none)');
for (const paper of Object.keys(t)) {
    const p = t[paper] || {};
    const cells = p.cells;
    console.log(`${paper}: keys=${Object.keys(p).join(',')} cells=${Array.isArray(cells) ? cells.length : typeof cells}`);
    if (Array.isArray(cells) && cells[0]) console.log(`  cell0 keys: ${Object.keys(cells[0]).join(',')}`);
}
await db.close();
