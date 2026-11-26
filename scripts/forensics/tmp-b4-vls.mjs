import fs from "node:fs";
const s = fs.readFileSync("C:/Users/THHTP/vls247-next/analysis/main.prod.js","utf8");
const i = s.indexOf("window.VLS_BG_BASE64");
console.log(s.slice(i-2600, i+1600));
