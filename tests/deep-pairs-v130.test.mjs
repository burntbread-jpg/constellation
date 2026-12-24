import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
import {deepBridgeLedger} from '../scripts/deep-pair-ledger.mjs';
import worker from '../dist/server/index.js';
const historic=JSON.parse(fs.readFileSync('quality/reports/v130-edition-facets-inventory.json')).rows;
const newSources=JSON.parse(fs.readFileSync('quality/deep-evidence-only/h-new-editions.json'));
const rows=historic.map(r=>{const n=newSources.find(x=>x.title===r.title&&x.year===r.year&&x.mediaType===r.mediaType);if(!n)return r;return {...r,evidenceBatch:'deep/h-six',fields:Object.fromEntries(Object.entries(n.facets).map(([k,f])=>[k,{status:f.kind==='observed'?'source-supported':'grounded-reading',source:n.sources[f.src]}]))}});
const sheets=rows.filter(r=>r.evidenceBatch).map(r=>[r.editionKey,Object.fromEntries(Object.entries(r.fields).filter(([,s])=>s.source).map(([k,s])=>[k,{url:s.source.url,label:s.source.label,kind:s.status==='grounded-reading'?'inference':'observed'}]))]);
const {entries,duplicate}=await deepBridgeLedger(sheets);
const context=vm.createContext({DEEP_PAIRS_V130:entries,INDEPENDENT_V130:new Map(sheets),editionKey:w=>w.editionKey});vm.runInContext(fs.readFileSync('src/server/deep-pair-v130.js','utf8'),context);
const prove=vm.runInContext('deepExactProofV130',context);
test('exact bridge registry: every admitted direction explains its actual edition and cites both operations and stakes',()=>{
 const pairs=new Set();assert.ok(entries.length>250);assert.ok(duplicate.every(d=>d.retained&&d.omitted));
 for(const e of entries){const a=rows.find(r=>r.editionKey===e.a),b=rows.find(r=>r.editionKey===e.b);assert.notEqual(a.mediaType,b.mediaType);
  const key=[a.editionKey,b.editionKey].sort().join('~~');assert.ok(!pairs.has(key));pairs.add(key);
  const f=prove(a,b),r=prove(b,a);assert.equal(f.bridge,r.bridge);assert.deepEqual([...f.details],[...r.details].reverse());assert.ok(f.evidence.includes('〈'+b.title+'〉 '+e.factB));
  for(const w of [a,b]){const cites=f.citations.filter(x=>x.edition===w.editionKey);assert.ok(cites.every(c=>/^https:/.test(c.source)));assert.ok(cites.some(c=>['story','form'].includes(c.facet)));assert.ok(cites.some(c=>['idea','mood'].includes(c.facet)));}
  assert.equal(prove(a,{...b,editionKey:b.editionKey+'?'}),null);
 }});
