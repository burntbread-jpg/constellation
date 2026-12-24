import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync(new URL('../dist/client/work-reference.json',import.meta.url)));
async function ask(title,year,mediaType,mode,preview=true,more={}){
 const ref=refs.find(x=>x.title===title&&x.year===year&&x.mediaType===mediaType);
 return (await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1'},body:JSON.stringify({work:{...ref,id:ref.id||ref.providerId||'local:'+title},mode,...(preview?{modePreview:'v130'}:{}),...more})}),{})).json();
}
test('V130 is opt-in: stable reader still receives v129; do not blend unconfirmed themes into VISUAL',async()=>{
 const old=await ask('사랑의 기술',1956,'BOOK','visual',false),lab=await ask('사랑의 기술',1956,'BOOK','visual');
 assert.equal(old.items.length,3);assert.notEqual(old.engine,'mode-evidence-v130-preview');
 assert.equal(lab.engine,'mode-evidence-v130-preview');assert.deepEqual(lab.items,[]);
});
test('three edition-specific Whiplash form bridges cover cutting, movement and bodily framing',async()=>{
 const data=await ask('위플래쉬',2014,'FILM','visual');
 assert.deepEqual(data.items.map(w=>w.title).sort(),['레드라인','버드맨','블랙 스완'].sort());
 for(const x of data.items){assert.equal(x.modeEvidence.mode,'visual');assert.equal(x.modeEvidence.tier,'editorial');assert.equal(x.modeEvidence.details.length,2);assert.equal(x.persisted,false)}
 assert.equal(new Set(data.items.map(w=>w.modeEvidence.axis)).size,3);
});
test('preview is read-only and does not populate the v129 graphs, profile, catalog or metrics',()=>{
 const s=fs.readFileSync(new URL('../src/server/05-recommendations-preview-v130.js',import.meta.url),'utf8');
 assert.doesNotMatch(s,/ensureProfile\(|persistCatalogWorks\(|rpc\/save_connections|method:\s*['"](?:POST|PATCH|PUT|DELETE)['"]/);
});
