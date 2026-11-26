import fs from "node:fs";
const s = fs.readFileSync("C:/Users/THHTP/vls247-next/analysis/main.prod.js","utf8");
const at = 18863516, at2 = 19006816, at3 = 2354514;
for (const o of [at, at2]) console.log("\n=== ctx @"+o+" ===\n"+s.slice(o-1400,o+1400));
console.log("\n=== vlsscript ctx ===\n"+s.slice(at3-900, at3+900));