const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json'));
async function recommend(w,extra={}){const r=await worker.fetch(new Request('https://fixture.test/api/recommendations',{method:'POST',headers:{'content-type':'application/json','x-taste-check':'1'},body:JSON.stringify({work:{...w,id:w.id||w.providerId||'catalog:'+w.canonicalKey},mode:'deep',scope:'featured',modePreview:'v130',...extra})}),{});assert.equal(r.status,200);return r.json();}
test('real preview API confines DEEP to registered pairs, filters prior identical reasons and visits, and never fabricates a fill-in',async()=>{
 const w=refs.find(x=>x.title==='메멘토'&&x.year===2000),first=await recommend(w);
 assert.ok(first.items.length>0);assert.ok(first.items.every(x=>x.modeEvidence?.method==='edition-pair-contrast'));
 const seen=first.items.map(x=>[x.title,x.reason]);const again=await recommend(w,{previousReasons:seen});assert.ok(again.items.every(x=>!seen.some(([t,r])=>t===x.title&&r===x.reason)));
 const visited=await recommend(w,{recent:seen.map(x=>x[0])});assert.ok(visited.items.every(x=>!seen.some(([t])=>t===x.title)));
 const absent=await recommend({...w,title:'검증되지 않은 동명 재창작',id:'testing:remake',year:2030});assert.equal(absent.items.length,0);assert.equal(absent.diagnostics.strictEvidence,true);
});
test('post-F rejected analogies cannot re-enter through duplicates or reverse; revised exact facts have inspectable sources',()=>{
 const k=(a,b)=>[a,b].sort().join('~~'),index=new Map(entries.map(e=>[k(e.a,e.b),e]));
 for(const [a,b] of [
  ['FILM|2015|눈길','TV|2012|유리가면'],['BOOK|2016|Emergency Response','ANIME|2004|몬스터'],
  ['FILM|2022|제로 컨택트','ANIME|2009|썸머 워즈'],['FILM|1988|미시시피 버닝','ANIME|2024|지. -지구의 운동에 대하여-'],
  ['MANGA|2007|강철의 여자','FILM|2003|덤 앤 더머: 해리가 로이드를 만났을 때']])assert.ok(!index.has(k(a,b)));
 const med=index.get(k('BOOK|2016|Emergency Response','TV|2023|더 라스트 오브 어스'));assert.match(med.factA,/경찰관이.+명단/);
 assert.ok(med.extraSourcesA.some(r=>r.url==='https://www.susansleeman.com/books/emergency-response/'));
 const anime=index.get(k('BOOK|2025|Anime, Religion, and Theology','ANIME|2003|강철의 연금술사'));assert.equal(anime.extraSourcesB[0].url,'https://www.hagaren.jp/img/in/story/detail/01/02.jpg');
});
test('G174 restoration preserves manga identity and abstention; no visit can resurrect a duplicate',async()=>{
 const tokyo=refs.find(x=>x.title==='동경 이야기'&&x.year===1953);
 const first=await recommend(tokyo);const manga=first.items.find(x=>x.title==='바닷마을 다이어리'&&x.year===2006);
 assert.equal(manga?.mediaType,'MANGA');assert.equal(manga?.id,'anilist:38168');
 const hidden=await recommend(tokyo,{recent:['바닷마을 다이어리']});assert.ok(!hidden.items.some(x=>x.id===manga.id));
 const muppet=await recommend(refs.find(x=>x.title==='머펫의 보물섬'&&x.year===1996));
 const jim=muppet.items.find(x=>x.title==='보물섬'&&x.year===1978&&x.mediaType==='ANIME');
 assert.ok(jim?.modeEvidence?.citations.some(c=>c.source.includes('d23.com')));assert.ok(jim.modeEvidence.citations.some(c=>c.source.includes('23364019')));
 const opened=await recommend(refs.find(x=>x.title==='초록을 지닌 채 우리는'&&x.year===2025));assert.ok(opened.items.some(w=>w.title==='Her'&&w.modeEvidence.citations.length>=4));
 const noEvidence=await recommend(refs.find(x=>x.title==='내 인생의 화양연화'&&x.year===2025));assert.deepEqual(noEvidence.items,[]);
});
test('G174: published textual corrections cannot silently drift back to the six rejected interpretations',()=>{
 const pairsByKey=new Map(entries.map(e=>[[e.a,e.b].sort().join('~~'),e]));
 for(const id of ['vol12','chinpira','two-books','two-films']){
  const raw=JSON.parse(fs.readFileSync('quality/reports/v130-g174-'+id+'-remedy.json'));
  for(const {pair} of Array.isArray(raw)?raw:[raw]){
   const e=pairsByKey.get([pair.a,pair.b].sort().join('~~'));assert.ok(e);
   if(id==='vol12'){
    assert.match(e.factA,/학산문화사 2011년판 12권.+도쿄 예선.+오미 신궁/);assert.match(e.bridge,/대회장에 아이 한 명/);assert.equal(e.factB,pair.factB);
   }else if(id==='chinpira'){
    assert.equal(e.factA,pair.factA);assert.equal(e.factB,pair.factB);assert.match(e.bridge,/소라.+발언권.+야쿠자의 명령/);
   }else for(const k of ['factA','factB','bridge'])assert.equal(e[k],pair[k]);
   assert.ok([...(e.extraSourcesA||[]),...(e.extraSourcesB||[])].some(s=>s.anchor&&/^https:/.test(s.url)));
  }
 }
});
test('last original G174 source: the actual bilingual preview and show are distinct cited editions; the meal is not a generic mortality tag',async()=>{
 const w=refs.find(x=>x.title==='메멘토 모리 (바이링궐 에디션)'&&x.year===2025);
 const {items}=await recommend(w),shown=items.find(x=>x.title==='오징어 게임'&&x.year===2021);
 assert.ok(shown);assert.match(shown.reason,/접시/);
 const cites=shown.modeEvidence.citations.map(c=>c.source);
 assert.ok(cites.some(u=>u.includes('362389029')));assert.ok(cites.some(u=>u.includes('netflix.com/tudum')));
});

