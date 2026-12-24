import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {composeServer,workReferences} from '../scripts/build.mjs';

const manifest = JSON.parse(fs.readFileSync('quality/catalog-review-100.json', 'utf8'));
const report = JSON.parse(fs.readFileSync('quality/reports/catalog-review-100.json', 'utf8'));
const revisions = JSON.parse(fs.readFileSync('quality/reports/editorial-style-revisions.json', 'utf8'));
const metaphorRevisions = JSON.parse(fs.readFileSync('quality/reports/editorial-metaphor-revisions.json', 'utf8'));
const identity = ({id,title,mediaType,year}) => JSON.stringify([id||null,title,mediaType,year]);
const completion = JSON.parse(fs.readFileSync('quality/reports/catalog-completion.json','utf8'));
const currentLines = new Map([...revisions,...metaphorRevisions].map(row=>[identity(row),row.after]));
for(const row of completion)if(row.changes.editorialIntro)currentLines.set(identity(row),row.changes.editorialIntro);
const currentLine = work => currentLines.get(identity(work)) || work.editorialIntro;

test('new editorial lines preserve work identity and editions reuse their original line', async () => {
  const code=await composeServer();
  const {curatedEditorial,applyEditorialMedium,isCatalogWork}=await import('data:text/javascript;base64,'+
    Buffer.from(code+'\nexport {curatedEditorial,applyEditorialMedium,isCatalogWork}').toString('base64'));
  const edits=JSON.parse(fs.readFileSync('src/server/editorial-continuation.json','utf8'));
  const editions=JSON.parse(fs.readFileSync('src/server/editorial-edition-links.json','utf8'));
  assert.equal(new Set([...edits,...editions].map(work=>work.id)).size,edits.length+editions.length);
  for(const work of edits){
    assert.ok(work.editorialIntro.length>=25 && work.editorialIntro.length<=55,work.title);
    assert.match(work.editorialIntro,/^[^.!?。！？]+ 작품\.$/u,work.title);
    assert.equal(curatedEditorial(work),currentLine(work),work.id);
  }
  const references=await workReferences();
  for(const edition of editions){
    const target=edition.target;
    const expected=references.find(ref=>ref.title===target.title && ref.mediaType===target.mediaType && ref.year===target.year)?.editorialIntro;
    assert.ok(expected,edition.id);
    assert.equal(curatedEditorial(edition),expected,edition.id);
  }
  const film={id:'tmdb:movie:279',title:'아마데우스',year:1984,mediaType:'FILM'};
  const series={id:'tmdb:tv:246864',title:'아마데우스',year:2025,mediaType:'TV'};
  assert.match(curatedEditorial(film),/수호성인을 자처/u);
  assert.notEqual(curatedEditorial(film),curatedEditorial(series));
  const original={id:'wikipedia:71936',title:'공각기동대 (영화)',year:1995,mediaType:'FILM'};
  assert.equal(applyEditorialMedium(original).mediaType,'ANIME');
  assert.equal(applyEditorialMedium({...original,year:2017}).mediaType,'FILM');
  assert.equal(applyEditorialMedium({id:'googlebooks:uEslEQAAQBAJ',title:'파리대왕: 그래픽 노블',
    year:edits.find(work=>work.id==='googlebooks:uEslEQAAQBAJ').year,mediaType:'BOOK'}).mediaType,'MANGA');
  assert.equal(isCatalogWork({id:'googlebooks:0DrPDwAAQBAJ',title:'작은 아씨들 무비 아트북',mediaType:'MANGA'}),false);
  assert.equal(isCatalogWork({id:'catalog:book:little-women',title:'작은 아씨들',mediaType:'BOOK',editionVerified:true}),true);
  const earthContact=edits.find(work=>work.id==='tmdb:movie:656353');
  assert.match(curatedEditorial(earthContact),/우주에 음악을 틀던/);
  assert.notEqual(curatedEditorial({title:'컨택트',year:2016,mediaType:'FILM'}),earthContact.editorialIntro);
  assert.equal(applyEditorialMedium({id:'googlebooks:wEdTDwAAQBAJ',title:'강철의 기사들',
    year:2016,mediaType:'MANGA'}).mediaType,'BOOK');
  assert.equal(isCatalogWork({id:'anilist:206425',title:'Sousou no Frieren: ●● no Mahou Part 3',
    mediaType:'ANIME'}),false);
  const panelBooks=edits.filter(work=>work.title==='구조의 변신을 추구하는 폴리매스');
  assert.equal(panelBooks.length,2);
  assert.notEqual(curatedEditorial(panelBooks[0]),curatedEditorial(panelBooks[1]));
  assert.equal(curatedEditorial({...panelBooks[0],id:'unverified-same-title'}),null);
});

