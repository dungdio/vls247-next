import fs from "node:fs";
const s = fs.readFileSync("C:/Users/THHTP/vls247-next/analysis/main.prod.js","utf8");
function all(needle){const r=[];let i=-1;while((i=s.indexOf(needle,i+1))!==-1)r.push(i);return r;}
for (const n of ["VLS_BG_BASE64","bg_base64_map.js","vlsscript","getPaperTypeConfig","printBackground","page.pdf(","printToPDF"]) {
  const p=all(n);
  console.log(n, "count=",p.length, p.slice(0,6).join(","));
}
// module boundaries
for (const n of ["./app/server/vlstpl_engine/bg_base64_map.js","./app/server/vlstpl_engine/cell.js"]) {
  console.log("MOD",n, s.indexOf(n));
}
