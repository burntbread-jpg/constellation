import {expect, test} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {createHash} from 'node:crypto';

const persona = {
  id: 'tmdb:movie:10404',
  externalId: '10404',
  title: '퍼소나',
  originalTitle: 'Persona',
  creator: '잉마르 베리만',
  mediaType: 'FILM',
  type: 'FILM',
  year: 1966,
  description: '침묵하는 배우와 간호사의 얼굴이 서로에게 스며드는 심리극.',
  editorialIntro: '침묵을 지키려는 얼굴과 타인의 언어가 서로의 경계를 삼켜버리는 작품.',
  tags: ['정체성', '침묵', '얼굴'],
  source: 'TMDB'
};

const recommendations = [
  {
    id: 'tmdb:movie:329865', title: '컨택트', originalTitle: 'Arrival', creator: '드니 빌뇌브',
    mediaType: 'FILM', type: 'FILM', year: 2016, similarity: .91,
    description: '언어와 시간의 구조가 선택의 의미를 바꾸는 영화.',
    editorialIntro: '미래를 기억하게 된 사람이 상실까지 포함한 사랑을 다시 선택하는 작품.',
    sharedTags: ['기억', '선택'], tags: ['기억', '선택'], source: 'TMDB'
  },
  {
    id: 'openlibrary:/works/OL27448W', title: '클라라와 태양', creator: '가즈오 이시구로',
    mediaType: 'BOOK', type: 'BOOK', year: 2021, similarity: .82,
    description: '인공 친구가 인간의 사랑과 희생을 관찰하는 소설.',
    editorialIntro: '사랑을 학습한 비인간의 시선으로 인간이 서로를 대체하는 순간을 바라보는 작품.',
    sharedTags: ['정체성', '사랑'], tags: ['정체성', '사랑'], source: 'Open Library'
  },
  {
    id: 'anilist:339', title: 'Serial Experiments Lain', creator: '나카무라 류타로',
    mediaType: 'ANIME', type: 'ANIME', year: 1998, similarity: .79,
    description: '네트워크와 현실 사이에서 자아가 분해되는 애니메이션.',
    editorialIntro: '접속될수록 선명해지는 대신 여러 개로 갈라지는 자아를 끝까지 추적한 작품.',
    sharedTags: ['정체성', '경계'], tags: ['정체성', '경계'], source: 'AniList'
  }
];

async function installApiMocks(page) {
  const state = {items: []};
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const json = body => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(body)});

    if (path === '/api/search') {
      if (url.searchParams.get('q') === '지') return json({
        items: [{id:'tmdb:tv:204635',title:'지. -지구의 운동에 대하여-',creator:'시미즈 켄이치',year:2024,mediaType:'ANIME'}],
        sources: {'검수 카탈로그':'ok'}
      });
      return json({items: [persona], sources: {tmdb: 'ok', openLibrary: 'ok', aniList: 'ok'}});
    }
    if (path === '/api/recommendations') {
      const discovery = request.postDataJSON()?.scope === 'discovery';
      return json({items: discovery ? [recommendations[1]] : recommendations, engine: 'e2e-fixture'});
    }
    if (path === '/api/archive' && method === 'GET') return json({items: state.items});
    if (path === '/api/archive' && method === 'POST') {
      const payload = request.postDataJSON();
      const work = {
        ...payload.work,
        rating: payload.rating || 5,
        myComment: payload.myComment || '',
        archiveState: payload.archiveState || 'completed',
        savedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        analysis: {tags: [{tag: '정체성', score: 94}, {tag: '고독', score: 86}]}
      };
      state.items = [work, ...state.items.filter(item => item.id !== work.id)];
      return json({saved: true, work});
    }
    if (path.startsWith('/api/archive/') && method === 'DELETE') {
      const id = decodeURIComponent(path.slice('/api/archive/'.length));
      state.items = state.items.filter(item => item.id !== id);
      return json({deleted: true});
    }
    if (path === '/api/taste-profile') return json({
      tags: state.items.length ? [{tag: '정체성', score: 94}, {tag: '고독', score: 86}] : [],
      statement: state.items.length ? '당신은 정체성과 고독의 경계를 탐색하는 작품을 좋아합니다.' : ''
    });
    if (path === '/api/taste-similarities') return json({edges: []});
    if (path === '/api/connections') return json({items: []});
    if (path === '/api/constellation') return json({
      nodes: state.items.map(item => ({...item, centrality: 0, cluster: 0})),
      edges: [], bridge: state.items[0]?.id || null,
      stats: {works: state.items.length, connections: 0, clusters: state.items.length ? 1 : 0}
    });
    if (path === '/api/artwork') return json({posterUrl: null});
    if (path === '/api/cultural-context') return json({matched: false, awards: [], countries: []});
    if (path === '/api/book-publishers') return json({publishers: []});
    if (path === '/api/metadata-provenance') return json({items: []});
    if (path === '/api/editorial-intro') return json({text: persona.editorialIntro});
    if (path === '/api/metadata-reports') return route.fulfill({status: 403, contentType: 'application/json', body: JSON.stringify({error: 'forbidden'})});
    return json({items: [], count: 0});
  });
  return state;
}

