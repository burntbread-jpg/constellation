import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const source=['connection-scenes','connection-motifs','edition-links','connection-parallels','connection-comparisons']
  .map(name=>read('src/server/'+name+'.js')).join('\n');
const {pairLine,editionLinks,editionLinkKey,linkIdentity,motifSources,parallels,comparisons,parallelReading,pairEditions,comparisonFor}=await import('data:text/javascript;base64,'+
  Buffer.from('const WORK_REFERENCES='+read('dist/client/work-reference.json')+';\n'+source+
    '\nexport {pairLine,editionLinks,editionLinkKey,linkIdentity,motifSources,parallels,comparisons,parallelReading,pairEditions,comparisonFor};').toString('base64'));

test('exact comparisons survive reversal without crossing remake boundaries',()=>{
  const game={title:'SIGNALIS',year:2022,mediaType:'GAME'};
  const classic={title:'현기증',year:1958,mediaType:'FILM'};
  assert.match(pairLine(game,classic),/스코티/);
  assert.equal(pairLine(classic,game),pairLine(game,classic));
  assert.equal(pairLine(game,{...classic,year:2014}),undefined);
  assert.equal(pairLine(game,{...classic,mediaType:'BOOK'}),undefined);
});

test('both Korean Punpun titles get the same comparison and exclusions',()=>{
  const aliases=['잘 자, 푼푼','오야스미 푼푼'].map(title=>({title,year:2007,mediaType:'MANGA'}));
  const blue={title:'퍼펙트 블루',year:1997,mediaType:'ANIME'};
  const parody={title:'2001 스페이스 오디세이',year:2000,mediaType:'FILM'};
  for(const alias of aliases){
    assert.match(pairLine(alias,blue),/미마.*푼푼/);
    const decision=year=>editionLinks.get(editionLinkKey(linkIdentity(alias),linkIdentity({...parody,year})));
    assert.equal(decision(2000),false);
    assert.equal(decision(1968),undefined);
  }
});

test('two books by the same author in the same year keep separate decisions',()=>{
  const refs=JSON.parse(read('dist/client/work-reference.json'));
  const editions=refs.filter(w=>w.title==='구조의 변신을 추구하는 폴리매스');
  assert.equal(editions.length,2);
  assert.notEqual(linkIdentity(editions[0]),linkIdentity(editions[1]));
  for(const [key,line] of editionLinks){
    const [a,b]=JSON.parse(key);
    assert.equal(key,editionLinkKey(b,a));
    if(line!==false)assert.match(line,/^[^|\n]{18,150}[.?]$/u);
  }
});

test('reviewed comparisons use catalog editions and remain symmetric',()=>{
  const titles=new Set([...pairEditions].map(k=>k.split('|').slice(2).join('|')));
  assert.ok(comparisons.size>=942);
  assert.equal(new Set(comparisons.values()).size,comparisons.size);
  for(const [key,text] of comparisons){
    const pair=key.split('|');
    assert.equal(pair.length,2);
    assert.ok(pair.every(t=>titles.has(t)),key);
    assert.equal(pair.sort().join('|'),key);
    assert.match(text,/^[^|]{18,155}[.?]$/u);
  }
  const dune={title:'듄',year:1965,mediaType:'BOOK'};
  const mushi={title:'충사',year:2005,mediaType:'ANIME'};
  assert.match(comparisonFor(dune,mushi),/프레멘.*긴코/);
  assert.equal(comparisonFor(dune,mushi),comparisonFor(mushi,dune));
  assert.equal(comparisonFor({...dune,year:2020},mushi),undefined);
  assert.equal(comparisonFor({...dune,mediaType:'GAME'},mushi),undefined);
});

test('all catalog motifs have concrete actions and repeated angles rotate',()=>{
  let count=0;
  for(const [id,anchors] of motifSources)for(const k of Object.keys(anchors)){
    assert.ok(parallels.get(k)?.get(id),id+' '+k);
    count++;
  }
  assert.ok(count>=1366);
  const used=new Set(), left={title:'Her',year:2013,mediaType:'FILM'};
  const right={title:'드라이브 마이 카',year:2021,mediaType:'FILM'};
  const row=[null,'voice',null,null,null,null,left,right];
  const first=parallelReading(row,used);
  assert.match(first,/사만다.*가후쿠/);
  assert.notEqual(parallelReading(row,used),first);
});
