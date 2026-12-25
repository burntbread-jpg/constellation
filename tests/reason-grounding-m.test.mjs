import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import worker from '../dist/server/index.js';
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
const lf={id:'tmdb:movie:448491',title:'리틀 포레스트',year:2018,mediaType:'FILM',creator:'임순례',description:'도시에서 지친 혜원이 고향으로 돌아와 친구를 만나 농사를 짓고 제철 재료로 음식을 만든다.',tags:['드라마']};
const wall={...refs.find(w=>w.title==='월-E'&&w.year===2008),id:'catalog:film:월e:2008'};
const edition=w=>[w.mediaType,w.year,w.title].join('|');
async function deck(work,mode,extra={}){const r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1','cf-connecting-ip':'reason-m-test'},body:JSON.stringify({work,mode,...extra})}),{});assert.equal(r.status,200);return (await r.json()).items;}
function bilateral(source,x){const expected=[edition(source),edition(x)].sort(),actual=[...new Set(x.reasonEvidence.citations.map(c=>c.edition))].sort();assert.deepEqual(actual,expected);assert.ok(x.reasonEvidence.citations.every(c=>c.source.startsWith('https://')));}
test('default real recommendation endpoint: independently verified scenes replace unsupported comparisons; provisional cards stay explicit',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({},{status:503}));const mood=await deck(lf,'mood');assert.ok(mood.every(x=>x.title!=='퍼펙트 데이즈'||x.reasonEvidence.status!=='source-checked'));assert.ok(mood.every(x=>!x.reason.includes('떠난 사람의 빈자리가 가장 또렷해지는 일상은 무엇일까?')));
 // This independently good volume is still a direct-only catalogue edition.
 assert.ok(!mood.some(x=>x.id==='googlebooks:X-FGMgAACAAJ'));
 for(const x of mood.filter(x=>x.reasonEvidence.status!=='source-checked'))assert.match(x.reason,/검토|미검증|확인하지 못/);
 const story=await deck(lf,'story');const kiki=story.find(x=>x.title==='마녀 배달부 키키');assert.ok(kiki);bilateral(lf,kiki);assert.equal(kiki.reasonEvidence.status,'source-checked');assert.ok(story.every(x=>x.title!=='미나리'||x.reasonEvidence.status!=='source-checked'));const idea=await deck(lf,'idea');assert.ok(idea.every(x=>x.title!=='소울'||x.reasonEvidence.status!=='source-checked'));
 const visual=await deck(wall,'visual');for(const title of ['그래비티','코코']){const x=visual.find(x=>x.title===title);assert.ok(x,title);assert.equal(x.reasonEvidence.status,'source-checked');bilateral(wall,x);}
 assert.ok(visual.filter(x=>x.mediaType==='BOOK').every(x=>x.reasonEvidence.status!=='source-checked'));
 const remade=await deck({...lf,id:'tmdb:movie:999999999',year:2014},'mood');assert.ok(remade.every(x=>x.reasonEvidence.status!=='source-checked'||x.reasonEvidence.citations.some(c=>c.edition===edition({...lf,year:2014}))));
 const wrong=await deck({...wall,creator:'잘못된 감독'},'visual');assert.ok(wrong.every(x=>x.reasonEvidence.status!=='source-checked'));
 const recent=await deck(wall,'visual',{recent:['그래비티','코코']});assert.ok(recent.every(x=>!['그래비티','코코'].includes(x.title)));
 assert.equal(new Set(visual.map(x=>x.title)).size,visual.length);
});
test('pending fact leads carry both exact source receipts without claiming a verified relationship; preview unaffected',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({},{status:503}));const w={...refs.find(x=>x.title==='위플래쉬'&&x.year===2014)};const items=await deck(w,'mood');assert.ok(items.length);for(const x of items){if(x.reasonEvidence.status==='facet-leads'){bilateral(w,x);assert.match(x.reason,/연결 적합성은 미검증/);}else if(x.reasonEvidence.status==='needs-review'){assert.equal(x.reasonEvidence.citations.length,0);assert.doesNotMatch(x.reason,/\?|같은 주제/);}else if(x.reasonEvidence.status==='editorial-hypothesis'){assert.equal(x.reasonEvidence.citations.length,0);assert.ok(x.reasonEvidence.modeFitUnverified);}else bilateral(w,x);}
 const preview=await deck(w,'visual',{modePreview:'v130'});assert.ok(preview.length);assert.ok(preview.every(x=>!x.reasonEvidence&&!x.reasonToken));
});

test('post-panel fact corrections are exact field overlays and do not relabel an unverified relationship',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({},{status:503}));const w={...refs.find(x=>x.title==='치하야후루: 메구리'&&x.year===2025)};let seen=0;for(const mode of ['story','mood','idea'])for(const x of await deck(w,mode))if(x.reasonEvidence.status==='facet-leads'){
  assert.match(x.reason,/아이자와 메구루/);assert.doesNotMatch(x.reason,/메구리는|메구리가|메구리에게/);assert.match(x.reason,/미검증/);seen++;
 }assert.ok(seen>0);
 const fixed=JSON.parse(fs.readFileSync('quality/reason-grounding-m/post-panel-fact-corrections.json'));assert.equal(fixed.length,6);assert.ok(fixed.every(x=>x.url.startsWith('https://')&&x.old!==x.replacement));
});

test('R preserves concrete earlier editorial hypotheses without a checked-source label or generic question',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({},{status:503}));const her={...refs.find(x=>x.title==='Her'&&x.year===2013)};her.id=her.id||her.providerId||'catalog:'+her.canonicalKey;
 const idea=await deck(her,'idea'),x=idea.find(y=>y.title==='클라라와 태양');assert.ok(x);assert.equal(x.reasonEvidence.status,'editorial-hypothesis');assert.equal(x.reasonEvidence.citations.length,0);assert.match(x.reason,/사만다.*클라라.*쇼윈도/);
 const visual=await deck(wall,'visual');assert.ok(visual.filter(y=>y.mediaType==='BOOK').every(y=>y.reasonEvidence.status!=='editorial-hypothesis'));
 const parasite={...refs.find(x=>x.title==='기생충'&&x.year===2019)};parasite.id=parasite.id||parasite.providerId||'catalog:'+parasite.canonicalKey;
 for(const y of await deck(parasite,'deep'))if(y.title==='하녀'&&y.mediaType==='BOOK'&&y.year===2022)assert.notEqual(y.reasonEvidence.status,'editorial-hypothesis');
});
