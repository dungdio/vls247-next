import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync('C:\\Users\\THHTP\\vls247-next\\docs\\forensics\\_fontprobe.json','utf8'));
for (const f of r){
  const c = f.cmapSummary;
  console.log([
    f.file.padEnd(24),
    (f.family||'').padEnd(16),
    (f.subfamily||'').padEnd(12),
    (f.ps||'').padEnd(20),
    'lat='+(c.latinBasic?1:0),
    'vie='+(c.vietnamese?1:0),
    'cjk='+c.cjk,
    'extB='+c.cjkExtB,
    'pua='+c.nomPUA,
    'tot='+c.totalCps,
    'bytes='+f.bytes,
    'ver='+(f.version||''),
    'fmt='+[...new Set(c.subtables.map(s=>s.format))].join(',')
  ].join(' | '));
}