test('recommendations keep different same-name works separate and exclude unreliable cards', async () => {
  const code=await composeServer();
  const {recommendationDedupe}=await import('data:text/javascript;base64,'+
    Buffer.from(code+'\nexport {recommendationDedupe}').toString('base64'));
  const film={id:'a',title:'경계의 방',year:1995,mediaType:'FILM',creator:'김감독',
    description:'닫힌 방을 둘러싸고 모여든 사람들이 방 안의 진실을 찾아가는 이야기입니다.',
    posterUrl:'https://images.test/film.jpg'};
  const items=recommendationDedupe([film,{...film,id:'duplicate'},{
    ...film,id:'remake',year:2015,creator:'이감독',posterUrl:'https://images.test/remake.jpg'
  },{
    ...film,id:'book',mediaType:'BOOK',editionVerified:true,creator:'박작가',posterUrl:'https://images.test/book.jpg'
  },{...film,id:'no-poster',title:'표지 없음',posterUrl:null},
  {...film,id:'placeholder',title:'제작자 미확인',creator:'영화'},
  {...film,id:'skit',title:'기생충 Challenge 더블업 우주소녀'}]);
  assert.deepEqual(items.map(work=>[work.id,work.mediaType,work.year,work.posterUrl]),[
    ['a','FILM',1995,'https://images.test/film.jpg'],
    ['remake','FILM',2015,'https://images.test/remake.jpg'],
    ['book','BOOK',1995,'https://images.test/book.jpg']
  ]);
});

test('recommendations give sourced literary works a boost and exclude light novels by edition', async () => {
  const code=await composeServer();
  const {recommendationDedupe,recognitionBoost,PREFERRED_LITERARY_BOOKS}=await import('data:text/javascript;base64,'+
    Buffer.from(code+'\nexport {recommendationDedupe,recognitionBoost,PREFERRED_LITERARY_BOOKS}').toString('base64'));
  const book={mediaType:'BOOK',year:2025,editionVerified:true,posterUrl:'https://example.org/poster.jpg',
    description:'여행을 떠나기 전 동료와 함께 보낸 시간과 잊고 있던 약속을 다시 돌아보는 이야기.'};
  const prelude={...book,id:'prelude',title:'장송의 프리렌 -전주-',creator:'하치모쿠 메이'};
  const imprinted={...book,id:'imprinted-light-novel',title:'검은 탑',creator:'박 작가',publishers:['제이노블']};
  const film={...book,id:'other-adaptation',title:'검은 탑',creator:'이 감독',mediaType:'FILM',tags:['라이트노벨 원작']};
  const awardBook={...book,id:'martian',title:'마션',creator:'앤디 위어',year:2011,tags:['웹소설','라이트노벨']};
  assert.deepEqual(recommendationDedupe([prelude,imprinted,film,awardBook]).map(work=>work.id),[film.id,awardBook.id]);
  const snowCountry=PREFERRED_LITERARY_BOOKS.find(work=>work.title==='설국');
  assert.ok(snowCountry?.recognition.some(source=>source.label.includes('UNESCO')));
  assert.ok(recognitionBoost(snowCountry)>recognitionBoost(book));
});