async function signInFixture(page){
  await page.route('**/api/auth-session',route=>route.fulfill({json:{user:{id:'authenticated-fixture',email:'reader@example.test'}}}));
  await page.evaluate(()=>localStorage.setItem('taste-constellation.supabase-session.v1',JSON.stringify({access_token:'authenticated-fixture-token',expires_at:4e9,family:'authenticated-fixture'})));
  await page.reload();await expect(page.locator('#authLabel')).toHaveText('reader@example.test');
  await expect(page.locator('#archiveCount')).toHaveText('0');
}

async function expectNoSeriousAccessibilityViolations(page, label) {
  const results = await new AxeBuilder({page})
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const violations = results.violations.filter(item => ['serious', 'critical'].includes(item.impact));
  expect(violations, `${label}: ${violations.map(item => `${item.id} (${item.nodes.length})`).join(', ')}`).toEqual([]);
}

test.beforeEach(async ({page}) => {
  await installApiMocks(page);
  // External artwork and font hosts are not part of these isolated API/UI journeys.
  await page.route(/^https:\/\//,route=>route.request().resourceType()==='image'
    ?route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"/>'})
    :route.abort());
  await page.goto('/');
  await expect(page.locator('#archiveCount')).toHaveText('0');
});
// WebKit cannot mock a 302 with route.fulfill; use an equivalent same-origin
// callback navigation there, while retaining the original HTTP redirect on Chromium.
function mockAuthReturn(route,origin,code){
  const target=origin+'/?auth=google&code='+encodeURIComponent(code);
  if(route.request().frame().page().context().browser().browserType().name()==='webkit'){
    return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(target)+')</script>'});
  }
  return route.fulfill({status:302,headers:{location:target}});
}

test('Google OAuth exchanges a PKCE code and keeps the existing API session contract', async ({page}) => {
  const origin = new URL(page.url()).origin;
  const provider = origin + '/mock-supabase';
  let challenge;
  await page.route('**/api/auth-config', route => route.fulfill({
    json:{supabaseUrl:provider,publishableKey:'test-publishable'}
  }));
  await page.route('**/api/auth-session', route => {
    expect(route.request().headers().authorization).toBe('Bearer valid-test-session');
    return route.fulfill({json:{user:{email:'reader@example.test'},canReview:true}});
  });
  let settingsRequests=0;
  await page.route('**/mock-supabase/auth/v1/settings', route => {
    settingsRequests++;
    return route.fulfill({status:503});
  });
  await page.route('**/mock-supabase/auth/v1/authorize?*', route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get('provider')).toBe('google');
    expect(params.get('redirect_to')).toBe(origin+'/?auth=google');
    expect(params.get('code_challenge_method')).toBe('s256');
    challenge = params.get('code_challenge');
    expect(challenge).toMatch(/^[a-zA-Z0-9_-]{43}$/);
    return mockAuthReturn(route,origin,'test-authorization-code');
  });
  await page.route('**/mock-supabase/auth/v1/token?grant_type=pkce', route => {
    const {auth_code,code_verifier} = route.request().postDataJSON();
    expect(auth_code).toBe('test-authorization-code');
    expect(createHash('sha256').update(code_verifier).digest('base64url')).toBe(challenge);
    return route.fulfill({json:{access_token:'valid-test-session',refresh_token:'test-refresh',provider_token:'discard-me',expires_in:3600}});
  });
  await page.reload();
  await page.locator('#authButton').click();
  const googleButton=page.getByRole('button',{name:'Google로 로그인'});
  await expect(googleButton).toBeVisible();
  await expect(googleButton).toBeFocused();
  await expect(page.locator('#authDialog input')).toHaveCount(0);
  await page.getByRole('button',{name:'Google로 로그인'}).click();
  await expect(page.locator('#authButton')).toHaveText('reader@example.test');
  await expect(page.getByRole('button',{name:/관리 설정/})).toBeVisible();
  await expect(page).toHaveURL(origin+'/');
  const session = await page.evaluate(()=>localStorage.getItem('taste-constellation.supabase-session.v1'));
  expect(session).not.toContain('discard-me');
  await page.reload();
  await expect(page.locator('#authButton')).toHaveText('reader@example.test');
  expect(settingsRequests).toBe(0);
});

test('Google login stays visible during setup and can retry after a network error', async ({page}) => {
  let finishConfig;
  const configWait=new Promise(resolve=>{finishConfig=resolve});
  await page.route('**/api/auth-config',async route=>{
    await configWait;
    await route.fulfill({status:503});
  });
  await page.locator('#authButton').click();
  const googleButton=page.getByRole('button',{name:'Google로 로그인'});
  await expect(googleButton).toBeEnabled();
  await googleButton.click();
  await expect(page.locator('#authMessage')).toContainText('이동 중');
  await expect(page.locator('#authDialog input')).toHaveCount(0);
  finishConfig();
  await expect(page.locator('#authMessage')).toContainText('다시 시도');
  await expect(googleButton).toBeEnabled();
  await expect(googleButton).toBeFocused();
});

