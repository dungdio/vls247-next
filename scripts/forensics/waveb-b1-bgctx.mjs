import fs from "fs";
const f = "C:/Users/THHTP/vls247-next/analysis/main.prod.js";
const s = fs.readFileSync(f, "utf8");
console.log("main size", s.length);
function ctx(needle, before = 700, after = 900, max = 3) {
  let i = 0, n = 0;
  while ((i = s.indexOf(needle, i)) !== -1 && n < max) {
    console.log(`\n### ${needle} @${i}\n` + s.slice(Math.max(0, i - before), i + after));
    i += needle.length; n++;
  }
  if (n === 0) console.log(`\n### ${needle}: NOT FOUND`);
}
ctx("VLS_BG_BASE64", 900, 1200, 2);
ctx("super_long", 500, 700, 2);
ctx("A3s", 300, 400, 1);
const r = fs.readFileSync("C:/Users/THHTP/vls247-next/analysis/renderer.prod.js", "utf8");
console.log("\nrenderer size", r.length);
let i = 0;
for (const needle of ["VLS_BG", "background-image"]) {
  let j = 0, n = 0;
  while ((j = r.indexOf(needle, j)) !== -1 && n < 3) { console.log(`\n### renderer ${needle} @${j}\n` + r.slice(Math.max(0, j - 600), j + 700)); j += needle.length; n++; }
}