test('catalog search and recommendations filter web fiction with a verified literary award exception', async t => {
  const {default:worker}=await import('../dist/server/index.js');
  const code=await composeServer();
  const {recommendationDedupe}=await import('data:text/javascript;base64,'+
    Buffer.from(code+'\nexport {recommendationDedupe}').toString('base64'));
  const paperback={mediaType:'BOOK',year:2017,editionVerified:true,posterUrl:'https://example.org/poster.jpg',
    description:'표지와 출판사가 있는 도서입니다. 등장인물과 배경을 소개합니다.'};
  const pack={...paperback,id:'googlebooks:pack',title:'[BL세트]러브 시크(Love Sick)(전2권/완결)',creator:'Pipin'};
  const plainPack={...pack,id:'googlebooks:plain-pack',title:'러브 시크 1'};
  const otherPack={...pack,id:'googlebooks:other-pack',title:'[BL] 러브, 시크(Love, Sick)',creator:'ooze'};
  const serial={...paperback,id:'googlebooks:serial',title:'미확인 연재 작품',creator:'다른 작가',
    tags:['인터넷 소설'],recognition:[{kind:'award',label:'Seiun'}]};
  const martian={...paperback,id:'googlebooks:martian',title:'마션',creator:'앤디 위어',tags:['웹소설']};
  const sameTitle={...martian,id:'googlebooks:other-martian',creator:'다른 작가'};
  const print={...paperback,id:'googlebooks:printed-bl',title:'[BL] 인쇄 소설',creator:'박 작가'};
  const ebook={...print,id:'googlebooks:digital-bl',title:'[BL] 디지털 소설',digitalEdition:true};
  assert.deepEqual(recommendationDedupe([pack,plainPack,otherPack,serial,martian,sameTitle,print,ebook]).map(work=>work.id),
    [martian.id,print.id]);
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname!=='www.googleapis.com')return new Response(null,{status:503});
    return Response.json({items:[pack,plainPack,otherPack,martian,sameTitle,print,ebook].map(work=>({
      id:work.id.split(':')[1],saleInfo:{isEbook:work.digitalEdition},volumeInfo:{title:work.title,authors:[work.creator],publishedDate:'2017',
        publisher:'출판사',categories:work.tags,description:work.description,imageLinks:{thumbnail:work.posterUrl}}
    }))});
  });
  const search=async q=>(await (await worker.fetch(new Request('https://quality.test/api/search?q='+encodeURIComponent(q)),
    {GOOGLE_BOOKS_API_KEY:'test-only'})).json()).items;
  assert.deepEqual(await search('러브 시크'),[]);
  assert.deepEqual(await search('디지털 소설'),[]);
  assert.ok((await search('마션')).some(item=>item.id===martian.id));
  assert.ok(!(await search('마션')).some(item=>item.id===sameTitle.id));
});

