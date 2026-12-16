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
const orderedLocal = sync.snapOf({
  saved: ['sakura', 'cosmos'], favs: [],
  designs: [{ id: 'd123', name: 'Test creation', scene: 'peaks', photo: 'local-photo-id', img: 'data:image/jpeg;base64,AA==' }],
  cols: [], prof: { name: 'Test', bio: '', av: 0 }, interests: [], onboarded: true
});
const orderedOps = sync.diffOps(orderedLocal, cloud, true);
if (!orderedOps.some(op => op.t === 'savedset' && op.id === 'sakura' && op.pos === 0)) throw new Error('First saved wallpaper order was not preserved.');
if (!orderedOps.some(op => op.t === 'savedset' && op.id === 'cosmos' && op.pos === 1)) throw new Error('Second saved wallpaper order was not preserved.');
if (orderedLocal.designs.d123.photo !== '' || !orderedLocal.designs.d123.img) throw new Error('Portable creation preview was not prepared correctly.');
if (!sync.privateMediaRequired({ photo: 'local-photo-id' }) || sync.privateMediaRequired({ photo: '' })) throw new Error('Private original-photo requirement detection failed.');
const wrongOrder = sync.verifySnap(orderedLocal, { ...cloud, saved: ['cosmos', 'sakura'], designs: orderedLocal.designs });
if (!wrongOrder.some(x => x.startsWith('saved-order:'))) throw new Error('Verification did not detect a saved-order mismatch.');
const wrongDesign = sync.verifySnap(orderedLocal, { ...cloud, saved: ['sakura', 'cosmos'], designs: { d123: { ...orderedLocal.designs.d123, name: 'Corrupted' } } });
if (!wrongDesign.some(x => x.startsWith('design-data:'))) throw new Error('Verification did not detect incomplete creation data.');
console.log('Cloud sync logic OK (saved order + complete creation data + verification).');

