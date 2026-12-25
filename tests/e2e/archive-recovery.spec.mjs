import {test,expect} from '@playwright/test';

test('synthetic archive survives download, loss, fresh load and reimport with its rating and note', async ({page})=>{
  const sample={id:'fixture:dr:1',title:'복구 연습 작품',mediaType:'FILM',year:2006,creator:'검증용',
    rating:4,myComment:'복원용 가상 감상',archiveState:'completed',tags:['기억']};
  let archive=[sample],posts=0;
  await page.route('**/api/**',route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    const reply=json=>route.fulfill({json});
    if(path==='/api/auth-session')return request.headers().authorization==='Bearer dr-test'?reply({user:{id:'dr-fixture',email:'dr@example.test'}}):route.fulfill({status:401,json:{}});
    if(path.startsWith('/api/archive')&&request.headers().authorization!=='Bearer dr-test')return route.fulfill({status:401,json:{}});
    if(path==='/api/archive'&&request.method()==='GET')return reply({items:archive});
    if(path==='/api/archive'&&request.method()==='POST'){
      posts++;
      const {work,rating,myComment,archiveState}=request.postDataJSON();
      const restored={...work,rating,myComment,archiveState};
      archive=[restored,...archive.filter(item=>item.id!==restored.id)];
      return reply({saved:true,work:restored});
    }
    return reply({items:[],tags:[],edges:[],nodes:[],stats:{},posterUrl:null,matched:false});
  });
  // Inspect the exact bytes the UI hands to the browser, not a reconstructed fixture.
  // Cloud Chromium may decline to persist a download on disk.
  await page.addInitScript(()=>{
    localStorage.setItem('taste-constellation.supabase-session.v1',JSON.stringify({access_token:'dr-test',expires_at:4e9,family:'dr-test'}));
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=blob=>{
      if(blob.type.startsWith('application/json'))window.exportedArchive=blob.text();
      return create(blob);
    };
  });
  await page.goto('/');
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await page.locator('[data-view="archive"]').click();
  const downloaded=page.waitForEvent('download');
  await page.locator('#exportArchiveJson').click();
  expect((await downloaded).suggestedFilename()).toMatch(/^taste-constellation-.*\.json$/);
  const bytes=Buffer.from(await page.evaluate(()=>window.exportedArchive));
  const backup=JSON.parse(bytes);
  expect(backup).toMatchObject({format:'taste-constellation-archive',version:1});
  expect(backup.items).toHaveLength(1);
  archive=[];
  await page.reload();
  await expect(page.locator('#archiveCount')).toHaveText('0');
  await page.locator('[data-view="archive"]').click();
  const input=page.locator('#importArchiveFile');
  await input.setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await expect(page.locator('#toast')).toContainText('백업');
  expect(posts).toBe(0);
  page.once('dialog',dialog=>dialog.accept());
  await input.setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:bytes});
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await expect(page.locator('#archiveLibrary')).toContainText(sample.title);
  expect(posts).toBe(1);
  expect(archive[0]).toMatchObject(sample);
});
