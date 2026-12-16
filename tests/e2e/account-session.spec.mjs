import {expect,test} from '@playwright/test';

const SESSION='taste-constellation.supabase-session.v1';
const selected={id:'reader-probe',title:'추천 세션 테스트',mediaType:'FILM',year:2020};
const work=(title,id,extra={})=>({id,title,mediaType:'BOOK',year:2020,creator:'테스트 작가',
  description:'한 사람의 기억을 좇는 이야기.',editorialIntro:'기억의 비밀을 찾는 소설.',posterUrl:'https://covers.example.test/test.svg',...extra});
const reader={
  a:{id:'reader-a',email:'reader-a@example.test',deck:'A의 추천',archive:work('A의 성좌','reader-a-work',{rating:5,myComment:'A의 비공개 메모',analysis:{tags:[{tag:'A의 개인 취향',score:.9}]}})},
  b:{id:'reader-b',email:'reader-b@example.test',deck:'B의 추천',archive:work('B의 성좌','reader-b-work',{rating:5,myComment:'B의 비공개 메모'})}
};
const persist=(page,account,key=account,options={})=>page.evaluate(({SESSION,account,key,options})=>{
  localStorage.setItem(SESSION,JSON.stringify({access_token:key,refresh_token:'refresh-'+account,expires_at:4e9,family:account,...options}));
},{SESSION,account,key,options});