for(const action of ['save','archive']){
  test(`Google login from the ${action} trial opens account archive without writing`,async ({page})=>{
    const origin=new URL(page.url()).origin, provider=origin+'/mock-supabase';
    let archiveWrites=0;
    await page.route('**/api/archive',route=>{
      const request=route.request();
      if(request.method()==='POST')archiveWrites++;
      return request.headers().authorization
        ?route.fulfill({json:{items:[]}})
        :route.fulfill({status:401,json:{error:'로그인이 필요합니다.'}});
    });
    await page.route('**/api/auth-config',route=>route.fulfill({json:{supabaseUrl:provider,publishableKey:'test'}}));
    await page.route('**/api/auth-session',route=>route.fulfill({json:{user:{email:'reader@example.test'}}}));
    await page.route('**/mock-supabase/auth/v1/authorize?*',route=>mockAuthReturn(route,origin,'inline-login'));
    await page.route('**/mock-supabase/auth/v1/token?grant_type=pkce',route=>route.fulfill({
      json:{access_token:'inline-test-token',refresh_token:'inline-refresh',expires_in:3600}
    }));
    await page.reload();
    await expect(page.locator('#authButton')).toHaveText('로그인');
    await expect(page.locator('#trialOpenArchive')).toBeVisible();
    if(action==='save'){
      await page.getByRole('combobox',{name:'작품 검색'}).fill('퍼소나');
      await page.getByRole('option',{name:/퍼소나/}).click();
      await page.locator('#saveBtn').click();
      await expect(page.locator('#saveBtn')).toContainText('임시 성좌에서 빼기');
      await page.locator('#trialOpenArchive').click();
    }else await page.locator('[data-view="archive"]').click();
    await expect(page.locator('#archiveContent')).toBeHidden();
    const card=page.locator('#trialArchive');
    await expect(card).toBeVisible();
    await card.locator('#trialLogin').click();
    await expect(page.locator('#authButton')).toHaveText('reader@example.test');
    await expect(page.locator('#archiveContent')).toBeVisible();
    await expect(card).toBeHidden();
    if(action==='save')await expect(page.locator('#trialTransfer')).toBeVisible();
    await expect(page.locator('#saveDialog')).toBeHidden();
    expect(archiveWrites).toBe(0);
  });
}

