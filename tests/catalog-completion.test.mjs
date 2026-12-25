import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {workReferences,instantReferences} from '../scripts/build.mjs';
import {coverage,serializeCoverage} from '../scripts/catalog-coverage.mjs';
import worker from '../dist/server/index.js';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const proof=JSON.parse(await read('quality/reports/catalog-completion.json'));
const baseline=await workReferences({includeCompletion:false});
const current=await workReferences();
const identity=w=>JSON.stringify([w.id||null,w.title,w.mediaType,w.year]);
const keySource=await read('src/work-reference.js');
const navSource=(await read('src/client/navigation.js')).split(/\/\/ (?:@internal )?A title lookup/)[0];
const {localReference,withWorkReference}=await import('data:text/javascript;base64,'+
  Buffer.from(keySource+'\n'+navSource+'\nexport {localReference,withWorkReference}').toString('base64'));
const request=(path,index=0)=>new Request('https://catalog.test/api/'+path,{
  headers:{'cf-connecting-ip':'192.0.'+Math.floor(index/250)+'.'+(1+index%250)}
});

test('completion accounts for every prior identity and protects both historical approvals and the fast subset',async()=>{
  const report=await coverage();
  assert.equal((await read('quality/reports/catalog-coverage.json')).replaceAll('\r\n','\n'),serializeCoverage(report));
  assert.equal(report.prior.records,30);
  assert.equal(report.remaining.records,524);
  assert.equal(report.prior.fieldUpdates,0);
  assert.equal(report.all.missingCredits,0);
  assert.equal(new Set(report.records.map(identity)).size,554);
  assert.deepEqual(report.records.map(identity),baseline.map(identity));
  assert.deepEqual(JSON.parse(await read('dist/client/work-reference.json')),current);
  assert.deepEqual((await instantReferences()).map(identity),baseline.filter(w=>w.posterUrl).map(identity));
  const changes=new Map(proof.map(row=>[identity(row),row.changes]));
  for(const [index,original] of baseline.entries()){
    const work=current[index],summary=report.records[index],delta=changes.get(identity(original))||{};
    const expected={...original,...delta};
    if(delta.posterUrl)expected.searchOnly=true;
    if(expected.mediaType==='BOOK'&&expected.description)
      expected.description=expected.description.replace('의 책로,','의 책으로,');
    assert.deepEqual(work,expected,work.title);
    if(summary.missing.length)assert.ok(summary.reason,work.title);
    if(summary.aliasOf!==undefined)assert.ok(summary.aliasOf>=0&&summary.aliasOf<index);
    if(original.reviewStatus)assert.equal(work.editorialIntro,original.editorialIntro);
    if(original.year)assert.equal(work.year,original.year);
    if(original.posterUrl)assert.equal(work.posterUrl,original.posterUrl);
    assert.doesNotMatch(work.description||'',/의 책로,/);
  }
});