test('search leads with the identified work and its cover when providers are unavailable', async t => {
  const {default:worker}=await import('../dist/server/index.js');
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
  for(const [query,title,mediaType,year] of [
    ['기생수','기생수','MANGA',1988],
    ['강철의 연금술사','강철의 연금술사','MANGA',2001],
    ['공각기동대','공각기동대','ANIME',1995],
    ['아마데우스 영화','아마데우스','FILM',1984],
    ['백년의 고독 소설','백년의 고독','BOOK',1967],
    ['작은 아씨들 소설','작은 아씨들','BOOK',1868],
    ['제인 에어 소설','제인 에어','BOOK',1847],
    ['시간을 달리는 소녀 소설','시간을 달리는 소녀','BOOK',1967]
  ]){
    const response=await worker.fetch(new Request('https://audit.test/api/search?q='+encodeURIComponent(query)),{});
    const [first]=(await response.json()).items;
    assert.deepEqual([first?.title,first?.mediaType,Number(first?.year)],[title,mediaType,year],query);
    assert.match(first.posterUrl,/^https:\/\//,query);
  }
});

test('the complete local catalog has distinct lines and the audited edits override stale display copy', async () => {
  const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json','utf8'));
  const edits=JSON.parse(fs.readFileSync('src/server/editorial-audit.json','utf8'));
  const {withWorkReference,isGenericEditorial}=await import('data:text/javascript;base64,'+
    Buffer.from(fs.readFileSync('src/work-reference.js','utf8')+'\nexport {withWorkReference,isGenericEditorial}').toString('base64'));
  const lines=refs.map(ref=>ref.editorialIntro);
  assert.ok(lines.every(line=>line?.trim() && !isGenericEditorial(line)));
  assert.equal(new Set(lines).size,refs.length);
  assert.equal(isGenericEditorial('끝을 피할 수 없는 존재에게도 선택은 남는지 묻는 작품.'),true);
  const {default:worker}=await import('../dist/server/index.js');
  for(const [index,[identity,line]] of Object.entries(edits).entries()){
    const [mediaType,title,year]=identity.split('|');
    assert.ok(line.length>=25 && line.length<=55,identity);
    assert.match(line,/^[^.!?。！？]+ 작품\.$/u,identity);
    const work={id:'audit:'+index,title,mediaType,year:Number(year)};
    const ref=refs.find(row=>row.title===title&&row.mediaType===mediaType&&row.year===Number(year));
    const expected=currentLine({...work,id:ref?.id,editorialIntro:line});
    const displayed=withWorkReference({...work,quote:'stale',editorialIntro:'stale'},refs);
    assert.equal(displayed.quote||displayed.editorialIntro,expected,identity);
    const response=await worker.fetch(new Request('https://audit.test/api/editorial-intro',{
      method:'POST',headers:{'cf-connecting-ip':'203.0.113.'+(index+1)},body:JSON.stringify({work})
    }),{});
    assert.equal((await response.json()).text,expected,identity);
  }
});

test('editorial audit accounts for all 162 original works and serves reviewed copy', async () => {
  const original=JSON.parse(fs.readFileSync('quality/reports/editorial-continuation-pending.json','utf8'));
  const audit=JSON.parse(fs.readFileSync('quality/reports/editorial-162-audit.json','utf8'));
  const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json','utf8'));
  const links=JSON.parse(fs.readFileSync('src/server/editorial-edition-links.json','utf8'));
  const exclusions=JSON.parse(fs.readFileSync('src/server/catalog-exclusions.json','utf8'));
  const {default:worker}=await import('../dist/server/index.js');
  assert.equal(audit.length,162);
  assert.equal(new Set(audit.map(row=>row.id)).size,162);
  assert.deepEqual(audit.map(row=>row.id),original.map(row=>row.id));
  for(const [index,row] of audit.entries()){
    assert.ok(row.sources.length && row.sources.every(url=>url.startsWith('https://')),row.id);
    if(row.status==='held'){
      assert.ok(row.reason,row.id);
      const revision=revisions.find(item=>item.id===row.id && item.newReference);
      assert.equal(refs.some(ref=>ref.id===row.id),Boolean(revision?.source),row.id);
      continue;
    }
    if(row.status==='excluded'){
      assert.ok(exclusions.some(ref=>ref.id===row.id),row.id);
      continue;
    }
    const link=links.find(ref=>ref.id===row.id);
    const reference=row.status==='published'
      ? refs.find(ref=>ref.id===row.id)
      : refs.find(ref=>ref.title===link.target.title && ref.mediaType===link.target.mediaType && ref.year===link.target.year);
    const line=row.editorialIntro?currentLine({...reference,editorialIntro:row.editorialIntro}):reference?.editorialIntro;
    assert.equal(reference?.editorialIntro,line,row.id);
    assert.ok(line.length>=25 && line.length<=55,row.id);
    const {id,title,mediaType,year}=row;
    const response=await worker.fetch(new Request('https://audit.test/api/editorial-intro',{
      method:'POST',headers:{'cf-connecting-ip':`203.0.114.${index+1}`},
      body:JSON.stringify({work:{id,title,mediaType,year,creator:reference.creator}})
    }),{});
    assert.equal((await response.json()).text,line,row.id);
  }
});

test('editorial revisions reach details and recommendations without leaking between homonyms', async () => {
  const code=await composeServer();
  const {curatedEditorial,recommendationEditorial,applyEditorialMedium}=await import('data:text/javascript;base64,'+
    Buffer.from(code+'\nexport {curatedEditorial,recommendationEditorial,applyEditorialMedium}').toString('base64'));
  const refs=await workReferences();
  const inventory=JSON.parse(fs.readFileSync('quality/reports/editorial-style-inventory.json','utf8'));
  assert.equal(inventory.length,536);
  assert.equal(inventory.filter(item=>item.status==='revised').length,revisions.filter(item=>!item.newReference).length);
  for(const row of revisions){
    const ref=refs.find(ref=>ref.title===row.title && ref.year===row.year && ref.mediaType===row.mediaType &&
      (ref.id||null)===row.id);
    assert.match(row.after,/^[^.!?。！？]{19,52}작품\.$/u,row.title);
    assert.ok(row.detail && (row.source || row.basis),row.title);
    assert.notEqual(row.before,row.after,row.title);
    const expected=currentLine(ref);
    assert.equal(ref?.editorialIntro,expected,row.title);
    assert.equal(curatedEditorial(ref),expected,row.title);
    assert.equal(recommendationEditorial({...ref,id:ref.id||'catalog:editorial-test',editorialIntro:row.before}),expected,row.title);
  }
  const stoker={id:'tmdb:movie:86825',title:'스토커',mediaType:'FILM',year:2013};
  assert.match(curatedEditorial(stoker),/처음 보는 삼촌/u);
  assert.match(curatedEditorial({...stoker,id:'film:stalker',year:1979}),/소원을 이룬다는 방/u);
  assert.equal(curatedEditorial({...stoker,id:'unknown',year:2022}),null);
  assert.equal(curatedEditorial({...stoker,id:'unknown',year:null}),null);
  const nana={id:'openlibrary:/works/OL118984W',title:'Nana',mediaType:'MANGA',year:1880};
  assert.equal(applyEditorialMedium(nana).mediaType,'BOOK');
  assert.match(curatedEditorial(nana),/극장/u);
  assert.match(curatedEditorial({title:'NANA',mediaType:'MANGA',year:2000}),/두 여자/u);
});

test('personal editorial approvals preserve the scored wording when public copy has a later edit', async () => {
  const records=JSON.parse(fs.readFileSync('src/server/editorial-personal.json','utf8'));
  const {default:worker}=await import('../dist/server/index.js');
  assert.equal(records.filter(record=>record.reviewStatus==='approved-3').length,39);
  const approvedEdits=records.filter(record=>record.reviewStatus==='approved-edit');
  assert.deepEqual(approvedEdits.map(record=>record.title),['미나리']);
  assert.equal(approvedEdits[0].editorialIntro,
    '아버지가 농장에 심을 작물을 고르는 동안 할머니는 개울가에 미나리를 심는 작품.');
  const references=JSON.parse(fs.readFileSync('dist/client/work-reference.json','utf8'));
  for(const [index,record] of records.entries()){
    const {title,year,mediaType,creator,editorialIntro}=record;
    const match=references.find(item=>item.title===title && item.year===year && item.mediaType===mediaType);
    assert.equal(match?.approvedEditorialIntro||match?.editorialIntro,editorialIntro,title);
    const expected=currentLine({...record,id:match.id});
    assert.equal(match.editorialIntro,expected,title);
    const response=await worker.fetch(new Request('https://site.test/api/editorial-intro',{
      method:'POST',headers:{'cf-connecting-ip':'198.51.100.'+(index+1)},
      body:JSON.stringify({work:{id:'review:'+index,title,year,mediaType,creator}})
    }),{});
    assert.equal((await response.json()).text,expected,title);
  }
});

test('the metaphor audit covers every previously published reference and serves the selected edits', async () => {
  const inventory=JSON.parse(fs.readFileSync('quality/reports/editorial-metaphor-inventory.json','utf8'));
  const baseline=await workReferences({includeMetaphorEdits:false});
  const published=await workReferences({includeCompletion:false});
  // The historical snapshot must account for every original ID, in the original order.
  // These two post-audit editions are verified separately below; never rewrite the snapshot.
  const additions=[
    {id:'openlibrary:/works/OL457179W',title:'한밤의 아이들',mediaType:'BOOK',year:1981},
    {id:'anilist:164',title:'모노노케 히메',mediaType:'ANIME',year:1997}
  ].map(identity);
  assert.deepEqual(baseline.map(identity).filter(key=>additions.includes(key)),additions);
  assert.deepEqual(baseline.map(identity).filter(key=>!additions.includes(key)),inventory.map(identity));
  const added=metaphorRevisions.filter(row=>row.newReference);
  assert.deepEqual(published.map(identity),[...baseline,...added].map(identity));
  assert.deepEqual(inventory.filter(row=>row.status==='revised').map(identity),
    metaphorRevisions.filter(row=>!row.newReference).map(identity));
  const selected=new Map(metaphorRevisions.map(row=>[identity(row),row]));
  const {default:worker}=await import('../dist/server/index.js');
  for(const [i,old] of baseline.entries()){
    const edit=selected.get(identity(old)),work=published[i];
    assert.equal(work.editorialIntro,edit?.after||old.editorialIntro,old.title);
    if(!edit)continue;
    assert.equal(edit.before,old.editorialIntro,old.title);
    assert.notEqual(edit.after,edit.before,old.title);
    assert.ok(edit.after.length>=25&&edit.after.length<=55&&edit.detail&&edit.source.startsWith('https://'),old.title);
    assert.match(edit.after,/^[^.!?。！？]+ 작품\.$/u,old.title);
    const response=await worker.fetch(new Request('https://audit.test/api/editorial-intro',{
      method:'POST',headers:{'cf-connecting-ip':`192.0.2.${1+i%250}`},
      body:JSON.stringify({work:{...work,id:work.id||`audit:${i}`}})
    }),{});
    assert.equal((await response.json()).text,edit.after,old.title);
  }
  const evangelion=published.find(row=>row.title==='신세기 에반게리온'&&row.year===1995);
  assert.equal(evangelion.editorialIntro,'고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품.');
  assert.equal(published.find(row=>row.title==='인사이드 아웃'&&row.year===2015).approvedEditorialIntro,undefined);
  const [laputa]=added;
  const response=await worker.fetch(new Request('https://audit.test/api/editorial-intro',{
    method:'POST',body:JSON.stringify({work:{id:'provider:castle',title:'Castle in the Sky',mediaType:'ANIME',year:1986}})
  }),{});
  assert.equal((await response.json()).text,laputa.after);
});

test('v7 edited lines and subsequent revisions replace stale copy only on the matching work', async () => {
  const {default:worker}=await import('../dist/server/index.js');
  const edits=JSON.parse(fs.readFileSync('src/server/editorial-v7.json','utf8'));
  const refs=JSON.parse(fs.readFileSync('dist/client/work-reference.json','utf8'));
  const {withWorkReference}=await import('data:text/javascript;base64,'+
    Buffer.from(fs.readFileSync('src/work-reference.js','utf8')+'\nexport {withWorkReference}').toString('base64'));
  assert.equal(new Set(edits.map(row=>row.editorialIntro)).size,40);
  for(const {title,mediaType,year,creator,editorialIntro} of edits){
    const work={id:'check:'+title,title,mediaType,year,creator};
    const expected=currentLine({...work,id:null,editorialIntro});
    assert.match(editorialIntro,/^[^.!?。！？]{19,52}작품\.$/u,title);
    const response=await worker.fetch(new Request('https://site.test/api/editorial-intro',{
      method:'POST',headers:{'cf-connecting-ip':'192.0.2.'+(1+edits.findIndex(item=>item.title===title))},body:JSON.stringify({work})
    }),{});
    assert.equal((await response.json()).text,expected,title);
    const updated=withWorkReference({...work,editorialIntro:'stale',quote:'stale'},refs);
    assert.equal(updated.quote||updated.editorialIntro,expected,title);
  }
  const other={mediaType:'FILM',year:2023,title:'괴물',creator:'고레에다 히로카즈'};
  assert.equal(withWorkReference(other,refs).editorialIntro,undefined);
});

test('public search resolves the reviewed 100 and Korean season, alias and medium queries during provider outages', async t => {
  const {default: worker} = await import('../dist/server/index.js');
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {status:503}));
  const search = async query => {
    const url = new URL('https://catalog.test/api/search');
    url.searchParams.set('q', query);
    const response = await worker.fetch(new Request(url), {});
    assert.equal(response.status, 200, query);
    return (await response.json()).items;
  };
  const labels = {FILM:'영화', ANIME:'애니', MANGA:'만화', BOOK:'책'};
  const samples = manifest.map(work => ({query:work.title + ' (' + labels[work.mediaType] + ')', work}));
  const season = {title:'장송의 프리렌 2기', year:2026, creator:'기타가와 도모야', mediaType:'ANIME'};
  const manga = {title:'장송의 프리렌', year:2020, creator:'야마다 카네히토 · 아베 츠카사', mediaType:'MANGA'};
  const orb = {title:'지. -지구의 운동에 대하여-', year:2024, creator:'시미즈 켄이치', mediaType:'ANIME'};
  for (const [query,work] of [
    ['장송의 프리렌 시즌 2',season], ['프리렌 2기',season], ['장송의 프리렌 2기 (애니)',season],
    ['장송의 프리렌 만화',manga], ['장송의 프리렌 시즌1',manifest.find(item => item.title === '장송의 프리렌')],
    ['지',orb], ['チ。',orb]
  ]) samples.push({query,work});

  const identities = new Map();
  let complete = 0;
  for (const {query,work} of samples) {
    const [item] = await search(query);
    assert.ok(item, query);
    for (const key of ['title','mediaType','year','creator']) assert.equal(item[key], work[key], query);
    const identity = [item.mediaType,item.title,item.year].join('|');
    assert.ok(item.id && (!identities.has(item.id) || identities.get(item.id) === identity), query);
    identities.set(item.id, identity);
    if (item.editorialIntro?.trim() && /^https:\/\//u.test(item.posterUrl)) complete++;
  }
  assert.ok(complete / samples.length >= 0.98);
  assert.deepEqual(await search('뷁'), []);
  assert.deepEqual(await search('장송의 프리렌 2기 (영화)'), []);
  const frieren = await search('장송의 프리렌');
  assert.deepEqual(frieren.map(item => [item.mediaType,item.year]), [['ANIME',2023],['MANGA',2020]]);
  t.diagnostic(`Correct first results: ${samples.length}/${samples.length}; six populated fields: ${complete}/${samples.length}; distinct works: ${identities.size}`);
});