test('poster orbit changes the featured work in place and keeps all curated awards visible', async ({page}) => {
  await page.route('**/*', route => route.request().resourceType()==='image' ?
    route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="94"/>'}) :
    route.fallback());
  await page.goto('/');
  const orbit = page.getByRole('group', {name: '포스터 성운'});
  const awards = page.locator('#awardContext');
  await expect(awards).toBeHidden();
  if(await page.locator('#mobileWorkOverview #nebulaStage').count())await expect(orbit).toBeHidden();
  else await expect(orbit.getByRole('link', {name: /신세기 에반게리온.*작품 정보/})).toBeVisible();
  await page.locator('#workDetails summary').click();
  await expect(orbit.getByRole('link', {name: /신세기 에반게리온.*작품 정보/})).toBeVisible();
  await expect(page.locator('#workQuote')).toHaveText('“고슴도치의 딜레마를 세계의 종말까지 밀어붙인 작품.”');
  await expect(awards.getByText('Seiun Award')).toBeVisible();
  await expect(awards.getByText('Animation Kobe Award')).toBeVisible();
  await expect(awards.getByText('Nihon SF Taisho')).toBeVisible();
  await expect(awards.getByText('Japan Media Arts Festival Excellence Award')).toBeVisible();

  const related=orbit.locator('[data-orbit-pick]:visible');
  await expect(related).toHaveCount(2);
  const initial=await related.allTextContents();
  await page.locator('.quick-picks [data-work="parasite"]').click();
  await expect(page.locator('#workTitle')).toHaveText('기생충');
  await expect(awards).toBeHidden();await page.locator('#workDetails summary').click();
  await expect(orbit.getByRole('link', {name: /기생충.*작품 정보/})).toBeVisible();
  await expect(page.locator('#workQuote')).toHaveText('“한 집의 잔디를 적신 비가 다른 집의 안방을 삼키는 작품.”');
  await expect(awards.getByText('Cannes Palme d’Or')).toBeVisible();
  await expect(related).toHaveCount(2);
  expect((await related.allTextContents()).every(title=>!initial.includes(title))).toBe(true);

  await orbit.getByRole('button', {name: '위대한 개츠비'}).click();
  await expect(page.locator('#workTitle')).toHaveText('위대한 개츠비');
  await orbit.getByRole('link', {name: '위대한 개츠비 작품 정보'}).click();
  await expect(page).toHaveURL(/#workSection$/);
  await expect(page.getByRole('heading', {name: '이 작품에서 어디로 갈까요?'})).toBeVisible();
});

test('Connection Mode opens a complete reviewed game and offers a discovery tab', async ({page}) => {
  await page.route('https://cdn.cloudflare.steamstatic.com/**', route => route.fulfill({
    contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="94"></svg>'
  }));
  await page.goto('/');
  await page.getByRole('tab', {name: 'MOOD'}).click();
  await page.locator('#recommendations').getByRole('button', {name: /SIGNALIS/}).click();
  await expect(page.locator('#workTitle')).toHaveText('SIGNALIS');
  await expect(page.locator('#workYear')).toHaveText('2022');
  await expect(page.locator('#detailPoster')).toBeVisible();
  await expect(page.getByRole('link', {name: /독일 게임상 · 신인 데뷔상/})).toBeVisible();
  await expect(page.getByRole('link', {name: /독일 게임상 · 오디오 디자인상/})).toBeVisible();
  await expect(page.locator('#workQuote')).toContainText('약속 하나');
  await page.getByRole('tab', {name:'DISCOVERY'}).click();
  await expect(page.getByRole('tab', {name:'DISCOVERY'})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('tabpanel', {name:'DISCOVERY'}).getByRole('heading',{name:'클라라와 태양'})).toBeVisible();
});

test('a one-character anime title can be searched and opened', async ({page}) => {
  await page.goto('/');
  await page.getByRole('combobox', {name:'작품 검색'}).fill('지');
  await page.getByRole('option', {name:/지구의 운동에 대하여/}).click();
  await expect(page.locator('#workTitle')).toContainText('지구의 운동에 대하여');
  await expect(page.locator('#workYear')).toHaveText('2024');
  await expect(page.locator('#workType')).toHaveText('ANIME');
});

test('search opens a work and Connection Mode navigates to a recommendation', async ({page}) => {
  const requestedModes=[];
  page.on('request', request=>{
    if(new URL(request.url()).pathname==='/api/recommendations')requestedModes.push(request.postDataJSON().mode);
  });
  await page.locator('#searchInput').fill('퍼소나');
  await expect(page.getByRole('option', {name: /퍼소나/})).toBeVisible();
  await page.getByRole('option', {name: /퍼소나/}).click();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
  await expect(page.locator('#workYear')).toHaveText('1966');

  await page.getByRole('tab', {name: 'STORY'}).click();
  await expect(page.locator('.rec-card')).toHaveCount(3);
  await expect(page.locator('#recommendations')).toContainText('컨택트');
  await page.getByRole('tab', {name: 'MOOD'}).click();
  await expect(page.locator('.rec-card')).toHaveCount(3);
  await page.getByRole('tab', {name: 'STORY'}).click();
  await expect(page.locator('.rec-card')).toHaveCount(3);
  expect(requestedModes.filter(mode=>mode==='story')).toEqual(['story']);
  await page.locator('[data-recommendation="tmdb:movie:329865"]').click();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await expect(page.locator('#workQuote')).toHaveText('“말이 통하지 않는 외계인 앞에서 인류의 첫 무기가 질문이 되는 작품.”');
});

test('save, archive, delete, and undo keep the constellation in sync', async ({page}) => {
  // This is a private archive journey. The generic browsing fixture does not
  // establish a session and must not allow a guest to exercise persistence.
  const origin=new URL(page.url()).origin, provider=origin+'/mock-supabase';
  const token='archive-journey-token', authorization='Bearer '+token;
  let challenge;
  await page.route('**/api/auth-config',route=>route.fulfill({json:{supabaseUrl:provider,publishableKey:'test'}}));
  await page.route('**/api/auth-session',route=>route.request().headers().authorization===authorization
    ?route.fulfill({json:{user:{id:'archive-reader',email:'reader@example.test'}}})
    :route.fulfill({status:401,json:{error:'로그인이 필요합니다.'}}));
  await page.route('**/mock-supabase/auth/v1/authorize?*',route=>{
    const params=new URL(route.request().url()).searchParams;
    expect(params.get('provider')).toBe('google');
    expect(params.get('code_challenge_method')).toBe('s256');
    challenge=params.get('code_challenge');
    return mockAuthReturn(route,origin,'archive-journey-code');
  });
  await page.route('**/mock-supabase/auth/v1/token?grant_type=pkce',route=>{
    const {auth_code,code_verifier}=route.request().postDataJSON();
    expect(auth_code).toBe('archive-journey-code');
    expect(createHash('sha256').update(code_verifier).digest('base64url')).toBe(challenge);
    return route.fulfill({json:{access_token:token,refresh_token:'archive-journey-refresh',expires_in:3600}});
  });
  await page.route(url=>/^\/api\/archive(?:\/|$)/.test(url.pathname),route=>route.request().headers().authorization===authorization
    ?route.fallback()
    :route.fulfill({status:401,json:{error:'로그인이 필요합니다.'}}));
  await page.reload();
  await expect(page.locator('#authLabel')).toHaveText('로그인');
  await page.locator('#authButton').click();
  await page.getByRole('button',{name:'Google로 로그인'}).click();
  await expect(page.locator('#authLabel')).toHaveText('reader@example.test');
  await expect(page.locator('#archiveCount')).toHaveText('0');

  await page.getByRole('button', {name: '에반게리온', exact: true}).click();
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveDialog')).toBeVisible();
  const rating=page.getByRole('radio',{name:'5점'});
  await expect(rating).toBeChecked();
  await rating.press('ArrowLeft');
  await expect(page.getByRole('radio',{name:'4점'})).toBeChecked();
  await page.getByRole('radio',{name:'3점'}).check();
  const review={rating:3,myComment:'타인에게 다가가려는 두려움까지 기억하게 한다.'};
  const isSave=request=>request.method()==='POST'&&new URL(request.url()).pathname==='/api/archive';
  await page.locator('#commentInput').fill(review.myComment);
  const saved=page.waitForRequest(isSave);
  await page.locator('#analyzeSaveBtn').click();
  const original=await saved;
  expect(original.headers().authorization).toBe(authorization);
  expect(original.postDataJSON()).toMatchObject({work:{id:'evangelion'},...review});
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await expect(page.locator('#saveBtn')).toContainText('내 성좌에서 빼기');

  await page.locator('[data-view="archive"]').click();
  await expect(page.locator('#archiveLibrary')).toContainText('신세기 에반게리온');
  page.once('dialog', dialog => dialog.accept());
  const deleted=page.waitForResponse(response=>response.request().method()==='DELETE'&&new URL(response.url()).pathname==='/api/archive/evangelion');
  await page.locator('[data-library-delete="evangelion"]').click();
  expect((await deleted).ok()).toBe(true);
  await expect(page.locator('#archiveCount')).toHaveText('0');
  await expect(page.locator('#undoArchiveDelete')).toBeVisible();

  await page.waitForTimeout(7000); // Previous undo prompt expired after 6.5 s.
  const restored=page.waitForResponse(response=>isSave(response.request()));
  await page.locator('#undoArchiveDelete').click();
  const restoreResponse=await restored;
  expect(restoreResponse.ok()).toBe(true);
  expect(restoreResponse.request().headers().authorization).toBe(authorization);
  expect(restoreResponse.request().postDataJSON()).toMatchObject({work:{id:'evangelion'},archiveState:'completed',...review});
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await expect(page.locator('#archiveLibrary')).toContainText('신세기 에반게리온');
});

test('keyboard search and responsive layout remain usable', async ({page, isMobile}) => {
  await page.keyboard.press('Control+K');
  await expect(page.locator('#searchInput')).toBeFocused();
  await page.locator('#searchInput').fill('퍼소나');
  await expect(page.getByRole('option', {name: /퍼소나/})).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', {name: /퍼소나/})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${isMobile ? 'mobile' : 'desktop'} viewport has horizontal overflow`).toBeLessThanOrEqual(1);
});

test('mobile header keeps the brand, navigation, and a long account email readable', async ({page, isMobile}) => {
  test.skip(!isMobile, 'mobile-only header regression');
  await page.locator('#authButton').evaluate((button) => {
    button.hidden = false;
    button.dataset.signedIn = 'true';
    button.querySelector('#authLabel').textContent = 'yungoobae@gmail.com';
  });

  const layout = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const brand = box('.topbar .brand');
    const account = box('.topbar > .auth-button');
    const navigation = box('.topbar nav');
    const label = box('.topbar .brand span:last-child');
    return {
      brand, account, navigation, label,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  });

  expect(layout.brand.right).toBeLessThanOrEqual(layout.account.left + 1);
  expect(Math.max(layout.brand.bottom, layout.account.bottom)).toBeLessThanOrEqual(layout.navigation.top + 1);
  expect(layout.label.height).toBeLessThan(32);
  expect(layout.overflow).toBeLessThanOrEqual(1);
});

