const fs = require("node:fs");
const vm = require("node:vm");
const html = fs.readFileSync("index.html", "utf8");
const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
let checked = 0;
for (const [index, attrs, source] of blocks) {
  if (/\bsrc\s*=/.test(attrs) || !source.trim()) continue;
  new vm.Script(source, { filename: "index.html:inline-script-" + index });
  checked++;
}
if (!checked) throw new Error("No inline JavaScript blocks were checked.");
console.log("Checked " + checked + " inline JavaScript block(s).");

const pureStart = html.indexOf('/* ===== Sync: pure logic');
const pureEnd = html.indexOf('/* ===== Cloud sync with Firestore', pureStart);
if (pureStart < 0 || pureEnd < 0) throw new Error('Could not isolate pure sync logic.');
const sandbox = { module: { exports: {} } };
vm.runInNewContext(html.slice(pureStart, pureEnd), sandbox, { filename: 'index.html:sync-logic' });
const sync = sandbox.module.exports;
const local = sync.snapOf({
  saved: ['sakura'], favs: [],
  designs: [{ id: 'd123', name: 'Test creation', scene: 'peaks', img: 'data:image/jpeg;base64,AA==' }],
  cols: [], prof: { name: 'Test', bio: '', av: 0 }, interests: [], onboarded: true
});
const cloud = sync.snapOf({
  saved: [], favs: [], designs: [], cols: [],
  prof: { name: 'Test', bio: '', av: 0 }, interests: [], onboarded: true
});
const merged = sync.mergeSnap(local, cloud, null, false);
const ops = sync.diffOps(merged, cloud, true);
if (!ops.some(op => op.t === 'savedset' && op.id === 'sakura')) throw new Error('Saved wallpaper was not queued for cloud upload.');
if (!ops.some(op => op.t === 'designset' && op.id === 'd123')) throw new Error('Created design was not queued for cloud upload.');
const verified = sync.verifySnap(merged, { ...cloud, saved: ['sakura'], designs: { d123: merged.designs.d123 } });
if (verified.length) throw new Error('Cloud sync verification failed: ' + verified.join(', '));
console.log('Cloud sync logic OK (saved wallpapers + creations).');

