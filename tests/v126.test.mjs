import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {readFile} from 'node:fs/promises';

const endpoint='https://site.test/api/cultural-context?title=테스트&originalTitle=Persona&year=1966&mediaType=FILM';
test('temporary Wikidata errors retry once and alternate title resolves a weak match',async t=>{
  const searches=[];
  const mock=t.mock.method(globalThis,'fetch',async input=>{
    if(!searches.length){searches.push('outage');return new Response('',{status:502})}
    const params=new URL(input).searchParams;
    if(params.has('search')){
      const title=params.get('search');
      searches.push(title);
      return Response.json({search:[{id:title==='Persona'?'Q2':'Q1'}]});
    }
    const id=params.get('ids');
    return Response.json({entities:{[id]:{id,labels:{en:{value:id==='Q1'?'Other':'Persona'}},claims:{P577:[{mainsnak:{datavalue:{value:{time:'+1966-01-01T00:00:00Z'}}}}]}}}});
  });
  const res=await worker.fetch(new Request(endpoint),{});
  assert.equal(res.status,200);
  assert.equal((await res.json()).entityId,'Q2');
  assert.deepEqual(searches,['outage','테스트','Persona']);
  assert.equal(mock.mock.callCount(),5);
});
test('provider outages and throttling do not poison metadata caches',async t=>{
  for(const status of [429,503]){
    const mock=t.mock.method(globalThis,'fetch',async()=>new Response('',{status}));
    const res=await worker.fetch(new Request(endpoint.replace('테스트','장애')),{});
    assert.equal(res.status,503);
    assert.equal(res.headers.get('cache-control'),'no-store');
    assert.equal((await res.json()).unavailable,true);
    assert.equal(mock.mock.callCount(),status===429?1:2);
    mock.mock.restore();
  }
});
test('reviewed film context is available without network and never shared with the TV namesake',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({search:[]}));
  for(const [title,year,id] of [['아마데우스',1984,'Q190956'],['퍼소나',1966,'Q695255'],['인터스텔라',2014,'Q13417189']]){
    const res=await worker.fetch(new Request('https://site.test/api/cultural-context?'+new URLSearchParams({title,year,mediaType:'FILM'})),{});
    const data=await res.json();
    assert.equal(data.entityId,id);
    assert.ok(data.countries.length);
    if(year===1984)assert.equal(data.awards[0].canonical,'Academy Award for Best Picture');
  }
  assert.equal(mock.mock.callCount(),0);
  const tv=await worker.fetch(new Request('https://site.test/api/cultural-context?title=아마데우스&year=2025&mediaType=TV'),{});
  assert.equal((await tv.json()).matched,false);
});
test('supplemental covers respect physical editions and media',async()=>{
  const source=await readFile('src/work-reference.js','utf8');
  const {withWorkReference}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {withWorkReference};').toString('base64'));
  const refs=JSON.parse(await readFile('dist/client/work-reference.json','utf8'));
  for(const i of [379,424,439,441,475])assert.ok(withWorkReference(refs[i],refs).reviewedPosterUrl);
  for(const i of [379,475])assert.ok(!withWorkReference({...refs[i],id:'googlebooks:other'},refs).posterUrl);
});
