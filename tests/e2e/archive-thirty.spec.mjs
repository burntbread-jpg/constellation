import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

const catalog=JSON.parse(await readFile(new URL('../../dist/search-catalog.json',import.meta.url),'utf8'));
const rows=Object.entries({BOOK:7,FILM:8,ANIME:7,MANGA:6,GAME:1,TV:1}).flatMap(([media,count])=>
  catalog.filter(w=>w.mediaType===media).slice(0,count).map(w=>({...w,id:w.id||w.providerId||w.canonicalKey})));
const items=rows.map((work,i)=>({work,rating:i%5+1,myComment:'기록 '+i,archiveState:'completed'}));
const upload=page=>page.locator('#importArchiveFile').setInputFiles({
  name:'thirty.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({format:'taste-constellation-archive',version:1,items:[...items,items[0]]}))
});

async function install(page,retryAfter){
  const library=new Map([[rows[0].id,{...rows[0],rating:5,myComment:'이전 기록',archiveState:'planned'}]]);
  const writes=[];
  await page.addInitScript(()=>{
    localStorage.setItem('taste-constellation.supabase-session.v1',JSON.stringify({
      access_token:'archive-test',refresh_token:'fixture',expires_at:Date.now()/1000+3600
    }));
  });
  await page.route(/^https:/,route=>route.abort());
  await page.route('**/api/**',route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    const reply=json=>route.fulfill({json});
    if(['/api/auth-session','/api/archive','/api/constellation'].includes(path)&&req.headers().authorization!=='Bearer archive-test'){
      return route.fulfill({status:401,json:{error:'로그인이 필요합니다.'}});
    }
    if(path==='/api/auth-session')return reply({user:{email:'archive@example.test'}});
    if(path==='/api/archive'&&req.method()==='POST'){
      const {work,...note}=req.postDataJSON();
      writes.push(work.id);
      if(writes.length===3){
        return route.fulfill({status:429,headers:{'retry-after':String(retryAfter)},json:{error:'limited'}});
      }
      library.set(work.id,{...work,...note});
      return reply({saved:true,work:library.get(work.id)});
    }
    if(path==='/api/archive')return reply({items:[...library.values()]});
    if(path==='/api/constellation'){
      const nodes=[...library.values()];
      const edges=nodes.flatMap((w,i)=>nodes.slice(i+1).map(v=>({
        sourceId:w.id,targetId:v.id,score:.75,type:'taste'
      }))).slice(0,100);
      return reply({nodes,edges,stats:{works:nodes.length,connections:edges.length,clusters:1,discoveryConnections:0}});
    }
    return reply({items:[],tags:[],matched:false,posterUrl:null});
  });
  await page.goto('/');
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await page.locator('[data-view="archive"]').click();
  page.once('dialog',dialog=>dialog.accept());
  return writes;
}

test('30 works survive duplicate import and rate limiting with distinct visible stars and no spurious paths',async({page})=>{
  const writes=await install(page,1);
  await upload(page);
  await expect(page.locator('#archiveImportProgress')).toContainText('이어서');
  await expect(page.locator('#archiveImportProgress')).toContainText('30개 작품');
  expect(writes).toHaveLength(31);
  expect(new Set(writes).size).toBe(30);
  expect(writes.filter(id=>id===writes[2])).toHaveLength(2);
  const checkArchive=async()=>{
    if(!await page.locator('#archiveAnalysisDetails').evaluate(e=>e.open))await page.locator('#archiveAnalysisDetails summary').click();
    const ids=rows.map(w=>w.id).sort();
    await expect(page.locator('#archiveCount')).toHaveText('30');
    await expect(page.locator('#archiveResultCount')).toHaveText('30개 작품');
    await expect(page.locator('#constellationStats')).toContainText('30개 작품 · 100개 연결');
    for(const key of ['node','library-open']){
      const actual=await page.locator('[data-'+key+']').evaluateAll((elements,key)=>elements.map(e=>e.getAttribute('data-'+key)).sort(),key);
      expect(actual).toEqual(ids);
    }
  };
  await checkArchive();
  const collisions=await page.locator('.star-node').evaluateAll(buttons=>{
    const results=[];
    for(const [i,b]of buttons.entries()){
      b.scrollIntoView({block:'center',behavior:'instant'});
      const r=b.querySelector('i').getBoundingClientRect();
      if(!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))results.push('covered: '+b.dataset.node);
      const label=b.querySelector('span').getBoundingClientRect(),map=b.closest('#constellation').getBoundingClientRect();
      if(label.left<map.left-1||label.right>map.right+1)results.push('clipped: '+b.dataset.node);
      for(const other of buttons.slice(i+1)){
        const label2=other.querySelector('span').getBoundingClientRect();
        if(Math.min(label.right,label2.right)-Math.max(label.left,label2.left)>1&&
          Math.min(label.bottom,label2.bottom)-Math.max(label.top,label2.top)>1)results.push('overlap: '+b.dataset.node);
      }
    }
    return results;
  });
  expect(collisions).toEqual([]);
  const star=page.locator('[data-node="'+rows[0].id+'"]');
  await star.evaluate(b=>b.scrollIntoView({block:'center',behavior:'instant'}));
  await star.click();
  await expect(page.locator('#connectionDetail')).toContainText('기록 0');
  await expect(page.locator('#connectionDetail')).not.toContainText('이전 기록');
  await page.locator('[data-graph-filter="discovery"]').click();
  await expect(page.locator('.constellation-edge')).toHaveCount(0);
  await expect(page.locator('#constellationStats')).toContainText('30개 작품 · 0개 연결');
  await page.locator('#archiveTypeFilter').selectOption('GAME');
  await expect(page.locator('.library-item')).toHaveCount(1);
  await expect(page.locator('.library-item')).toContainText('SIGNALIS');
  await page.reload();
  await expect(page.locator('#archiveCount')).toHaveText('30');
  await page.locator('[data-view="archive"]').click();
  await checkArchive();
  expect(writes).toHaveLength(31);
});

test('a user can stop a throttled import without submitting the queued works',async({page})=>{
  const writes=await install(page,60);
  await upload(page);
  await expect(page.locator('#archiveImportProgress')).toContainText('이어서');
  await page.locator('#cancelArchiveImport').click();
  await expect(page.locator('#archiveImportProgress')).toContainText('중단');
  await expect(page.locator('#archiveCount')).toHaveText('3');
  await expect(page.locator('#importArchiveButton')).toBeEnabled();
  expect(writes).toHaveLength(4);
});

test('an individual rate-limited save keeps the rating and note available for a single retry',async({page})=>{
  const writes=await install(page,1);
  await page.locator('nav [data-view="discover"]').click();
  await page.locator('#saveBtn').click();
  await page.getByRole('radio',{name:'3점'}).check();
  await page.locator('#commentInput').fill('메모가 남아야 한다');
  await page.route('**/api/archive',route=>route.fulfill({status:429,headers:{'retry-after':'1'},json:{error:'limited'}}),{times:1});
  await page.locator('#analyzeSaveBtn').click();
  await expect(page.locator('#saveFeedback')).toContainText('1초 후');
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await expect(page.locator('#commentInput')).toHaveValue('메모가 남아야 한다');
  await expect(page.getByRole('radio',{name:'3점'})).toBeChecked();
  await page.locator('#analyzeSaveBtn').click();
  await expect(page.locator('#archiveCount')).toHaveText('2');
  await expect(page.locator('#saveDialog')).toBeHidden();
  expect(writes).toEqual(['evangelion']);
});