test('unqualified core titles retain all reviewed identities when external catalogs are unavailable', async t => {
  const {default: worker} = await import('../dist/server/index.js');
  t.mock.method(globalThis, 'fetch', async () => new Response(null, {status:503}));
  for (const title of new Set(manifest.map(item => item.title))) {
    const url = new URL('https://catalog.test/api/search');
    url.searchParams.set('q', title);
    const response = await worker.fetch(new Request(url, {headers:{'cf-connecting-ip':'192.0.2.3'}}), {});
    assert.equal(response.status, 200, title);
    const {items} = await response.json();
    for (const work of manifest.filter(row => row.title === title)) {
      assert.ok(items.some(item => item.title === title && item.year === work.year &&
        item.mediaType === work.mediaType && item.creator === work.creator), title);
    }
  }
});

test('a provider returning other seasons first cannot attach their metadata to the requested season', async t => {
  const {default: worker} = await import('../dist/server/index.js');
  t.mock.method(globalThis, 'fetch', async url => {
    if (new URL(url).hostname !== 'api.themoviedb.org') return new Response(null, {status:503});
    return Response.json({results:[
      {id:1, name:'장송의 프리렌', first_air_date:'2023-09-29'},
      {id:3, name:'장송의 프리렌 시즌 3', first_air_date:'2027-10-01'},
      {id:2, name:'장송의 프리렌 시즌 2', first_air_date:'2026-01-16'}
    ].map(row => ({...row,media_type:'tv',genre_ids:[16],original_language:'ja'}))});
  });
  const url = new URL('https://catalog.test/api/search');
  url.searchParams.set('q', '장송의 프리렌 시즌 2');
  const response = await worker.fetch(new Request(url), {TMDB_READ_TOKEN:'fixture'});
  const {items,sources} = await response.json();
  assert.equal(sources.TMDB,'ok');
  assert.deepEqual(items.map(row => [row.title,row.year]), [['장송의 프리렌 2기',2026]]);
});

