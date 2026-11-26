// A7 helper: crude pretty-print of a minified js file for reading.
const fs = require('fs');
const src = process.argv[2], out = process.argv[3];
const s = fs.readFileSync(src, 'utf8');
const f = s.replace(/;/g, ';\n').replace(/\},\{/g, '},\n{').replace(/\),/g, '),\n');
fs.writeFileSync(out, f);
console.log(out, f.split('\n').length);