test('new art is edition-bound HTTPS metadata and each publication change cites evidence',()=>{
  const hosts=new Set([
    'books.google.com','covers.openlibrary.org','image.tmdb.org','s4.anilist.co','file.koreafilm.or.kr',
    'dw9to29mmj727.cloudfront.net','image.aladin.co.kr','image.yes24.com','standardebooks.org',
    'flowers.shogakukan.co.jp','sbc.e-comi.shogakukan.co.jp','www.shogakukan.co.jp','cdn.penguin.co.uk',
    'images.yenpress.com','cdn-ak-img.shonenjumpplus.com','harlequin.com','production.image.azuki.co','f002.backblazeb2.com'
  ]);
  const urls=new Set();
  for(const row of proof){
    const {changes,sourceUrl,posterEvidence,lineEvidence}=row;
    if(changes.creator||changes.year)assert.match(sourceUrl,/^https:\/\//,row.title);
    if(changes.editorialIntro){
      assert.match(lineEvidence,/^https:\/\//,row.title);
      assert.match(changes.editorialIntro,/^[^.!?。！？]{19,52}작품\.$/u,row.title);
      assert.notEqual(changes.editorialIntro,row.before);
    }
    if(!changes.posterUrl)continue;
    assert.match(posterEvidence,/^https:\/\//,row.title);
    const url=new URL(changes.posterUrl);
    assert.equal(url.protocol,'https:');
    assert.ok(!url.username&&!url.password&&!url.port&&hosts.has(url.hostname),row.title);
    assert.doesNotMatch(url.search,/token=|signature=|expires=|api_key=/i);
    if(url.hostname==='books.google.com')assert.equal('googlebooks:'+url.searchParams.get('id'),row.id,row.title);
    if(url.hostname==='image.tmdb.org'){
      const [,media,id]=posterEvidence.match(/^https:\/\/www\.themoviedb\.org\/(movie|tv)\/(\d+)/)||[];
      const sourceId=row.duplicateOf?.id||changes.providerId||row.id;
      assert.equal('tmdb:'+media+':'+id,sourceId,row.title);
    }
    if(url.hostname==='s4.anilist.co'){
      const id=Number(url.pathname.match(/\/[bn]?x?(\d+)[.-]/)?.[1]);
      assert.equal('anilist:'+id,changes.providerId||row.id,row.title);
      assert.ok(posterEvidence.startsWith('https://anilist.co/anime/'+id),row.title);
    }
    assert.ok(!urls.has(url.href),row.title);
    urls.add(url.href);
  }
});

test('all searchable illustrated rows survive provider failure; held IDs and secondary volumes stay out',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
  const blocked=new Set(current.filter(w=>w.directOnly||w.catalogStatus==='quarantined').map(w=>w.id));
  const exactAE=new Map(JSON.parse(await readFile('dist/client/search-editions-AE.json','utf8')).map(x=>[x.record.id,x.record]));
  const ids=new Set();
  for(const [index,work] of current.entries()){
    const result=await worker.fetch(request('search?q='+encodeURIComponent(work.title),index),{});
    assert.equal(result.status,200,work.title);
    const {items}=await result.json();
    assert.ok(!items.some(w=>blocked.has(w.id)&&!(exactAE.has(w.id)&&w.searchIdentityVerifiedAE&&w.searchOnly&&w.editionLabel===exactAE.get(w.id).editionLabel)),work.title);
    if(!work.posterUrl||blocked.has(work.id))continue;
    const local=localReference(work);
    assert.ok(!ids.has(local.id),local.id);
    ids.add(local.id);
    const found=items.find(w=>w.id===local.id);
    assert.ok(found,local.id);
    const displayed=withWorkReference(found,current);
    for(const key of ['year','title','mediaType','creator','posterUrl','editorialIntro'])
      assert.equal(displayed[key],work[key],local.id+' '+key);
  }
  const panels=current.filter(w=>w.title==='구조의 변신을 추구하는 폴리매스');
  assert.equal(panels.length,2);
  assert.notEqual(panels[0].editionLabel,panels[1].editionLabel);
  assert.equal(withWorkReference({...panels[0],id:'other-edition',posterUrl:null},panels).posterUrl,null);
  const [book]=current.filter(w=>w.searchOnly&&w.id&&w.mediaType==='BOOK');
  assert.equal(withWorkReference({...book,id:'different-edition',posterUrl:null},[book]).posterUrl,null);
});

test('an exact film without art does not borrow a magazine, a remake or a partial title',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='api.themoviedb.org')return Response.json({posters:[],results:[
      {id:1,title:'피아니스트',release_date:'2002-02-01',poster_path:'/another-film.jpg'}
    ]});
    return Response.json({query:{pages:[
      {title:'피아니스트를 쏴라',terms:{description:['1960년 영화']},original:{source:'https://example.org/magazine.jpg'}},
      {title:'피아니스트',terms:{description:['2002년 영화']},original:{source:'https://example.org/remake.jpg'}}
    ]}});
  });
  for(const suffix of ['&externalId=814681','']){
    const result=await worker.fetch(request('artwork?title=피아니스트&mediaType=FILM&year=2021'+suffix),{TMDB_READ_TOKEN:'fixture'});
    assert.equal((await result.json()).posterUrl,null);
    if(suffix)assert.equal(fetch.mock.callCount(),1);
  }
});
