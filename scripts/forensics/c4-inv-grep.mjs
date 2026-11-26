// Read-only line-number extractor for FEATURE-INVENTORY / WORKFLOW-GRAPHS.
// Does not modify source. Reads as utf8 (source is CP1252 mojibake; identifiers stay ASCII).
import fs from "node:fs";
import path from "node:path";

const ROOTS = [
  ["SRC", "C:\\Users\\THHTP\\vls247\\src"],
  ["REN", "C:\\Users\\THHTP\\vls247\\src-renderer"],
];

const SPECS = [
  { name: "cellsConfigRuntime@REN", roots: ["REN"], re: /cellsConfigRuntime/, max: 40 },
  { name: "renderTemplate-call@REN", roots: ["REN"], re: /renderTemplateApi|RenderTemplateApi/, max: 20 },
  { name: "autosave-tinchu@REN", roots: ["REN"], re: /saveTinChu|componentWillReceiveProps|onAfterChange|afterChange/, max: 25 },
  { name: "addOrUpdateCustomer@REN", roots: ["REN"], re: /addOrUpdateCustomer|saveCustomer|updateCustomers/, max: 25 },
  { name: "boso@REN", roots: ["REN"], re: /boSo|BoSo|longSoTrongBo/, max: 30 },
  { name: "print-multi@REN", roots: ["REN"], re: /printMultipleTemplates|getListOnlinePrinters|getListFamilyIdPrint/, max: 20 },
  { name: "checkSaved@REN", roots: ["REN"], re: /checkSaved|forceSave|notifiSaveTemplate/, max: 20 },
  { name: "settingsso-api@SRC", roots: ["SRC"], re: /saveSettingsSo|settingsSoApi/, max: 15 },
  { name: "render-route@SRC", roots: ["SRC"], re: /render-preview-mau-so|render-template|print-cac-long-so|measure-template-num|print-cung-le-dau-nam|print-dang-sao-giai-han/, max: 25 },
  { name: "liemluat@SRC", roots: ["SRC"], re: /liemLuatConfig|liemluatsos/, max: 12 },
];

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name === "node_modules") continue; walk(p, out); }
    else if (/\.(js|mjs|jsx)$/.test(e.name)) out.push(p);
  }
}

const files = { SRC: [], REN: [] };
for (const [tag, root] of ROOTS) walk(root, files[tag]);

for (const spec of SPECS) {
  const hits = [];
  for (const tag of spec.roots) {
    for (const f of files[tag]) {
      let txt;
      try { txt = fs.readFileSync(f, "utf8"); } catch { continue; }
      const lines = txt.split(/\r?\n/);
      for (let i = 0; i < lines.length && hits.length < spec.max; i++) {
        if (spec.re.test(lines[i])) {
          hits.push(`${tag}/${f.replace(/C:\\\\Users\\\\THHTP\\\\/, "")}:${i + 1}: ${lines[i].trim().slice(0, 150)}`);
        }
      }
      if (hits.length >= spec.max) break;
    }
    if (hits.length >= spec.max) break;
  }
  console.log(`\n=== ${spec.name} (${hits.length}) ===`);
  for (const h of hits) console.log(h);
}

console.log(`\nfilecounts src=${files.SRC.length} renderer=${files.REN.length}`);