test('stage 5 fixes exactly 100 unique reviewed works', () => {
  assert.equal(manifest.length, 100);
  const identities = new Set(manifest.map(item => `${item.mediaType}:${item.title.normalize('NFKC').toLowerCase()}`));
  assert.equal(identities.size, 100);
  assert.deepEqual(
    Object.fromEntries(['BOOK','FILM','ANIME','MANGA'].map(type => [type, manifest.filter(item => item.mediaType === type).length])),
    {BOOK:30,FILM:30,ANIME:25,MANGA:15}
  );
});

test('stage 5 report passes every catalog and poster gate', () => {
  assert.equal(report.audit.total, 100);
  assert.equal(report.audit.minimumCompletion, 100);
  assert.equal(report.audit.duplicateIdentityCount, 0);
  assert.deepEqual(report.audit.unreachablePosters, []);
  assert.deepEqual(report.audit.unresolved, []);
  assert.ok(report.items.every(item => item.posterReachable && /^https:\/\//.test(item.posterUrl)));
});

test('stage 5 migrations preserve reviewed identities and explicit quarantine', () => {
  const seed = [
    'supabase/migrations/20261110120000_stage5_catalog_review_100_a.sql',
    'supabase/migrations/20261110120100_stage5_catalog_review_100_b.sql'
  ].map(file => fs.readFileSync(file, 'utf8')).join('\n');
  const quarantine = fs.readFileSync('supabase/migrations/20261110120200_stage5_preserve_explicit_quarantine.sql', 'utf8');
  assert.match(seed, /resolved_id/);
  assert.match(seed, /'verified',now\(\)/);
  assert.match(quarantine, /new\.catalog_status = 'quarantined'/);
});

test('all 30 fixed recommendation seeds have a credit, a cover and a reviewed line even without providers',async t=>{
  // Evaluation seeds are a repeatable cross-media sample, not a claim about live traffic.
  const seeds=JSON.parse(fs.readFileSync('quality/recommendation-eval-set.json','utf8'));
  const catalog=JSON.parse(fs.readFileSync('dist/client/search-catalog.json','utf8'));
  const {default:worker}=await import('../dist/server/index.js');
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
  const search=async q=>(await (await worker.fetch(new Request('https://audit.test/api/search?q='+encodeURIComponent(q)),{})).json()).items;
  assert.equal(seeds.length,30);
  for(const seed of seeds){
    const matches=w=>w.title===seed.title&&w.mediaType===seed.mediaType&&Number(w.year)===seed.year;
    const fast=catalog.filter(matches);
    const results=(await search(seed.title)).filter(matches);
    assert.equal(fast.length,1,seed.title);
    assert.equal(results.length,1,seed.title);
    const [result]=results;
    assert.equal(result.creator,seed.id==='eval:anime:fullmetal'?'미즈시마 세이지':seed.creator,seed.title);
    assert.ok(/^https:\/\//u.test(result.posterUrl)&&result.editorialIntro?.trim(),seed.title);
    for(const field of ['creator','posterUrl','editorialIntro'])assert.equal(fast[0][field],result[field],seed.title);
  }
  const [show]=await search('Fullmetal Alchemist (애니)');
  assert.equal(show.id,'tmdb:tv:37863');
  assert.equal(show.providerId,'anilist:121');
  assert.equal((await search('원령공주'))[0].id,'anilist:164');
  assert.equal((await search('Midnight’s Children'))[0].id,'openlibrary:/works/OL457179W');
  assert.match((await search('노르웨이의 숲'))[0].posterUrl,/11525283-L\.jpg$/);
});

test('instant entries preserve all the exact identities returned by reviewed search',async t=>{
  const {default:worker}=await import('../dist/server/index.js');
  const catalog=JSON.parse(fs.readFileSync('dist/client/search-catalog.json','utf8'));
  const localSource=fs.readFileSync('src/client/navigation.js','utf8').split(/\/\/ (?:@internal )?A title lookup/)[0];
  const keys=fs.readFileSync('src/work-reference.js','utf8');
  const {localReference}=await import('data:text/javascript;base64,'+
    Buffer.from(keys+'\n'+localSource+'\nexport {localReference}').toString('base64'));
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:503}));
  const ids=new Set();
  for(const [i,item] of catalog.entries()){
    const local=localReference(item);
    assert.ok(!ids.has(local.id),item.title);
    ids.add(local.id);
    const request=new Request('https://audit.test/api/search?q='+encodeURIComponent(item.title),
      {headers:{'cf-connecting-ip':'203.0.113.'+(i+1)}});
    const {items}=await (await worker.fetch(request,{})).json();
    assert.ok(items.some(w=>w.id===local.id&&w.year===local.year&&w.mediaType===local.mediaType),local.id);
  }
});
