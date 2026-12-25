import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

const catalog=JSON.parse(readFileSync(new URL('../../dist/client/search-catalog.json',import.meta.url)));
const reference=(title,year,id)=>({...catalog.find(w=>w.title===title&&w.year===year),id});
const persona=reference('퍼소나',1966,'tmdb:movie:797');
const snow={...reference('설국',1948,'googlebooks:FG98DwAAQBAJ'),similarity:.72};
const sunshine=reference('이터널 선샤인',2004,'tmdb:movie:38');
const safe=[reference('기생충',2019,'tmdb:movie:496243'),{...reference('듄',1965,'test:book:dune'),exploratory:true,similarity:.45},reference('컨택트',2016,'tmdb:movie:329865')];

test('the old Persona → Snow Country → Eternal Sunshine route cannot suggest a visited alias after refresh or changing mode',async({page})=>{
  // The old first two edges are no longer the default. Force those edges,
  // then deliberately return stale provider aliases ahead of three good cards.
  const requests=[];
  await page.route(/^https:\/\//,route=>route.abort());
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    const send=items=>route.fulfill({json:{items}});
    if(url.pathname==='/api/search')return send([persona,snow].filter(w=>w.title===url.searchParams.get('q')));
    if(url.pathname!=='/api/recommendations')return send([]);
    const body=req.postDataJSON();
    requests.push(body);
    if(body.work.title===persona.title)return send([{...snow,connectionBasis:'theme',reason:'침묵 속의 두 얼굴 <b>거리</b>'},...safe.slice(0,2)]);
    if(body.work.title===snow.title)return send([sunshine,...safe.slice(1)]);
    return send([
      {...snow,id:'alt:book:1',title:'Snow Country'},
      {...snow,id:'alt:book:2',title:'설 국'},
      {...persona,id:'alt:film:1',title:'페르소나'},
      ...safe
    ]);
  });
  const title=page.locator('#workTitle'),cards=page.locator('.rec-card h4');
  const find=async w=>{
    await page.getByRole('combobox',{name:'작품 검색'}).fill(w.title);
    await page.getByRole('option').filter({hasText:w.title}).filter({hasText:String(w.year)}).first().click();
    await expect(title).toHaveText(w.title);
  };
  const verify=async()=>{
    await expect(title).toHaveText(sunshine.title);
    await expect(cards).toHaveText(safe.map(w=>w.title));
    expect(requests.at(-1).recent).toEqual([persona.title,snow.title]);
  };
  await page.goto('/?check=1');
  await find(persona);
  const snowCard=page.locator('.rec-open').filter({hasText:snow.title});
  await expect(snowCard.locator('.bridge-note')).toHaveText('침묵 속의 두 얼굴 <b>거리</b>');
  await expect(snowCard.locator('.reason')).toBeVisible();
  await expect(snowCard.locator('.match-score')).toHaveText('연결 근거 미확인');
  const detail=snowCard.locator('xpath=..').locator('details.rec-details').first();
  await expect(detail.locator('.rec-detail-extra')).toBeHidden();await detail.locator('summary').click();
  await expect(detail).toContainText('내부 연결 점수 72/100');
  await expect(snowCard).not.toContainText('% DNA');
  await expect(page.locator('.rec-open').filter({hasText:'기생충'}).locator('.match-score')).toHaveText('연결 근거 미확인');
  await expect(page.locator('.rec-open').filter({hasText:'듄'}).locator('.match-score')).toHaveText('연결 근거 부족 · 둘러보기');
  await snowCard.click();
  await expect(title).toHaveText(snow.title);
  await page.locator('.rec-open').filter({hasText:sunshine.title}).click();
  await verify();
  expect(requests.at(-1).exposed).toContain(snow.title);
  await page.getByRole('tab',{name:'STORY'}).click();
  await verify();
  expect(requests.at(-1).mode).toBe('story');
  expect(requests.at(-1).shown).toEqual(safe.map(w=>w.title));
  await page.reload();
  await verify();
  await expect(page.getByRole('tab',{name:'STORY'})).toHaveAttribute('aria-selected','true');
  await page.goBack();
  await expect(title).toHaveText(snow.title);
  await expect(cards.first()).toHaveText(sunshine.title);
  await page.goForward();
  await expect(title).toHaveText(sunshine.title);
  await expect(cards).toHaveText(safe.map(w=>w.title));
  // A deliberate search is a new journey, not a forbidden recommendation.
  await find(snow);
  await expect(cards.first()).toHaveText(sunshine.title);
});
