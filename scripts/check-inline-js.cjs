const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("index.html", "utf8");
const blocks = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
let checked = 0;
for (const [index, attrs, source] of blocks) {
  if (/\\bsrc\\s*=/.test(attrs) || !source.trim()) continue;
  new vm.Script(source, { filename: "index.html:inline-script-" + index });
  checked++;
}
if (!checked) throw new Error("No inline JavaScript blocks were checked.");
console.log("Checked " + checked + " inline JavaScript block(s).");