test('H bounded repairs: monotone historical exclusion + correct Urasawa provider; a volume cannot borrow a later competition',async()=>{
 const plague=refs.find(x=>x.title==='페스트(북플라자 클래식 고전 명작)'&&x.year===2022);
 const actual=(await recommend(plague)).items.find(x=>x.title==='몬스터'&&x.mediaType==='MANGA');assert.equal(actual.id,'anilist:30001');assert.equal(actual.providerId,'anilist:30001');assert.ok(actual.modeEvidence.citations.some(x=>x.source==='https://anilist.co/manga/30001/Monster/'));
 assert.ok(!(await recommend(plague,{recent:['몬스터']})).items.some(x=>x.id==='anilist:30001'));
 const doc=refs.find(x=>x.title==='Everything, Everywhere, All the Time'&&x.year===2011);
 const b=(await recommend(doc)).items.find(x=>x.title==='블루 자이언트 모멘텀');assert.ok(b);assert.match(b.reason,/1권/);assert.doesNotMatch(b.reason,/콩쿠르|녹음/);assert.ok(b.modeEvidence.citations.some(x=>x.source.includes('9784098627509')));
 const form=vm.createContext({editionKey:w=>w});vm.runInContext(fs.readFileSync('src/server/edition-claim-guard-v130.js','utf8'),form);const ok=vm.runInContext('allowsScopedClaimH',form);
 const wrong=[
 ['MANGA|2026|블루 자이언트 모멘텀','X','story','콩쿠르를 준비한다'],['BOOK|1874|The Two Shipmates','X','idea','선배의 연차'],
 ['FILM|2022|에브리씽 에브리웨어 올 앳 원스','Y','idea','시간을 되돌릴 수 있어도 그 선택이'],['FILM|2017|코코','TV|2017|작은 아씨들','story',''],
 ['MANGA|2001|강철의 연금술사','X','mood','몸을 잃은 형'],['TV|2001|HERO (드라마)','X','story','검사 시험에 합격'],
 ['BOOK|1897|드라큘라','X','deep','처음 들어온 이유는 환대']];
 for(const [a,b,m,t] of wrong){assert.equal(ok(a,b,m,t),false);assert.equal(ok(b,a,m,t),false);}
 assert.ok(ok('MANGA|2026|블루 자이언트 모멘텀','X','story','맨해튼에 온 네 사람이 공연할 자리를 구하러 나선다.'));
 const p=entries.find(x=>[x.a,x.b].includes('BOOK|1897|드라큘라')&&[x.a,x.b].includes('FILM|2025|브링 허 백'));
 assert.match(p.factA,/부동산 거래/);assert.match(p.bridge,/일을 하러/);
});