test('primary screens meet WCAG A and AA without serious violations', async ({page}) => {
  await expectNoSeriousAccessibilityViolations(page, '탐색 화면');
  await page.locator('[data-view="archive"]').click();
  await expect(page.locator('#trialArchive')).toBeVisible();
  await expectNoSeriousAccessibilityViolations(page, '임시 성좌 화면');
  await signInFixture(page);
  await page.locator('#saveBtn').click();
  await expect(page.locator('#saveDialog')).toBeVisible();
  await expectNoSeriousAccessibilityViolations(page, '저장 대화상자');
  await page.locator('#saveDialog .dialog-close').click();

  await page.locator('[data-view="archive"]').click();
  await expect(page.locator('#archiveView')).toBeVisible();
  await expectNoSeriousAccessibilityViolations(page, '내 성좌 화면');
});

test('privacy page publishes the active retention policy on desktop and mobile',async({page})=>{
  await page.goto('/privacy.html');
  await expect(page.getByRole('heading',{name:'개인정보 안내'})).toBeVisible();
  await expect(page.getByText(/보존 정책 v1/)).toBeVisible();
  await expect(page.getByText(/추천 연결은 마지막 갱신 후 180일/)).toBeVisible();
  await expect(page.getByText(/추천 반응과 익명 추천 학습 집계는 730일/)).toBeVisible();
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test('visible cards, click, cross-media open and save carry the selected mode', async ({page})=>{
  await signInFixture(page);
  const events=[];
  page.on('request',req=>{
    if(new URL(req.url()).pathname==='/api/recommendation-events'){
      events.push(...req.postDataJSON().events.map(e=>({...e,check:req.headers()['x-taste-check']})));
    }
  });
  await page.locator('#searchInput').fill('퍼소나');
  await page.getByRole('option',{name:/퍼소나/}).click();
  await page.getByRole('tab',{name:'DISCOVERY'}).click();
  const book=page.locator('[data-recommendation="openlibrary:/works/OL27448W"]');
  await book.scrollIntoViewIfNeeded();
  const flow=()=>events.filter(e=>e.mode==='discovery'&&e.targetMediaType==='BOOK');
  await expect.poll(()=>flow().length).toBe(1);
  await book.click();
  await expect.poll(()=>flow().map(e=>e.eventType)).toEqual(['impression','click','open']);
  expect(flow().every(e=>e.check==='1'&&e.sourceMediaType==='FILM')).toBe(true);
  await page.locator('#saveBtn').click();
  const saved=page.waitForRequest(r=>r.method()==='POST'&&new URL(r.url()).pathname==='/api/archive');
  await page.locator('#analyzeSaveBtn').click();
  expect((await saved).postDataJSON().recommendationContext).toMatchObject({mode:'discovery',sourceMediaType:'FILM'});
});

test('navigation retains a work, its tab and excluded titles across back, forward and refresh',async({page})=>{
  const requests=[];
  page.on('request',r=>{if(new URL(r.url()).pathname==='/api/recommendations')requests.push(r.postDataJSON())});
  await page.locator('#searchInput').fill('퍼소나');
  await page.getByRole('option',{name:/퍼소나/}).first().click();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
  await page.getByRole('tab',{name:'STORY'}).click();
  const original=page.url();
  await page.locator('[data-recommendation="tmdb:movie:329865"]').click();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await expect.poll(()=>requests.at(-1)?.recent).toContain('퍼소나');
  await page.goBack();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
  await expect(page.getByRole('tab',{name:'STORY'})).toHaveAttribute('aria-selected','true');
  expect(page.url()).toBe(original);
  await page.goForward();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await page.goBack();
  await page.reload();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
  await expect(page.getByRole('tab',{name:'STORY'})).toHaveAttribute('aria-selected','true');
  await page.goBack();
  await expect(page.locator('#workTitle')).toHaveText('신세기 에반게리온');
});
test('a reviewed title is selectable before providers respond and slow responses cannot reopen search',async({page})=>{
  await page.route('**/api/search?*',async route=>{await new Promise(r=>setTimeout(r,2000));await route.fulfill({json:{items:[],sources:{}}})});
  await page.locator('#searchInput').fill('듄');
  const option=page.getByRole('option',{name:/2021/});
  await expect(option).toBeVisible({timeout:1500});
  await option.click();
  await expect(page.locator('#workYear')).toHaveText('2021');
  await expect(page.locator('#searchResults')).toBeHidden();
  const url=page.url();
  await page.goto('/');
  await page.goto(url);
  await expect(page.locator('#workYear')).toHaveText('2021');
  await expect(page.locator('#workCreator')).toHaveText('드니 빌뇌브');
});

test('reload keeps the exact opened recommendation when provider search is unavailable',async({page})=>{
  await page.locator('#searchInput').fill('퍼소나');
  await page.getByRole('option',{name:/퍼소나/}).first().click();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
  await page.locator('[data-recommendation="tmdb:movie:329865"]').click();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await page.getByRole('tab',{name:'STORY'}).click();
  const original=page.url();
  await page.route('**/api/search?*',route=>route.abort());
  await page.reload();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await expect(page.getByRole('tab',{name:'STORY'})).toHaveAttribute('aria-selected','true');
  expect(page.url()).toBe(original);
  await page.goBack();
  await expect(page.locator('#workTitle')).toHaveText('퍼소나');
});

test('a copied recommendation link restores its verified provider ID outside the opening history',async({page})=>{
  await page.locator('#searchInput').fill('퍼소나');
  await page.getByRole('option',{name:/퍼소나/}).first().click();
  await page.locator('[data-recommendation="tmdb:movie:329865"]').click();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await page.getByRole('tab',{name:'STORY'}).click();
  const original=page.url();
  await page.route('**/api/search?*',route=>route.abort());
  await page.goto('/');
  await page.goto(original);
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  expect(page.url()).toBe(original);
  await expect(page.getByRole('tab',{name:'STORY'})).toHaveAttribute('aria-selected','true');
  await page.goBack();
  await expect(page.locator('#workTitle')).toHaveText('신세기 에반게리온');
  await page.goForward();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  expect(page.url()).toBe(original);
});

test('short work links need no provider and do not accept mismatched film metadata',async({page})=>{
  await page.route('**/api/search?*',route=>route.abort());
  await page.goto('/?work=tmdb%3Amovie%3A329865&mode=idea');
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await expect(page.getByRole('tab',{name:'IDEA'})).toHaveAttribute('aria-selected','true');
  await page.reload();
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await page.goto('/?work=tmdb%3Amovie%3A329865&title=듄&media=FILM&year=2021');
  await expect(page.locator('#toast')).toContainText('해당 작품을 찾지 못했습니다');
  await expect(page.locator('#workTitle')).not.toHaveText('듄');
});

test('partial searches are labelled and retryable without a stale cache', async ({page})=>{
  let calls=0;
  await page.route('**/api/search?*',route=>{
    const full=new URL(route.request().url()).searchParams.get('full')==='1';
    calls++;
    return route.fulfill({json:{items:full?[persona]:[],sources:{TMDB:full?'ok':'error'},partial:!full}});
  });
  await page.locator('#searchInput').fill('부분 응답 확인');
  await expect(page.locator('#sourceStatus')).toContainText('일부 검색처');
  await page.locator('#searchInput').press('Enter');
  await expect(page.getByRole('option',{name:/퍼소나/})).toBeVisible();
  expect(calls).toBe(2);
});

test('the reviewed film opens with its own cover, credit and review without provider search',async ({page})=>{
  await page.route('**/api/search?*',route=>route.abort());
  await page.goto('/?work=tmdb%3Amovie%3A1255');
  await expect(page.locator('#workTitle')).toHaveText('괴물');
  await expect(page.locator('#workYear')).toHaveText('2006');
  await expect(page.locator('#workCreator')).toHaveText('봉준호');
  await expect(page.locator('#workQuote')).toContainText('전화기 너머 딸의 목소리');
  await expect(page.locator('#detailPoster')).toHaveAttribute('src',/tqDQzYGi1EWHgUZY91YRSJLDJVf\.jpg$/);
});

test('a cold verified search is immediately actionable before catalog and provider responses', async ({page})=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  let archiveRequests=0;
  await page.route('**/work-reference.json*',async route=>{
    archiveRequests++;
    await gate;
    await route.abort();
  });
  await page.route('**/api/search?*',async route=>{
    await gate;
    await route.fulfill({json:{items:[persona],sources:{TMDB:'ok'}}});
  });
  try{
    await page.reload();
    const input=page.locator('#searchInput');
    await input.fill('장송의 프리렌 시즌 2 (애니)');
    await expect(page.getByRole('option')).toHaveCount(1);
    await expect(page.getByRole('option')).toContainText('2026');
    await input.fill('듄 (영화)');
    await expect(page.getByRole('option')).toHaveCount(2);
    await expect(page.locator('#searchResults')).not.toContainText('BOOK');
    await input.fill('에반게리온');
    await expect(page.getByRole('option')).toContainText('신세기 에반게리온');
    const started=page.waitForRequest(r=>new URL(r.url()).searchParams.get('q')==='컨택트 영화');
    await input.fill('컨택트 영화');
    await started;
    await expect(page.locator('#sourceStatus')).toContainText('먼저 표시');
    await page.getByRole('option',{name:/컨택트.*2016/}).click();
    await expect(page.locator('#workTitle')).toHaveText('컨택트');
    await expect(page.locator('#workCreator')).toHaveText('드니 빌뇌브');
    const selected=page.url();
    await page.reload();
    await expect(page.locator('#workTitle')).toHaveText('컨택트');
    expect(page.url()).toBe(selected);
    expect(archiveRequests).toBe(0);
  }finally{release()}
});

test('a provider completion keeps the selected row in place, appends other years and survives caching',async({page})=>{
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  let requests=0;
  const older={...recommendations[0],id:'tmdb:movie:210275',year:1970,creator:'파울리노 비오타'};
  await page.route('**/api/search?*',async route=>{
    requests++;
    await gate;
    await route.fulfill({json:{items:[older,recommendations[0]],sources:{TMDB:'ok'}}});
  });
  const input=page.locator('#searchInput');
  await input.fill('컨택트');
  await input.press('ArrowDown');
  const first=page.getByRole('option').first();
  await expect(first).toBeFocused();
  const original=await first.elementHandle();
  release();
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(first).toBeFocused();
  expect(await original.evaluate(el=>el.isConnected)).toBe(true);
  await expect(first).toContainText('2016');
  await expect(page.getByRole('option').last()).toContainText('1970');
  await input.fill('');
  await expect(page.locator('#searchResults')).toBeHidden();
  await input.fill('컨택트');
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(page.locator('#sourceStatus')).toContainText('검색 완료');
  expect(requests).toBe(1);
});

test('a superseded or dismissed query cannot overwrite, reopen or leave loading status',async({page})=>{
  // Simulate an upstream that cannot be cancelled, including while reading the JSON body.
  await page.addInitScript(()=>{
    const fetch=window.fetch.bind(window);
    window.fetch=(url,options)=>{
      const query=new URL(url,location.href).searchParams.get('q');
      if(query!=='먼저'||!String(url).startsWith('/api/search?'))return fetch(url,options);
      return Promise.resolve({ok:true,json:()=>new Promise(resolve=>{
        window.finishOldSearch=()=>resolve({items:[{id:'late',title:'오래된 결과',mediaType:'BOOK'}],sources:{TMDB:'ok'}});
      })});
    };
  });
  await page.reload();
  const input=page.locator('#searchInput');
  const list=page.locator('#searchResults');
  for(const next of ['기생충','','Escape']){
    await input.fill('먼저');
    await page.waitForFunction(()=>typeof window.finishOldSearch==='function');
    if(next==='Escape')await input.press('Escape');
    else await input.fill(next);
    await page.evaluate(()=>{window.finishOldSearch();delete window.finishOldSearch});
    await expect(list).not.toContainText('오래된 결과');
    if(next==='기생충')await expect(list).toContainText('봉준호');
    else{
      await expect(list).toBeHidden();
      await expect(page.locator('#sourceStatus')).not.toHaveClass(/loading/);
    }
  }
});

test('an outage retains exact results and supports touch retry, then plain no-match results',async({page})=>{
  const queries=[];
  await page.route('**/api/search?*',async route=>{
    const params=new URL(route.request().url()).searchParams;
    queries.push(params.get('full'));
    if(queries.length===1)return route.fulfill({status:503});
    return route.fulfill({json:{items:[],sources:{TMDB:'ok'}}});
  });
  const input=page.locator('#searchInput');
  await input.fill('기생충');
  await expect(page.locator('#searchResults [data-result]')).toContainText('봉준호');
  const retry=page.getByRole('option',{name:/다시 검색하기/});
  await retry.click();
  await expect(page.locator('#sourceStatus')).toContainText('검색 완료');
  await expect(page.getByRole('option')).toContainText('봉준호');
  expect(queries).toEqual([null,'1']);
  await input.fill('결과 없는 검색');
  await expect(page.locator('#searchResults')).toContainText('검색 결과가 없습니다');
  await expect(page.getByRole('option')).toHaveCount(0);
});

test('verified film to recommended book survives save and reload without counting test traffic',async({page,isMobile})=>{
  await signInFixture(page);
  const activate=target=>isMobile?target.tap():target.click();
  await page.locator('#searchInput').fill('컨택트 영화');
  await activate(page.getByRole('option',{name:/2016.*드니 빌뇌브/}));
  await expect(page.locator('#workTitle')).toHaveText('컨택트');
  await activate(page.getByRole('tab',{name:'DISCOVERY'}));
  await activate(page.locator('[data-recommendation="openlibrary:/works/OL27448W"]'));
  await expect(page.locator('#workTitle')).toHaveText('클라라와 태양');
  await expect(page.locator('#workType')).toHaveText('BOOK');
  await activate(page.locator('#saveBtn'));
  await page.locator('#commentInput').fill('햇빛과 언어를 다르게 보는 두 시선');
  const saved=page.waitForRequest(r=>r.method()==='POST'&&new URL(r.url()).pathname==='/api/archive');
  await activate(page.locator('#analyzeSaveBtn'));
  const request=await saved;
  expect(request.headers()['x-taste-check']).toBe('1');
  expect(request.postDataJSON()).toMatchObject({
    work:{id:'openlibrary:/works/OL27448W',title:'클라라와 태양'},
    recommendationContext:{mode:'discovery',sourceMediaType:'FILM',fromWorkId:'catalog:film:컨택트:2016'}
  });
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await page.reload();
  await expect(page.locator('#workTitle')).toHaveText('클라라와 태양');
  await expect(page.locator('#archiveCount')).toHaveText('1');
  await activate(page.locator('[data-view="archive"]'));
  await expect(page.locator('#archiveLibrary')).toContainText('클라라와 태양');
});

test('historical deep links resolve corrected years and provider aliases without changing editions', async ({page}) => {
  for(const [work, title, media, year, id, expected] of [
    ['wikipedia:4064062','공각기동대 THE GHOST IN THE SHELL','ANIME','','wikipedia:4064062','2026'],
    ['wikidata:Q24040912','시간을 달리는 소녀 (드라마)','TV','1972','tmdb:tv:300593','1972'],
    ['googlebooks:vgWFEQAAQBAJ','구조의 변신을 추구하는 폴리매스','BOOK','2025','googlebooks:vgWFEQAAQBAJ','2025']
  ]) {
    const params=new URLSearchParams({work,title,media});
    if(year)params.set('year',year);
    await page.goto('/?'+params);
    await expect(page.locator('#workTitle')).toHaveText(title);
    await expect.poll(()=>new URL(page.url()).searchParams.get('work')).toBe(id);
    await expect.poll(()=>new URL(page.url()).searchParams.get('year')).toBe(expected);
    await page.reload();
    await expect(page.locator('#workTitle')).toHaveText(title);
    expect(new URL(page.url()).searchParams.get('work')).toBe(id);
  }
  await page.goto('/?work=wikidata%3AQ24040912&media=TV&year=2016&title='+encodeURIComponent('시간을 달리는 소녀 (드라마)'));
  await expect(page.locator('#workTitle')).not.toHaveText('시간을 달리는 소녀 (드라마)');
});
