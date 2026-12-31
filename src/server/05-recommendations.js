// Narrow rollout for independently reviewed default DEEP third cards. Evidence never sets
// exposure: use only the actual trail. Signatures admit measured initial decks, not users;
// unknown histories, signed-in/guest archives, and all protected incumbent cards stay on CN.
const CO_DIRECT_DECKS=new Map([["catalog:manga:잘자푼푼:series",{"source":"MANGA|2007|잘 자, 푼푼","creator":"아사노 이니오","context":"empty","incumbents":["tmdb:movie:16664","fallback:book:human-disqualification","fallback:film:in-the-mood"],"target":"catalog:book:변신:series","receipt":"CN-independent:CN-2-92-deep"}],["tmdb:movie:593240",{"source":"ANIME|2019|인간 실격","creator":"키자키 후미노리","context":"empty","incumbents":["tmdb:movie:254302","tmdb:movie:4960","tmdb:tv:93405"],"target":"catalog:book:시녀이야기:series","receipt":"CN-independent:CN-3-206-deep"}],["catalog:anime:텍스놀라이즈:2003",{"source":"ANIME|2003|텍스놀라이즈","creator":"하마사키 히로시","context":"home","incumbents":["catalog:book:나를보내지마:series","catalog:manga:아키라:series","tmdb:movie:153"],"target":"catalog:book:클라라와태양:series","receipt":"CN-independent:CN-3-69-deep"}],["catalog:manga:우주형제:series",{"source":"MANGA|2007|우주형제","creator":"코야마 츄야","context":"home","incumbents":["catalog:film:인터스텔라:2014","catalog:book:작은아씨들:series","fallback:film:2001"],"target":"tmdb:movie:244786","receipt":"CN-independent:CN-3-522-deep"}]]);
function directDeckAdmissionCO(source,items,payload,shown,exposed,previousReasons){
 if(!Array.isArray(payload.priorModes)||payload.priorModes.length!==0||shown.size||payload.recent?.length||payload.trialHidden?.length||payload.facetPreview||payload.modePreview)return null;
 const rule=CO_DIRECT_DECKS.get(source.id);if(!rule||rule.source!==editionKey(source)||rule.creator!==source.creator||items.length!==3||!items.every((x,i)=>x.id===rule.incumbents[i]))return null;
 if(rule.context==='empty')return !exposed.size&&!previousReasons.size?rule:null;
 // Only the actual initial Evangelion home deck, with all three cards really seen;
 // do not synthesize titles, add reason tokens, or mark any skipped candidate viewed.
 const opening=['강철의 연금술사','데미안','유년기의 끝'].map(cardKey);
 return exposed.size===3&&previousReasons.size===3&&opening.every(k=>exposed.has(k)&&previousReasons.has(k))?rule:null;
}
const RECOMMENDATION_CACHE_VERSION='v6';
function recommendationTitleKey(value){return String(value||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'')}
function recommendationDedupe(items){
  const unique=[];
  const confidence=work=>Number(Boolean(work.reviewedPosterUrl||['verified','curated'].includes(work.catalogStatus)));
  for(const candidate of items){
    const item=withWorkReference(applyEditorialMedium(candidate),WORK_REFERENCES);
    if(!recommendationReady(item))continue;
    const index=unique.findIndex(work=>work.id===item.id||sameIdentity(work,item));
    if(index<0){unique.push(item);continue;}
    const previous=unique[index];
    const preferred=confidence(item)>confidence(previous)?item:previous;
    const fallback=preferred===item?previous:item;
    unique[index]={...preferred,_catalogSimilarity:Math.max(Number(previous._catalogSimilarity)||0,Number(item._catalogSimilarity)||0),
      _catalogAnalysis:preferred._catalogAnalysis||fallback._catalogAnalysis||null};
  }
  return unique;
}
function recommendationReady(work){
  const year=Number(work?.year??work?.release_year),creator=String(work?.creator||'').trim();
  const media=work?.mediaType||work?.media_type;
  const lightNovel=media==='BOOK'&&(
    /라이트\s*노벨|라노벨|\blight[ -]novels?\b|ライトノベル|電撃文庫|MF文庫J|제이노블|J\s*노블|노블엔진/iu.test(
      [work.title,work.description,...(work.tags||[]),...(work.publishers||[]),...(work.categories||[])].join(' '))||
    recommendationTitleKey(work.title).includes('장송의프리렌전주'));
  return isCatalogWork(work)&&(!lightNovel||literaryAwardException(work))&&['FILM','TV','ANIME','BOOK','MANGA','GAME'].includes(media)&&
    Boolean(creator&&!/^(?:작자 미상|제작진 정보 없음|정보 없음|미상|영화|TV 시리즈|일본 애니메이션|Wikipedia 작품 정보|Wikidata 작품 정보)$/iu.test(creator))&&
    Number.isInteger(year)&&year>=1800&&year<=new Date().getFullYear()+3&&
    Boolean(safeUrl(work?.posterUrl||work?.poster_url))&&String(work?.description||'').trim().length>=24;
}
function finishRecommendationWrite(context,job){
  if(!context?.waitUntil)return job;
  context.waitUntil(job);
}
async function recommendationMetricsResponse(data,env,source,mode,context){const items=(data.items||[]).map(item=>({...item,fromMediaType:source.media_type,editorialIntro:editedWork(item)?.editorialIntro||item.editorialIntro}));return json({...data,items})}
async function trackedRecommendations(request,env,context){let payload={};try{payload=await request.clone().json()}catch{}const user=await currentUser(request);if(!user&&payload&&Object.hasOwn(payload,'trialWorks')&&(!Array.isArray(payload.trialWorks)||payload.trialWorks.length>TRIAL_MAX_WORKS))return json({error:'임시 성좌는 최대 20개 작품까지 가능합니다.'},400);if(payload?.facetPreview&&typeof payload.facetPreview==='object'&&!Array.isArray(payload.facetPreview)&&payload?.modePreview!=='v130')return recommendationsV5(request,env,context);const response=payload?.modePreview==='v130'?await recommendationsPreviewV130(request,env,context):await recommendationsV5(request,env,context);if(!response.ok)return response;const data=await response.json(),source=normalizeWork(payload.modePreview!=='v130'&&reasonModeM(payload)==='visual'?normalizeVisualSearchR10(payload.work||{}):payload.work||{}),mode=recommendationMetricMode(payload.mode);if(payload.modePreview!=='v130'){data.items=(data.items||[]).map(item=>{const {_personalSupplyPC,...raw}=item;const v=attachVerifiedReasonM(source,raw,reasonModeM(payload),Boolean(_personalSupplyPC)||!user&&!guestTrialRows(payload,user).length&&!['evangelion','parasite','her'].includes(source.id));return _personalSupplyPC?applyFactSafetyBX(source,[v],reasonModeM(payload))[0]:v});if(!user&&!guestTrialRows(payload,user).length&&!['evangelion','parasite','her'].includes(source.id))data.items=applyFacetConversionBY(source,applyFactSafetyBX(source,applyDeepQualityBV(source,data.items,reasonModeM(payload)),reasonModeM(payload)),reasonModeM(payload));data.diagnostics={...data.diagnostics,verifiedReasons:data.items.filter(x=>x.reasonEvidence.status==='source-checked').length,qualifiedReasons:data.items.filter(x=>!!x.reasonEvidence.qualification).length,hypothesisReasons:data.items.filter(x=>x.reasonEvidence.status==='editorial-hypothesis').length,pendingReasons:data.items.filter(x=>x.reasonEvidence.status==='needs-review').length};}if(!user&&Array.isArray(payload.trialWorks)&&payload.trialWorks.length)data.trial=trialTasteSummary(guestTrialRows(payload,user));return recommendationMetricsResponse(data,env,source,mode,context)}
async function trackedRecommendationFeedback(request,env){let payload={};try{payload=await request.clone().json()}catch{}const user=await currentUser(request),fromWorkId=String(payload?.fromWorkId||'').slice(0,240),toWorkId=String(payload?.toWorkId||'').slice(0,240),mode=recommendationMetricMode(payload?.mode),value=Number(payload?.value);let previous=[];if(user&&dbReady(env)&&fromWorkId&&toWorkId)try{previous=await supabase(env,`recommendation_feedback?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(fromWorkId)}&to_work_id=eq.${encodeURIComponent(toWorkId)}&connection_mode=eq.${encodeURIComponent(mode)}&select=value&limit=1`)}catch{}const response=await recommendationFeedbackV2(request,env);if(response.ok&&!previous.some(row=>Number(row.value)===value))await recordRecommendationMetrics(env,[{eventType:value===1?'like':'hide',mode:payload.discovery?'discovery':mode,sourceMediaType:payload?.sourceMediaType,targetMediaType:payload?.targetMediaType}],request);return response}
async function recommendationSearch(query,env,signal){const settled=await Promise.allSettled([tmdb(query,env,signal),googleBooks(query,env,signal),openLibrary(query,signal),aniList(query,signal)]);return settled.flatMap(result=>result.status==='fulfilled'?result.value:[])}
const cardKey=cardTitleKey(WORK_REFERENCES.filter(w=>!w.searchOnly));
function diverseRecommendations(ranked,limit=3,sourceMedia='',mode='deep'){
  const title=item=>cardKey(item.work.title);
  const cross=ranked.filter(item=>item.work.mediaType!==sourceMedia);
  const pool=new Set(cross.map(title)).size>=limit?cross:ranked;
  const chosen=[],used=new Set();
  while(chosen.length<limit){
    let best,high=-Infinity;
    for(const candidate of pool){
      if(used.has(title(candidate)))continue;
      const sameMedia=chosen.filter(x=>x.work.mediaType===candidate.work.mediaType).length;
      const repeated=candidate.shared?.filter(t=>chosen.some(x=>x.shared?.some(u=>u.tag===t.tag))).length||0;
      const duplicateReason=candidate.scene&&chosen.some(x=>x.scene?.[1]===candidate.scene[1]);
      const score=candidate.score-(duplicateReason?1.5:0)-sameMedia*.16-repeated*.04;
      if(score>high){high=score;best=candidate}
    }
    if(!best)break;
    chosen.push(best);used.add(title(best));
  }
  if(chosen.length>1&&new Set(chosen.map(x=>x.work.mediaType)).size===1){
    const alternate=cross.find(x=>x.work.mediaType!==chosen[0].work.mediaType&&!used.has(title(x)));
    if(alternate)chosen[chosen.length-1]=alternate;
  }
  return chosen;
}
const PUBLIC_MODE_SEEDS={story:['클라라와 태양','Her','Serial Experiments Lain'],mood:['인간 실격','멜랑콜리아','릴리 슈슈의 모든 것'],idea:['공각기동대','Arrival','소유냐 존재냐'],visual:['2001 스페이스 오디세이','천사의 알','The Fall'],deep:['Her','클라라와 태양','Serial Experiments Lain']};
const PUBLIC_TAG_SEEDS={고독:'Her',상실:'맨체스터 바이 더 씨','사랑과 친밀감':'화양연화',기억:'이터널 선샤인',자아정체성:'공각기동대',가족:'기생충','계급과 불평등':'설국열차',성장:'건버스터','종말과 재난':'멜랑콜리아','기술과 미래':'Her','연결의 실패':'인간 실격'};
const PUBLIC_FALLBACK_CATALOG=[
 {id:'fallback:book:human-disqualification',title:'인간 실격',creator:'다자이 오사무',year:1948,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=8DW4EAAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'고독과 자기 소외, 타인 앞에서 연기하는 정체성을 파고드는 소설',editorialIntro:'웃는 얼굴을 가면으로 쓴 사람이 그 가면에 질식해 가는 작품.',tags:['고독','정체성','사회'],source:'Taste Constellation'},
 {id:'fallback:book:childhoods-end',title:'유년기의 끝',creator:'아서 C. 클라크',year:1953,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=uQKKDwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'인류의 성장과 종말, 초월의 대가를 묻는 과학소설',editorialIntro:'인류의 졸업식이 곧 인류의 장례식이 되는 작품.',tags:['성장','종말','초월'],source:'Taste Constellation'},
 {id:'fallback:book:klara-and-the-sun',title:'클라라와 태양',creator:'가즈오 이시구로',year:2021,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=SFgmEAAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'인공지능의 시선으로 사랑과 기억, 인간다움의 경계를 바라보는 소설',editorialIntro:'태양을 믿는 기계의 눈으로 인간의 사랑이 얼마나 계산적이고 간절한지 비추는 작품.',tags:['기술','기억','윤리'],source:'Taste Constellation'},
 {id:'fallback:book:the-art-of-loving',title:'사랑의 기술',creator:'에리히 프롬',year:1956,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=iS2sDwAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'사랑을 감정이 아니라 배워야 할 실천과 연결의 능력으로 해석한다',editorialIntro:'사랑을 번개처럼 기다리는 대신 근육처럼 단련하라고 말하는 작품.',tags:['연결','윤리','사회'],source:'Taste Constellation'},
 {id:'fallback:film:her',externalId:'152601',title:'Her',originalTitle:'Her',creator:'스파이크 존즈',year:2013,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/eCOtqtfvn7mxGl6nfmq4b1exJRc.jpg',description:'기술이 매개한 사랑을 통해 연결과 고독의 새로운 형태를 탐색하는 영화',editorialIntro:'목소리와 사랑에 빠진 남자를 통해 외로움이 운영체제까지 사람으로 만드는 작품.',tags:['연결','고독','기술'],source:'Taste Constellation'},
 {id:'fallback:film:melancholia',externalId:'62215',title:'멜랑콜리아',originalTitle:'Melancholia',creator:'라스 폰 트리에',year:2011,mediaType:'FILM',posterUrl:'https://upload.wikimedia.org/wikipedia/en/7/71/Melancholia_%282011_film_poster%29.png',description:'우울의 내면과 세계의 종말을 하나의 압도적인 이미지로 포개는 영화',editorialIntro:'세상이 끝나는 날에야 마음의 날씨와 우주의 날씨가 같아지는 작품.',tags:['종말','고독','초월'],source:'Taste Constellation'},
 {id:'fallback:film:arrival',externalId:'329865',title:'컨택트',originalTitle:'Arrival',creator:'드니 빌뇌브',year:2016,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/x2FJsf1ElAgr63Y3PNPtJrcmpoe.jpg',description:'언어와 기억이 시간, 상실, 타인과의 연결을 바꾸는 과정을 그린 영화',editorialIntro:'외계의 언어를 배우는 일이 미래의 상실까지 사랑하는 법이 되는 작품.',tags:['기억','상실','연결'],source:'Taste Constellation'},
 {id:'fallback:film:parasite',externalId:'496243',title:'기생충',originalTitle:'Parasite',creator:'봉준호',year:2019,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',description:'가족의 생존극을 통해 계급과 사회 구조의 균열을 드러내는 영화',editorialIntro:'반지하와 대저택 사이의 계단에 한 사회의 욕망을 올려놓은 작품.',tags:['가족','사회','정체성'],source:'Taste Constellation'},
 {id:'fallback:anime:lain',externalId:'339',title:'Serial Experiments Lain',creator:'나카무라 류타로',year:1998,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx339-xF2wp1NQuQ4r.png',description:'네트워크와 자아의 경계가 무너지는 지점에서 정체성과 연결을 묻는 애니메이션',editorialIntro:'인터넷에 접속할수록 내가 누구인지 로그아웃되는 작품.',tags:['기술','정체성','연결'],source:'Taste Constellation'},
 {id:'fallback:anime:ghost-in-the-shell',externalId:'43',title:'공각기동대',originalTitle:'GHOST IN THE SHELL: Koukaku Kidoutai',creator:'오시이 마모루',year:1995,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx43-Y6EjeEMM14dj.png',description:'기계화된 신체와 기억 속에서 인간 정체성과 윤리의 경계를 묻는 애니메이션',editorialIntro:'몸을 갈아 끼울 수 있는 시대에 영혼만은 어디에 사는지 추적하는 작품.',tags:['기술','정체성','윤리'],source:'Taste Constellation'},
 {id:'fallback:anime:angels-egg',externalId:'885',title:'천사의 알',originalTitle:'Tenshi no Tamago',creator:'오시이 마모루',year:1985,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx885-UqlerD6tJKxs.png',description:'침묵과 폐허의 이미지로 믿음, 상실, 초월을 응시하는 애니메이션',editorialIntro:'깨지면 믿음도 사라질 것 같은 알 하나로 폐허 전체를 숨 쉬게 하는 작품.',tags:['상실','초월','고독'],source:'Taste Constellation'},
 {id:'fallback:anime:gunbuster',externalId:'949',title:'건버스터',originalTitle:'Top wo Nerae! GunBuster',creator:'안노 히데아키',year:1988,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx949-LDCFxDufSwTQ.png',description:'성장과 희생, 시간의 단절을 거대한 우주 서사에 담은 애니메이션',editorialIntro:'우주를 구한 몇 분이 지구의 수천 년이 되는, 성장의 값을 시간으로 치르는 작품.',tags:['성장','상실','연결'],source:'Taste Constellation'},
 {id:'fallback:book:never-let-me-go',title:'나를 보내지 마',creator:'가즈오 이시구로',year:2005,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=CAFDEAAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'복제된 아이들의 성장과 사랑을 통해 존재와 죽음, 운명과 선택을 묻는 소설',editorialIntro:'빌려 쓴 인생에서도 사랑만큼은 자기 것이 될 수 있는지 묻는 작품.',tags:['성장','사랑','존재','운명'],source:'Taste Constellation'},
 {id:'fallback:book:left-hand-darkness',title:'어둠의 왼손',creator:'어슐러 K. 르 귄',year:1969,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=r1_PEAAAQBAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'낯선 행성에서 신체와 정체성, 권력과 관계의 경계를 탐구하는 소설',editorialIntro:'성별이 계절처럼 바뀌는 별에서 고정된 편견이 더 낯선 생물이 되는 작품.',tags:['정체성','신체','권력','관계'],source:'Taste Constellation'},
 {id:'fallback:book:beloved',title:'빌러비드',creator:'토니 모리슨',year:1987,mediaType:'BOOK',posterUrl:'https://books.google.com/books/content?id=LKUN0AEACAAJ&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',description:'가족을 지키려던 선택 뒤의 죄책감과 기억, 상실을 마주하는 소설',editorialIntro:'묻어 둔 과거가 문을 두드리며 돌아와 가족의 밥상에 앉는 작품.',tags:['가족','죄책감','기억','상실'],source:'Taste Constellation'},
 {id:'fallback:film:eternal-sunshine',externalId:'38',title:'이터널 선샤인',originalTitle:'Eternal Sunshine of the Spotless Mind',creator:'미셸 공드리',year:2004,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/5MwkWH9tYHv3mV9OdYTMR5qreIz.jpg',description:'사랑이 끝난 뒤 기억을 지우며 상실과 꿈, 현실의 경계를 헤매는 영화',editorialIntro:'사랑을 지우는 수술대 위에서 헤어진 마음이 다시 도망치기 시작하는 작품.',tags:['사랑','기억','상실','꿈'],source:'Taste Constellation'},
 {id:'fallback:film:2001',externalId:'62',title:'2001 스페이스 오디세이',originalTitle:'2001: A Space Odyssey',creator:'스탠리 큐브릭',year:1968,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/ve72VxNqjGM69Uky4WTo2bK6rfq.jpg',description:'우주와 기술, 인간과 비인간의 진화를 압도적인 이미지로 보여주는 영화',editorialIntro:'원숭이가 던진 뼈를 우주선까지 날려 인간의 진화를 한 번의 점프로 보여주는 작품.',tags:['우주','기술','인간','진화'],source:'Taste Constellation'},
 {id:'fallback:film:in-the-mood',externalId:'843',title:'화양연화',originalTitle:'In the Mood for Love',creator:'왕가위',year:2000,mediaType:'FILM',posterUrl:'https://image.tmdb.org/t/p/w780/iYypPT4bhqXfq1b6EnmxvRt6b2Y.jpg',description:'도시의 좁은 공간에서 사랑과 멜랑콜리, 선택하지 못한 운명을 담는 영화',editorialIntro:'좁은 복도에서 스친 두 사람이 평생 건너지 못한 문턱을 바라보는 작품.',tags:['도시','사랑','멜랑콜리','운명'],source:'Taste Constellation'},
 {id:'fallback:anime:perfect-blue',externalId:'437',title:'퍼펙트 블루',originalTitle:'PERFECT BLUE',creator:'콘 사토시',year:1997,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx437-69NMlXKFeuse.jpg',description:'스타의 정체성이 꿈과 현실, 불안과 도시적 고독 속에서 갈라지는 애니메이션',editorialIntro:'스타의 얼굴을 여러 거울에 깨뜨려 진짜 내가 어느 조각인지 묻는 작품.',tags:['정체성','꿈','불안','고독'],source:'Taste Constellation'},
 {id:'fallback:anime:paprika',externalId:'1943',title:'파프리카',originalTitle:'Paprika',creator:'콘 사토시',year:2006,mediaType:'ANIME',posterUrl:'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b1943-jMCEYL1Ixmgc.png',description:'기술이 꿈과 현실, 정체성과 기억의 경계를 무너뜨리는 애니메이션',editorialIntro:'꿈의 문이 고장 나자 잠든 욕망들이 한낮의 거리로 쏟아지는 작품.',tags:['기술','꿈','정체성','기억'],source:'Taste Constellation'},
 {id:'fallback:manga:parasite',title:'기생수',originalTitle:'寄生獣',creator:'이와아키 히토시',year:1988,mediaType:'MANGA',posterUrl:'https://upload.wikimedia.org/wikipedia/ko/d/d9/%EA%B8%B0%EC%83%9D%EC%88%98_1%EA%B6%8C_%ED%91%9C%EC%A7%80.jpg',description:'인간의 오른손에 자리 잡은 기생생물과의 공존을 통해 인간과 포식자의 경계를 묻는 만화',editorialIntro:'오른손을 빌려준 외계 생명체와 함께 인간이 정말 지구의 주인인지 되묻는 작품.',tags:['인간과 비인간','신체','공존','윤리'],source:'Taste Constellation'},
 {id:'fallback:manga:fullmetal-alchemist',title:'강철의 연금술사',originalTitle:'鋼の錬金術師',creator:'아라카와 히로무',year:2001,mediaType:'MANGA',posterUrl:'https://upload.wikimedia.org/wikipedia/ko/0/0b/%EA%B0%95%EC%B2%A0%EC%9D%98_%EC%97%B0%EA%B8%88%EC%88%A0%EC%82%AC_1%EA%B6%8C_%ED%91%9C%EC%A7%80.jpg',description:'금지된 연금술로 몸을 잃은 형제가 대가와 책임, 국가 폭력의 진실을 좇는 만화',editorialIntro:'죽은 엄마를 되돌리려다 몸을 잃은 형제가, 대가 없는 기적은 없다는 법칙과 싸우는 작품.',tags:['형제','대가','신체','국가'],source:'Taste Constellation'}
];
const PREFERRED_LITERARY_BOOKS = WORK_REFERENCES
  .filter(work => !work.searchOnly&&work.mediaType==='BOOK'&&work.recognition?.length&&work.posterUrl)
  .map(work => ({...work,id:work.id||`catalog:${canonicalIdentity(work)}`,editionVerified:true,source:'검수 카탈로그'}));
const recognitionBoost = work => work.mediaType==='BOOK'&&work.recognition?.length ? .27 : hasWorkRecognition(work) ? .16 : 0;
function compareConnectionRank(a, b) {
  return (b.similarity + b.personalization + recognitionBoost(b)) -
         (a.similarity + a.personalization + recognitionBoost(a));
}
const validTasteAnalysis=analysis=>Array.isArray(analysis?.tags)&&analysis.tags.length>0&&analysis.tags.every(tag=>tag&&typeof tag.tag==='string'&&typeof tag.category==='string'&&Number.isFinite(Number(tag.score)));
async function publicRecommendationData(payload,env,rejected=new Set){if(!payload||typeof payload!=='object'||Array.isArray(payload))return{error:'추천할 작품 정보가 올바르지 않습니다.',status:400};const source=normalizeWork(payload.work||{}),mode=['story','mood','idea','visual','deep'].includes(payload.mode)?payload.mode:'deep';if(!source.id||!source.title)return{error:'추천할 작품 정보가 올바르지 않습니다.',status:400};const sourceAnalysis=validTasteAnalysis(payload.work?.analysis)?payload.work.analysis:analyzeTaste(source,'',5),queries=[];for(const tag of sourceAnalysis.tags||[]){const seed=PUBLIC_TAG_SEEDS[tag.tag];if(seed&&!queries.includes(seed))queries.push(seed);if(queries.length===2)break}for(const seed of PUBLIC_MODE_SEEDS[mode]||PUBLIC_MODE_SEEDS.deep){if(queries.length>=3)break;if(!queries.includes(seed))queries.push(seed)}const candidates=recommendationDedupe([...PREFERRED_LITERARY_BOOKS,...PUBLIC_FALLBACK_CATALOG]).filter(recommendationReady),sourceTitle=recommendationTitleKey(source.title),filtered=candidates.filter(work=>work.id!==source.id&&!rejected.has(work.id)&&recommendationTitleKey(work.title)!==sourceTitle),category=MODE_CATEGORY[mode],modeVector=vectorValues(sourceAnalysis.tags,category),overallVector=vectorValues(sourceAnalysis.tags),ranked=filtered.map(work=>{const analysis=analyzeTaste(normalizeWork(work),'',5),shared=sourceAnalysis.tags.filter(a=>analysis.tags.some(b=>b.tag===a.tag)).sort((a,b)=>b.score-a.score),modeSimilarity=category?cosineSimilarity(modeVector,vectorValues(analysis.tags,category)):cosineSimilarity(overallVector,vectorValues(analysis.tags)),overallSimilarity=cosineSimilarity(overallVector,vectorValues(analysis.tags)),rawSimilarity=category?modeSimilarity*.72+overallSimilarity*.28:overallSimilarity,similarity=Math.max(.34,rawSimilarity),crossMedia=String(work.mediaType)!==source.media_type;return{work,shared,similarity,score:similarity+(crossMedia?.2:0)+(work.posterUrl?.02:0)+recognitionBoost(work)}}).sort((a,b)=>b.score-a.score),items=diverseRecommendations(ranked,3,source.media_type,mode).map(item=>({...item.work,similarity:Number(item.similarity.toFixed(4)),sharedTags:item.shared.slice(0,3).map(tag=>tag.tag),reason:connectionReason(source,item.shared,mode),fromWorkId:source.id,mode,persisted:false}));return{items,mode,engine:'curated-metadata-cross-media-v2',cached:false,diagnostics:{queries,candidates:filtered.length,mediaTypes:[...new Set(items.map(item=>item.mediaType))],publicFallback:true,builtInSafetyNet:true,rejected:rejected.size,catalogQualityGate:true}}}
async function publicRecommendations(payload,env,rejected=new Set){const data=await publicRecommendationData(payload,env,rejected);return data.error?json({error:data.error},data.status):json(data)}
async function recommendationsV2(request,env,rejected=new Set){const user=await currentUser(request);if(!user)return json({error:'로그인이 필요합니다.'},401);if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}if(!payload||typeof payload!=='object'||Array.isArray(payload))return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);const source=normalizeWork(payload.work||{}),mode=['story','mood','idea','visual','deep'].includes(payload.mode)?payload.mode:'deep',cacheKey=`${mode}:v2`;if(!source.id||!source.title)return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);await ensureProfile(env,user,false);const archiveRows=await supabase(env,`archive_items?user_id=eq.${encodeURIComponent(user.id)}&select=work_id,work_json&limit=500`),excluded=new Set([source.id,...(archiveRows||[]).map(row=>row.work_id),...rejected]),cached=await supabase(env,`connections?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(source.id)}&connection_type=eq.${encodeURIComponent(cacheKey)}&select=from_work_id,connection_type,reason,score,shared_tags,work_json&order=score.desc&limit=12`),cachedItems=connectionItems(cached).filter(item=>!excluded.has(item.id)).slice(0,3).map(item=>({...item,mode}));if(cachedItems.length)return json({items:cachedItems,mode,engine:'taste-vector-cross-media-v2',cached:true});const sourceAnalysis=validTasteAnalysis(payload.work?.analysis)?payload.work.analysis:analyzeTaste(source,'',5),ignoredTerms=new Set(['film','book','anime','영화','도서','애니메이션','other']),rawTerms=[source.original_title,source.title,...(source.tags||[]),...sourceAnalysis.tags.map(tag=>tag.tag)],queries=[];for(const value of rawTerms){const term=String(value||'').trim();if(term.length>1&&!ignoredTerms.has(term.toLowerCase())&&!queries.some(item=>item.toLowerCase()===term.toLowerCase()))queries.push(term);if(queries.length===2)break}if(!queries.length)queries.push(source.title);const batches=await Promise.all(queries.map(query=>recommendationSearch(query,env))),candidates=recommendationDedupe(batches.flat()),sourceTitle=recommendationTitleKey(source.title),filtered=candidates.filter(work=>!excluded.has(work.id)&&recommendationTitleKey(work.title)!==sourceTitle),category=MODE_CATEGORY[mode],modeVector=vectorValues(sourceAnalysis.tags,category),overallVector=vectorValues(sourceAnalysis.tags),ranked=filtered.map(work=>{const normalized=normalizeWork(work),analysis=analyzeTaste(normalized,'',5),shared=sourceAnalysis.tags.filter(a=>analysis.tags.some(b=>b.tag===a.tag)).sort((a,b)=>b.score-a.score),modeSimilarity=category?cosineSimilarity(modeVector,vectorValues(analysis.tags,category)):cosineSimilarity(overallVector,vectorValues(analysis.tags)),overallSimilarity=cosineSimilarity(overallVector,vectorValues(analysis.tags)),similarity=category?modeSimilarity*.72+overallSimilarity*.28:overallSimilarity,crossMedia=normalized.media_type!==source.media_type,metadataBonus=(work.posterUrl?.015:0)+(work.description?.015:0);return{work,shared,similarity,score:similarity+(crossMedia?.16:0)+(mode==='deep'&&crossMedia?.06:0)+metadataBonus}}).filter(item=>item.similarity>0).sort((a,b)=>b.score-a.score),chosen=diverseRecommendations(ranked,3,source.media_type,mode),items=chosen.map(item=>({...item.work,similarity:Number(item.similarity.toFixed(4)),sharedTags:item.shared.slice(0,3).map(tag=>tag.tag),reason:connectionReason(source,item.shared,mode),fromWorkId:source.id,mode,persisted:true}));if(items.length)await supabase(env,'rpc/save_connections',{method:'POST',body:{p_user_id:user.id,p_connections:items.map(item=>({from_work_id:source.id,to_work_id:item.id,connection_type:cacheKey,reason:item.reason,score:item.similarity,shared_tags:item.sharedTags,work_json:item}))}});return json({items,mode,engine:'taste-vector-cross-media-v2',cached:false,diagnostics:{queries,candidates:filtered.length,excludedSaved:(archiveRows||[]).length,rejected:rejected.size,mediaTypes:[...new Set(items.map(item=>item.mediaType))]}})}
async function recommendationsV3(request,env,globalRejected=new Set,allFeedback=null){let payload;try{payload=await request.clone().json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}const user=await currentUser(request),sourceId=String(payload?.work?.id||''),mode=['story','mood','idea','visual','deep'].includes(payload?.mode)?payload.mode:'deep';if(!user||!dbReady(env)||!sourceId)return publicRecommendations(payload,env,globalRejected);try{const feedback=allFeedback?(allFeedback||[]).filter(row=>row.from_work_id===sourceId&&row.connection_mode===mode):await supabase(env,`recommendation_feedback?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(sourceId)}&connection_mode=eq.${encodeURIComponent(mode)}&select=to_work_id,value`),values=new Map((feedback||[]).map(row=>[row.to_work_id,Number(row.value)])),rejected=new Set([...globalRejected,...[...values].filter(([,value])=>value===-1).map(([id])=>id)]),response=await recommendationsV2(request,env,rejected);if(!response.ok)return publicRecommendations(payload,env,rejected);let data=await response.json(),items=(data.items||[]).filter(item=>!rejected.has(item.id)).map(item=>({...item,feedback:values.get(item.id)||0}));if(!items.length){data=await publicRecommendationData(payload,env,rejected);items=(data.items||[]).map(item=>({...item,feedback:values.get(item.id)||0}))}return json({...data,items,engine:data.engine==='public-metadata-cross-media-v1'?data.engine:'taste-feedback-loop-v1',diagnostics:{...(data.diagnostics||{}),feedbackSignals:values.size,excludedByFeedback:rejected.size}})}catch(error){console.error('Personalized recommendations unavailable; using public fallback',error);return publicRecommendations(payload,env,globalRejected)}}
async function recommendationFeedback(request,env){const user=await currentUser(request);if(!user)return json({error:'로그인이 필요합니다.'},401);if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}const fromWorkId=String(payload?.fromWorkId||'').slice(0,240),toWorkId=String(payload?.toWorkId||'').slice(0,240),mode=['story','mood','idea','visual','deep'].includes(payload?.mode)?payload.mode:'deep',value=Number(payload?.value);if(!fromWorkId||!toWorkId||![1,-1].includes(value))return json({error:'추천 반응 정보가 올바르지 않습니다.'},400);await ensureProfile(env,user,false);await supabase(env,'recommendation_feedback?on_conflict=user_id,from_work_id,to_work_id,connection_mode',{method:'POST',prefer:'resolution=merge-duplicates,return=minimal',body:{user_id:user.id,from_work_id:fromWorkId,to_work_id:toWorkId,connection_mode:mode,value,updated_at:new Date().toISOString()}});if(value===-1)await supabase(env,`connections?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(fromWorkId)}&to_work_id=eq.${encodeURIComponent(toWorkId)}&connection_type=eq.${encodeURIComponent(`${mode}:v2`)}`,{method:'DELETE',prefer:'return=minimal'});return json({saved:true,value})}
async function recommendationsV4(request,env){const user=await currentUser(request);if(!user||!dbReady(env))return recommendationsV3(request,env);let feedback;try{feedback=await supabase(env,`recommendation_feedback?user_id=eq.${encodeURIComponent(user.id)}&select=from_work_id,to_work_id,connection_mode,value,shared_tags&order=updated_at.desc&limit=200`)}catch(error){console.error('Recommendation personalization unavailable; using public-safe path',error);return recommendationsV3(request,env)}const affinity=new Map,rejected=new Set;for(const row of feedback||[]){const value=Number(row.value)||0;if(value<0)rejected.add(row.to_work_id);for(const tag of Array.isArray(row.shared_tags)?row.shared_tags:[])affinity.set(tag,(affinity.get(tag)||0)+value)}const response=await recommendationsV3(request,env,rejected,feedback);if(!response.ok)return response;const data=await response.json(),items=(data.items||[]).filter(item=>!rejected.has(item.id)).map(item=>{const adjustment=Math.max(-.12,Math.min(.12,(item.sharedTags||[]).reduce((sum,tag)=>sum+(affinity.get(tag)||0)*.025,0)));return{...item,personalization:Number(adjustment.toFixed(4))}}).sort((a,b)=>(b.similarity+b.personalization)-(a.similarity+a.personalization));return json({...data,items,engine:data.engine==='public-metadata-cross-media-v1'?data.engine:'taste-feedback-personalization-v2',diagnostics:{...(data.diagnostics||{}),preferenceTags:affinity.size,globalFeedbackSignals:(feedback||[]).length}})}
// Score reviewed themes and real metadata above guessed medium defaults.
function connectionAnalysis(work,existing){
  const curated=CONNECTION_THEMES.get([work.media_type,work.release_year,work.title].join('|'))||[];
  const intro=!work.description&&searchIntros.get(editionKeyForSearch(work));
  const base=validTasteAnalysis(existing)?existing:analyzeTaste(intro?{...work,description:intro}:work,'',5);
  const tags=new Map();
  for(const name of curated){
    const entry=LEXICON.find(([tag])=>tag===name);
    if(entry)tags.set(name,{tag:name,category:entry[1],score:.93});
  }
  for(const t of base.tags){
    if(!currentEvidence(work,base,t))continue;
    const inferred=t.evidence===work.media_type||t.evidence===(work.tags||[])[0]&&!curated.includes(t.tag)&&t.tag!==t.evidence;
    if(inferred&&curated.length)continue;
    if(!tags.has(t.tag))tags.set(t.tag,{...t,score:inferred?t.score*.28:Math.min(1,t.score)});
  }
  return {...base,tags:[...tags.values()]};
}
const reviewedPool=[...bridgeWorks,...WORK_REFERENCES].filter(w=>!w.searchOnly&&w.posterUrl&&w.description&&w.creator&&w.year&&w.editorialIntro)
  .map(w=>({...w,id:w.id||`catalog:${canonicalIdentity(w)}`,editionVerified:w.mediaType==='BOOK',source:'검수 카탈로그'}))
  .filter(recommendationReady);
// Share only immutable title features. Feedback, history, exclusions, and ranking
// remain per-request, even for a warm Worker serving multiple readers.
const reviewedProfiles=new Map(reviewedPool.map(work=>{
  const normalized=normalizeWork(work),analysis=connectionAnalysis(normalized);
  const vectors=Object.fromEntries([...Object.keys(MODE_CATEGORY),'deep'].map(mode=>
    [mode,weightedVectorValues(analysis.tags,mode)]));
  return [work.id,{analysis,vectors}];
}));
const publicCandidates=connectionPool([...PREFERRED_LITERARY_BOOKS,...PUBLIC_FALLBACK_CATALOG]);
const immutableCandidateMetadata=new WeakMap(publicCandidates.map(work=>[work,normalizeWork(work)]));
function connectionPool(items){
  const pool=recommendationDedupe(items);
  const titles=new Set(pool.map(w=>w.mediaType+referenceKey(w.title)));
  for(const w of reviewedPool)if(!titles.has(w.mediaType+referenceKey(w.title)))pool.push(w);
  return pool;
}
// Taste is evidence about the *reader*, not a substitute for a connection to
// the selected work. Never learn from six-tag padding, a wish list, or a low
// score. Both sides of a match must have an editorial or lexical basis.
const tasteVocabulary=new Map(LEXICON.map(([name,category,terms])=>[name,{category,terms}]));
function supportedTasteTags(work,analysis){
  const edited=CONNECTION_THEMES.get([work.media_type,work.release_year,work.title].join('|'))||[];
  const result=new Map();
  for(const tag of edited)if(tasteVocabulary.has(tag))result.set(tag,.93);
  for(const item of Array.isArray(analysis?.tags)?analysis.tags:[]){
    if(!currentEvidence(work,analysis,item))continue;
    const word=tasteVocabulary.get(item?.tag),score=Number(item?.score);
    if(!word||item.category!==word.category||!Number.isFinite(score)||score<.5||score>1)continue;
    const evidence=String(item.evidence||'').toLowerCase();
    if(evidence.length<2||!word.terms.includes(evidence))continue;
    if(evidence===String(work.tags?.[0]||'').toLowerCase()&&evidence!==item.tag)continue;
    result.set(item.tag,Math.max(result.get(item.tag)||0,score));
  }
  return result;
}
function archiveTaste(rows,affinity){
  const weights=new Map(),counts=new Map(),seen=archiveTitleIndex([],cardKey);
  let total=0,count=0;
  // Stable order and one vote per title, including alternate provider IDs.
  for(const row of [...rows].sort((a,b)=>Number(b.rating)-Number(a.rating)||String(a.work_id).localeCompare(String(b.work_id)))){
    const raw=row.work_json,rating=Number(row.rating);
    if(row.archive_state!=='completed'||![4,5].includes(rating)||!raw?.title)continue;
    const identity=raw.media_type?toClientWork(raw):raw;
    if(!cardKey(identity.title)||seen.has(identity))continue;
    const work=raw.media_type?raw:normalizeWork(raw);
    const tags=supportedTasteTags(work,row.analysis_json);
    if(!tags.size)continue;
    seen.add(identity);
    count++;
    const vote=rating===5?1:.55;
    total+=vote;
    for(const [tag,score] of tags){
      if((affinity.get(tag)||0)<0)continue;
      weights.set(tag,(weights.get(tag)||0)+vote*score);
      counts.set(tag,(counts.get(tag)||0)+1);
    }
  }
  // Shrink thin samples towards a neutral prior; repeated independent signals
  // count more than a single default five. Dilute inconsistent histories.
  for(const [tag,weight] of weights)weights.set(tag,weight/(total+1));
  return {weights,count,counts};
}
function archiveFit(taste,tags,mode){
  if(!taste.weights.size)return null;
  const matches=[],axis=MODE_CATEGORY[mode];
  for(const [tag,score] of tags){
    const signal=taste.weights.get(tag);
    if(signal)matches.push({tag,value:signal*score*(axis&&tasteVocabulary.get(tag).category!==axis ? .65 : 1)});
  }
  matches.sort((a,b)=>b.value-a.value||a.tag.localeCompare(b.tag));
  if(!matches.length)return null;
  // Reward at most two strong matches, not the longest metadata block.
  // Keep this below the cost of a repeat exposure.
  const boost=Math.min(.26,.36*(matches[0].value+.45*(matches[1]?.value||0)));
  return boost>=.02?{tag:matches[0].tag,boost:Number(boost.toFixed(4))}:null;
}
async function recommendationStamp(user,source,mode,archiveRows,feedback,taste,sourceAnalysis){
  // Store one opaque freshness stamp on the existing per-user edge. Keeping
  // the PK unchanged avoids creating a new graph edge on every rating edit.
  const data=['edition-diversity-v129-reason-S',user.id,source.id,source.title,source.original_title,source.media_type,source.release_year||source.year,mode,
    archiveRows.map(r=>[r.work_id,r.work_json?.title,r.work_json?.original_title,r.rating,r.archive_state]).sort(),
    [...taste.weights].sort(),sourceAnalysis.tags.map(t=>[t.tag,t.category,t.score]),
    feedback.map(f=>[f.from_work_id,f.to_work_id,f.to_work_title_key,f.connection_mode,f.value,f.shared_tags]).sort()];
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
function tasteInputs(env,user,{forRanking=false}={}){
  const id=encodeURIComponent(user.id);
  const fields=forRanking?'from_work_id,to_work_id,to_work_title_key,connection_mode,':'';
  return [
    supabase(env,`recommendation_feedback?user_id=eq.${id}&select=${fields}value,shared_tags&order=updated_at.desc&limit=200`),
    supabase(env,`archive_items?user_id=eq.${id}&select=work_id,work_json,archive_state,rating,analysis_json&order=updated_at.desc&limit=500`)
  ];
}
function preferenceSignals(rows){
  const signals=new Map();
  for(const row of rows||[])for(const tag of Array.isArray(row.shared_tags)?row.shared_tags:[]){
    const current=signals.get(tag)||{tag,value:0,count:0};
    current.value+=Number(row.value)||0;
    current.count++;
    signals.set(tag,current);
  }
  return {signals,affinity:new Map([...signals].map(([tag,item])=>[tag,item.value]))};
}
function relatedObservation(a,b,mode){
  const left=motifDetails(a),right=motifDetails(b);
  if(!left||!right)return null;
  const pairs=[];
  for(const x of Object.keys(left))for(const y of Object.keys(right)){
    if(x===y||motifGroups[x][0]!==motifGroups[y][0]||left[x]===right[y])continue;
    const l=parallels.get(x)?.get(linkIdentity(a)),r=parallels.get(y)?.get(linkIdentity(b));
    if(l&&l===r)continue;
    pairs.push({left:x,right:y,tag:motifGroups[x][0],a:l||left[x],b:r||right[y],priority:Number(motifGroups[x][1]===mode)+Number(motifGroups[y][1]===mode)});
  }
  return pairs.sort((a,b)=>b.priority-a.priority)[0]||null;
}
async function recommendationsV5(request,env,context){let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}if(!payload||typeof payload!=='object'||Array.isArray(payload))return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);const source=normalizeWork(reasonModeM(payload)==='visual'?normalizeVisualSearchR10(payload.work||{}):payload.work||{}),mode=['story','mood','idea','visual','deep'].includes(payload.mode)?payload.mode:'deep';if(!source.id||!source.title)return json({error:'추천할 작품 정보가 올바르지 않습니다.'},400);
const user=await currentUser(request),sourceAnalysis=connectionAnalysis(source,payload.work?.analysis),cacheKey=`${mode}:${RECOMMENDATION_CACHE_VERSION}`,discovery=payload.scope==='discovery';
let feedback=[],archiveRows=[],cachedRows=[],userPersistence=false;
const facetExperiment=payload.facetPreview&&typeof payload.facetPreview==='object'&&!Array.isArray(payload.facetPreview);
if(facetExperiment&&(payload.scope!=='featured'||!['story','mood','idea','visual','deep'].includes(payload.mode)))return json({error:'저장 작품 접점은 선택한 연결 관점에서만 찾아볼 수 있습니다.'},400);
if(user&&dbReady(env)&&facetExperiment){
  const [votes,shelf]=await Promise.allSettled(tasteInputs(env,user,{forRanking:true}));
  if(votes.status!=='fulfilled'||shelf.status!=='fulfilled')return json({error:'저장 작품이나 숨김 목록을 확인하지 못했습니다.'},503);
  feedback=votes.value||[];archiveRows=shelf.value||[];
}else if(user&&dbReady(env)){
  // Cache availability must not decide whether vetoes and already saved
  // titles are honored. Read independently and never cache a partial profile.
  const [votes,shelf,cache,profile]=await Promise.allSettled([
    ...tasteInputs(env,user,{forRanking:true}),
    supabase(env,`connections?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(source.id)}&connection_type=eq.${encodeURIComponent(cacheKey)}&select=from_work_id,connection_type,reason,score,shared_tags,work_json&order=score.desc&limit=12`),
    ensureProfile(env,user,false)
  ]);
  feedback=votes.value||[];
  archiveRows=shelf.value||[];
  cachedRows=cache.value||[];
  userPersistence=[votes,shelf,profile].every(result=>result.status==='fulfilled');
  if(!userPersistence)console.error('Incomplete recommendation profile; skipping graph writes');
}else if(!user){archiveRows=guestTrialRows(payload,user);}
const {affinity}=preferenceSignals(feedback);
const rejected=new Set(),rejectedTitleKeys=new Set(!user&&Array.isArray(payload.trialHidden)?payload.trialHidden.slice(-30).filter(x=>typeof x==='string').map(x=>cardKey(x.slice(0,240))):[]);
for(const row of feedback)if(Number(row.value)<0){
  rejected.add(row.to_work_id);
  if(row.to_work_title_key)rejectedTitleKeys.add(cardKey(row.to_work_title_key));
}
// Exposure is ephemeral and bounded. Keep only work titles and public recommendation text.
const previousReasons=new Map();
for(const row of (Array.isArray(payload.previousReasons)?payload.previousReasons.slice(-90):[])){
  if(!Array.isArray(row)||typeof row[0]!=='string'||typeof row[1]!=='string')continue;
  const k=cardKey(row[0].slice(0,240)), reason=row[1].slice(0,500);
  if(!k||!reason)continue;
  if(!previousReasons.has(k))previousReasons.set(k,new Set());
  previousReasons.get(k).add(reason);
}
const keys=(input,limit)=>Array.isArray(input)?input.slice(-limit).filter(t=>typeof t==='string').map(t=>cardKey(t.slice(0,240))).filter(Boolean):[];
// Repeat exposure is a ranking signal, never a reason to drop a good match in a thin pool.
// A visit is different: exclude the entire reviewed title, even if its provider ID changes.
const shown=new Map(),prior=keys(payload.shown,18),exposed=new Set(keys(payload.exposed,90));
for(const key of prior)shown.set(key,(shown.get(key)||0)+1);
let continuityProjectionActive=false;
const visualRankProjectionR8=new Set();
const actualExposed=new Set(exposed),actualPreviousReasons=new Map([...previousReasons].map(([k,v])=>[k,new Set(v)]));
// P1 exact candidate reservation against real observations, never mutate stored exposure.
if((!user||userPersistence)&&Array.isArray(payload.continuityReservations)){
 const processed=new Set();
 for(const v of payload.continuityReservations.slice(-18)){
  const p=priority1Proofs.find(p=>v&&p.receipt===v.receipt&&p.mode===v.mode&&p.source===v.sourceEdition&&p.sourceIds.includes(v.source)&&p.targetIds.includes(v.target)&&creatorKeyM(p.sourceCreator)===creatorKeyM(v.sourceCreator)&&reasonTokenM(p.reason)===v.targetToken);
  if(!p||processed.has(p.receipt))continue;
  const o=priority1Replaceable.find(x=>x.source.id===v.source&&x.source.edition===p.source&&x.mode===p.mode&&x.target.id===v.displaced&&x.oldToken===v.displacedToken&&cardKey(x.target.title)===cardKey(v.displacedTitle));
  if(!o)continue;
  const k=cardKey(v.targetTitle),d=cardKey(v.displacedTitle);
  if(k!==cardKey(p.target.split('|').slice(2).join('|'))||!d||k===d||!actualPreviousReasons.get(k)?.has(v.targetToken))continue;
  const same=matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator);
  if(same){
    if(reasonModeM(payload)===p.mode||!shown.has(k)||!Array.isArray(payload.priorModes)||!payload.priorModes.includes(p.mode))continue;
    if(shown.get(k)>1)shown.set(k,shown.get(k)-1);else shown.delete(k);
    shown.set(d,(shown.get(d)||0)+1);
  }else{
    if(!actualExposed.has(k))continue;
    if(actualPreviousReasons.get(k).size<=1+(shown.get(k)||0))exposed.delete(k);
    exposed.add(d);
  }
  previousReasons.get(k)?.delete(v.targetToken);
  if(!previousReasons.get(k)?.size)previousReasons.delete(k);
  if(!previousReasons.has(d))previousReasons.set(d,new Set());
  previousReasons.get(d).add(v.displacedToken);
  // Real new title is never eligible for a repeated insertion.
  visualRankProjectionR8.add(k);
  continuityProjectionActive=true;processed.add(p.receipt);
 }
}
// R10 reservations use real observations; separate rank projection from user-facing history.
if((!user||userPersistence)&&Array.isArray(payload.continuityReservations)){
 const proof=visualFormProofsR8.find(p=>p.id==='VR04'),aliases=visualIdentityBridgesR10[proof.source],targetAliases=visualIdentityBridgesR10[proof.target];
 for(const v of payload.continuityReservations.slice(-18)){
  if(!v||v.receipt!==proof.receipt||v.mode!=='visual'||v.sourceEdition!==proof.source||creatorKeyM(v.sourceCreator)!==creatorKeyM(proof.sourceCreator)||!aliases.ids.includes(v.source)||proof.sourceIds.includes(v.source)||!targetAliases.ids.includes(v.target)||v.targetToken!==reasonTokenM(proof.reason)||typeof v.displacedToken!=='string'||!/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(v.displacedToken))continue;
  const k=cardKey(v.targetTitle),d=cardKey(v.displacedTitle);if(k!==cardKey(proof.target.split('|').slice(2).join('|'))||!d||d===k||!publicCandidates.some(w=>w.id===v.displaced&&cardKey(w.title)===d)||!actualPreviousReasons.get(k)?.has(v.targetToken))continue;
  const same=matchesVisualIdentityR10(source,proof.source,proof.sourceIds,proof.sourceCreator),other=!same;
  if(same){if(reasonModeM(payload)==='visual'||!shown.has(k)||!Array.isArray(payload.priorModes)||!payload.priorModes.includes('visual'))continue;if(shown.get(k)>1)shown.set(k,shown.get(k)-1);else shown.delete(k);shown.set(d,(shown.get(d)||0)+1);}
  else{if(!actualExposed.has(k))continue;if(actualPreviousReasons.get(k).size<=1+(shown.get(k)||0))exposed.delete(k);exposed.add(d);}
  previousReasons.get(k)?.delete(v.targetToken);if(!previousReasons.get(k)?.size)previousReasons.delete(k);if(!previousReasons.has(d))previousReasons.set(d,new Set());previousReasons.get(d).add(v.displacedToken);
  continuityProjectionActive=true;
  break;
 }
}
if(archiveRows.length&&(!user||userPersistence)&&Array.isArray(payload.continuityReservations)){
 for(const v of payload.continuityReservations.slice(-18)){
  if(!v||typeof v!=="object"||typeof v.displacedTitle!=="string"||v.displacedTitle.length>240||typeof v.displacedToken!=="string"||!/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(v.displacedToken))continue;
  const modern=typeof v.sourceEdition==="string"&&v.sourceEdition.length<=240&&typeof v.sourceCreator==="string"&&v.sourceCreator.length<=240;
  const oldProof=modern?null:personalSupplyR4Receipts.find(p=>p.receipt===v.receipt&&p.sourceIds?.includes(v.source)&&p.targetIds?.includes(v.target));
  const edition=modern?v.sourceEdition:oldProof?.source,creator=modern?v.sourceCreator:oldProof?.sourceCreator;
  if(!edition||!creator)continue;
  const ref=WORK_REFERENCES.find(w=>editionKey(w)===edition&&creatorKeyM(w.creator)===creatorKeyM(creator));
  const origin=publicCandidates.find(w=>w.id===v.source&&editionKey(w)===edition&&creatorKeyM(w.creator)===creatorKeyM(creator))||(ref&&{...ref,id:v.source});
  if(!origin||!['story','mood','idea','visual','deep','discovery'].includes(v.mode))continue;
  const priorSource=normalizeWork(origin),pool=deckPoolsCJ(priorSource).pools.get(v.mode)||[];
  const entry=personalPoolR4(priorSource,v.mode,pool).find(e=>e.proof.receipt===v.receipt&&e.work.id===v.target);
  if(!entry||v.source===source.id||editionKey(priorSource)===editionKey(source))continue;
  if(modern&&(!v.targetToken||v.targetToken!==reasonTokenM(entry.checked.reason)))continue;
  const targetKey=cardKey(v.targetTitle),displacedKey=cardKey(v.displacedTitle);
  if(!targetKey||!exposed.has(targetKey)||targetKey===displacedKey||!publicCandidates.some(w=>w.id===v.displaced&&cardKey(w.title)===displacedKey))continue;
  if(cardKey(entry.work.title)!==targetKey)continue;
  // Keep the next lens's rank context after a verified same-source VISUAL repair.
  // The user saw the new card and the earlier IDEA candidate, not its stale
  // VISUAL duplicate. Apply the counterfactual only to this ranker invocation.
  for(const p of visualFormProofsR8){
   if(!p.replaces||(mode==='visual'&&!discovery)||v.receipt!==p.replaces.originReceipt||!p.replaces.targetIds.includes(v.target)||
     !matchesVisualIdentityR10(source,p.source,p.sourceIds,p.sourceCreator)||!Array.isArray(payload.priorModes)||!payload.priorModes.includes('visual'))continue;
   const observedKey=cardKey(p.target.split('|').slice(2).join('|')),observedToken=reasonTokenM(p.reason);
   if(shown.get(observedKey)!==1||actualPreviousReasons.get(observedKey)?.size!==1||
     !actualPreviousReasons.get(observedKey).has(observedToken)||actualExposed.has(observedKey)||
     actualPreviousReasons.get(targetKey)?.size!==1||!actualPreviousReasons.get(targetKey).has(v.targetToken))continue;
   shown.delete(observedKey);
   previousReasons.delete(observedKey);
   shown.set(targetKey,(shown.get(targetKey)||0)+1);
   previousReasons.get(targetKey).add(p.replaces.reasonToken);
   visualRankProjectionR8.add(observedKey);
  }
  if(typeof v.targetToken==="string"&&/^rk1:[0-9a-f]+:[0-9a-f]+:[0-9]+$/.test(v.targetToken)&&previousReasons.get(targetKey)?.size===1&&previousReasons.get(targetKey).has(v.targetToken)){exposed.delete(targetKey);previousReasons.delete(targetKey);}
  continuityProjectionActive=true;
  exposed.add(displacedKey);
  if(!previousReasons.has(displacedKey))previousReasons.set(displacedKey,new Set());
  previousReasons.get(displacedKey).add(v.displacedToken);
 }
}
const visited=new Set([cardKey(source.title),...keys(payload.recent,10)].filter(Boolean));
const wasVisited=w=>visited.has(cardKey(w.title))||visited.has(cardKey(w.originalTitle));
const alreadySaved=archiveTitleIndex(archiveRows.map(r=>r.work_json),cardKey).has;
const sourceFeedback=new Map(feedback.filter(row=>row.from_work_id===source.id&&row.connection_mode===mode).map(row=>[row.to_work_id,Number(row.value)||0]));
const excluded=new Set([source.id,...archiveRows.map(row=>row.work_id),...rejected]);
const uncertainSourceW=!user&&!archiveRows.length&&editionKey(source)==='MANGA|2015|From the Sky'&&source.id==='googlebooks:k3EBCwAAQBAJ';
const blockedDeepAN=work=>mode==='deep'&&!discovery&&[ ['BOOK|2025|사랑해요 보물섬 남해 탐방','ANIME|2014|바라카몬'],[RISK_AQ.hold.source,RISK_AQ.hold.target] ].some(pair=>[editionKey(source),editionKey(work)].sort().join('~')===pair.sort().join('~'));
const affectedDeepAQ=mode==='deep'&&!discovery&&RISK_AQ.retained.some(x=>x.source===editionKey(source)&&x.sourceId===source.id);
const available=work=>!visualRankProjectionR8.has(cardKey(work.title))&&!blockedDeepAN(work)&&(!affectedDeepAQ||editionKey(work).split('|')[0]!==editionKey(source).split('|')[0])&&(!uncertainSourceW||!shown.has(cardKey(work.title))&&!exposed.has(cardKey(work.title)))&&!excluded.has(work.id)&&!rejectedTitleKeys.has(cardKey(work.title))&&!rejectedTitleKeys.has(cardKey(work.originalTitle))&&!wasVisited(work)&&!alreadySaved(work);
for(const candidate of publicCandidates)if(rejected.has(candidate.id))rejectedTitleKeys.add(cardKey(candidate.title));
if(reasonModeM(payload)==='visual'){const p=visualFormProofsR8.find(p=>p.id==='VR04'&&matchesVisualIdentityR10(source,p.source,p.sourceIds,p.sourceCreator));if(p&&visualIdentityBridgesR10[p.target].ids.some(id=>rejected.has(id)))rejectedTitleKeys.add(cardKey(p.target.split('|').slice(2).join('|')));}
if(facetExperiment){
 return json(personalFacetPreviewAF(source,mode,archiveRows,available,shown,exposed,previousReasons,payload.facetPreview,discovery));
}
const taste=archiveTaste(archiveRows,affinity);
const diagnostics={excludedSaved:archiveRows.length,rejected:rejected.size,preferenceTags:affinity.size,globalFeedbackSignals:feedback.length,
  archiveSignals:taste.count,archivePreferenceTags:taste.weights.size,dimensions:LEXICON.length};
const stamp=userPersistence&&!discovery&&!shown.size&&!exposed.size&&!previousReasons.size&&!keys(payload.recent,10).length
  ?await recommendationStamp(user,source,mode,archiveRows,feedback,taste,sourceAnalysis):null;
const feedbackValue=item=>Math.max(-.12,Math.min(.12,(item.sharedTags||[]).reduce((sum,tag)=>sum+(affinity.get(tag)||0)*.025,0)));
const present=(item,match)=>({...item,...(match?{archiveMatch:match}:{}),personalization:Number((feedbackValue(item)+(match?.boost||0)).toFixed(4))});
// Never let a stale deck become an additional candidate source. Contextual
// runs are still recorded as graph edges but never reused as a fresh trio.

const queries=[];for(const tag of sourceAnalysis.tags){const seed=PUBLIC_TAG_SEEDS[tag.tag];if(seed&&!queries.includes(seed))queries.push(seed);if(queries.length===2)break}if(!queries.includes(source.title))queries.push(source.title);for(const seed of PUBLIC_MODE_SEEDS[mode]||PUBLIC_MODE_SEEDS.deep){if(queries.length>=3)break;if(!queries.includes(seed))queries.push(seed)}
const sourceTitle=recommendationTitleKey(source.title),sourceModeVector=weightedVectorValues(sourceAnalysis.tags,mode),sourceOverallVector=vectorValues(sourceAnalysis.tags);
const sourceSupport=supportedTasteTags(source,sourceAnalysis);
const rank=pool=>pool
  .filter(work=>available(work)&&(!discovery||!hasWorkRecognition(work)))
  .map(work=>{
    const normalized=immutableCandidateMetadata.get(work)||normalizeWork(work);
    const profile=reviewedProfiles.get(work.id),analysis=profile?.analysis||connectionAnalysis(normalized,work._catalogAnalysis);
    const shared=sourceAnalysis.tags.filter(a=>a.score>.27&&analysis.tags.some(b=>b.tag===a.tag&&b.score>.27)).sort((a,b)=>Number(b.category===MODE_CATEGORY[mode])-Number(a.category===MODE_CATEGORY[mode])||b.score-a.score);
    const modeSimilarity=cosineSimilarity(sourceModeVector,profile?.vectors[mode]||weightedVectorValues(analysis.tags,mode));
    const overallSimilarity=cosineSimilarity(sourceOverallVector,profile?.vectors.deep||vectorValues(analysis.tags));
    const pgSimilarity=Math.max(0,Math.min(1,Number(work._catalogSimilarity)||0));
    const vectorScore=pgSimilarity?pgSimilarity*.28+modeSimilarity*.42+overallSimilarity*.30:modeSimilarity*.56+overallSimilarity*.44;
    const crossMedia=normalized.media_type!==source.media_type,metadataBonus=(work.posterUrl?.015:0)+(work.description?.015:0);
    const feedbackBoost=(sourceFeedback.get(work.id)||0)*.08+Math.max(-.12,Math.min(.12,shared.reduce((n,t)=>n+(affinity.get(t.tag)||0)*.025,0)));
    const axis=MODE_CATEGORY[mode];
    const targetSupport=supportedTasteTags(normalized,analysis);
    const strength=t=>Math.min(sourceSupport.get(t.tag)||0,targetSupport.get(t.tag)||0);
    shared.sort((a,b)=>strength(b)-strength(a));
    const supported=shared.filter(t=>strength(t)>0);
    const direct=sharedScene(source,normalized,mode);
    const motif=motifLink(source,normalized,mode);
    if(motif&&!direct){
      const a=linkIdentity(source),b=linkIdentity(normalized);
      const reviewed=editionLinks.get(editionLinkKey(a,b));
      // An adaptation sharing the very same event is not a new perspective.
      const readings=parallels.get(motif[1]);
      if(reviewed===false||(!reviewed&&readings.get(a)===readings.get(b)))return null;
    }
    // Corroborate a broader connection with two edition-specific observations
    // on the SAME theme. Never invent an event from a shared genre.
    const related=!direct&&!motif?relatedObservation(source,normalized,mode):null;
    if(editionLinks.get(editionLinkKey(linkIdentity(source),linkIdentity(normalized)))===false)return null;
    const scene=direct||motif;
    if(supported.length)shared.splice(0,shared.length,...supported);
    if(related&&!shared.some(t=>t.tag===related.tag))shared.unshift({tag:related.tag});
    if(scene&&!shared.length)shared.push({tag:scene[3]||motif?.[3]||'공통 장면'});
    if(motif&&sourceSupport.has(motif[3])&&!shared.some(t=>t.tag===motif[3]))shared.unshift({tag:motif[3]});
    // A reviewed story link should not automatically dominate visual or mood results.
    const sceneWeight=direct ? (direct[0]===mode ? .72 : mode==='deep' ? .55 : .29) : motif ? (motif[0]===mode ? .43 : .33) : 0;
    const similarity=vectorScore+(1-vectorScore)*(sceneWeight||(related?.32:0));
    const focus=axis?Math.min(2,analysis.tags.filter(t=>t.score>.5&&t.category===axis).length)*.13:0;
    const tieBreak=(stableHash([sourceTitle,mode,work.title].join('|'))%100)*.0007;
    // Score documented overlap, not the presence, length, or polish of a pair line.
    const sceneBoost=sceneWeight*.8+(direct ? .15 : 0)+(axis&&supported.some(t=>t.category===axis) ? .14 : 0);
    const relevance=sceneBoost+Math.min(3,shared.length)*.07+focus+tieBreak+(mode==='deep'?Math.min(2,supported.length)*.08:0)-(supported.length||scene?0:.35);
    const key=cardKey(work.title),times=shown.get(key)||0;
    const repeatCost=times ? Math.min(1.1,.55+times*.25) : exposed.has(key) ? .28 : 0;
    const evidence=taste.weights.size&&similarity>=.32&&shared.length
      ?[...targetSupport]:[];
    const match=archiveFit(taste,evidence,mode);
    return{work,shared,scene,motif,related,overallSimilarity,supportedCount:supported.length,pgSimilarity,repeatCost,match,evidence,similarity:Math.max(.2,similarity),score:similarity+(crossMedia?.16:0)+(mode==='deep'&&crossMedia?.06:0)+metadataBonus+feedbackBoost+relevance+recognitionBoost(work)*.52+(match?.boost||0)*2-repeatCost};
  }).filter(Boolean).sort((a,b)=>b.score-a.score);

// PC: supply exact, independently documented candidates to the existing
// personal ranker. Do not change the non-personalized engine. Eligibility is
// independent of taste; archive fit is a soft tie-break using the same rank.
// Keep an existing checked/credible card and the lead. At most one later
// weak slot may improve, without consuming another direct lens's proof.
// Preserve the ORIGINAL PC result before adding R4. New evidence may not
// compete against or displace a prior independently grounded supplement.
function personalSupplyPC(baseline){
 const prior=personalSupplyCoreR4(baseline,false);
 if(prior.some(x=>!baseline.some(y=>y.id===x.id)))return prior;
 const r4=personalSupplyCoreR4(prior,true);
 if(r4.some(x=>!baseline.some(y=>y.id===x.id)))return r4;
 return personalSupplyCoreR4(r4,"R5");
}
const roleEvidenceR6={"schema":"evidence-role-ranking-r6-dev","scope":"Independent event/choice/outcome observations; positive soft ranking only after R5 proof eligibility; source itself is not an implicit affinity vote.","roles":[{"id":"catalog:book:파리대왕:series","edition":"BOOK|1954|파리대왕","creator":"윌리엄 골딩","roles":{"group-fear-choice":"collapse","anonymity-responsibility":"collapse"},"anchor":"R5 X003/X055; island fear, Jack's mask, collective violence","sources":["https://william-golding.co.uk/books/lord-of-the-flies/","https://images.penguinrandomhouse.com/promo_image/9780399501487_5119.pdf"]},{"id":"tmdb:movie:254302","edition":"FILM|2015|하이-라이즈","creator":"벤 웨틀리","roles":{"group-fear-choice":"collapse"},"anchor":"R5 X003; lower-floor outages and class conflict","sources":["https://tv.apple.com/us/movie/high-rise/umc.cmc.1mlz498qzx40j1lmp9pyq2xbp"]},{"id":"tmdb:movie:643065","edition":"FILM|2019|더 폴","creator":"조너선 글레이저","roles":{"anonymity-responsibility":"collapse"},"anchor":"R5 X055; masked group attacking a person, director connects mob and abandonment of responsibility","sources":["https://www.theskinny.co.uk/film/news/jonathan-glazer-the-fall-bbc-two"]},{"id":"catalog:film:다크나이트:2008","edition":"FILM|2008|다크 나이트","creator":"크리스토퍼 놀런","roles":{"group-fear-choice":"refusal"},"anchor":"A19-1; threatened two ferries, vote vs refusal to trigger other boat","sources":["https://www.filmsite.org/darkknight.html","https://assets.scriptslug.com/live/pdf/scripts/the-dark-knight-2008.pdf?v=1729115013","https://www.davidbordwell.com/books/nolan-labyrinth-of-linkages-davidbordwell-190211.pdf#page=23"]},{"id":"catalog:book:제인에어:series","edition":"BOOK|1847|제인 에어","creator":"샬럿 브론테","roles":{"love-boundary":"leave-for-self-respect"},"anchor":"R5 X019; chapter 27, refuses Rochester's proposal after learning wife exists","sources":["https://www.gutenberg.org/cache/epub/1260/pg1260-images.html"]},{"id":"catalog:film:화양연화:2000","edition":"FILM|2000|화양연화","creator":"왕가위","roles":{"love-boundary":"mutual-restraint"},"anchor":"R5 X019; neighbors reenact spouses' affair but establish a boundary","sources":["https://www.criterion.com/current/posts/2494-in-the-mood-for-love-haunted-heart"]},{"id":"tmdb:movie:662724","edition":"FILM|2020|90년대생: 멜랑콜리아","creator":"M. Irfan Ramli","roles":{"bereavement-through-third-person":"bereaved-sibling-friend"},"anchor":"R5 X034; approaches late sister's close friend","sources":["https://www.netflix.com/id/title/81362656"]},{"id":"catalog:book:노르웨이의숲:series","edition":"BOOK|1987|노르웨이의 숲","creator":"무라카미 하루키","roles":{"bereavement-through-third-person":"shared-friend-loss"},"anchor":"R5 X034; Watanabe and Naoko after Kizuki's death; obligation and new future diverge","sources":["https://www.penguinrandomhouse.com/books/118720/norwegian-wood-by-haruki-murakami/readers-guide/"]},{"id":"googlebooks:Eb-fEAAAQBAJ","edition":"MANGA|2022|지. (지구의 운동에 대하여)","creator":"Uoto","roles":{"truth-against-enforced-belief":"inquiry"},"anchor":"R5 X066 exact Korean vol1; Rafau risks safe theological career to inquire into forbidden claim, no later volumes","sources":["https://books.google.com/books/about/%EC%A7%80_%EC%A7%80%EA%B5%AC%EC%9D%98_%EC%9A%B4%EB%8F%99%EC%97%90_%EB%8C%80%ED%95%98%EC%97%AC_01.html?id=Eb-fEAAAQBAJ"]},{"id":"catalog:book:1984:series","edition":"BOOK|1949|1984","creator":"조지 오웰","roles":{"truth-against-enforced-belief":"resistance-under-control"},"anchor":"R5 X066 + B01-1; edits history for party; later begins forbidden diary, not aesthetic pursuit of truth","sources":["https://www.orwellfoundation.com/the-orwell-foundation/orwell/books-by-orwell/nineteen-eighty-four/","https://www.orwellfoundation.com/wp-content/uploads/2010/09/Nineteen-Eighty-Four.pdf"]},{"id":"catalog:film:트루먼쇼:1998","edition":"FILM|1998|트루먼 쇼","creator":"피터 위어","roles":{"truth-against-enforced-belief":"autonomy-after-revelation"},"anchor":"B11-R3/B11-2; Sylvia breaks scripted role, later Truman leaves constructed world; truth is means to personal self-determination","sources":["https://www.festival-cannes.com/en/press/press-releases/the-official-poster-of-the-75th-festival-de-cannes/","https://pages.charlotte.edu/tony-jackson/wp-content/uploads/sites/304/2012/10/Televisual-Realism-The-Truman-Show.pdf#page=13","https://www.rogerebert.com/reviews/the-truman-show-1998"]}],"pairRoles":{"R5-Q0102-2":"group-fear-choice","R5-Q0087-3":"love-boundary","R5-Q0120-2":"bereavement-through-third-person","R5-Q0117-3":"anonymity-responsibility","R5-Q0412-1":"truth-against-enforced-belief"},"weights":{"sameRoleSameDirection":0.065,"sameQuestionDifferentDirection":0.025,"cap":0.1,"fourStarMultiplier":0.55},"limitations":"Role mapping is analyst interpretation, not proof individual liked the role. No unrelated/merely thematic role mapping. Full weight same mechanism/outcome; smaller contrast weight when specific question shared but outcome/purpose different. Saved source and target excluded from role voting; no claims about unseen works."};
function evidenceRoleFitR6(entry){
 const axis=roleEvidenceR6.pairRoles[entry?.proof?.id];
 if(!axis||!entry.proof.receipt.startsWith("R5-development-only:"))return {boost:0,signals:[]};
 const target=roleEvidenceR6.roles.find(r=>r.id===entry.work.id&&matchesReasonIdentityM(entry.work,r.edition,[r.id],r.creator));
 if(!target?.roles[axis])return {boost:0,signals:[]};
 const seen=new Set(),signals=[];
 for(const row of archiveRows){
  if(row.archive_state!=="completed"||![4,5].includes(Number(row.rating)))continue;
  const w=row.work_json;if(!w)continue;
  const known=roleEvidenceR6.roles.find(r=>matchesReasonIdentityM(w,r.edition,[r.id],r.creator));
  if(!known?.roles[axis]||seen.has(known.edition)||known.edition===entry.proof.source||known.edition===target.edition)continue;
  seen.add(known.edition);
  const same=known.roles[axis]===target.roles[axis];
  const value=(same?roleEvidenceR6.weights.sameRoleSameDirection:roleEvidenceR6.weights.sameQuestionDifferentDirection)*(Number(row.rating)===4?roleEvidenceR6.weights.fourStarMultiplier:1);
  signals.push({edition:known.edition,axis,relation:same?"same-direction":"contrast",value,anchor:known.anchor});
 }
 return {boost:Number(Math.min(roleEvidenceR6.weights.cap,signals.reduce((n,x)=>n+x.value,0)).toFixed(4)),signals};
}
function personalSupplyCoreR4(baseline,r4Only){
 if((taste.count<3&&r4Only!=="R5")||!archiveRows.length||baseline.length<1||user&&!userPersistence)return baseline;
 const currentMode=reasonModeM(payload),{pools}=deckPoolsCJ(source);
 const before=pools.get(currentMode)||[];const entries=r4Only?personalPoolR4(source,currentMode,before).filter(e=>e.proof.receipt.startsWith(r4Only==="R5"?"R5-development-only:":"R4-development-only:")):before;
 const fresh=w=>available(w)&&!shown.has(cardKey(w.title))&&!exposed.has(cardKey(w.title))&&!actualExposed.has(cardKey(w.title));
 const priorModes=new Set(Array.isArray(payload.priorModes)?payload.priorModes:[]);
 const entryMap=new Map(entries.filter(e=>fresh(e.work)&&!reasonWasSeenM(actualPreviousReasons.get(e.key),e.proof.reason)&&!reasonWasSeenM(actualPreviousReasons.get(e.key),e.checked.reason)).map(e=>[e.work.id,e]));
 const rankedSupply=rank([...entryMap.values()].map(e=>e.work));
 if(r4Only==="R5"){
  if(taste.count<3){
   const liked=new Set(archiveRows.filter(r=>r.archive_state==="completed"&&[4,5].includes(Number(r.rating))&&r.work_json?.title).map(r=>cardKey(r.work_json.title)));
   if(liked.size<3||![...entryMap.values()].some(e=>evidenceRoleFitR6(e).boost>0))return baseline;
  }
  for(const x of rankedSupply){x.roleFit=evidenceRoleFitR6(entryMap.get(x.work.id));x.score+=x.roleFit.boost;}
  rankedSupply.sort((a,b)=>b.score-a.score);
 }
 // The wrapper normally omits AC/AM for an archive deck. Only a supplied
 // exact receipt may opt in; never change evidence flags on existing cards.
 const displayed=x=>applyFactSafetyBX(source,[attachVerifiedReasonM(source,x,currentMode,Boolean(x._personalSupplyPC))],currentMode)[0];
 const approved=x=>x?.reasonEvidence?.status==='source-checked'&&!x.reasonEvidence.qualification;
 const guarded=x=>{const v=x._personalSupplyPC?displayed(x):attachVerifiedReasonM(source,x,currentMode,false);return approved(v)||v?.reasonEvidence?.status==='editorial-hypothesis'||Boolean(v?.reasonEvidence?.qualification)};
 const result=[...baseline],used=new Set(result.map(x=>cardKey(x.title)));
 const distinct=arr=>new Set(arr.map(x=>x.mediaType)).size;
 const crossCount=arr=>arr.filter(x=>x.mediaType!==source.media_type).length;
 const fits=arr=>distinct(arr)>=distinct(baseline)&&crossCount(arr)>=crossCount(baseline);
 // The initial ranked pool is available in every lens, even if no slot
 // is safe to change. A later proof must pass the actual public formatter.
 const candidates=[];
 for(const x of rankedSupply){
  const e=entryMap.get(x.work.id);
  const raw=present({...stripCatalogMeta(x.work),similarity:Number(x.similarity.toFixed(4)),sharedTags:x.shared.slice(0,3).map(t=>t.tag),exploratory:false,reason:e.proof.reason,connectionBasis:'pair',...(e.later?{_deckCJReceipt:e.proof.receipt}:{}),_personalSupplyPC:true,fromWorkId:source.id,mode,feedback:sourceFeedback.get(x.work.id)||0,persisted:false},x.match);
  if(x.roleFit?.boost)raw.personalization=Number(((raw.personalization||0)+x.roleFit.boost).toFixed(4));
  const rendered=displayed(raw);
  if(!approved(rendered)||rendered.reasonEvidence.receipt!==e.proof.receipt)continue;
  candidates.push({raw,e,score:x.score});
 }

 // Re-ground an identical already selected exact edition without changing
 // its position or personalization. Do not rewrite a credible old reason.
 for(let i=1;i<result.length;i++){
  const old=result[i],next=candidates.find(x=>x.raw.id===old.id&&editionKey(x.raw)===editionKey(old));
  if(next&&!guarded(old))result[i]={...old,reason:next.raw.reason,connectionBasis:'pair',_personalSupplyPC:true,...(next.raw._deckCJReceipt?{_deckCJReceipt:next.raw._deckCJReceipt}:{})};
 }
 // New titles are introduced only after the five other lenses have had
 // their opportunity. No first-card promotion. This avoids changing the
 // exposure input of a future unvisited lens.
 const finalLens=['discovery','story','mood','idea','visual','deep'].filter(m=>m!==currentMode).every(m=>priorModes.has(m));
 if(!finalLens){return result;}
 for(let i=Math.min(2,result.length);i>=1;i--){
  const old=result[i];
  if(old&&guarded(old)){continue;}
  for(const {raw,e} of candidates){
   if(used.has(e.key)){continue;}

   // Don't trade a well-matched card for a worse fit. This compares the
   // same bounded, existing archive-match signal, not explanation length.
   if(old&&!publicCandidates.some(w=>w.id===old.id&&cardKey(w.title)===cardKey(old.title)))continue;
   if(old&&(old.personalization||0)>(raw.personalization||0)+.02){continue;}
   const copy=[...result];copy[i]=old?{...raw,continuityReservation:{receipt:e.proof.receipt,source:source.id,sourceEdition:editionKey(source),sourceCreator:source.creator,mode:currentMode,target:raw.id,targetTitle:raw.title,displaced:old.id,displacedTitle:old.title,displacedToken:displayed(old)?.reasonToken||reasonTokenM(old.reason||''),targetToken:displayed(raw)?.reasonToken||reasonTokenM(raw.reason||'')}}:raw;
   if(!fits(copy)){continue;}
   return copy;
  }
 }
 return result;
}

function applyVisualEvidenceR10(baseline,{allowNew=true}={}){
 if(reasonModeM(payload)!=='visual'||user&&!userPersistence)return baseline;
 const result=[...baseline], fresh=w=>{const k=cardKey(w.title);return available(w)&&!actualExposed.has(k)&&!exposed.has(k)&&!shown.has(k)&&!actualPreviousReasons.has(k)&&!previousReasons.has(k);};
 const view=w=>applyFactSafetyBX(source,[attachVerifiedReasonM(source,w,'visual',Boolean(w._personalSupplyPC))],'visual')[0];
 const canReplace=w=>{const v=view(w);return !w.exploratory&&!v?.reasonEvidence?.qualification&&['needs-review','facet-leads'].includes(v?.reasonEvidence?.status);};
 const proof=visualFormProofsR8.find(p=>p.id==='VR04'&&matchesVisualIdentityR10(source,p.source,p.sourceIds,p.sourceCreator));
 if(!proof)return baseline;
 const targetAliases=visualIdentityBridgesR10[proof.target]?.ids||proof.targetIds;
 if(targetAliases.some(id=>rejected.has(id)||excluded.has(id)))return baseline;
 const targetIndex=result.findIndex(w=>matchesVisualIdentityR10(w,proof.target,proof.targetIds,proof.targetCreator));
 const decorate=w=>({...w,reason:proof.reason,connectionBasis:'verified-pair',_visualR8Receipt:proof.receipt});
 if(targetIndex>=0){
  const w=result[targetIndex];if(fresh(w)&&canReplace(w)&&view(decorate(w))?.reasonEvidence?.receipt===proof.receipt)result[targetIndex]=decorate(w);
  return result;
 }
 // Never broaden old fallback ranking or force a new title into a strong deck.
 // Exact search aliases can nominate the same verified comparison only in a
 // later weak slot with no new loss of diversity or protected future evidence.
 if(!allowNew||proof.sourceIds.includes(source.id)||result.length!==3)return result;
 const w=publicCandidates.find(x=>matchesVisualIdentityR10(x,proof.target,proof.targetIds,proof.targetCreator));
 if(!w||!recommendationReady(w)||!fresh(w)||result.some(x=>cardKey(x.title)===cardKey(w.title)))return result;
 const fit=rank([w])[0];if(!fit)return result;
 const seenModes=new Set(Array.isArray(payload.priorModes)?payload.priorModes:[]);
 const nextModes=['story','mood','idea','deep','discovery'].filter(m=>!seenModes.has(m));
 if(nextModes.some(m=>exactReasonM(source,w,m)))return result;
 const next=decorate(present({...stripCatalogMeta(w),similarity:Number(fit.similarity.toFixed(4)),sharedTags:fit.shared.slice(0,3).map(t=>t.tag),exploratory:false,fromWorkId:source.id,mode,feedback:sourceFeedback.get(w.id)||0,persisted:false},fit.match));
 if(view(next)?.reasonEvidence?.receipt!==proof.receipt)return result;
 const mediaCount=xs=>new Set(xs.map(x=>x.mediaType)).size,cross=xs=>xs.filter(x=>x.mediaType!==source.media_type).length;
 const slots=[2,1].filter(i=>canReplace(result[i])).sort((a,b)=>Number(view(result[a])?.reasonEvidence?.status==='facet-leads')-Number(view(result[b])?.reasonEvidence?.status==='facet-leads'));
 for(const i of slots){if((result[i].personalization||0)>(next.personalization||0)+.02)continue;const test=[...result];test[i]=next;if(mediaCount(test)<mediaCount(result)||cross(test)<cross(result))continue;test[i]={...next,continuityReservation:{receipt:proof.receipt,source:source.id,sourceEdition:proof.source,sourceCreator:proof.sourceCreator,mode:'visual',target:next.id,targetTitle:next.title,displaced:result[i].id,displacedTitle:result[i].title,displacedToken:view(result[i])?.reasonToken||reasonTokenM(result[i].reason||''),targetToken:reasonTokenM(proof.reason)}};return test;}
 return result;
}
// Trial only: exact independently rejected/held lower slot and approved fresh pair.
// Existing rank function and exposure constraints remain the sole ordering mechanism.
function applyPriority1Supply(baseline){
 const m=reasonModeM(payload);
 if(!['visual','discovery'].includes(m)||user||archiveRows.length||baseline.length!==3||shown.size||exposed.size||actualExposed.size||previousReasons.size||(payload.priorModes||[]).length)return baseline;
 const result=[...baseline];
 const oldView=w=>applyFactSafetyBX(source,[attachVerifiedReasonM(source,w,m,Boolean(w._personalSupplyPC))],m)[0];
 const availableProofs=priority1Proofs.filter(p=>p.mode===m&&matchesReasonIdentityM(source,p.source,p.sourceIds,p.sourceCreator));
 if(!availableProofs.length)return baseline;
 const {titles,pools}=deckPoolsCJ(source);
 const protectedIds=new Set(priority1Protected.filter(x=>x.source===editionKey(source)&&x.mode!==m).flatMap(x=>x.ids));
 const candidates=[];
 for(const p of availableProofs){
  const w=publicCandidates.find(w=>matchesReasonIdentityM(w,p.target,p.targetIds,p.targetCreator))||personalPoolR4(source,m,pools.get(m)||[]).find(e=>matchesReasonIdentityM(e.work,p.target,p.targetIds,p.targetCreator))?.work;
  if(!w||!recommendationReady(w)||!available(w)||protectedIds.has(w.id)||result.some(x=>cardKey(x.title)===cardKey(w.title))||m==='discovery'&&hasWorkRecognition(w))continue;
  candidates.push({w,p});
 }
 const lookup=new Map(candidates.map(x=>[x.w.id,x.p]));
 const fits=xs=>new Set(xs.map(x=>x.mediaType)).size>=new Set(baseline.map(x=>x.mediaType)).size&&xs.filter(x=>x.mediaType!==source.media_type).length>=baseline.filter(x=>x.mediaType!==source.media_type).length;
 for(const i of [1,2]){
  const old=result[i],v=oldView(old);
  if(!v||v.reasonEvidence?.qualification||!priority1Replaceable.some(x=>x.rank===i+1&&x.mode===m&&matchesReasonIdentityM(source,x.source.edition,[x.source.id],x.source.creator)&&matchesReasonIdentityM(old,[x.target.media,x.target.year,x.target.title].join('|'),[x.target.id],x.target.creator)&&v.reason===x.oldReason&&v.reasonEvidence?.status===x.oldStatus))continue;
  for(const x of rank(candidates.map(x=>x.w)).sort((a,b)=>Number(priorP1Admitted.has(lookup.get(b.work.id)?.receipt))-Number(priorP1Admitted.has(lookup.get(a.work.id)?.receipt)))){
   if(result.some(w=>cardKey(w.title)===cardKey(x.work.title)))continue;
   const p=lookup.get(x.work.id);if(!p)continue;
   const next=present({...stripCatalogMeta(x.work),similarity:Number(x.similarity.toFixed(4)),sharedTags:x.shared.slice(0,3).map(t=>t.tag),exploratory:false,fromWorkId:source.id,mode,feedback:sourceFeedback.get(x.work.id)||0,persisted:false,reason:p.reason,connectionBasis:'verified-pair',_priority1Receipt:p.receipt},x.match);
   if(oldView(next)?.reasonEvidence?.receipt!==p.receipt)continue;
   const test=[...result];test[i]=next;if(!fits(test))continue;
   result[i]={...next,continuityReservation:{receipt:p.receipt,source:source.id,sourceEdition:p.source,sourceCreator:p.sourceCreator,mode:m,target:next.id,targetTitle:next.title,displaced:old.id,displacedTitle:old.title,displacedToken:v.reasonToken,targetToken:reasonTokenM(p.reason)}};break;
  }
 }
 return result;
}
if(stamp){
  const fresh=cachedRows.filter(row=>row.work_json?._rankKey===stamp&&Array.isArray(row.work_json._rankTags))
    .sort((a,b)=>a.work_json._rankIndex-b.work_json._rankIndex);
  const cachedItems=recommendationDedupe(connectionItems(fresh)).filter(available);
  if(cachedItems.length===3&&new Set(cachedItems.map(w=>cardKey(w.title))).size===3&&cachedItems.every(item=>item.connectionBasis)){
    const items=cachedItems.map(item=>{
      const evidence=fresh.find(row=>row.work_json.id===item.id)?.work_json._rankTags||[];
      const match=archiveFit(taste,evidence,mode);
      return present({...item,exploratory:false,mode,feedback:sourceFeedback.get(item.id)||0},match);
    }).sort(compareConnectionRank);
    const supplemented=applyVisualEvidenceR10(personalSupplyPC(items));
    return json({items:supplemented,mode,scope:'featured',engine:'pgvector-catalog-feedback-v1',cached:true,
      diagnostics:{...diagnostics,pgvectorCandidates:items.length,catalogCache:true}});
  }
}
const catalog=await catalogMatches(env,sourceAnalysis,excluded,mode);
const localCandidates=[...PREFERRED_LITERARY_BOOKS,...catalog,...PUBLIC_FALLBACK_CATALOG];
let ranked=rank(catalog.length?connectionPool(localCandidates):publicCandidates);
const relevant=item=>item.similarity>=.32&&item.shared.length;
const cross=item=>item.work.mediaType!==source.media_type;
// First qualify by content, not by whether someone has already written prose.
const linkedEnough=x=>relevant(x)&&(x.scene||x.supportedCount>=2||x.supportedCount>=1&&x.similarity>=.42);
const select=(candidates)=>{
  const fresh=x=>!shown.has(cardKey(x.work.title))&&!exposed.has(cardKey(x.work.title));
  const typed=candidates.filter(x=>relevant(x)&&(x.scene||x.related));
  const trusted=typed.length||motifDetails(source)?typed:candidates.filter(linkedEnough);
  const sorted=[...trusted].sort((a,b)=>Number(Boolean(b.scene))-Number(Boolean(a.scene))||b.overallSimilarity-a.overallSimilarity||cardKey(a.work.title).localeCompare(cardKey(b.work.title)));
  const reserves=!discovery&&(shown.size||exposed.size)?new Set(sorted.filter(x=>fresh(x)&&!hasWorkRecognition(x.work)&&cross(x)).slice(0,3)):new Set();
  const unreserved=trusted.filter(x=>!reserves.has(x));
  const pool=unreserved.filter(x=>fresh(x)).length>=3?unreserved:trusted;
  const unique=list=>new Set(list.map(x=>cardKey(x.work.title))).size;
  const unseen=pool.filter(fresh),crossFresh=unseen.filter(cross);
  const eligible=unique(crossFresh)>=3?crossFresh:unique(unseen)>=3?unseen:pool;
  return diverseRecommendations(eligible.map(x=>({...x,score:x.score+(fresh(x)?6:0)})),3,source.media_type,mode);
};
let chosen=select(ranked);
const catalogFirst=chosen.length===3&&new Set(chosen.map(item=>item.work.mediaType)).size>=2;
let indexed=0;
if(!catalogFirst){
  const signal=AbortSignal.timeout(1500);
  const batches=await Promise.all(queries.map(query=>recommendationSearch(query,env,signal)));
  const external=recommendationDedupe(batches.flat());
  const result=await finishRecommendationWrite(context,persistCatalogWorks(env,[...external,...PUBLIC_FALLBACK_CATALOG]));
  indexed=result||0;
  if(external.length)ranked=rank(connectionPool([...localCandidates,...external]));
  chosen=select(ranked);
  // If a query itself has no verifiable signal (for example a blank custom
  // work), offer a clearly labelled browse slot rather than claiming affinity.
  // A known work with an exhausted pool gets a short deck, never filler.
  if(chosen.length<3&&!supportedTasteTags(source,sourceAnalysis).size){
    const used=new Set(chosen.map(item=>cardKey(item.work.title)));
    const browse=ranked.filter(item=>!item.shared.length&&!used.has(cardKey(item.work.title)));
    for(const next of diverseRecommendations(browse,3-chosen.length,source.media_type,mode)){
      chosen.push({...next,exploratory:true,similarity:0,match:null});
    }
  }
}
// Avoid returning an earlier trio in a new order in very small pools.
if(prior.length>=3&&chosen.length===3){
  const sig=list=>list.slice().sort().join('|'),previous=new Set();
  for(let i=0;i+3<=prior.length;i+=3)previous.add(sig(prior.slice(i,i+3)));
  const titles=chosen.map(x=>cardKey(x.work.title));
  if(previous.has(sig(titles))){
    const represented=ranked.filter(x=>relevant(x)&&(x.scene||x.related));
    const next=(represented.length?represented:ranked.filter(linkedEnough)).find(x=>!titles.includes(cardKey(x.work.title))&&!previous.has(sig([...titles.slice(0,2),cardKey(x.work.title)])));
    if(next)chosen[2]=next;
  }
}
// Only after the existing ranker and exclusions: replace an unsubstantiated
// card with a genuinely verified edition-to-edition comparison in this mode.
// A verified reason is never scored by its wording or length. Freshness,
// saved/hidden/recent-title vetoes, recognition and personal ordering still apply.
const activeReasonMode=reasonModeM(payload);
// Home pilot: no signed-in reader, no saved/trial taste. Keep all existing
// visit/hidden/saved/recognition vetoes. Other catalog identities are untouched.
const homeEligibleV=!user&&!archiveRows.length&&['evangelion','parasite','her'].includes(source.id);
const homeEdgesV=homeEligibleV?homeFirstEdgesV(source,activeReasonMode):[];
const homeReserveV=new Set(homeEligibleV?['deep','story','mood','idea','visual','discovery'].filter(m=>m!==activeReasonMode).flatMap(m=>homeFirstEdgesV(source,m)).map(e=>cardKey(e.target.split('|').slice(2).join('|'))):[]);
let homeLeadIdV=null;
const reservedForAnotherModeV=x=>homeReserveV.has(cardKey(x.work.title))&&(!proofFor(x)||proofFor(x).discoveryFrom);
const newlyVerified=x=>{const p=exactReasonM(source,x,activeReasonMode);return p?.receipt?.startsWith('M-independent:')&&!p.discoveryFrom;};
const approved=exactReasonCandidatesM(source,activeReasonMode).filter(newlyVerified);
const rankedKeys=new Set(ranked.map(x=>cardKey(x.work.title)));
const grounded=[...ranked,...rank(approved.filter(w=>!rankedKeys.has(cardKey(w.title))))];
const proofCacheM=new Map();const proofFor=x=>{const k=x.work.id+'|'+editionKey(x.work);if(!proofCacheM.has(k))proofCacheM.set(k,exactReasonM(source,x.work,activeReasonMode));return proofCacheM.get(k);};
const freshGrounded=x=>{
 const k=cardKey(x.work.title),p=proofFor(x);
 return !!p&&available(x.work)&&!shown.has(k)&&!exposed.has(k)&&!reasonWasSeenM(previousReasons.get(k),p.reason);
};
// Prioritize a new verified relation only over an unverified one. Preserve
// already verified cards, and keep the legacy score ordering within the group.
const coreReasonSource=WORK_REFERENCES.some(w=>!w.searchOnly&&editionKey(w)===editionKey(source));
const preserveCross=chosen.length===3&&chosen.every(cross)&&coreReasonSource;
const spare=grounded.filter(x=>newlyVerified(x.work)&&freshGrounded(x)&&(!preserveCross||cross(x))).sort((a,b)=>b.score-a.score);
const picked=new Set(chosen.map(x=>cardKey(x.work.title)));
for(const replacement of spare){
 const k=cardKey(replacement.work.title);if(picked.has(k))continue;
 if(chosen.length<3){chosen.push(replacement);picked.add(k);continue;}
 const slot=chosen.map((x,i)=>({x,i})).reverse().find(({x})=>!proofFor(x)&&!prospectiveHypothesisM(source,x,activeReasonMode));if(!slot)break;
 // A positive archive match is still a ranking signal. Do not displace a
 // personalized card with a much weaker unpersonalized one (explicit taste
 // evidence wins over editorial enthusiasm).
 if((slot.x.match?.boost||0)>(replacement.match?.boost||0)+.10)continue;
 picked.delete(cardKey(slot.x.work.title));chosen[slot.i]=replacement;picked.add(k);
}
// Do not spend a fresh, mode-specific comparison as an unsupported card in
// a different tab when the ranker has adequate replacements. Keep a shorter
// supply honest instead of suppressing candidates merely to pass the pilot.
if(homeEligibleV&&homeReserveV.size&&chosen.length===3&&chosen.some(reservedForAnotherModeV)){
 const alternates=select(ranked.filter(x=>!homeReserveV.has(cardKey(x.work.title))));
 if(alternates.length===3){
  const ids=new Set(chosen.map(x=>cardKey(x.work.title)));
  for(let i=0;i<chosen.length;i++)if(reservedForAnotherModeV(chosen[i])){
   const next=alternates.find(x=>!ids.has(cardKey(x.work.title))&&(!cross(chosen[i])||cross(x)));
   if(next){ids.delete(cardKey(chosen[i].work.title));chosen[i]=next;ids.add(cardKey(next.work.title));}
  }
 }
}
// An independently confirmed first-view comparison is an editorial lead,
// not a numerical similarity boost. The other two cards still use the ranker.
if(homeEdgesV.length&&(!chosen[0]||!proofFor(chosen[0])||proofFor(chosen[0]).discoveryFrom)){
 const pool=exactReasonCandidatesM(source,activeReasonMode).filter(w=>isHomeFirstProofV(exactReasonM(source,w,activeReasonMode)));
 const pilot=rank(pool).find(x=>freshGrounded(x)&&(!discovery||!hasWorkRecognition(x.work)));
 if(pilot){
  const k=cardKey(pilot.work.title),existing=chosen.findIndex(x=>cardKey(x.work.title)===k);
  if(existing>=0)chosen.splice(existing,1);else if(chosen.length>=3)chosen.shift();
  chosen.unshift(pilot);homeLeadIdV=pilot.work.id;
 }
}
// W: a catalog-wide exact-evidence rank safeguard. No chip-specific list:
// every exact source edition can receive a checked comparison, only when it
// replaces an unsupported slot or fills a short deck. Personal rank order is
// not touched; naturally selected exact pairs still receive their proof.
const wideEligibleW=!homeEligibleV&&!user&&!archiveRows.length;
const widePromotedW=new Set();let wideLeadIdW=null;
if(wideEligibleW){
 const modeProof=x=>catalogProofW(proofFor(x));
 const otherModes=new Set(['story','mood','idea','visual','deep'].filter(m=>m!==activeReasonMode).flatMap(m=>exactReasonEdgesM(source,m).filter(catalogProofW)).map(e=>cardKey(e.target.split('|').slice(2).join('|'))));
 const unsupported=x=>!proofFor(x)&&!prospectiveHypothesisM(source,x,activeReasonMode);
 // X: a source with a checked direct relationship should have one genuine
 // opportunity to show it before the work is consumed by a weaker hypothesis
 // in an unrelated lens. This is a source-agnostic, read-only admission rule,
 // not a hard-coded list or an explanation-length bonus.
 const directProofsX=['story','mood','idea','visual','deep'].flatMap(m=>exactReasonEdgesM(source,m).filter(catalogProofW));
 const hasPreviousProofX=directProofsX.some(e=>reasonWasSeenM(previousReasons.get(cardKey(e.target.split('|').slice(2).join('|'))),e.reason)||reasonWasSeenM(previousReasons.get(cardKey(e.target.split('|').slice(2).join('|'))),'발견의 단서 ('+modeLabelM[e.mode]+') · '+e.reason));
 const needsFirstProofX=MISSING_COVERAGE_X.has(editionKey(source))&&!hasPreviousProofX&&!chosen.some(modeProof);
 const reserveX=x=>!proofFor(x)&&(unsupported(x)||needsFirstProofX&&directProofsX.some(e=>e.mode!==activeReasonMode&&cardKey(e.target.split('|').slice(2).join('|'))===cardKey(x.work.title)));
 // Keep an exact relationship for its proper future lens rather than showing
 // the same work as an unsupported card now, but only with ample alternatives.
 if(chosen.length===3&&otherModes.size&&chosen.some(x=>otherModes.has(cardKey(x.work.title))&&reserveX(x))){
  const reserved=x=>otherModes.has(cardKey(x.work.title));const alternatives=select(ranked.filter(x=>!reserved(x)));
  if(alternatives.length===3){const inDeck=new Set(chosen.map(x=>cardKey(x.work.title)));
   for(let i=0;i<chosen.length;i++)if(reserved(chosen[i])&&reserveX(chosen[i])){
    const next=alternatives.find(x=>!inDeck.has(cardKey(x.work.title))&&(!cross(chosen[i])||cross(x)));
    if(next){inDeck.delete(cardKey(chosen[i].work.title));chosen[i]=next;inDeck.add(cardKey(next.work.title));}
   }
  }
 }
 const frontUnsupported=!chosen[0]||unsupported(chosen[0]);
 const localProof=chosen.find(x=>modeProof(x)&&freshGrounded(x));
 if(frontUnsupported&&localProof){wideLeadIdW=localProof.work.id;widePromotedW.add(wideLeadIdW);}
 // The previous S release reserved a small new-pair subset. Apply the same
 // admission rule to the complete independent ledger, at most one addition.
 if(!localProof){
  const familyRelated=x=>{const a=cardKey(source.title),b=cardKey(x.work.title);return a!==b&&Math.min(a.length,b.length)>=5&&(a.startsWith(b)||b.startsWith(a));};
  // One newly independently confirmed same-medium relation is allowed in an
  // otherwise cross-medium slate only for an audited unserved source, and only
  // in its proper direct lens. Other two cards stay cross-medium. In DEEP,
  // cross-media is still mandatory. Never change an already served W edition.
  const sameMediumX=x=>needsFirstProofX&&!discovery&&activeReasonMode!=='deep'&&/^[XY]-independent:/.test(proofFor(x)?.receipt||'')&&!proofFor(x).discoveryFrom;
  const canReplace=(old,next)=>!sameMediumX(next)||cross(next)||!cross(old)||chosen.filter(x=>x!==old&&cross(x)).length>=2;
  const eligible=rank(exactReasonCandidatesM(source,activeReasonMode)).filter(x=>modeProof(x)&&freshGrounded(x)&&(!preserveCross||cross(x)||sameMediumX(x))&&(!discovery||!hasWorkRecognition(x.work))).sort((a,b)=>Number(familyRelated(a))-Number(familyRelated(b))||Number(cross(b))-Number(cross(a))||b.score-a.score);
  const familySlot=x=>chosen.findIndex(y=>cardKey(y.work.title)===cardKey(x.work.title));
  // If an unverified different edition of the same title occupies this slate,
  // replace that card with the independently supported exact edition, not a
  // duplicate. Previously shown title families and visits remain hard vetoes.
  const best=eligible.find(x=>{const i=familySlot(x);return i<0||needsFirstProofX&&/^[XY]-independent:/.test(proofFor(x)?.receipt||'')&&!proofFor(chosen[i])&&chosen[i].work.id!==x.work.id&&canReplace(chosen[i],x)});
  if(best){
   const same=familySlot(best),slot=chosen.map((x,i)=>({x,i})).reverse().find(({x})=>unsupported(x)&&canReplace(x,best));
   if(same>=0){chosen[same]=best;widePromotedW.add(best.work.id);}
   else if(chosen.length<3&&(!sameMediumX(best)||cross(best)||chosen.filter(cross).length>=2)){chosen.push(best);widePromotedW.add(best.work.id);}
   else if(slot){chosen[slot.i]=best;widePromotedW.add(best.work.id);}
   else if(needsFirstProofX&&!proofFor(best).discoveryFrom){
    // A real independently checked comparison can replace a lower-priority
    // unverified hypothesis, never an already checked pair or a personalized
    // card. Keep the other two recommendations; do not reduce an already thinner
    // cross-media slate, and preserve at least two cross-media items when
    // replacing a cross-media item with a same-medium comparison.
    const weaker=chosen.map((x,i)=>({x,i})).reverse().find(({x})=>!proofFor(x)&&(!cross(x)||cross(best)||sameMediumX(best))&&canReplace(x,best));
    if(weaker){chosen[weaker.i]=best;widePromotedW.add(best.work.id);}
   }
   if(widePromotedW.has(best.work.id)&&(frontUnsupported||needsFirstProofX))wideLeadIdW=best.work.id;
  }
 }
}
// AC first slot policy: work-wide, exact mode evidence, not a hard-coded
// evaluation/source list. Maintain all existing save/visit/hide/recognition
// constraints and the other two viable cards. Personal rankings stay intact.
const acEligible=wideEligibleW;
let leadAC=null;const promotedAC=new Map();
if(acEligible){
 const freshTitle=w=>available(w)&&!shown.has(cardKey(w.title))&&!exposed.has(cardKey(w.title));
 const availableProof=(w,m)=>{const p=exactReasonAC(source,w,m);return p&&freshTitle(w)&&!reasonWasSeenM(previousReasons.get(cardKey(w.title)),p.reason)?p:null;};
 const pools=new Map(directModesAC.map(m=>[m,checkedCandidatesAC(source,m).filter(w=>availableProof(w,m)&&(m!=='deep'||w.mediaType!==source.media_type)).sort((a,b)=>Number(b.mediaType!==source.media_type)-Number(a.mediaType!==source.media_type)||String(a.id).localeCompare(String(b.id)))]));
 const allocation=allocateDirectTitlesAC(pools);
 const reservedElsewhere=w=>{const owner=allocation.owners.get(cardKey(w.title));return !!owner&&owner!==activeReasonMode};
 const otherDirectTitles=new Set(directModesAC.filter(m=>m!==activeReasonMode).flatMap(m=>pools.get(m).map(w=>cardKey(w.title))));
 const protectOther=w=>reservedElsewhere(w)||!discovery&&otherDirectTitles.has(cardKey(w.title));
 const proof=x=>x&&!x.exploratory&&availableProof(x.work,activeReasonMode);
 const direct=x=>{const p=proof(x);return p&&!p.discoveryFrom?p:null};
 const crossCount=items=>items.filter(cross).length;
 const canSwap=(index,next)=>{
  if(!chosen[index])return true;
  const copy=chosen.map((x,i)=>i===index?next:x),minCross=Math.min(2,crossCount(chosen));
  return crossCount(copy)>=minCross&&(chosen.length<2||new Set(chosen.map(x=>x.work.mediaType)).size<2||new Set(copy.map(x=>x.work.mediaType)).size>=2);
 };
 // An unrelated provisional card must not spend a scarce checked direct
 // pair reserved for a different lens if a fresh substitute already exists.
 for(let i=0;i<chosen.length;i++){
  const current=chosen[i];
  if(!protectOther(current.work)||direct(current))continue;
  const next=ranked.find(x=>linkedEnough(x)&&freshTitle(x.work)&&!protectOther(x.work)&&(!cross(current)||cross(x))&&!chosen.some(y=>cardKey(y.work.title)===cardKey(x.work.title))&&canSwap(i,x));
  if(next)chosen[i]=next;
 }
 // Only exact checked associations qualify for the editorial lead, under
 // the mode's direct receipt; in discovery a borrowed lens may be used only
 // when its title is not reserved for another mode.
 const permitted=x=>{const p=proof(x);return p&&(!discovery?!p.discoveryFrom:(!p.discoveryFrom||!reservedElsewhere(x.work)))&&(!discovery||!hasWorkRecognition(x.work))&&(activeReasonMode!=='deep'||cross(x))&&(!reservedElsewhere(x.work)||!!direct(x));};
 const orderScore=x=>x.similarity+(x.match?.boost||0)+recognitionBoost(x.work);
 const currentLead=chosen.find(x=>x.work.id===wideLeadIdW)||[...chosen].sort((a,b)=>orderScore(b)-orderScore(a))[0];
 const reserved=allocation.byMode.get(activeReasonMode);
 const leadPool=rank(checkedCandidatesAC(source,activeReasonMode)).filter(permitted).sort((a,b)=>Number(cross(b))-Number(cross(a))||Number(cardKey(b.work.title)===reserved)-Number(cardKey(a.work.title)===reserved)||b.score-a.score);
 let best=permitted(currentLead)?currentLead:chosen.filter(permitted).sort((a,b)=>orderScore(b)-orderScore(a))[0];
 if(!best&&leadPool.length){
  for(const item of leadPool){
   const family=chosen.findIndex(x=>cardKey(x.work.title)===cardKey(item.work.title));
   // Keep all checked cards already present; a title alias with no exact
   // receipt can be replaced by its authenticated candidate edition.
   if(family>=0){if(!proof(chosen[family])&&canSwap(family,item)){chosen[family]=item;best=item;break}continue;}
   if(chosen.length<3){chosen.push(item);best=item;break;}
   const replace=chosen.map((x,i)=>({x,i})).filter(({x,i})=>!proof(x)&&canSwap(i,item)).sort((a,b)=>orderScore(a.x)-orderScore(b.x))[0];
   if(replace){chosen[replace.i]=item;best=item;break;}
  }
 }
 if(best&&permitted(best)){leadAC=best.work.id;promotedAC.set(leadAC,proof(best));}
 // A natural exact candidate need not earn a numerical score bonus. Don't
 // revive a repeated reason or replace a prior known checked comparison.
 for(const item of chosen){const p=proof(item);if(p&&permitted(item)&&!promotedAC.has(item.work.id))promotedAC.set(item.work.id,p);}
}
// Ordinary supplement: AM/AN direct modes; AP independently reviewed DISCOVERY only.
// Never for a signed-in or trial archive, the home pilot or v130 preview.
// Keep any existing exact lead and do not consume an already displayed title.
// CA: a prior wide lead must still be in the actual selected slate to protect it.
if(acEligible&&!leadAC&&!chosen.some(x=>x.work.id===wideLeadIdW)&&!chosen.some(x=>!x.exploratory&&exactReasonAC(source,x.work,activeReasonMode))){
 const fresh=w=>available(w)&&!shown.has(cardKey(w.title))&&!exposed.has(cardKey(w.title));
 const proof=x=>x&&!x.exploratory&&(exactReasonAM(source,x.work,activeReasonMode)||(restoreIds.has(x.work.id)?exactRestorableBY(source,x.work,activeReasonMode):null));
 const protect=new Set(directModesAC.filter(m=>m!==activeReasonMode).flatMap(m=>directEdgesAC(source,m)).map(p=>cardKey(p.target.split('|').slice(2).join('|'))));
 const canSwap=(index,next)=>{
  const copy=chosen.map((x,i)=>i===index?next:x),minimum=Math.min(2,chosen.filter(cross).length);
  return copy.filter(cross).length>=minimum&&(chosen.length<2||new Set(chosen.map(x=>x.work.mediaType)).size<2||new Set(copy.map(x=>x.work.mediaType)).size>=2);
 };
 const priorRestore=checkedCandidatesAM(source,activeReasonMode,false,false,true).filter(w=>!exactReasonAM(source,w,activeReasonMode)&&!chosen.some(x=>cardKey(x.work.title)===cardKey(w.title)));
 const restoreIds=new Set(priorRestore.map(w=>w.id));
 const pool=rank([...priorRestore,...checkedCandidatesAM(source,activeReasonMode)]).filter(x=>{
  const p=proof(x),k=cardKey(x.work.title);return p&&fresh(x.work)&&!protect.has(k)&&!reasonWasSeenM(previousReasons.get(k),p.reason)&&!(restoreIds.has(x.work.id)&&p.receipt?.startsWith('BY-independent:')&&(previousReasons.get(k)?.has(p.priorToken)||reasonWasSeenM(previousReasons.get(k),p.oldReason)))&&(activeReasonMode!=='deep'||cross(x))&&!(discovery&&/^(?:BP|BR|BU|CA|BZ|CB|CD|CE|CF|CG)-independent:/.test(p.receipt||'')&&hasWorkRecognition(x.work));
 }).sort((a,b)=>Number(restoreIds.has(b.work.id))-Number(restoreIds.has(a.work.id))||Number(cross(b))-Number(cross(a))||Number(chosen.some(x=>cardKey(x.work.title)===cardKey(b.work.title)))-Number(chosen.some(x=>cardKey(x.work.title)===cardKey(a.work.title)))||b.score-a.score);
 for(const candidate of pool){
  const family=chosen.findIndex(x=>cardKey(x.work.title)===cardKey(candidate.work.title));
  if(family>=0){if(!canSwap(family,candidate))continue;chosen[family]=candidate;}
  else if(chosen.length<3)chosen.push(candidate);
  else{
   const replace=chosen.map((x,i)=>({x,i})).filter(({x,i})=>!exactReasonAC(source,x.work,activeReasonMode)&&(!restoreIds.has(candidate.work.id)||!promotedAC.has(x.work.id)&&!proofFor(x)&&!exactReasonAM(source,x.work,activeReasonMode))&&canSwap(i,candidate)).sort((a,b)=>a.x.score-b.x.score)[0];
   if(!replace)continue;chosen[replace.i]=candidate;
  }
  leadAC=candidate.work.id;promotedAC.set(leadAC,proof(candidate));break;
 }
}
// A reviewed reference or identity warning is not an exact bilateral check.
// A new independently checked exact alternative may replace that *qualified*
// lead only; all existing genuinely verified first cards remain protected.
if(acEligible){
 const current=chosen.find(x=>x.work.id===(leadAC||wideLeadIdW));
 if(current&&!current.exploratory){
  const prior=promotedAC.get(current.work.id)||proofFor(current)||exactReasonAC(source,current.work,activeReasonMode);
  const qualified=prior?qualifiedProofViewAV(source,current.work,activeReasonMode,prior)?.qualification:null;
  if(qualified&&prior?.receipt){
   const protectedTitles=new Set(directModesAC.filter(m=>m!==activeReasonMode).flatMap(m=>directEdgesAC(source,m)).map(e=>cardKey(e.target.split('|').slice(2).join('|'))));
   const i=chosen.indexOf(current);
   for(const candidate of rank(checkedCandidatesAM(source,activeReasonMode,true))){
    const p=exactReasonAM(source,candidate.work,activeReasonMode),old=p?.qualifiedPrior,k=cardKey(candidate.work.title);
    if(!old||old.source!==editionKey(source)||old.sourceId!==source.id||old.sourceCreator!==source.creator||old.mode!==activeReasonMode||old.target!==editionKey(current.work)||old.targetId!==current.work.id||old.targetCreator!==current.work.creator||old.receipt!==prior.receipt||old.status!==qualified.status)continue;
    if(!available(candidate.work)||shown.has(k)||exposed.has(k)||protectedTitles.has(k)||chosen.some((x,j)=>j!==i&&cardKey(x.work.title)===k)||reasonWasSeenM(previousReasons.get(k),p.reason)||(activeReasonMode==='deep'&&!cross(candidate))||(discovery&&hasWorkRecognition(candidate.work)))continue;
    const swapped=chosen.map((x,j)=>j===i?candidate:x);
    if(swapped.filter(cross).length<Math.min(2,chosen.filter(cross).length)||chosen.length>=2&&new Set(chosen.map(x=>x.work.mediaType)).size>=2&&new Set(swapped.map(x=>x.work.mediaType)).size<2)continue;
    chosen[i]=candidate;promotedAC.delete(current.work.id);leadAC=candidate.work.id;promotedAC.set(leadAC,p);break;
   }
  }
 }
}
// BV: specific independently compared DEEP alternatives. Keep old strict lead
// and all previously checked cards. A new strict lead may replace priority only
// when the OLD actual relation itself was independently semantically partial,
// not simply because two works share print/screen family or a link was down.
if(acEligible&&!discovery&&activeReasonMode==='deep'){
 const current=chosen.find(x=>x.work.id===(leadAC||wideLeadIdW));
 if(current&&!current.exploratory){
  const prior=promotedAC.get(current.work.id)||proofFor(current)||exactReasonAC(source,current.work,activeReasonMode)||exactReasonAM(source,current.work,activeReasonMode);
  const view=prior&&qualifiedProofViewAV(source,current.work,activeReasonMode,prior);
  if(prior?.receipt&&view&&!view.qualification){
   const protectedTitles=new Set(directModesAC.filter(m=>m!==activeReasonMode).flatMap(m=>directEdgesAC(source,m)).map(e=>cardKey(e.target.split('|').slice(2).join('|'))));
   for(const candidate of rank(checkedCandidatesAM(source,activeReasonMode,false,true))){
    const p=exactReasonAM(source,candidate.work,activeReasonMode),old=p?.qualityPrior,k=cardKey(candidate.work.title);
    if(!old||old.source!==editionKey(source)||old.sourceId!==source.id||old.sourceCreator!==source.creator||old.mode!==activeReasonMode||old.target!==editionKey(current.work)||old.targetId!==current.work.id||old.targetCreator!==current.work.creator||old.receipt!==prior.receipt||old.reason!==view.reason)continue;
    if(!cross(candidate)||!available(candidate.work)||shown.has(k)||exposed.has(k)||protectedTitles.has(k)||chosen.some(x=>cardKey(x.work.title)===k)||reasonWasSeenM(previousReasons.get(k),p.reason))continue;
    const currentIndex=chosen.indexOf(current),minCross=Math.min(2,chosen.filter(cross).length),hasDiverse=new Set(chosen.map(x=>x.work.mediaType)).size>=2;
    const canSwap=i=>{const copy=chosen.map((x,j)=>i===j?candidate:x);return copy.filter(cross).length>=minCross&&(!hasDiverse||new Set(copy.map(x=>x.work.mediaType)).size>=2)};
    const weak=chosen.map((x,i)=>({x,i})).filter(({x,i})=>x!==current&&!promotedAC.has(x.work.id)&&!proofFor(x)&&!exactReasonAC(source,x.work,activeReasonMode)&&!exactReasonAM(source,x.work,activeReasonMode)&&canSwap(i)).sort((a,b)=>a.x.score-b.x.score)[0];
    if(chosen.length<3)chosen.push(candidate);
    else if(weak)chosen[weak.i]=candidate;
    else if(old.upgrade&&canSwap(currentIndex)){chosen[currentIndex]=candidate;promotedAC.delete(current.work.id);}
    else continue;
    promotedAC.set(candidate.work.id,p);
    if(old.upgrade)leadAC=candidate.work.id;
    else leadAC=current.work.id;
    break;
   }
  }
 }
}

const usedLenses=new Set(),directReasons=new Set(),usedTitles=new Set();
function compose(item){
  let reason,basis;
  const newProof=promotedAC.get(item.work.id);if(newProof)return {reason:newProof.reason,basis:'pair'};
  const verified=proofFor(item);if(verified&&(newlyVerified(item.work)||item.work.id===homeLeadIdV&&isHomeFirstProofV(verified)||widePromotedW.has(item.work.id)&&catalogProofW(verified))&&!item.exploratory){if(reasonWasSeenM(previousReasons.get(cardKey(item.work.title)),verified.reason))return null;return {reason:verified.reason,basis:'pair'};}
  if(item.exploratory)return {reason:'공통 주제를 확인하기 어려워 둘러볼 작품을 제안합니다.',basis:'browse'};
  let scene=item.scene;
  const sourceId=linkIdentity(source),targetId=linkIdentity(item.work);
  if(scene||item.related){
    reason=pairLine(source,item.work)||comparisonFor(source,item.work);basis='pair';
    if(!reason&&scene&&!scene[3]&&!directReasons.has(scene)){reason=scene[2];basis='scene';directReasons.add(scene)}
    if(!reason&&item.related){reason=item.related.a+'. '+item.related.b+'.';basis='parallel'}
    if(!reason&&item.motif){reason=parallelReading(item.motif,usedLenses);basis='parallel'}
  }
  if(!reason){reason=readingLens(item,source,usedLenses);basis=item.scene?'scene':'theme'}
  if(basis==='parallel'){
    const [first,...tail]=reason.split('. ');
    // Context is already on screen: don't repeat the same source sentence
    // three times. Keep the distinct, verified target observation.
    if(tail.length&&usedLenses.has('sentence:'+first)){
      const anchor=item.related?motifDetails(source)?.[item.related.left]:item.motif?.[4];
      if(anchor)reason=anchor+' / '+tail.join('. ');
    }
    usedLenses.add('sentence:'+first);
  }
  const old=new Set([...(previousReasons.get(cardKey(item.work.title))||[]),...(actualPreviousReasons.get(cardKey(item.work.title))||[])]);
  if(!reasonWasSeenM(old,reason))return {reason,basis};
  // Only another documented pair of observations counts as a changed lens.
  const left=motifDetails(source)||{},right=motifDetails(item.work)||{};
  for(const k of Object.keys(left)){
    if(!right[k]||left[k]===right[k])continue;
    if(k===item.motif?.[1]||k===item.related?.left)continue;
    const readings=parallels.get(k),a=readings?.get(sourceId),b=readings?.get(targetId);
    if(!a||!b||a===b||reasonWasSeenM(old,a+'. '+b+'.'))continue;
    return {reason:a+'. '+b+'.',basis:'parallel'};
  }
  // A second independently sourced detail on either side also changes the
  // perspective, provided the two edition facts support the same theme.
  const rel=item.related,k0=item.motif?.[1],originalA=rel?left[rel.left]:left[k0],originalB=rel?right[rel.right]:right[k0];
  for(const x of Object.keys(left))for(const y of Object.keys(right)){
    if(motifGroups[x][0]!==motifGroups[y][0]||left[x]===right[y]||(left[x]===originalA&&right[y]===originalB))continue;
    const a=parallels.get(x)?.get(sourceId),b=parallels.get(y)?.get(targetId);
    if(a&&b&&a!==b&&!reasonWasSeenM(old,a+'. '+b+'.'))return {reason:a+'. '+b+'.',basis:'parallel'};
  }
  return null;
}
const baseItems=[],byId=new Map();
const admit=item=>{
  const k=cardKey(item.work.title);
  if(usedTitles.has(k))return;
  const copy=compose(item);if(!copy)return;
  usedTitles.add(k);byId.set(item.work.id,item);
  baseItems.push({...stripCatalogMeta(item.work),similarity:Number(item.similarity.toFixed(4)),
    sharedTags:item.shared.slice(0,3).map(tag=>tag.tag),exploratory:Boolean(item.exploratory),reason:copy.reason,connectionBasis:copy.basis,
    fromWorkId:source.id,mode,feedback:sourceFeedback.get(item.work.id)||0});
};
for(const x of chosen)admit(x);
if(baseItems.length<chosen.length){
  // A repeated card with no new evidence is replaced, never padded by talk.
  const backups=ranked.filter(x=>linkedEnough(x)&&(!motifDetails(source)||x.scene||x.related)).sort((a,b)=>Number(!previousReasons.has(cardKey(b.work.title)))-Number(!previousReasons.has(cardKey(a.work.title)))||Number(cross(b))-Number(cross(a))||b.score-a.score);
  for(const x of backups){if(baseItems.length>=3)break;admit(x)}
}
let persisted=false;
if(userPersistence&&!discovery&&baseItems.length&&!baseItems.some(item=>item.exploratory)&&!continuityProjectionActive){
  try{
    await supabase(env,'rpc/save_connections',{method:'POST',body:{p_user_id:user.id,
      // Keep only public candidate features so a warm hit can reproduce
      // catalog-only evidence. Never persist the reader profile or explanation.
      p_connections:baseItems.map((item,i)=>({from_work_id:source.id,to_work_id:item.id,connection_type:cacheKey,
        reason:item.reason,score:item.similarity,shared_tags:item.sharedTags,work_json:{...item,
          _rankKey:stamp,_rankTags:stamp?byId.get(item.id).evidence:[],_rankIndex:i}}))}});
    persisted=true;
  }catch(error){console.error('Catalog recommendation graph persistence unavailable',error)}
}
const items=baseItems.map((item,i)=>present({...item,persisted},byId.get(item.id).match)).sort(compareConnectionRank);
const leadIndexV=homeLeadIdV?items.findIndex(item=>item.id===homeLeadIdV):-1;if(leadIndexV>0)items.unshift(items.splice(leadIndexV,1)[0]);
const leadIndexW=wideLeadIdW?items.findIndex(item=>item.id===wideLeadIdW):-1;if(leadIndexW>0)items.unshift(items.splice(leadIndexW,1)[0]);
const leadIndexAC=leadAC?items.findIndex(item=>item.id===leadAC):-1;if(leadIndexAC>0)items.unshift(items.splice(leadIndexAC,1)[0]);
// CJ: enrich positions 2/3 only, without changing the existing leading card,
// the actual previously selected checked cards, or personalized/preview decks.
// Later eligibility uses the same ranked candidates and exclusions, not prose.
if(!user&&!archiveRows.length&&items.length){
 const {pools,titles}=deckPoolsCJ(source);
 const currentMode=activeReasonMode;
 // Avoid changing exposure context before an as-yet-unserved lens that has
 // several genuine competing verified first candidates. A future first lead
 // must not be re-ordered by our lower-slot enrichment. Once that lens has
 // actually shown a documented comparison, further enrichment is allowed.
 const competingFuture=[...pools].some(([m,entries])=>m!==currentMode&&entries.filter(x=>!x.later&&!shown.has(x.key)&&!exposed.has(x.key)&&available(x.work)).length>1&&!entries.filter(x=>!x.later).some(x=>reasonWasSeenM(previousReasons.get(x.key),x.proof.reason)||reasonWasSeenM(previousReasons.get(x.key),x.checked.reason)));
 // BY is a historically recovered proof route. Even a single as-yet-unseen
 // restored comparison can disappear if earlier context chooses its title
 // merely as an unrelated hypothesis. Give that pending lens its chance.
 const unservedRestore=directModesAC.some(m=>m!==currentMode&&restorableEdgesBY(source,m).some(p=>{const k=cardKey(p.target.split('|').slice(2).join('|'));return !shown.has(k)&&!exposed.has(k)&&!previousReasons.get(k)?.has(p.priorToken)&&!reasonWasSeenM(previousReasons.get(k),p.reason)}));
 const otherTitles=new Set([...titles].filter(([m])=>m!==currentMode).flatMap(([,v])=>[...v]));
 const proofByKey=new Map((pools.get(currentMode)||[]).map(x=>[x.key,x]));
 const freshCJ=w=>available(w)&&!shown.has(cardKey(w.title))&&!exposed.has(cardKey(w.title));
 const protectedCJ=w=>otherTitles.has(cardKey(w.title));
 const alreadyCJ=w=>items.some(x=>cardKey(x.title)===cardKey(w.title));
 const shownProofCJ=x=>{const a=attachVerifiedReasonM(source,x,currentMode,true);return applyFactSafetyBX(source,[a],currentMode)[0]?.reasonEvidence?.status==='source-checked'};
 const candidateCJ=rank([...proofByKey.values()].filter(x=>freshCJ(x.work)&&!protectedCJ(x.work)&&!alreadyCJ(x.work)&&!reasonWasSeenM(previousReasons.get(x.key),x.proof.reason)&&!reasonWasSeenM(previousReasons.get(x.key),x.checked.reason)).map(x=>x.work));
 // Re-ground an already displayed identical edition in slot 2/3 if the
 // complete independent proof actually exists. This is not a badge upgrade:
 // it retains the exact title, and stores the real two-sided reason/citations.
 for(let i=1;i<items.length&&!unservedRestore;i++){
  const x=items[i],entry=proofByKey.get(cardKey(x.title));
  if(!entry||shownProofCJ(x)||entry.work.id!==x.id||!freshCJ(entry.work)||reasonWasSeenM(previousReasons.get(entry.key),entry.proof.reason)||reasonWasSeenM(previousReasons.get(entry.key),entry.checked.reason))continue;
  const copy={...x,reason:entry.proof.reason,connectionBasis:'pair',...(entry.later?{_deckCJReceipt:entry.proof.receipt}:{})};
  if(shownProofCJ(copy))items[i]=copy;
 }
 const fitsCJ=(arr,index,next)=>{
  const copy=arr.map((x,i)=>i===index?next:x),minimum=Math.min(2,arr.filter(x=>x.mediaType!==source.media_type).length);
  return copy.filter(x=>x.mediaType!==source.media_type).length>=minimum&&(arr.length<2||new Set(arr.map(x=>x.mediaType)).size<2||new Set(copy.map(x=>x.mediaType)).size>=2);
 };
 for(let i=1;i<3&&!competingFuture&&!unservedRestore;i++){
  const prior=items[i];
  if(prior&&(shownProofCJ(prior)||protectedCJ(prior)))continue;
  for(const next of candidateCJ){
   if(alreadyCJ(next.work))continue;
   const e=proofByKey.get(cardKey(next.work.title));
   if(!e||!freshCJ(next.work))continue;
   const raw=present({...stripCatalogMeta(next.work),similarity:Number(next.similarity.toFixed(4)),sharedTags:next.shared.slice(0,3).map(t=>t.tag),exploratory:false,reason:e.proof.reason,connectionBasis:'pair',...(e.later?{_deckCJReceipt:e.proof.receipt}:{}),fromWorkId:source.id,mode,feedback:sourceFeedback.get(next.work.id)||0,persisted:false},next.match);
   if(!shownProofCJ(raw)||!fitsCJ(items,i,raw))continue;
   if(prior)items[i]=raw;else if(items.length===i)items.push(raw);else continue;
   break;
  }

 }
 // CN is strictly an additional ordinary DEEP slot-three proof, not a
 // general ranking/opt-in candidate. Do not alter checked first/second
 // cards, protect prior lens commitments, and keep all existing exclusion
 // and minimum cross-media/diversity gates from CJ.
 // Earlier modes can depend on the original third-card exposure. CN is
 // enabled after all five distinct other lenses were actually visited, or
 // for an explicitly admitted clean-entry deck. All other contexts retain CN.
 const priorModesCN=new Set(Array.isArray(payload.priorModes)?payload.priorModes.filter(x=>typeof x==='string'):[]);
 const priorLensCompleteCN=['discovery','story','mood','idea','visual'].every(m=>priorModesCN.has(m));
 const directCO=currentMode==='deep'&&!discovery&&!user&&!archiveRows.length?directDeckAdmissionCO(source,items,payload,shown,exposed,previousReasons):null;
 if(currentMode==='deep'&&((priorLensCompleteCN&&!competingFuture&&!unservedRestore&&items.length>=2&&shownProofCJ(items[0])&&shownProofCJ(items[1]))||directCO)&&(!items[2]||!shownProofCJ(items[2])&&!protectedCJ(items[2]))){
  const cn=new Map();
  for(const proof of laterProofsCJ(source,'deep').filter(p=>p.rank3Only&&(!directCO||p.receipt===directCO.receipt))){
   const work=laterCandidateCJ(source,'deep',proof);if(!work||directCO&&work.id!==directCO.target)continue;
   const k=cardKey(work.title);
   if(work.mediaType===source.media_type||![work.mediaType,source.media_type].some(t=>['BOOK','MANGA'].includes(t))||alreadyCJ(work)||!freshCJ(work)||protectedCJ(work))continue;
   const checked=qualifiedProofViewAV(source,work,'deep',proof);
   if(!checked||checked.qualification||reasonWasSeenM(previousReasons.get(k),proof.reason)||reasonWasSeenM(previousReasons.get(k),checked.reason))continue;
   if(!cn.has(k))cn.set(k,{work,proof});
  }
  for(const next of rank([...cn.values()].map(x=>x.work))){
   const e=cn.get(cardKey(next.work.title));if(!e||alreadyCJ(next.work)||!freshCJ(next.work))continue;
   const raw=present({...stripCatalogMeta(next.work),similarity:Number(next.similarity.toFixed(4)),sharedTags:next.shared.slice(0,3).map(t=>t.tag),exploratory:false,reason:e.proof.reason,connectionBasis:'pair',_deckCJReceipt:e.proof.receipt,fromWorkId:source.id,mode,feedback:sourceFeedback.get(next.work.id)||0,persisted:false},next.match);
   if(!shownProofCJ(raw)||!fitsCJ(items,2,raw))continue;
   if(items[2])items[2]=raw;else if(items.length===2)items.push(raw);
   break;
  }
 }
}
const finalItems=personalSupplyPC(items);
const r7Modes=new Set(Array.isArray(payload.priorModes)?payload.priorModes:[]);
const upcomingModes=['story','mood','idea','visual','deep','discovery'].filter(m=>m!==activeReasonMode&&!r7Modes.has(m));
let continuityDistinctRepeats=0;
const visible=x=>applyFactSafetyBX(source,[attachVerifiedReasonM(source,x,activeReasonMode,Boolean(x._personalSupplyPC))],activeReasonMode)[0];
function credibleR7(x){const a=visible(x);return a?.reasonEvidence?.status==='source-checked'||a?.reasonEvidence?.status==='editorial-hypothesis'||Boolean(a?.reasonEvidence?.qualification);}
for(let i=0;i<finalItems.length;i++){
 const old=finalItems[i],k=cardKey(old.title);
 if(!actualExposed.has(k)||exposed.has(k))continue;
 const oldView=visible(old);
 if(credibleR7(old)&&!actualPreviousReasons.get(k)?.has(oldView.reasonToken))continue;
 const others=finalItems.filter((_,j)=>j!==i),ids=new Set(others.map(x=>cardKey(x.title)));

 // A real exposure projected out by R7 must not crowd out verified form.
 // This exact VISUAL repair can change medium only without a diversity loss.
 if(activeReasonMode==='visual'&&oldView?.reasonEvidence?.status==='needs-review'&&archiveRows.length&&(!user||userPersistence)){
  const mediaCount=arr=>new Set(arr.map(y=>y.mediaType)).size;
  const crossCount=arr=>arr.filter(y=>y.mediaType!==source.media_type).length;
  for(const p of visualFormProofsR8){
   if(!p.replaces?.targetIds.includes(old.id)||editionKey(old)!==p.replaces.target||oldView.reasonToken!==p.replaces.reasonToken||
     creatorKeyM(old.creator)!==creatorKeyM(p.replaces.targetCreator))continue;
   const w=publicCandidates.find(y=>p.targetIds.includes(y.id)),freshKey=w&&cardKey(w.title);
   if(!w||!recommendationReady(w)||!visualFormProofR8(source,w,activeReasonMode,p.receipt)||
     !available(w)||ids.has(freshKey)||actualExposed.has(freshKey)||exposed.has(freshKey)||shown.has(freshKey)||
     actualPreviousReasons.has(freshKey)||previousReasons.has(freshKey))continue;
   const fit=rank([w])[0];
   if(!fit||upcomingModes.some(m=>exactReasonM(source,w,m)||prospectiveHypothesisM(source,fit,m)))continue;
   if(mediaCount([...others,w])<mediaCount(finalItems)||crossCount([...others,w])<crossCount(finalItems))continue;
   const next=present({...stripCatalogMeta(w),similarity:Number(fit.similarity.toFixed(4)),sharedTags:fit.shared.slice(0,3).map(t=>t.tag),
    exploratory:false,reason:p.reason,connectionBasis:'verified-pair',_visualR8Receipt:p.receipt,fromWorkId:source.id,mode,
    feedback:sourceFeedback.get(w.id)||0,persisted:false},fit.match);
   if(visible(next)?.reasonEvidence?.receipt!==p.receipt)continue;
   finalItems[i]=next;
   break;
  }
  if(finalItems[i]!==old)continue;
 }

 const alternatives=ranked.filter(x=>x.work.mediaType===old.mediaType&&available(x.work)&&linkedEnough(x)&&(!motifDetails(source)||x.scene||x.related)&&!ids.has(cardKey(x.work.title))&&!actualExposed.has(cardKey(x.work.title))&&!exposed.has(cardKey(x.work.title))&&!shown.has(cardKey(x.work.title))&&!upcomingModes.some(m=>exactReasonM(source,x.work,m)||prospectiveHypothesisM(source,x,m))).sort((a,b)=>b.score-a.score);
 for(const x of alternatives){
  const c=compose(x);if(!c)continue;
  const candidate=present({...stripCatalogMeta(x.work),similarity:Number(x.similarity.toFixed(4)),sharedTags:x.shared.slice(0,3).map(t=>t.tag),exploratory:false,reason:c.reason,connectionBasis:c.basis,fromWorkId:source.id,mode,feedback:sourceFeedback.get(x.work.id)||0,persisted:false},x.match);
  finalItems[i]=candidate;break;
 }
 // In a thin non-discovery pool, the original distinct-reason repeat may
 // survive rather than losing a credible future card. Never repeat identical text.
 if(finalItems[i]===old){
  if(!discovery&&oldView?.reasonToken&&!actualPreviousReasons.get(k)?.has(oldView.reasonToken)){continuityDistinctRepeats++;continue;}
  finalItems.splice(i,1);i--;
 }
}
// Existing-card explanation only: never add a title or resort the deck.
if(activeReasonMode==='visual'&&(!user||userPersistence)){
 for(let i=0;i<finalItems.length;i++){
  const w=finalItems[i],k=cardKey(w.title);
  if(w.exploratory||!available(w)||actualExposed.has(k)||shown.has(k)||actualPreviousReasons.has(k)||
    visible(w)?.reasonEvidence?.status!=='needs-review')continue;
  const p=visualFormProofR8(source,w,activeReasonMode);
  if(!p||p.replaces)continue;
  const enriched={...w,reason:p.reason,connectionBasis:'verified-pair',_visualR8Receipt:p.receipt};
  if(visible(enriched)?.reasonEvidence?.receipt===p.receipt)finalItems[i]=enriched;
 }
}
return json({items:applyPriority1Supply(applyVisualEvidenceR10(finalItems)),mode,scope:discovery?'discovery':'featured',
  engine:catalog.length?'pgvector-catalog-feedback-v1':'metadata-catalog-safety-net-v1',cached:false,
  diagnostics:{...diagnostics,queries:catalogFirst?[]:queries,candidates:ranked.length,pgvectorCandidates:catalog.length,
    catalogFirst,catalogIndexed:indexed,continuityDistinctRepeats,modeWeighting:mode==='deep'?'all':'weighted',
    mediaTypes:[...new Set(items.map(item=>item.mediaType))],builtInSafetyNet:true}});
}
async function recommendationFeedbackV2(request,env){const user=await currentUser(request);if(!user)return json({error:'로그인이 필요합니다.'},401);if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);let payload;try{payload=await request.json()}catch{return json({error:'JSON 요청 본문이 올바르지 않습니다.'},400)}const fromWorkId=String(payload?.fromWorkId||'').slice(0,240),toWorkId=String(payload?.toWorkId||'').slice(0,240),mode=['story','mood','idea','visual','deep'].includes(payload?.mode)?payload.mode:'deep',value=Number(payload?.value),sharedTags=Array.isArray(payload?.sharedTags)?payload.sharedTags.slice(0,8).map(tag=>String(tag).slice(0,100)):[];if(!fromWorkId||!toWorkId||![1,-1].includes(value))return json({error:'추천 반응 정보가 올바르지 않습니다.'},400);await ensureProfile(env,user,false);let targetRows=[];try{targetRows=await supabase(env,'works?id=eq.'+encodeURIComponent(toWorkId)+'&select=title&limit=1')}catch{}const toWorkTitleKey=cardKey(targetRows?.[0]?.title||'');await supabase(env,'recommendation_feedback?on_conflict=user_id,from_work_id,to_work_id,connection_mode',{method:'POST',prefer:'resolution=merge-duplicates,return=minimal',body:{user_id:user.id,from_work_id:fromWorkId,to_work_id:toWorkId,to_work_title_key:toWorkTitleKey||null,connection_mode:mode,value,shared_tags:sharedTags,updated_at:new Date().toISOString()}});if(value===-1)await Promise.all(['v2','v3',RECOMMENDATION_CACHE_VERSION].map(version=>supabase(env,`connections?user_id=eq.${encodeURIComponent(user.id)}&from_work_id=eq.${encodeURIComponent(fromWorkId)}&to_work_id=eq.${encodeURIComponent(toWorkId)}&connection_type=eq.${encodeURIComponent(`${mode}:${version}`)}`,{method:'DELETE',prefer:'return=minimal'})));return json({saved:true,value,learnedTags:sharedTags.length})}
// Backfilled archive rows are older snapshots of taste similarity, not discovery paths.
// Compute similarity from current vectors; only actual recommendations can add discovery edges.

// A constellation is a collection of specific, already checked comparisons
// between the owner's saved editions, not a reinterpretation of generic DNA,
// archive notes, vector proximity, or unreviewed recommendation-event prose.
// Independent archive-only pairs do not participate in recommendations.
const archiveABIndex=new Map();
for(const edge of ARCHIVE_CHECKED_AB){const key=JSON.stringify([edge.source,edge.mode]);if(!archiveABIndex.has(key))archiveABIndex.set(key,[]);archiveABIndex.get(key).push(edge);}
const CL_ARCHIVE_HOLD=new Set(["[\"story\",\"BOOK|1970|This Perfect Day\",\"FILM|1997|가타카\"]","[\"story\",\"ANIME|1989|마녀 배달부 키키\",\"ANIME|1995|귀를 기울이면\"]","[\"mood\",\"BOOK|1949|1984\",\"FILM|1954|동물농장\"]","[\"mood\",\"ANIME|1985|천사의 알\",\"FILM|1979|스토커\"]","[\"mood\",\"BOOK|1818|프랑켄슈타인\",\"BOOK|2021|클라라와 태양\"]","[\"idea\",\"MANGA|2013|블루 자이언트\",\"TV|2022|상점가의 피아니스트\"]","[\"story\",\"FILM|1958|현기증\",\"FILM|2001|멀홀랜드 드라이브\"]","[\"idea\",\"MANGA|1998|배가본드\",\"MANGA|2005|빈란드 사가\"]"]);
function archiveProofsAB(work,mode,extraOnly=false){
 const prior=[...exactReasonEdgesM(work,mode),...(archiveABIndex.get(JSON.stringify([editionKey(work),mode]))||[]).filter(p=>matchesReasonIdentityM(work,p.source,p.sourceIds,p.sourceCreator))];
 // CL: reuse only admitted exact catalogue links between already saved
 // editions. Never infer from generic tags, notes or recommendation events.
 if(!extraOnly)return prior;
 const source=normalizeWork(work),extra=[];
 for(const entry of deckPoolsCJ(source).pools.get(mode)||[]){
  const p=entry.proof,v=entry.checked;if(!v||v.qualification||p.discoveryFrom||!catalogProofW(p)||CL_ARCHIVE_HOLD.has(JSON.stringify([mode,...[p.source,p.target].sort()])))continue;
  const checked=applyFactSafetyBX(source,[{...entry.work,reason:v.reason,reasonEvidence:{status:'source-checked',receipt:p.receipt,citations:v.citations}}],mode)[0];
  if(checked?.reasonEvidence?.status!=='source-checked')continue;
  const proof={...p,reason:checked.reason,citations:checked.reasonEvidence.citations};if(!catalogProofW(proof)||v130DisprovenSourceText(proof.reason))continue;
  extra.push(proof);
 }
 return extra;
}
function verifiedArchiveAssociations(rows){
 const modes=['story','mood','idea'],index=new Map(),byId=new Map();
 for(const row of rows||[]){
  const raw=row.trialWork||row.work_json;
  if(!raw||!row.work_id)continue;
  const w=raw.media_type?toClientWork(raw):raw;
  const identity={...w,id:row.work_id};
  const uiId=String(row.inputId||row.work_id);
  if(!byId.has(uiId))byId.set(uiId,{work:identity,uiId});
 }
 for(const item of byId.values()){
  const key=editionKey(item.work);
  if(!index.has(key))index.set(key,[]);
  index.get(key).push(item);
 }
 const seen=new Set(),paired=new Set(),found=[];
 const ordered=[...byId.values()].sort((a,b)=>editionKey(a.work).localeCompare(editionKey(b.work),'ko')||a.uiId.localeCompare(b.uiId));
 // Run every historical proof first, so a new reverse edge cannot replace an existing exact pair/mode receipt.
 for(const extraOnly of [false,true])for(const {work:a,uiId:sourceId} of ordered)for(const mode of modes)for(const edge of archiveProofsAB(a,mode,extraOnly)){
  if(!catalogProofW(edge)||edge.discoveryFrom)continue;
  for(const {work:b,uiId:targetId} of index.get(edge.target)||[]){
   if(sourceId===targetId||editionKey(a)===editionKey(b))continue;
   const proof=edge;
   if(!matchesReasonIdentityM(b,proof.target,proof.targetIds,proof.targetCreator)||!allowsScopedClaimH(a,b,mode,proof.reason)||v130DisprovenSourceText(proof.reason)||qualificationAV(a,b,mode,proof))continue;
   const key=JSON.stringify([mode,...[sourceId,targetId].sort()]);
   if(seen.has(key))continue;
   seen.add(key);paired.add(sourceId);paired.add(targetId);
   const citations=proof.citations.filter(c=>[proof.source,proof.target].includes(c.edition)&&/^https:\/\//.test(c.source||'')&&c.label).map(({edition,source,label,facet,kind,anchor})=>({edition,source:proof.id==='ba8e0e3e2495f255ed07'&&edition==='MANGA|2005|빈란드 사가'&&source==='https://archive.kodansha.us/volume/vinland-saga-6/index.html'?'https://kodansha.us/book/vinland-saga/vinland-saga-volume-6/':source,label,facet,kind,anchor}));
   found.push({id:'checked:'+proof.id+':'+key,sourceId,targetId,sourceTitle:a.title,targetTitle:b.title,sourceEdition:proof.source,targetEdition:proof.target,mode,reason:proof.reason,citations,status:'source-checked'});
  }
 }
 // Pair ordering is independent of rating/notes and input order; interleave
 // modes and distinct pairs so the opening cards do not repeat one lens.
 const order=(a,b)=>a.sourceEdition.localeCompare(b.sourceEdition,'ko')||a.targetEdition.localeCompare(b.targetEdition,'ko')||a.id.localeCompare(b.id);
 const buckets=modes.map(m=>found.filter(x=>x.mode===m).sort(order));
 const associations=[],shownPairs=new Set();
 while(buckets.some(b=>b.length)&&associations.length<60){
  for(const bucket of buckets){
   if(!bucket.length||associations.length>=60)continue;
   const i=bucket.findIndex(x=>!shownPairs.has(JSON.stringify([x.sourceId,x.targetId].sort())));
   const next=bucket.splice(i<0?0:i,1)[0];
   associations.push(next);shownPairs.add(JSON.stringify([next.sourceId,next.targetId].sort()));
  }
 }
 return {associations,associationSummary:{works:byId.size,paired:paired.size,verifiedConnections:found.length,displayedConnections:associations.length}};
}
async function guestArchiveAssociations(request){
 if(await currentUser(request))return json({error:'로그인한 성좌는 계정의 저장 작품으로 확인해 주세요.'},409);
 let payload;try{payload=await request.json()}catch{return json({error:'임시 성좌 작품을 확인해 주세요.'},400)}
 if(!Array.isArray(payload?.trialWorks)||payload.trialWorks.length>TRIAL_MAX_WORKS)return json({error:'임시 성좌는 최대 20개 작품까지 가능합니다.'},400);
 const rows=[];
 for(const proposed of payload.trialWorks){
  const input=trialWorkSnapshot(proposed)||trialWorkSnapshot(clExactTrialRecord(proposed,SEARCH_IDENTITIES_AE)),work=resolveTrialWork(proposed);
  if(!input||!work||creatorKeyM(input.creator)!==creatorKeyM(work.creator)||rows.some(row=>trialSameEdition(row.trialWork,work,cardKey)))continue;
  rows.push({work_id:work.id,trialWork:work,inputId:input.id});
 }
 return json(verifiedArchiveAssociations(rows));
}

async function constellationMap(request,env){const user=await currentUser(request);if(!user)return json({error:'로그인이 필요합니다.'},401);if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);const [archiveRows,vectorRows,connectionRows]=await Promise.all([supabase(env,`archive_items?user_id=eq.${encodeURIComponent(user.id)}&select=work_id,work_json,rating,my_comment,ai_comment,analysis_json,created_at&order=updated_at.desc&limit=200`),supabase(env,'rpc/taste_similarity_edges',{method:'POST',body:{p_user_id:user.id,p_limit:100}}),supabase(env,`connections?user_id=eq.${encodeURIComponent(user.id)}&connection_type=neq.archive&select=from_work_id,to_work_id,connection_type,reason,score,shared_tags&order=score.desc&limit=300`)]),rows=(archiveRows||[]).filter(row=>row.work_json),savedIds=new Set(rows.map(row=>row.work_id)),analysisById=new Map(rows.map(row=>[row.work_id,row.analysis_json])),edges=[],seen=new Set;for(const edge of vectorRows||[]){if(!savedIds.has(edge.source_work_id)||!savedIds.has(edge.target_work_id))continue;const key=[edge.source_work_id,edge.target_work_id].sort().join('|'),left=analysisById.get(edge.source_work_id)?.tags||[],right=new Set((analysisById.get(edge.target_work_id)?.tags||[]).map(tag=>tag.tag)),shared=left.filter(tag=>right.has(tag.tag)).sort((a,b)=>Number(b.score)-Number(a.score)).slice(0,4).map(tag=>tag.tag),score=Math.max(0,Math.min(1,Number(edge.similarity)||0));edges.push({id:`vector:${key}`,sourceId:edge.source_work_id,targetId:edge.target_work_id,type:'taste',score,sharedTags:shared,reason:shared.length?`두 작품은 ${shared.join(' · ')}의 취향 결을 공유합니다.`:'두 작품의 전체 Taste DNA가 닮았습니다.'});seen.add(key)}for(const edge of connectionRows||[]){if(!savedIds.has(edge.from_work_id)||!savedIds.has(edge.to_work_id))continue;const key=[edge.from_work_id,edge.to_work_id].sort().join('|'),existing=edges.find(item=>[item.sourceId,item.targetId].sort().join('|')===key);if(existing){existing.discovery=true;existing.mode=String(edge.connection_type||'').split(':')[0];existing.reason=edge.reason||existing.reason;existing.sharedTags=[...new Set([...existing.sharedTags,...(edge.shared_tags||[])])].slice(0,4);existing.score=Math.max(existing.score,Math.max(0,Math.min(1,Number(edge.score)||0)));continue}edges.push({id:`discovery:${key}`,sourceId:edge.from_work_id,targetId:edge.to_work_id,type:'discovery',discovery:true,mode:String(edge.connection_type||'').split(':')[0],score:Math.max(0,Math.min(1,Number(edge.score)||0)),sharedTags:(edge.shared_tags||[]).slice(0,4),reason:edge.reason||'추천을 따라 발견한 연결입니다.'});seen.add(key)}const centrality=new Map(rows.map(row=>[row.work_id,0]));for(const edge of edges){centrality.set(edge.sourceId,(centrality.get(edge.sourceId)||0)+edge.score);centrality.set(edge.targetId,(centrality.get(edge.targetId)||0)+edge.score)}const adjacency=new Map(rows.map(row=>[row.work_id,[]]));for(const edge of edges.filter(edge=>edge.score>=.42)){adjacency.get(edge.sourceId)?.push(edge.targetId);adjacency.get(edge.targetId)?.push(edge.sourceId)}const clusterById=new Map;let cluster=0;for(const row of rows){if(clusterById.has(row.work_id))continue;const queue=[row.work_id];clusterById.set(row.work_id,cluster);while(queue.length){const id=queue.shift();for(const next of adjacency.get(id)||[])if(!clusterById.has(next)){clusterById.set(next,cluster);queue.push(next)}}cluster++}const nodes=rows.map(row=>({...toClientWork(row.work_json,row),centrality:Number((centrality.get(row.work_id)||0).toFixed(4)),cluster:clusterById.get(row.work_id)||0})).sort((a,b)=>b.centrality-a.centrality),bridge=nodes[0]?.id||null;return json({nodes,edges,bridge,stats:{works:nodes.length,connections:edges.length,clusters:cluster,vectorConnections:edges.filter(edge=>edge.type==='taste').length,discoveryConnections:edges.filter(edge=>edge.discovery).length},engine:'constellation-graph-v2',...verifiedArchiveAssociations(rows)})}
async function tasteProfileV2(request,env){
  if(!dbReady(env))return json({error:'Supabase가 아직 연결되지 않았습니다.'},503);
  const user=await currentUser(request);
  if(!user)return json({error:'로그인이 필요합니다.'},401);
  const [rows,archiveRows]=await Promise.all(tasteInputs(env,user));
  const {signals,affinity}=preferenceSignals(rows);
  const data=tasteProfile(archiveRows||[],affinity);
  const learnedTags=[...signals.values()].filter(item=>item.value!==0)
    .sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)||b.count-a.count)
    .slice(0,6).map(item=>({...item,sentiment:item.value>0?'more':'less'}));
  const positive=learnedTags.find(item=>item.value>0);
  const statement=positive&&data.tags.length
    ?`${data.statement} 추천에서는 ‘${positive.tag}’에 특히 좋은 반응을 보였어요.`:data.statement;
  return json({...data,statement,learnedTags,feedbackCount:(rows||[]).length,engine:'taste-profile-feedback-v2'});
}