async function mockSite(context){
  let freeLogout,holdLogout=new Promise(resolve=>{freeLogout=resolve});
  let releaseRefresh,holdRefresh=new Promise(resolve=>{releaseRefresh=resolve});
  await context.route(/^https:\/\//,route=>route.request().resourceType()==='image'
    ?route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"/>'}):route.abort());
  await context.route('**/mock-auth/auth/v1/logout',async route=>{
    await holdLogout;
    return route.fulfill({status:204});
  });
  await context.route('**/mock-auth/auth/v1/token?grant_type=refresh_token',async route=>{
    await holdRefresh;
    return route.fulfill({json:{access_token:'a-refreshed',refresh_token:'refresh-a-new',expires_in:3600}});
  });
  await context.route('**/api/**',async route=>{
    const request=route.request(),url=new URL(request.url()),token=request.headers().authorization?.slice(7);
    const user=reader[token?.split('-')[0]];
    switch(url.pathname){
      case '/api/auth-config':return route.fulfill({json:{supabaseUrl:url.origin+'/mock-auth',publishableKey:'test'}});
      case '/api/auth-session':return route.fulfill(user?{json:{user:{id:user.id,email:user.email}}}:{status:401,json:{}});
      case '/api/search':return route.fulfill({json:{items:[selected],sources:{}}});
      case '/api/archive':return route.fulfill(user?{json:{items:[user.archive]}}:{status:401,json:{}});
      case '/api/taste-profile':
        return route.fulfill(user?{json:{tags:[],statement:user.archive.title+' 취향'}}:{status:401,json:{}});
      case '/api/constellation':return route.fulfill(user?{json:{nodes:[user.archive],edges:[]}}:{status:401,json:{}});
      case '/api/recommendations':return route.fulfill({json:{items:[work(user?.deck||'공개 추천','rec-'+(user?.id||'guest'),{
        similarity:.65,sharedTags:['기억'],archiveMatch:user?{tag:user.archive.title}:undefined
      })]}});
      default:return route.fulfill({json:{items:[]}});
    }
  });
  return {freeLogout,releaseRefresh};
}
function status(page,name){
  return expect(page.locator('#authLabel')).toHaveText(name);
}
async function selectProbe(page){
  await page.getByRole('combobox',{name:'작품 검색'}).fill(selected.title);
  await page.getByRole('option',{name:new RegExp(selected.title)}).click();
  await expect(page.locator('#workTitle')).toHaveText(selected.title);
}
test('logout immediately hides private data and an already-open tab only uses the newly selected account',async({page,context})=>{
  const {freeLogout}=await mockSite(context);
  const alternate=await context.newPage();
  try{
    await page.goto('/');
    await persist(page,'a');
    await page.reload();await status(page,reader.a.email);
    await selectProbe(page);
    await expect(page.locator('#recommendations')).toContainText(reader.a.deck);
    await expect(page.locator('#tasteStatement')).toContainText(reader.a.archive.title);
    await alternate.goto(page.url());
    await status(alternate,reader.a.email);
    await expect(alternate.locator('#recommendations')).toContainText(reader.a.deck);
    await alternate.locator('.nav-btn[data-view="archive"]').click();
    await expect(alternate.locator('#archiveLibrary')).toContainText(reader.a.archive.title);
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#authButton').click();
    // Still holding the network response here. Local data must already be gone.
    await status(page,'로그인');
    await expect(page.locator('#archiveCount')).toHaveText('0');
    await expect(page.locator('#recommendations')).not.toContainText(reader.a.deck);
    await expect(page.locator('#tasteStatement')).not.toContainText(reader.a.archive.title);
    await status(alternate,'로그인');
    await expect(alternate.locator('#archiveLibrary')).not.toContainText(reader.a.archive.title);
    await persist(page,'b');
    await status(alternate,reader.b.email);
    await selectProbe(alternate);
    await expect(alternate.locator('#recommendations')).toContainText(reader.b.deck);
    await expect(alternate.locator('#recommendations')).not.toContainText(reader.a.deck);
    await alternate.locator('.nav-btn[data-view="archive"]').click();
    await expect(alternate.locator('#archiveLibrary')).toContainText(reader.b.archive.title);
    await expect(alternate.locator('#archiveLibrary')).not.toContainText(reader.a.archive.title);
  }finally{freeLogout();await alternate.close();}
});

test('a same-login credential rotation is reused without reloading an open tab',async({page,context})=>{
  const {releaseRefresh}=await mockSite(context);
  await page.goto('/');await persist(page,'a');await page.reload();await status(page,reader.a.email);
  const alternate=await context.newPage();
  try{
    await alternate.goto('/');await status(alternate,reader.a.email);
    await alternate.evaluate(()=>{window.testStayed='still open'});
    await persist(page,'a','a-rotated');
    await expect.poll(()=>alternate.evaluate(()=>authSession.access_token)).toBe('a-rotated');
    expect(await alternate.evaluate(()=>window.testStayed)).toBe('still open');
    await selectProbe(alternate);
    await expect(alternate.locator('#recommendations')).toContainText(reader.a.deck);
  }finally{releaseRefresh();await alternate.close();}
});

test('a token refresh already in flight cannot revive a logged-out session',async({page,context})=>{
  const {freeLogout,releaseRefresh}=await mockSite(context);
  await page.goto('/');await persist(page,'a');await page.reload();await status(page,reader.a.email);
  const alternate=await context.newPage();
  try{
    await alternate.goto('/');await status(alternate,reader.a.email);
    await persist(alternate,'a','a-expired',{expires_at:1});
    await expect.poll(()=>page.evaluate(()=>authSession.access_token)).toBe('a-expired');
    const pending=page.waitForRequest('**/mock-auth/auth/v1/token?grant_type=refresh_token');
    await page.evaluate(()=>{void fetch('/api/taste-profile').catch(()=>{})});
    await pending;
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('#authButton').click();
    await status(page,'로그인');
    const received=page.waitForResponse('**/mock-auth/auth/v1/token?grant_type=refresh_token');
    releaseRefresh();await received;
    await expect.poll(()=>page.evaluate(()=>refreshJob)).toBeNull();
    expect(await page.evaluate(key=>localStorage.getItem(key),SESSION)).toBeNull();
    await status(alternate,'로그인');
  }finally{freeLogout();releaseRefresh();await alternate.close();}
});

test('management loads operational health only after opening its lazy reviewer bundle',async({page,context})=>{
  await mockSite(context);
  await page.route('**/api/auth-session',route=>route.fulfill({json:{user:{id:reader.a.id,email:reader.a.email},canReview:true}}));
  await page.route('**/api/health/deep',route=>{
    expect(route.request().headers().authorization).toBe('Bearer a');
    return route.fulfill({json:{
      status:'ready',checks:{database:true,pgvector:true},
      history:{available:true,total:1,issues:0,items:[]},
      alerts:{available:true,open:1,items:[{id:'test-alert',kind:'sustained_warning',status:'warning',message:'테스트 알림'}]}
    }});
  });
  await page.route('**/api/health/alerts/test-alert',route=>{
    expect(route.request().postDataJSON()).toMatchObject({action:'acknowledge',confirmation:'ACKNOWLEDGE_ALERT'});
    return route.fulfill({json:{ok:true}});
  });
  let reviewLoads=0,checks=0;
  page.on('request',request=>{
    if(new URL(request.url()).pathname==='/ai-ab.js')reviewLoads++;
    if(new URL(request.url()).pathname==='/api/health/deep')checks++;
  });
  await page.goto('/');await persist(page,'a');await page.reload();await status(page,reader.a.email);
  expect(reviewLoads).toBe(0);expect(checks).toBe(0);
  await page.getByRole('button',{name:/관리 설정/}).click();
  await expect(page.locator('#operationsHealthSummary')).toContainText('테스트 알림');
  expect(reviewLoads).toBe(1);
  await page.locator('#operationsHealthRefresh').click();
  await expect.poll(()=>checks).toBe(2);
  await expect(page.locator('#operationsHealthRefresh')).toBeEnabled();
  page.once('dialog',dialog=>dialog.accept('합성 테스트 확인 메모'));
  await page.getByRole('button',{name:'확인·메모'}).click();
  await expect(page.locator('#toast')).toHaveText('운영 알림을 확인 상태로 기록했습니다.');
  expect(checks).toBe(3);
});
