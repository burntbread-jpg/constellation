const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const clean=s=>(s||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const year=v=>String(v||'').match(/\d{4}/)?.[0]||null;
const timedFetch=(input,init={},timeout=7000)=>fetch(input,{...init,signal:init.signal||AbortSignal.timeout(timeout)});
const WEB_NOVEL_PATTERN=/웹\s*소설|인터넷\s*소설|\b(?:web\s*novels?|online serial novels?|royal road|wattpad)\b|ネット小説|ウェブ小説|小説家になろう|카카오\s*페이지|네이버\s*시리즈|문피아|노벨피아|조아라|소설가가\s*되자/iu;
const DIGITAL_FICTION_PACKAGE=/\[(?:(?:BL|로맨스|판타지|무협)\s*(?:세트|합본)|(?:e\s*book|전자책)\s*(?:세트|합본)?|(?:세트|합본)\s*(?:BL|로맨스|판타지|무협))\]|\[(?:세트|합본)\]\s*\[(?:BL|로맨스|판타지|무협)\]/iu;
const LITERARY_AWARD_SOURCES={
  Seiun:/^https:\/\/(?:www\.)?sf-fan\.gr\.jp\/awards\//u,
  Hugo:/^https:\/\/(?:www\.)?thehugoawards\.org\//u,
  Nebula:/^https:\/\/nebulas\.sfwa\.org\//u,
  Booker:/^https:\/\/(?:www\.)?thebookerprizes\.com\//u
};
function literaryAwardException(work) {
  if((work.mediaType||work.media_type)!=='BOOK')return false;
  const author=referenceKey(String(work.creator||'').split(/[,;（(]/u)[0]);
  const titles=[work.title,work.originalTitle].filter(Boolean).map(referenceKey);
  // 2015 Seiun, translated long fiction. Add exceptions only with a published winner record.
  // https://www.sf-fan.gr.jp/awards/list.html
  if(['andyweir','앤디위어','アンディウィアー'].includes(author) &&
    titles.some(title=>['themartian','themartiananovel','마션','火星の人'].includes(title)))return true;
  return Boolean(author)&&WORK_REFERENCES.some(ref=>ref.mediaType==='BOOK' && referenceKey(ref.creator)===author &&
    [ref.title,...(ref.aliases||[])].some(title=>titles.includes(referenceKey(title))) &&
    ref.recognition?.some(award=>award.kind==='award'&&LITERARY_AWARD_SOURCES[award.label]?.test(award.url||'')));
}
function isExcludedDigitalFiction(work) {
  if(!['BOOK','MANGA'].includes(work.mediaType||work.media_type))return false;
  const title=String(work.title||'').normalize('NFKC');
  // Two separate series with confirmed ebook editions, even when providers omit the format.
  // https://www.yes24.com/product/search?auth_no=228868 and https://www.yes24.com/product/category/series/001?SeriesNumber=310691
  const loveSick=/^(?:pipin|피핀|ooze)$/iu.test(String(work.creator||'').trim()) &&
    /러브[,\s]*시크|\blove[,\s]*sick\b/iu.test(title);
  const genreEbook=work.digitalEdition===true&&/^\[(?:BL|로맨스|판타지|무협)\]/iu.test(title);
  const metadata=[title,work.subtitle,work.description,...(work.tags||[]),...(work.categories||[])].filter(Boolean).join(' ');
  return (loveSick||genreEbook||DIGITAL_FICTION_PACKAGE.test(title)||WEB_NOVEL_PATTERN.test(metadata)) &&
    !literaryAwardException(work);
}
const STUDY_BOOK_PATTERN=/\b(?:study (?:aids?|guides?)|workbooks?|test prep|textbooks?|test preparation|juvenile nonfiction|education(?:al)? workbooks?)\b|교양\s*수업|학습(?:서|지|교재)|문제집|워크북|수험서|입시|내신|기출\s*문제|모의\s*고사|자습서|평가\s*문제집|교과서|강의\s*교재|청소년\s*교양/iu;
const isStudyBookMetadata=value=>STUDY_BOOK_PATTERN.test([value?.title,value?.subtitle,value?.description,...(value?.tags||[]),...(value?.categories||[])].filter(Boolean).join(' '));
const isPublishedBook=work=>{
  const media=work?.mediaType||work?.media_type;
  if(media!=='BOOK'&&media!=='MANGA')return true;
  if(isExcludedDigitalFiction(work)||isStudyBookMetadata(work))return false;
  return media==='MANGA'||Boolean(work?.editionVerified??work?.edition_verified)||
    String(work?.source||'').includes('Taste Constellation')||normalizePublishers(work?.publishers).length>0;
};
const isCatalogWork=work=>Boolean(work?.title)&&work.catalogStatus!=='quarantined'&&
  !CATALOG_NON_WORK_IDS.has(work.id)&&
  !/(?:[:：]|[\s]+[-–—]|\s*[(（])\s*(?:시즌\s*\d+\s*)?(?:제작 이야기|벽난로|메이킹(?:\s*(?:필름|영상))?|비하인드(?:\s*영상)?|(?:공식\s*)?(?:예고편|티저)|(?:official\s+)?(?:teaser\s+)?trailer|behind the scenes|making of|fireplace)[)）]?\s*$/iu.test(work.title)&&
  !(/^Wiki/i.test(work.source)&&/(?:등장인물|에피소드|회차|방영분)\s*목록$|\(동음이의\)$/u.test(work.title))&&
  !/기생충\s*challenge\b|^릿터\s*\d+\s*호/iu.test(work.title)&&isPublishedBook(work);
async function openLibrary(q,signal){const u=new URL('https://openlibrary.org/search.json');u.searchParams.set('q',q);u.searchParams.set('limit','6');u.searchParams.set('fields','key,title,author_name,first_publish_year,cover_i,subject,publisher,language');const r=await timedFetch(u,{signal,headers:{'user-agent':'TasteConstellation/1.0'}});if(!r.ok)throw new Error(`Open Library ${r.status}`);const d=await r.json();return(d.docs||[]).filter(x=>(x.publisher||[]).length&&!isExcludedDigitalFiction({title:x.title,creator:x.author_name?.join(', '),mediaType:'BOOK',tags:x.subject||[]})&&!isStudyBookMetadata({title:x.title,tags:x.subject||[]})).map((x,providerRank)=>({id:`openlibrary:${x.key}`,externalId:x.key,title:x.title,originalTitle:null,creator:x.author_name?.slice(0,2).join(', ')||'작자 미상',year:x.first_publish_year||null,mediaType:'BOOK',posterUrl:x.cover_i?`https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg`:null,description:'Open Library 도서 정보',tags:(x.subject||[]).slice(0,8),publishers:(x.publisher||[]).slice(0,8),editionVerified:true,source:'Open Library',providerRank}))}
async function aniList(q,signal){const query=`query($search:String){Page(page:1,perPage:6){media(search:$search,type:ANIME,isAdult:false,sort:SEARCH_MATCH){id isAdult title{userPreferred native} description(asHtml:false) startDate{year} coverImage{extraLarge large} genres tags{rank name} staff(perPage:1,sort:RELEVANCE){nodes{name{full}}}}}}`;const r=await timedFetch('https://graphql.anilist.co',{signal,method:'POST',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify({query,variables:{search:q}})});if(!r.ok)throw new Error(`AniList ${r.status}`);const d=await r.json();return(d.data?.Page?.media||[]).filter(x=>!x.isAdult).map((x,providerRank)=>({id:`anilist:${x.id}`,externalId:String(x.id),title:x.title.userPreferred,originalTitle:x.title.native,creator:x.staff?.nodes?.[0]?.name?.full||'제작진 정보 없음',year:x.startDate?.year||null,mediaType:'ANIME',posterUrl:x.coverImage?.extraLarge||x.coverImage?.large||null,description:clean(x.description)||'AniList 애니메이션 정보',tags:[...(x.genres||[]),...(x.tags||[]).sort((a,b)=>b.rank-a.rank).slice(0,6).map(t=>t.name)].slice(0,10),source:'AniList',providerRank}))}
async function tmdb(q,env,signal){if(!env.TMDB_READ_TOKEN)return[];const u=new URL('https://api.themoviedb.org/3/search/multi');u.searchParams.set('query',q);u.searchParams.set('language','ko-KR');u.searchParams.set('include_adult','false');const r=await timedFetch(u,{signal,headers:{authorization:`Bearer ${env.TMDB_READ_TOKEN}`,accept:'application/json'}});if(!r.ok)throw new Error(`TMDB ${r.status}`);const d=await r.json();return(d.results||[]).filter(x=>x.media_type==='movie'||x.media_type==='tv').slice(0,6).map((x,providerRank)=>{const anime=Array.isArray(x.genre_ids)&&x.genre_ids.includes(16)&&x.original_language==='ja';return{id:`tmdb:${x.media_type}:${x.id}`,externalId:String(x.id),title:x.title||x.name,originalTitle:x.original_title||x.original_name,creator:anime?'일본 애니메이션':x.media_type==='movie'?'영화':'TV 시리즈',year:year(x.release_date||x.first_air_date),mediaType:anime?'ANIME':x.media_type==='movie'?'FILM':'TV',posterUrl:x.poster_path?`https://image.tmdb.org/t/p/w780${x.poster_path}`:null,description:x.overview||'TMDB 작품 정보',tags:anime?['Animation']:[],source:'TMDB',providerRank}})}
async function googleBooks(q,env,signal){if(!env.GOOGLE_BOOKS_API_KEY)return[];const u=new URL('https://www.googleapis.com/books/v1/volumes');u.searchParams.set('q',q);u.searchParams.set('maxResults','6');u.searchParams.set('key',env.GOOGLE_BOOKS_API_KEY);const r=await timedFetch(u,{signal});if(!r.ok)throw new Error(`Google Books ${r.status}`);const d=await r.json();return(d.items||[]).filter(x=>{const v=x.volumeInfo||{},metadata={title:v.title,subtitle:v.subtitle,creator:v.authors?.join(', '),mediaType:'BOOK',digitalEdition:x.saleInfo?.isEbook===true,description:clean(v.description),categories:v.categories||[]};return Boolean(v.publisher||v.publishedDate||(v.industryIdentifiers||[]).length)&&!isExcludedDigitalFiction(metadata)&&!isStudyBookMetadata(metadata)}).map((x,providerRank)=>{const v=x.volumeInfo||{};return{id:`googlebooks:${x.id}`,externalId:x.id,title:v.title,originalTitle:null,creator:(v.authors||[]).join(', ')||'작자 미상',year:year(v.publishedDate),mediaType:'BOOK',posterUrl:bookImage(v.imageLinks),description:clean(v.description)||'Google Books 도서 정보',tags:(v.categories||[]).slice(0,8),publishers:v.publisher?[v.publisher]:[],editionVerified:true,source:'Google Books',providerRank}})}
const bookImage=links=>{const value=links?.extraLarge||links?.large||links?.medium||links?.small||links?.thumbnail||links?.smallThumbnail;return value?String(value).replace('http:','https:'):null};
const KOREAN_LITERARY_PUBLISHERS=['민음사','문학동네','창비','열린책들','을유문화사','현대문학','문예출판사','펭귄클래식코리아','책세상'];
const publisherPriority=name=>{const key=entityText(name);const index=KOREAN_LITERARY_PUBLISHERS.findIndex(item=>key.includes(entityText(item)));return index<0?0:KOREAN_LITERARY_PUBLISHERS.length-index};
async function wikipediaSeriesCover(title,signal){const u=new URL('https://ko.wikipedia.org/w/api.php');for(const[key,value]of Object.entries({action:'query',format:'json',formatversion:'2',generator:'prefixsearch',gpssearch:title,gpsnamespace:'0',gpslimit:'5',prop:'pageimages|pageterms',piprop:'original|thumbnail',pithumbsize:'1200',pilicense:'any',wbptterms:'description',redirects:'1',origin:'*'}))u.searchParams.set(key,value);const response=await timedFetch(u,{signal,headers:{'user-agent':'TasteConstellation/1.0 (series cover selection)'}});if(!response.ok)throw new Error(`Wikipedia ${response.status}`);const data=await response.json(),wanted=searchKey(title),pages=(data.query?.pages||[]).filter(page=>page.original?.source||page.thumbnail?.source).map(page=>{const key=searchKey(page.title),description=(page.terms?.description||[]).join(' ');return{page,score:(key===wanted?100:key.startsWith(wanted)||wanted.startsWith(key)?55:0)+(/만화|코믹|manga|comic/iu.test(description)?20:0)+(page.original?.source?10:0)-(/동음이의|분류:/u.test(`${page.title} ${description}`)?100:0)}}).filter(candidate=>candidate.score>=75&&wikipediaMediaType(candidate.page.title,(candidate.page.terms?.description||[]).join(' '))==='MANGA').sort((a,b)=>b.score-a.score),chosen=pages[0]?.page;if(!chosen)return null;return{posterUrl:String(chosen.original?.source||chosen.thumbnail?.source).replace(/^http:/,'https:'),pageTitle:chosen.title,pageUrl:`https://ko.wikipedia.org/wiki/${encodeURIComponent(String(chosen.title).replace(/ /g,'_'))}`,source:'Wikipedia'}}
function wikipediaMediaType(title,description){
  const kind=title?.match(/\((소설|영화|텔레비전|만화|애니메이션)\)$/u)?.[1];
  const evidence=kind||description||'';
  if(!kind&&/(?:동음이의|분류:|위키미디어 목록|disambiguation|Wikimedia list)/iu.test(evidence))return'OTHER';
  if(/\banime\b|(?:일본|japanese).*애니메이션|japanese.*animated/iu.test(evidence))return'ANIME';
  if(/영화|\b(?:film|movie)\b/iu.test(evidence))return'FILM';
  if(/애니메이션|animated/iu.test(evidence))return'ANIME';
  if(/텔레비전|드라마|tv\s*series|television/iu.test(evidence))return'TV';
  if(/만화|manga|comic/iu.test(evidence))return'MANGA';
  if(/소설|문학|novel|book/iu.test(evidence))return'BOOK';
  return'OTHER';
}
async function wikipediaSearch(q,signal){const u=new URL('https://ko.wikipedia.org/w/api.php');for(const[key,value]of Object.entries({action:'query',format:'json',formatversion:'2',generator:'prefixsearch',gpssearch:q,gpsnamespace:'0',gpslimit:'8',prop:'pageimages|pageterms',piprop:'original|thumbnail',pithumbsize:'1200',pilicense:'any',wbptterms:'description',redirects:'1',origin:'*'}))u.searchParams.set(key,value);const response=await timedFetch(u,{signal,headers:{'user-agent':'TasteConstellation/1.0 (search identity fallback)'}});if(!response.ok)throw new Error(`Wikipedia ${response.status}`);const data=await response.json();return(data.query?.pages||[]).map((page,providerRank)=>{const description=(page.terms?.description||[]).join(' '),mediaType=wikipediaMediaType(page.title,description);return{id:`wikipedia:${page.pageid||searchKey(page.title)}`,externalId:String(page.pageid||''),title:page.title,originalTitle:null,creator:'Wikipedia 작품 정보',year:year(description),mediaType,posterUrl:page.original?.source||page.thumbnail?.source?String(page.original?.source||page.thumbnail?.source).replace(/^http:/,'https:'):null,description:description||'Wikipedia 작품 정보',tags:[mediaType],source:'Wikipedia',providerRank}}).filter(item=>item.mediaType!=='OTHER')}
async function wikidataSearchIdentity(q,signal){const language=/[가-힣]/u.test(q)?'ko':'en',data=await wikidata({action:'wbsearchentities',search:q,language,uselang:'ko',type:'item',limit:'8'},signal);return(data.search||[]).map((item,providerRank)=>{const label=item.label||item.display?.label?.value||'',description=item.description||item.display?.description?.value||'',mediaType=wikipediaMediaType(label,description);return{id:`wikidata:${item.id}`,externalId:item.id,title:label,originalTitle:item.match?.language==='en'&&item.match?.text!==label?item.match.text:null,creator:'Wikidata 작품 정보',year:year(description),mediaType,posterUrl:null,description:description||'Wikidata 작품 정보',tags:[mediaType],source:'Wikidata',providerRank}}).filter(item=>item.title&&item.mediaType!=='OTHER')}
async function wikipediaArtwork(title,originalTitle,mediaType,release){const mediaHint={FILM:'영화',TV:'텔레비전',ANIME:'애니메이션',BOOK:'소설',MANGA:'만화'}[mediaType]||'',queries=[title,originalTitle,mediaHint?`${title} ${mediaHint}`:''].filter((value,index,list)=>value&&list.indexOf(value)===index);for(const query of queries){const u=new URL('https://ko.wikipedia.org/w/api.php');for(const[key,value]of Object.entries({action:'query',format:'json',formatversion:'2',generator:'prefixsearch',gpssearch:query,gpsnamespace:'0',gpslimit:'6',prop:'pageimages|pageterms',piprop:'original|thumbnail',pithumbsize:'1200',pilicense:'any',wbptterms:'description',redirects:'1',origin:'*'}))u.searchParams.set(key,value);const response=await timedFetch(u,{headers:{'user-agent':'TasteConstellation/1.0 (artwork fallback)'}});if(!response.ok)continue;const data=await response.json(),wanted=[title,originalTitle].filter(Boolean).map(searchKey),ranked=(data.query?.pages||[]).filter(page=>page.original?.source||page.thumbnail?.source).map(page=>{const key=searchKey(page.title.replace(/\s*\((?:\d{4}년?\s*)?(?:영화|드라마|애니메이션|소설|만화|텔레비전)\)$/u,'')),description=(page.terms?.description||[]).join(' '),exact=wanted.includes(key),typeMatch=mediaType==='FILM'?/영화|film/iu.test(description):mediaType==='TV'?/텔레비전|드라마|series/iu.test(description):mediaType==='ANIME'?/애니메이션|anime/iu.test(description):mediaType==='MANGA'?/만화|manga|comic/iu.test(description):mediaType==='BOOK'?/소설|책|novel|book/iu.test(description):false;if(!exact||!typeMatch||(release&&!String(page.title+' '+description).includes(release)))return{page,score:0};return{page,score:100+(page.original?.source?8:0)-(/동음이의|분류:/u.test(`${page.title} ${description}`)?120:0)}}).filter(candidate=>candidate.score>=58).sort((a,b)=>b.score-a.score),chosen=ranked[0]?.page;if(chosen)return{posterUrl:String(chosen.original?.source||chosen.thumbnail?.source).replace(/^http:/,'https:'),pageTitle:chosen.title,pageUrl:`https://ko.wikipedia.org/wiki/${encodeURIComponent(String(chosen.title).replace(/ /g,'_'))}`,source:'Wikipedia'}}return null}
async function tmdbAnimeArtwork(title,originalTitle,env,release){if(!env.TMDB_READ_TOKEN)return null;for(const query of [originalTitle,title].filter((value,index,list)=>value&&list.indexOf(value)===index)){const url=new URL('https://api.themoviedb.org/3/search/multi');url.searchParams.set('query',query);url.searchParams.set('language','ko-KR');url.searchParams.set('include_adult','false');const response=await timedFetch(url,{headers:{authorization:`Bearer ${env.TMDB_READ_TOKEN}`,accept:'application/json'}});if(!response.ok)continue;const data=await response.json(),wanted=[title,originalTitle].filter(Boolean).map(searchKey),ranked=(data.results||[]).filter(item=>(item.media_type==='movie'||item.media_type==='tv')&&item.poster_path&&(!release||year(item.release_date||item.first_air_date)===release)&&item.original_language==='ja'&&(item.genre_ids||[]).includes(16)).map(item=>{const keys=[item.title,item.name,item.original_title,item.original_name].filter(Boolean).map(searchKey),exact=keys.some(key=>wanted.includes(key)),near=keys.some(key=>wanted.some(value=>key.startsWith(value)||value.startsWith(key)));return{item,score:(exact?100:near?65:0)+(item.media_type==='tv'?8:4)+(Number(item.popularity)||0)/100}}).filter(candidate=>candidate.score>=65).sort((a,b)=>b.score-a.score),chosen=ranked[0]?.item;if(chosen)return{posterUrl:`https://image.tmdb.org/t/p/original${chosen.poster_path}`,source:'TMDB',pageUrl:`https://www.themoviedb.org/${chosen.media_type}/${chosen.id}`}}return null}
async function artwork(request,env){const u=new URL(request.url),title=(u.searchParams.get('title')||'').trim().slice(0,300),creator=(u.searchParams.get('creator')||'').trim().slice(0,200),originalTitle=(u.searchParams.get('originalTitle')||'').trim().slice(0,300),mediaType=(u.searchParams.get('mediaType')||'OTHER').toUpperCase(),externalId=(u.searchParams.get('externalId')||'').trim().slice(0,100);if(!title)return json({posterUrl:null,message:'작품 제목이 필요합니다.'},400);if((mediaType==='FILM'||mediaType==='TV')&&env.TMDB_READ_TOKEN){const kind=mediaType==='FILM'?'movie':'tv';let id=/^\d+$/.test(externalId)?externalId:null,defaultPath=null;if(!id){const searchUrl=new URL(`https://api.themoviedb.org/3/search/${kind}`);searchUrl.searchParams.set('query',originalTitle||title);searchUrl.searchParams.set('language','ko-KR');searchUrl.searchParams.set('include_adult','false');const found=await timedFetch(searchUrl,{headers:{authorization:`Bearer ${env.TMDB_READ_TOKEN}`,accept:'application/json'}});if(found.ok){const data=await found.json(),release=u.searchParams.get('year'),names=[title,originalTitle].filter(Boolean).map(referenceKey),first=(data.results||[]).find(item=>{
  const titles=[item.title,item.name,item.original_title,item.original_name].filter(Boolean);
  return (!titles.length||titles.some(t=>names.includes(referenceKey(t)))) &&
    (!release||year(item.release_date||item.first_air_date)===release);
});id=first?.id?String(first.id):null;defaultPath=first?.poster_path||null}}if(id){const imagesUrl=new URL(`https://api.themoviedb.org/3/${kind}/${id}/images`);imagesUrl.searchParams.set('include_image_language','ko,en,null');const imagesResponse=await timedFetch(imagesUrl,{headers:{authorization:`Bearer ${env.TMDB_READ_TOKEN}`,accept:'application/json'}});if(imagesResponse.ok){const data=await imagesResponse.json(),ranked=(data.posters||[]).map(item=>({...item,score:(item.file_path===defaultPath?80:0)+(item.iso_639_1==='ko'?45:item.iso_639_1==='en'?25:8)+Math.min(24,(Number(item.height)||0)/80)+(Number(item.vote_average)||0)*2+Math.log2((Number(item.vote_count)||0)+1)})).sort((a,b)=>b.score-a.score),chosen=ranked[0];if(chosen?.file_path)return json({posterUrl:`https://image.tmdb.org/t/p/original${chosen.file_path}`,source:'TMDB',kind:'official-poster',selection:'한국어 대표 포스터·고해상도·커뮤니티 평가 우선',alternatives:ranked.slice(1,4).map(item=>`https://image.tmdb.org/t/p/w780${item.file_path}`)})}if(defaultPath)return json({posterUrl:`https://image.tmdb.org/t/p/original${defaultPath}`,source:'TMDB',kind:'official-poster',selection:'공식 대표 포스터'})}}if(mediaType==='ANIME'){try{const results=await aniList(originalTitle||title),matched=results[0];if(matched?.posterUrl)return json({posterUrl:matched.posterUrl,source:'AniList',kind:'official-cover',selection:'공식 고해상도 대표 커버'})}catch(error){console.error('AniList artwork unavailable',error)}}if(mediaType==='BOOK'){const candidates=[];if(env.GOOGLE_BOOKS_API_KEY){const url=new URL('https://www.googleapis.com/books/v1/volumes');url.searchParams.set('q',`intitle:${title}${creator?` inauthor:${creator}`:''}`);url.searchParams.set('langRestrict','ko');url.searchParams.set('maxResults','40');url.searchParams.set('key',env.GOOGLE_BOOKS_API_KEY);const response=await timedFetch(url);if(response.ok){const data=await response.json();for(const item of data.items||[]){const info=item.volumeInfo||{},hasQualityCover=Boolean(info.imageLinks?.medium||info.imageLinks?.large||info.imageLinks?.extraLarge),posterUrl=hasQualityCover?bookImage(info.imageLinks):null;if(!posterUrl)continue;const titleScore=searchKey(info.title)===searchKey(title)?70:searchKey(info.title).includes(searchKey(title))?28:0,creatorScore=creator&&searchKey((info.authors||[]).join(' ')).includes(searchKey(creator))?30:0,imageScore=info.imageLinks?.extraLarge?30:info.imageLinks?.large?24:info.imageLinks?.medium?18:10,culturalScore=publisherPriority(info.publisher)*3,languageScore=info.language==='ko'?35:0,metadataScore=(info.industryIdentifiers?.length||0)>0?6:0;candidates.push({posterUrl,publisher:info.publisher||null,isbn:(info.industryIdentifiers||[]).find(x=>x.type==='ISBN_13')?.identifier||null,score:titleScore+creatorScore+imageScore+culturalScore+languageScore+metadataScore,source:'Google Books'})}}}if(!candidates.length){const url=new URL('https://openlibrary.org/search.json');url.searchParams.set('q',title);url.searchParams.set('lang','ko');url.searchParams.set('limit','20');url.searchParams.set('fields','cover_i,publisher,language,title,author_name');const response=await timedFetch(url,{headers:{'user-agent':'TasteConstellation/1.0'}});if(response.ok){const data=await response.json();for(const item of data.docs||[]){if(!item.cover_i)continue;const titleScore=searchKey(item.title)===searchKey(title)?70:searchKey(item.title).includes(searchKey(title))?25:0,creatorScore=creator&&searchKey((item.author_name||[]).join(' ')).includes(searchKey(creator))?25:0,publisher=(item.publisher||[]).sort((a,b)=>publisherPriority(b)-publisherPriority(a))[0]||null;candidates.push({posterUrl:`https://covers.openlibrary.org/b/id/${item.cover_i}-L.jpg`,publisher,isbn:null,score:titleScore+creatorScore+20+publisherPriority(publisher)*3+(item.language?.includes('kor')?35:0),source:'Open Library'})}}}const chosen=candidates.sort((a,b)=>b.score-a.score)[0];if(chosen&&chosen.score>=45)return json({posterUrl:chosen.posterUrl,source:chosen.source,kind:'korean-edition-cover',publisher:chosen.publisher,isbn:chosen.isbn,selection:'한국어판·표지 해상도·주요 문학 출판사·서지 완성도 우선',note:'번역의 질은 구조화 데이터만으로 단정하지 않으며 대표 판본 후보를 우선 표시합니다.'})}
  // An empty exact record is safer than a near-title magazine, a remake or another season.
  if((mediaType==='FILM'||mediaType==='TV')&&externalId)return json({posterUrl:null,source:null});
  try{const fallback=await wikipediaArtwork(title,originalTitle,mediaType,u.searchParams.get('year'));if(fallback?.posterUrl)return json({posterUrl:fallback.posterUrl,source:fallback.source,kind:'reference-image',selection:'동일 작품의 Wikipedia 대표 이미지',referenceUrl:fallback.pageUrl})}catch(error){console.error('Wikipedia artwork fallback unavailable',error)}return json({posterUrl:null,source:null,selection:'사용 가능한 공식 이미지를 찾지 못했습니다.'})}
async function resilientArtwork(request,env){
  const url=new URL(request.url),mediaType=(url.searchParams.get('mediaType')||'OTHER').toUpperCase();
  if(mediaType!=='ANIME')return artwork(request,env);
  const title=(url.searchParams.get('title')||'').trim().slice(0,300),originalTitle=(url.searchParams.get('originalTitle')||'').trim().slice(0,300);
  if(!title)return json({posterUrl:null,message:'작품 제목이 필요합니다.'},400);
  const release=url.searchParams.get('year');
  const wanted=[title,originalTitle].filter(Boolean).map(searchKey).filter(Boolean),sameWork=item=>{
    if(release&&String(item.year)!==release)return false;
    const keys=[item.title,item.originalTitle].filter(Boolean).map(searchKey).filter(Boolean);
    return keys.some(key=>wanted.includes(key)||wanted.some(value=>key.length>=5&&value.length>=5&&(key.includes(value)||value.includes(key))));
  };
  try{
    const matched=(await aniList(originalTitle||title)).find(item=>item.posterUrl&&sameWork(item));
    if(matched)return json({posterUrl:matched.posterUrl,source:'AniList',kind:'official-cover',selection:'동일 작품으로 확인된 공식 고해상도 대표 커버',fallbackChain:['AniList','TMDB','Wikipedia']});
  }catch(error){console.error('AniList artwork unavailable',error)}
  try{
    const fallback=await tmdbAnimeArtwork(title,originalTitle,env,release);
    if(fallback?.posterUrl)return json({posterUrl:fallback.posterUrl,source:'TMDB',kind:'official-poster',selection:'AniList 대체 경로에서 동일 작품으로 확인한 TMDB 공식 포스터',referenceUrl:fallback.pageUrl,fallbackChain:['AniList','TMDB','Wikipedia']});
  }catch(error){console.error('TMDB anime artwork fallback unavailable',error)}
  try{
    const fallback=await wikipediaArtwork(title,originalTitle,'ANIME',release);
    if(fallback?.posterUrl)return json({posterUrl:fallback.posterUrl,source:'Wikipedia',kind:'reference-image',selection:'AniList·TMDB 장애 시 동일 작품의 Wikipedia 대표 이미지',referenceUrl:fallback.pageUrl,fallbackChain:['AniList','TMDB','Wikipedia']});
  }catch(error){console.error('Wikipedia anime artwork fallback unavailable',error)}
  return json({posterUrl:null,source:null,selection:'세 공급자에서 동일 작품으로 검증된 이미지를 찾지 못했습니다.',fallbackChain:['AniList','TMDB','Wikipedia']});
}
const searchKey=value=>entityText(value).replace(/[^a-z0-9가-힣ぁ-んァ-ン一-龯]/g,'');
const PRINT_MANGA_PATTERN=/^(?:만화|漫画|マンガ|comics?)$|\bmanga\b|comics?\s*(?:&|and)\s*graphic novels?|graphic novels?|일본\s*만화|코믹스|만화책/iu;
function classifyPrintMedia(item){
  if(item.mediaType!=='BOOK')return item;
  // Edition links store a series title when a provider sends a numbered volume.
  const edition=EDITORIAL_EDITIONS.has(item.id)&&editorialEdition({...item,title:seriesBaseTitle(item.title)});
  const manga=edition?.targetMediaType==='MANGA'||(item.tags||[]).some(tag=>PRINT_MANGA_PATTERN.test(tag))||
    /(?:만화판|코믹스|그래픽 노블)/u.test(item.title);
  return manga?{...item,mediaType:'MANGA'}:item;
}
function titleBigrams(value){const key=searchKey(value);if(key.length<2)return new Set(key?[key]:[]);return new Set(Array.from({length:key.length-1},(_,index)=>key.slice(index,index+2)))}
function titleSimilarity(left,right){const a=titleBigrams(left),b=titleBigrams(right);if(!a.size||!b.size)return 0;let shared=0;for(const gram of a)if(b.has(gram))shared++;return 2*shared/(a.size+b.size)}
function searchIdentityScore(item,query){const normalize=identityFamily(item)==='PRINT'?seriesBaseTitle:String,q=normalize(query),qKey=searchKey(q),aliases=[item.title,item.originalTitle].filter(Boolean).map(normalize),keys=aliases.map(searchKey),exact=keys.some(key=>key===qKey),contained=keys.some(key=>key&&qKey&&(key.includes(qKey)||(Array.from(key).length>=2&&qKey.includes(key)))),similarity=Math.max(0,...aliases.map(value=>titleSimilarity(value,q))),rank=Math.max(0,Number(item.providerRank)||0),provider=item.source,providerTrust=provider==='TMDB'?18:provider==='Wikipedia'?16:provider==='Wikidata'?15:provider==='AniList'?14:provider==='Google Books'?5:3,structured=provider==='Wikipedia'||provider==='Wikidata',base=exact?100:contained?76:structured?0:similarity>=.72?66:similarity>=.56?52:similarity*55;return Math.round(base+providerTrust-Math.min(15,rank*3)+(item.posterUrl?3:0)+(item.year?2:0))}
function rankSearchResults(items,query){return items.map(classifyPrintMedia).map(applyEditorialMedium).map(item=>({...item,identityScore:searchIdentityScore(item,query)})).filter(item=>item.identityScore>=55).sort((a,b)=>b.identityScore-a.identityScore||Number(a.providerRank||0)-Number(b.providerRank||0)).map(({providerRank,...item})=>item)}
function sortSearchResults(items,query){
  const exact=item=>identityFamily(item)==='PRINT'
    ? searchKey(seriesBaseTitle(item.title))===searchKey(seriesBaseTitle(query))
    : searchKey(item.title)===searchKey(query);
  return items.sort((a,b)=>Number(exact(b))-Number(exact(a))
    ||(exact(a)?Number(b.mediaType==='MANGA')-Number(a.mediaType==='MANGA'):0)
    ||(Number(b.identityScore)||0)-(Number(a.identityScore)||0));
}
const EDITION_WORDS='완결|완전판|애장판|특장판|한정판|특별판|초회판|초회한정특별판|합본판|개정판|신장판|소장판|컬러판|박스세트|세트|전권|deluxe|collector.?s edition|box set';
const hasVolumeMarker=title=>new RegExp(`(?:^|[\\s.·_:-])(?:제\\s*)?(?:vol(?:ume)?[.\\s]*)?\\d+(?:\\s*[-~]\\s*\\d+)?\\s*(?:권|권째)?(?:\\s*[\\[(][^\\])]*(?:${EDITION_WORDS})[^\\])]*[\\])])?\\s*$|[\\[(][^\\])]*(?:전\\s*\\d+\\s*권|${EDITION_WORDS})[^\\])]*[\\])]`,'iu').test(String(title||''));
function seriesBaseTitle(title){const original=String(title||'').normalize('NFKC').trim(),edition=new RegExp(`\\s*[\\[(][^\\])]*(?:전\\s*\\d+\\s*권|${EDITION_WORDS})[^\\])]*[\\])]\\s*`,'giu'),volume=/(?:[\s.·_:-]+)(?:제\s*)?(?:vol(?:ume)?[.\s]*)?\d+(?:\s*[-~]\s*\d+)?\s*(?:권|권째)?\s*$/iu,trailingEdition=new RegExp(`\\s*[-–—:]?\\s*(?:${EDITION_WORDS})\\s*$`,'iu');let value=original.replace(/^\s*\[(?:세트|SET|전권|예약판매)[^\]]*\]\s*/iu,'').replace(edition,' ').replace(volume,'').replace(trailingEdition,'').replace(volume,'').replace(/[\s.·_:-]+$/u,'').replace(/\s+/g,' ').trim();return value||original}
// A volume marker is meaningful for film sequels and TV seasons. Strip it only in print.
const identityAliases=item=>[item.title,item.originalTitle].filter(Boolean)
  .map(identityFamily(item)==='PRINT'?seriesBaseTitle:String).map(searchKey).filter(Boolean);
const identityFamily=item=>item.mediaType==='BOOK'||item.mediaType==='MANGA'?'PRINT':item.mediaType;
const sameIdentity=(left,right)=>{if(left.mediaType!==right.mediaType)return false;const aliases=new Set(identityAliases(left));if(!identityAliases(right).some(alias=>aliases.has(alias)))return false;if(identityFamily(left)==='PRINT'){
  const leftEdit=editedWork(left),rightEdit=editedWork(right);
  if(leftEdit?.id&&rightEdit?.id&&leftEdit.id!==rightEdit.id&&leftEdit.year===rightEdit.year&&leftEdit.title===rightEdit.title)return false;
  const credited=w=>/^Wiki/i.test(w.source)||/^(?:작자 미상|정보 없음|미상)$/u.test(w.creator)?'':searchKey(w.creator);
  const a=credited(left),b=credited(right);
  return !a||!b||a===b;
}const a=Number(left.year),b=Number(right.year);return a===b};
function canonicalIdentity(item){const aliases=identityAliases(item).sort((a,b)=>a.length-b.length||a.localeCompare(b)),family=identityFamily(item),yearPart=family==='PRINT'?'series':Number(item.year)||'unknown';return`${item.mediaType.toLowerCase()}:${aliases[0]||searchKey(item.id)}:${yearPart}`}
function dedupe(items,query=''){const groups=[],qKey=searchKey(seriesBaseTitle(query));for(const item of items){const baseTitle=seriesBaseTitle(item.title),baseKey=searchKey(baseTitle),print=identityFamily(item)==='PRINT',derivative=/리버시|외전|스핀\s*오프|후속편|속편|side\s*story|reversi|4컷\s*만화|팬북|가이드북|캐릭터북|화보집|일러스트집|설정집|소설판/iu.test(baseTitle);if(print&&qKey&&baseKey!==qKey&&baseKey.includes(qKey)&&derivative)continue;const prepared={...item,_baseTitle:baseTitle},group=groups.find(candidate=>candidate.every(existing=>sameIdentity(existing,prepared)));if(group)group.push(prepared);else groups.push([prepared])}return groups.map(group=>{const ranked=[...group].sort((a,b)=>{const score=x=>(x.posterUrl?8:0)+(x.title===x._baseTitle?6:0)-(hasVolumeMarker(x.title)?2:0)+(x.originalTitle?2:0)+(x.source==='AniList'?2:x.source==='TMDB'?1:0);return score(b)-score(a)}),best=ranked[0],print=identityFamily(best)==='PRINT',aliases=[...new Set(group.flatMap(identityAliases))];if(!print)return{...best,canonicalKey:canonicalIdentity(best),identityAliases:aliases};const editionItems=group.filter(x=>x.source!=='Wikipedia'),merged={...best,title:best._baseTitle,editionCount:Math.max(1,editionItems.length),source:[...new Set(group.map(x=>x.source))].join(' · '),identityAliases:aliases};return{...merged,canonicalKey:canonicalIdentity(merged)}}).map(({_baseTitle,...item})=>item).slice(0,18)}
async function enrichSeriesCovers(items,candidates,signal){
  return Promise.all(items.map(async item=>{
    if(item.mediaType!=='MANGA')return item;
    const wiki=candidates.find(w=>w.source==='Wikipedia'&&w.posterUrl&&w.mediaType==='MANGA'&&
      searchKey(w.title)===searchKey(item.title));
    if(wiki)return {...item,posterUrl:wiki.posterUrl,artworkSource:'Wikipedia',
      wikipediaUrl:'https://ko.wikipedia.org/wiki/'+encodeURIComponent(wiki.title.replace(/ /g,'_'))};
    if(signal.aborted)return item;
    try{
      const cover=await wikipediaSeriesCover(item.title,signal);
      return cover?{...item,posterUrl:cover.posterUrl,artworkSource:cover.source,wikipediaUrl:cover.pageUrl,
        artworkSelection:'Wikipedia 시리즈 문서의 대표 이미지(1권 표지 우선)'}:item;
    }catch{return item}
  }));
}
// R11: exact provider volume labels; identical series titles do not establish identity.
const volumeIdentityR11=[
 {id:'googlebooks:B3eDEQAAQBAJ',year:2025,media:'BOOK',creator:'김충진',title:'구조의 변신을 추구하는 폴리매스',label:'제1편 · 접이식 패널 시스템',isbn:'9791142136733',aliases:['구조의 변신을 추구하는 폴리매스 제1편','구조의 변신을 추구하는 폴리매스 접이식 패널 시스템','구조의 변신을 추구하는 폴리매스 제1편 접이식 패널 시스템'],source:'https://play.google.com/store/books/details?id=B3eDEQAAQBAJ',isbnSource:'https://www.yes24.com/product/goods/147752008'},
 {id:'googlebooks:vgWFEQAAQBAJ',year:2025,media:'BOOK',creator:'김충진',title:'구조의 변신을 추구하는 폴리매스',label:'제2편 · 부유식 패널 시스템',isbn:'9791142142185',aliases:['구조의 변신을 추구하는 폴리매스 제2편','구조의 변신을 추구하는 폴리매스 부유식 패널 시스템','구조의 변신을 추구하는 폴리매스 제2편 부유식 패널 시스템'],source:'https://play.google.com/store/books/details?id=vgWFEQAAQBAJ',isbnSource:'https://ebook-product.kyobobook.co.kr/dig/epd/sam/E000011694410'}
];
function exactVolumeIdentityR11(w){
 const v=volumeIdentityR11.find(v=>w.id===v.id&&w.title===v.title&&w.creator===v.creator&&Number(w.year)===v.year&&w.mediaType===v.media);
 return v?{...w,editionLabel:v.label,aliases:[...new Set([...(w.aliases||[]),...v.aliases])]}:w;
}

const filmIdentityR11=[{"id": "tmdb:movie:2015", "externalId": "2015", "rawTitle": "밀양", "rawOriginalTitle": "밀양", "rawYear": 2007, "media": "FILM", "rawCreator": "영화", "title": "밀양", "year": 2007, "creator": "이창동", "canonical": "film:밀양:2007", "label": "2007 극영화", "source": "https://www.koreanfilm.or.kr/eng/films/index/filmsView.jsp?movieCd=20070115", "crossSource": "https://www.criterion.com/films/27750-secret-sunshine"}, {"id": "tmdb:movie:687163", "externalId": "687163", "rawTitle": "프로젝트 헤일메리", "rawOriginalTitle": "Project Hail Mary", "rawYear": 2026, "media": "FILM", "rawCreator": "영화", "title": "프로젝트 헤일메리", "year": 2026, "creator": "필 로드 · 크리스토퍼 밀러", "canonical": "film:프로젝트헤일메리:2026", "label": "2026 극영화 · 소설과 구분", "source": "https://www.sonypictures.co.uk/movies/project-hail-mary", "crossSource": "https://www.acmi.net.au/works/127017--project-hail-mary/"}, {"id": "wikidata:Q6434144", "externalId": "Q6434144", "rawTitle": "신 에반게리온 극장판", "rawOriginalTitle": null, "rawYear": 2021, "media": "ANIME", "rawCreator": "Wikidata 작품 정보", "title": "신 에반게리온 극장판", "year": 2021, "creator": "안노 히데아키", "canonical": "anime:신에반게리온극장판:2021", "label": "2021 완결 극장판 · 세부 수정판 미지정", "source": "https://jfdb.jp/en/title/9568", "crossSource": "https://www.wikidata.org/wiki/Q6434144", "additionalSource": "https://www.youtube.com/watch?v=d8mf0qDD3Qg"}, {"id": "tmdb:movie:283566", "externalId": "283566", "rawTitle": "신 에반게리온 극장판 :ll", "rawOriginalTitle": "シン・エヴァンゲリオン劇場版:||", "rawYear": 2021, "media": "ANIME", "rawCreator": "일본 애니메이션", "title": "신 에반게리온 극장판", "year": 2021, "creator": "안노 히데아키", "canonical": "anime:신에반게리온극장판:2021", "label": "2021 완결 극장판 · 세부 수정판 미지정", "source": "https://jfdb.jp/en/title/9568", "crossSource": "https://www.wikidata.org/wiki/Q6434144", "additionalSource": "https://www.youtube.com/watch?v=d8mf0qDD3Qg"}, {"id": "tmdb:movie:122", "externalId": "122", "rawTitle": "반지의 제왕: 왕의 귀환", "rawOriginalTitle": "The Lord of the Rings: The Return of the King", "rawYear": 2003, "media": "FILM", "rawCreator": "영화", "title": "반지의 제왕: 왕의 귀환", "year": 2003, "creator": "피터 잭슨", "canonical": "film:반지의제왕왕의귀환:2003", "label": "2003 극영화 · 확장판 여부 미지정", "source": "https://catalog.afi.com/Catalog/moviedetails/54279", "crossSource": "https://www.acmi.net.au/works/102343--the-lord-of-the-rings-the-return-of-the-king/"}, {"id": "tmdb:movie:17962", "externalId": "17962", "rawTitle": "원더풀 라이프", "rawOriginalTitle": "ワンダフルライフ", "rawYear": 1999, "media": "FILM", "rawCreator": "영화", "title": "원더풀 라이프", "year": 1998, "creator": "고레에다 히로카즈", "canonical": "film:원더풀라이프:1998", "label": "1998 제작·영화제 / 1999 일본 개봉", "source": "https://jfdb.jp/en/title/10037", "crossSource": "https://www.wikidata.org/wiki/Q1139458"}, {"id": "wikidata:Q1139458", "externalId": "Q1139458", "rawTitle": "원더풀 라이프", "rawOriginalTitle": null, "rawYear": 1998, "media": "FILM", "rawCreator": "Wikidata 작품 정보", "title": "원더풀 라이프", "year": 1998, "creator": "고레에다 히로카즈", "canonical": "film:원더풀라이프:1998", "label": "1998 제작·영화제 / 1999 일본 개봉", "source": "https://jfdb.jp/en/title/10037", "crossSource": "https://www.wikidata.org/wiki/Q1139458"}, {"id": "tmdb:movie:8587", "externalId": "8587", "rawTitle": "라이온 킹", "rawOriginalTitle": "The Lion King", "rawYear": 1994, "media": "FILM", "rawCreator": "영화", "title": "라이온 킹", "year": 1994, "creator": "로저 알러스 · 롭 민코프", "canonical": "film:라이온킹:1994", "label": "1994 애니메이션 극영화 · 2019판 아님", "source": "https://movies.disney.com/the-lion-king", "crossSource": "https://d23.com/a-to-z/lion-king-the-film/"}];
function exactFilmIdentityR11(w){
 const v=filmIdentityR11.find(v=>v.id===w.id&&String(w.externalId||'')===v.externalId&&w.mediaType===v.media&&
   ((w.title===v.rawTitle&&Number(w.year)===v.rawYear&&w.creator===v.rawCreator&&(w.originalTitle||null)===v.rawOriginalTitle)||
    (w.title===v.title&&Number(w.year)===v.year&&w.creator===v.creator)));
 if(!v)return w;
 return {...w,title:v.title,year:v.year,creator:v.creator,canonicalKey:v.canonical,editionLabel:v.label,evidenceUrl:v.source};
}
// Index only public, immutable references; never retain a reader's query or result.
const reviewedTitleIndex=new Map(), exactCatalogTitles=new Set();
for(const record of WORK_REFERENCES){
  let work=exactVolumeIdentityR11(publicReference(record));
  // The original short story has a stable, work-level authority record but
  // no verified first-publication cover. Label a later collection explicitly.
  // This is search-only; it does not alter the frozen recommendation catalog.
  if([work.mediaType,work.year,work.title].join('|')===SEARCH_IDENTITY_RECOVERY_Y.edition&&work.creator===SEARCH_IDENTITY_RECOVERY_Y.creator&&!work.id&&!work.providerId&&!work.posterUrl){
    const y=SEARCH_IDENTITY_RECOVERY_Y;work={...work,id:y.id,canonicalKey:y.id.slice(8),posterUrl:y.posterUrl,editionLabel:y.editionLabel,source:'검수 카탈로그 · 한국문학번역원',evidenceUrl:y.sourceUrl,searchOnly:true,searchable:true};
  }
  if(work.directOnly||work.catalogStatus==='quarantined'||CATALOG_NON_WORK_IDS.has(work.id)||isExcludedDigitalFiction(work)||
    (work.searchOnly&&identityFamily(work)==='PRINT'&&isStudyBookMetadata(work)))continue;
  exactCatalogTitles.add(referenceKey(work.title));
  for(const key of new Set([work.title,work.originalTitle,...(work.aliases||[])].map(reviewedTitleKey).filter(Boolean))){
    if(!reviewedTitleIndex.has(key))reviewedTitleIndex.set(key,[]);
    reviewedTitleIndex.get(key).push(work);
  }
}
// AE: only independently confirmed exact records become search-visible.
// This separate index cannot alter WORK_REFERENCES, destination eligibility,
// or existing saved-work keys. A documented edition without authenticated
// cover is searchable with a blank cover, never another edition's artwork.
const verifiedEditionIndexAE=new Map();
for(const receipt of clSearchRecords(SEARCH_IDENTITIES_AE)){
 const w=receipt.record;if(w.catalogStatus==='quarantined'||isExcludedDigitalFiction(w)||isStudyBookMetadata(w))continue;
 for(const alias of receipt.aliases){
  const key=reviewedTitleKey(alias);if(!key)continue;
  exactCatalogTitles.add(referenceKey(alias));
  if(!verifiedEditionIndexAE.has(key))verifiedEditionIndexAE.set(key,[]);
  verifiedEditionIndexAE.get(key).push(w);
 }
}
const originalSeriesR11=[{"id": "catalog:manga:chi-chikyuu-no-undou-ni-tsuite:2020-series", "canonicalKey": "manga:chi-chikyuu-no-undou-ni-tsuite:2020-series", "title": "지. -지구의 운동에 대하여-", "originalTitle": "チ。―地球の運動について―", "creator": "우오토", "year": 2020, "mediaType": "MANGA", "editionLabel": "2020–2022 일본 원작 시리즈 · 번역 1권/애니와 구분", "evidenceUrl": "https://www.shogakukan.co.jp/news/331744", "publisherSource": "https://adpocket.shogakukan.co.jp/adnews/19488/", "description": "15세기 유럽을 배경으로 여러 인물이 금지된 지동설을 탐구하고, 목숨을 걸고 지식의 단서를 이어 가는 만화.", "tags": ["지식", "천문학", "진실", "세대 계승"], "aliases": ["지. 지구의 운동에 대하여", "지. -지구의 운동에 대하여-", "지. (지구의 운동에 대하여)", "チ。―地球の運動について―", "Orb: On the Movements of the Earth"], "searchOnly": true, "searchable": true, "searchIdentityVerifiedAE": true, "editionVerified": true, "source": "검수 카탈로그 · 원작 서지", "posterUrl": null, "catalogStatus": "verified", "editorialIntro": "15세기 유럽을 배경으로 여러 인물이 금지된 지동설을 탐구하고, 목숨을 걸고 지식의 단서를 이어 가는 만화."}, {"id": "catalog:manga:hoshin-engi-fujisaki:1996-series", "canonicalKey": "manga:hoshin-engi-fujisaki:1996-series", "title": "봉신연의", "originalTitle": "封神演義", "creator": "후지사키 류", "year": 1996, "mediaType": "MANGA", "editionLabel": "1996 후지사키 류 일본 원작 시리즈 · 각색과 구분", "evidenceUrl": "https://www.shueisha.co.jp/books/items/contents_amp.html?jdcn=08872141872141315501", "publisherSource": "https://www.shueisha.co.jp/books/items/contents.html?isbn=978-4-08-619584-3&mode=1", "description": "중국 은나라 말기를 배경으로 선인 태공망이 봉신 계획을 수행하며 인간계와 선인계의 갈등에 맞서는 일본 만화.", "tags": ["신화", "판타지", "역사", "선택"], "aliases": ["봉신연의", "봉신 연의", "封神演義", "Hoshin Engi", "후지사키 류 봉신연의"], "searchOnly": true, "searchable": true, "searchIdentityVerifiedAE": true, "editionVerified": true, "source": "검수 카탈로그 · 원작 서지", "posterUrl": null, "catalogStatus": "verified", "editorialIntro": "중국 은나라 말기를 배경으로 선인 태공망이 봉신 계획을 수행하며 인간계와 선인계의 갈등에 맞서는 일본 만화."}, {"id": "catalog:manga:one-outs-kaitani:1998-series", "canonicalKey": "manga:one-outs-kaitani:1998-series", "title": "원 아웃", "originalTitle": "ONE OUTS", "creator": "카이타니 시노부", "year": 1998, "mediaType": "MANGA", "editionLabel": "1998 일본 원작 시리즈 · 1999 단행본 시작", "evidenceUrl": "https://www.ntv.co.jp/oneouts/", "publisherSource": "https://www.shueisha.co.jp/books/items/contents.html?jdcn=08875799875799315501", "description": "프로 야구 팀의 타자 코지마가 내기 야구에서 무패인 투수 도쿠치 토아를 만나며, 계약과 규칙을 둘러싼 심리전이 벌어진다.", "tags": ["야구", "심리전", "계약", "스포츠"], "aliases": ["원 아웃", "원아웃", "ONE OUTS", "원 아웃(ONE OUTS)", "카이타니 시노부 원 아웃"], "searchOnly": true, "searchable": true, "searchIdentityVerifiedAE": true, "editionVerified": true, "source": "검수 카탈로그 · 원작 서지", "posterUrl": null, "catalogStatus": "verified", "editorialIntro": "프로 야구 팀의 타자 코지마가 내기 야구에서 무패인 투수 도쿠치 토아를 만나며, 계약과 규칙을 둘러싼 심리전이 벌어진다."}];
for(const w of originalSeriesR11){
 for(const alias of w.aliases){
  const key=reviewedTitleKey(alias);if(!key)continue;
  exactCatalogTitles.add(referenceKey(alias));
  if(!verifiedEditionIndexAE.has(key))verifiedEditionIndexAE.set(key,[]);
  if(!verifiedEditionIndexAE.get(key).some(x=>x.id===w.id))verifiedEditionIndexAE.get(key).push(w);
 }
}
function reviewedSearchMatches(key, mediaType, searchableOnly = false) {
  const exact=verifiedEditionIndexAE.get(key)||[],prior=(reviewedTitleIndex.get(key)||[]);
  const all=[...prior.filter(w=>!exact.some(e=>e.id===w.id)),...exact];
  return all.filter(item =>
    (!item.edited || item.posterUrl || item.searchIdentityVerifiedAE) && (!searchableOnly || item.searchable) && (!mediaType || item.mediaType === mediaType)
  ).sort((a,b)=>Number(Boolean(a.searchOnly))-Number(Boolean(b.searchOnly))).map(item => ({
    ...item,
    id: item.id || `catalog:${canonicalIdentity(item)}`,
    canonicalKey: item.canonicalKey || canonicalIdentity(item)+(item.editionLabel?':'+item.id:''),
    identityAliases: [item.title,item.originalTitle,...(item.aliases || [])].map(referenceKey).filter(Boolean),
    source: item.source || '검수 카탈로그'
  }));
}
function enrichSearchMetadata(work){
  const candidates=new Set([work.title,work.originalTitle].filter(Boolean)
    .flatMap(title=>reviewedTitleIndex.get(reviewedTitleKey(title))||[]));
  if(!candidates.size)return work;
  return withWorkReference(work,[...candidates]);
}
function validSearchTitle(title){
  return Boolean(title)&&!/\uFFFD|(?:\p{M}\p{M}){2}/u.test(title)&&
    (title.match(/\p{M}/gu)||[]).length<=Math.max(3,title.length*.25);
}
function overlapsReviewedResult(item,verified){
  // The unrelated Korean novel remains findable via "기생수 책" and volume queries.
  // Its 2016 Google Books volumes were incorrectly linked to the Iwaaki comic.
  if(item.mediaType==='BOOK'&&referenceKey(item.creator)==='김지선'&&
    referenceKey(seriesBaseTitle(item.title))==='기생수'&&
    verified.some(w=>w.mediaType==='MANGA'&&referenceKey(w.title)==='기생수'))return true;
  return verified.some(work=>{
    const aliases=[work.title,work.originalTitle,...(work.aliases||[])].map(referenceKey).filter(Boolean);
    if(!item.year&&work.mediaType===item.mediaType&&identityFamily(item)!=='PRINT'&&
      [item.title,item.originalTitle].some(title=>aliases.includes(referenceKey(title))))return true;
    if(work.mediaType!=='TV'||!['TV','FILM'].includes(item.mediaType))return false;
    const title=referenceKey(item.title);
    // TV metadata may use bare numerals on Wiki. A numbered movie is still a sequel.
    return aliases.some(base=>{
      if(!title.startsWith(base)||title===base)return false;
      const tail=title.slice(base.length);
      return /(?:메이킹(?:필름|영상)?|벽난로(?:영상)?|제작이야기|fireplace)$/u.test(tail)||
        (item.mediaType==='TV'&&(/^(?:시즌\d+|\d+기|season\d+)$/u.test(tail)||
          (/^Wiki/i.test(item.source)&&/^\d{1,2}$/u.test(tail))));
    });
  });
}
function cleanSearchList(items){
  const key=w=>reviewedTitleKey(w.title
    .replace(/\s*\((?:\d{4}년?\s*)?(?:영화|애니메이션|드라마|텔레비전|소설|만화)\)$/u,'')
    .replace(/\s*시즌\s*(\d+)$/u,' $1'));
  const result=[];
  for(const w of items){
    if(!validSearchTitle(w.title))continue;
    // Resolve only checked id + title + year aliases whose target is actually present.
    const target=editorialEdition(w)?.target;
    if(target&&!w.searchIdentityVerifiedAE&&items.some(other=>other.id!==w.id&&other.title===target.title&&
      other.mediaType===target.mediaType&&Number(other.year)===target.year&&!editorialEdition(other)))continue;
    const wiki=/^Wiki/i.test(w.source);
    if(result.some(other=>other.id===w.id||(
      (other.mediaType===w.mediaType||(wiki&&w.mediaType==='FILM'&&other.mediaType==='ANIME'))&&
      key(w)===key(other)&&
      (wiki||/^Wiki/i.test(other.source))&&(!w.year||!other.year||Number(w.year)===Number(other.year))
    )))continue;
    result.push(w);
  }
  return result;
}
async function search(request,env,context){
  const url = new URL(request.url);
  const query = (url.searchParams.get('q') || '').trim();
  const {q, mediaType, key} = reviewedQuery(query, exactCatalogTitles);
  const shortQuery = Array.from(key).length < 2;
  const reviewed = key ? reviewedSearchMatches(key, mediaType, !shortQuery && !mediaType) : [];
  const sources = reviewed.length ? {'검수 카탈로그':'ok'} : {};
  const policy = {query, identityPolicy:'exact-title-media-v4', bookPolicy:'published-general-reading-only'};
  if (shortQuery) return json({items:cleanSearchList(reviewed), sources, ...policy});
  const verified=reviewedSearchMatches(key,mediaType).filter(work=>work.posterUrl&&work.year);
  // Share a single deadline including optional cover lookup. Explicit retries keep the
  // former seven-second provider window when a slower edition is worth waiting for.
  const full=url.searchParams.get('full')==='1';
  const signal=AbortSignal.timeout(full?7000:verified.length?1500:3000);
  const screen=!mediaType||['FILM','ANIME','TV'].includes(mediaType);
  const print=!mediaType||['BOOK','MANGA'].includes(mediaType);
  const providers = [
    ...(screen?[['TMDB',tmdb(q,env,signal)]]:[]),
    ...(print?[['Google Books',googleBooks(q,env,signal)],['Open Library',openLibrary(q,signal)]]:[]),
    ...(!mediaType||mediaType==='ANIME'?[['AniList',aniList(q,signal)]]:[]),
    ['Wikipedia',wikipediaSearch(q,signal)],['Wikidata',wikidataSearchIdentity(q,signal)]
  ];
  const settled = await Promise.allSettled(providers.map(([,result]) => result));
  const candidates = settled.flatMap((result,index) => {
    const [name] = providers[index];
    const configured = !(name==='TMDB'&&!env.TMDB_READ_TOKEN) && !(name==='Google Books'&&!env.GOOGLE_BOOKS_API_KEY);
    sources[name] = !configured ? 'needs_key' : result.status==='fulfilled' ? 'ok' : 'error';
    return result.status==='fulfilled' ? result.value : [];
  });
  for(const w of reviewed){if(!w.searchIdentityVerifiedAE||w.posterUrl||!w.year)continue;const same=candidates.find(x=>x.source==='TMDB'&&x.id===w.id&&x.mediaType===w.mediaType&&Number(x.year)===Number(w.year)&&x.posterUrl);if(same){w.posterUrl=same.posterUrl;w.artworkSource='TMDB · 동일 ID, 표지 별도 검수 전';}}
  const season = q.match(seasonSuffix)?.slice(1).find(Boolean);
  const external = candidates.filter(item => validSearchTitle(item.title) && isCatalogWork(item) &&
    !overlapsReviewedResult(item,verified) && (!season || [item.title,item.originalTitle].some(title =>
    title?.trim().match(seasonSuffix)?.slice(1).includes(season))) && !reviewed.some(match =>
    match.id === item.id ||
    (match.mediaType === item.mediaType &&
      (!item.year || +match.year === +item.year) &&
      [item.title,item.originalTitle].some(title => title &&
        [match.title,match.originalTitle,...(match.aliases || [])].some(alias => alias && reviewedTitleKey(alias) === reviewedTitleKey(title))))
  ));
  const candidatesByMedia=rankSearchResults(external,q).filter(item=>!mediaType||item.mediaType===mediaType);
  const grouped=dedupe(candidatesByMedia,q);
  const remaining=sortSearchResults((await enrichSeriesCovers(grouped,candidates,signal)).filter(isCatalogWork),q);
  const exactWorks=verified.map(reference=>{
    const index=remaining.findIndex(item=>{
      if(item.mediaType!==reference.mediaType)return false;
      if(reference.searchOnly && (reference.id===item.id || reference.providerId===item.id))return !item.year||!reference.year||Number(item.year)===Number(reference.year);
      if(reference.searchOnly && identityFamily(item)==='PRINT')return false;
      if(identityFamily(item)!=='PRINT'&&Number(item.year)!==Number(reference.year))return false;
      return [item.title,item.originalTitle].some(title=>reviewedTitleKey(title)===key)&&
        (identityFamily(item)!=='PRINT'||verified.filter(work=>work.mediaType===item.mediaType).length===1);
    });
    if(index<0)return reference;
    const [provider]=remaining.splice(index,1);
    return {...provider,...reference,source:reference.searchOnly?provider.source:reference.source,
      posterUrl:!reference.searchOnly&&provider.artworkSource==='Wikipedia'?provider.posterUrl:reference.posterUrl,
      editionCount:provider.editionCount};
  });
  if(exactWorks.length)sources['검수 카탈로그']='ok';
  const items=cleanSearchList([...reviewed,...exactWorks.filter(work=>!reviewed.some(item=>item.id===work.id)),
    ...remaining.filter(item=>!exactWorks.some(work=>work.providerId===item.id||sameIdentity(work,item))).map(enrichSearchMetadata)]).slice(0,18);
  if (!items.length && key) {
    items.push(...reviewedSearchMatches(key, mediaType).slice(0,18));
    if (items.length) sources['검수 카탈로그'] = 'ok';
  }
  // Correct the exact provider credit without migrating the provider ID.
  for(let i=0;i<items.length;i++)items[i]=exactFilmIdentityR11(exactVolumeIdentityR11(normalizeVisualSearchR10(items[i])));
  const printed=items.filter(item=>identityFamily(item)==='PRINT'&&item.canonicalKey);
  const keys=printed.map(w=>w.canonicalKey);
  for(const work of printed){
    if(keys.indexOf(work.canonicalKey)!==keys.lastIndexOf(work.canonicalKey)){
      work.canonicalKey+=':'+(searchKey(work.creator)||searchKey(work.id));
    }
  }
  await finishRecommendationWrite(context,persistCatalogWorks(env,items));
  const partial=Object.values(sources).includes('error');
  const response=json({items,sources,partial,...policy});
  if(partial)response.headers.set('X-Search-Partial','1');
  return response;
}
const WIKIDATA_API='https://www.wikidata.org/w/api.php';
const AWARD_CATALOG={
 BOOK:[
  ['Booker Prize',/booker prize|부커상/i],['International Booker Prize',/international booker|인터내셔널 부커/i],['Pulitzer Prize for Fiction',/pulitzer prize for fiction|퓰리처.*소설/i],['National Book Award for Fiction',/national book award for fiction|전미도서상.*소설/i],['National Book Award for Translated Literature',/national book award for translated literature|전미도서상.*번역/i],['Prix Goncourt',/prix goncourt|공쿠르상/i],['Hugo Award for Best Novel',/hugo award for best novel|휴고상.*장편/i],['Nebula Award for Best Novel',/nebula award for best novel|네뷸러상.*장편/i],['World Fantasy Award—Novel',/world fantasy award.*novel|세계환상문학상.*장편/i],['Akutagawa Prize',/akutagawa prize|아쿠타가와상/i]
 ],
 FILM:[
  ["Palme d'Or",/palme d.?or|황금종려/i],['Cannes Grand Prix',/cannes.*grand prix|칸.*그랑프리/i],['Cannes Jury Prize',/cannes.*jury prize|칸.*심사위원상/i],['Golden Lion',/golden lion(?!.*lifetime)|황금사자상(?!.*공로)/i],['Venice Grand Jury Prize',/venice.*grand jury|베니스.*심사위원대상/i],['Golden Bear',/golden bear(?!.*honorary)|황금곰상(?!.*명예)/i],['Berlin Grand Jury Prize',/berlin.*grand jury|베를린.*심사위원대상/i],['Academy Award for Best Picture',/academy award for best picture|아카데미.*작품상/i],['Academy Award for Best International Feature Film',/academy award.*international feature|아카데미.*국제.*영화/i],['Academy Award for Best Animated Feature',/academy award.*animated feature|아카데미.*장편.*애니메이션/i],['BAFTA Award for Best Film',/bafta.*best film|영국 아카데미.*작품/i],['Blue Dragon Film Award for Best Film',/blue dragon.*best (film|picture)|청룡영화상.*작품/i]
 ],
 ANIME:[
  ['Academy Award for Best Animated Feature',/academy award.*animated feature|아카데미.*장편.*애니메이션/i],['Annecy Cristal for a Feature Film',/annecy.*cristal.*feature|안시.*장편.*크리스털/i],['Annie Award for Best Animated Feature',/annie award.*best animated feature|애니상.*장편/i],['Japan Media Arts Festival Animation Grand Prize',/japan media arts festival.*animation.*grand prize|일본 미디어 예술제.*애니메이션.*대상/i],['Mainichi Film Award for Best Animation Film',/mainichi.*animation film|마이니치.*애니메이션영화상/i],['Ōfuji Noburō Award',/[oō]fuji nobur[oō]|오후지 노부로상/i],['Tokyo Anime Award Animation of the Year',/tokyo anime award.*animation of the year|도쿄 애니메 어워드.*올해/i]
 ]
};
AWARD_CATALOG.TV=AWARD_CATALOG.FILM;
function authoritativeAwards(items,mediaType){const rules=AWARD_CATALOG[mediaType]||[];return items.filter(item=>rules.some(([,pattern])=>pattern.test(item.label))).map(item=>{const match=rules.find(([,pattern])=>pattern.test(item.label));return{...item,canonical:match?.[0]||item.label,tier:'top'}})}
const entityText=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣ぁ-んァ-ン一-龯]/g,'');
async function wikidata(params,signal){const u=new URL(WIKIDATA_API);for(const[key,value]of Object.entries({...params,format:'json',origin:'*'}))u.searchParams.set(key,value);const r=await timedFetch(u,{signal,headers:{'user-agent':'TasteConstellation/1.0 (cultural-context enrichment)'}});if(!r.ok)throw new Error(`Wikidata ${r.status}`);return r.json()}
const claimIds=(entity,property)=>[...(entity?.claims?.[property]||[])].filter(claim=>claim.rank!=='deprecated').map(claim=>claim.mainsnak?.datavalue?.value?.id).filter(Boolean);
const claimYears=entity=>[...(entity?.claims?.P577||[])].map(claim=>claim.mainsnak?.datavalue?.value?.time?.match(/[+-](\d{4})-/)?.[1]).filter(Boolean).map(Number);
function entityLabels(entity){return[...Object.values(entity?.labels||{}),...Object.values(entity?.aliases||{}).flat()].map(item=>item?.value).filter(Boolean)}
function mediaHintScore(entity,mediaType){const description=Object.values(entity?.descriptions||{}).map(item=>item?.value).join(' ').toLowerCase(),hints={FILM:['film','movie','영화'],TV:['television','tv series','series','텔레비전','드라마'],BOOK:['novel','book','literary','소설','책','문학'],ANIME:['anime','animation','animated','애니메이션']}[mediaType]||[];return hints.some(hint=>description.includes(hint))?0.2:0}
function candidateScore(entity,{title,originalTitle,year:releaseYear,mediaType}){const wanted=[title,originalTitle].map(entityText).filter(Boolean),labels=entityLabels(entity).map(entityText),titleScore=wanted.some(value=>labels.includes(value))?.55:0,kindScore=mediaHintScore(entity,mediaType),years=claimYears(entity),yearScore=releaseYear&&years.some(value=>Math.abs(value-Number(releaseYear))<=1)?.25:0;return Number((titleScore+kindScore+yearScore).toFixed(2))}
// Verified entries remain available across cold starts and Wikidata outages.
// https://www.oscars.org/oscars/ceremonies/1985
const reviewedContext=new Map([
  ['FILM|1984|아마데우스',['Q190956',[['Q30','미국']], [{id:'Q102427',label:'아카데미 작품상'}]]],
  ['FILM|1966|퍼소나',['Q695255',[['Q34','스웨덴']],[]]],
  ['FILM|2014|인터스텔라',['Q13417189',[['Q30','미국'],['Q145','영국']],[]]]
]);
const recentContexts=new Map();
async function culturalContext(request){
  const params=new URL(request.url).searchParams;
  const title=(params.get('title')||'').trim(),year=params.get('year'),type=(params.get('mediaType')||'').toUpperCase();
  const reviewed=reviewedContext.get([type,year,title].join('|'));
  if(reviewed){
    const [entityId,places,prizes]=reviewed;
    return json({matched:true,entityId,entityUrl:'https://www.wikidata.org/wiki/'+entityId,label:title,
      countries:places.map(([id,label])=>({id,label})),awards:authoritativeAwards(prizes,type),
      confidence:1,source:'Wikidata',reviewed:true,catalogVersion:2});
  }
  const key=JSON.stringify([type,year,title,params.get('originalTitle')||'']);
  const cached=recentContexts.get(key);
  if(cached&&Date.now()-cached.time<3600000)return json(cached.data);
  const signal=AbortSignal.timeout(6000);
  const lookup=async params=>{
    for(let attempt=0;;attempt++){
      try{
        const result=await wikidata(params,signal);
        if(!result||result.error)throw new Error('Wikidata unavailable');
        return result;
      }catch(error){
        if(attempt||signal.aborted||/^Wikidata 4/.test(error.message))throw error;
        await new Promise(resolve=>setTimeout(resolve,180));
      }
    }
  };
  try{
    const response=await resolveCulturalContext(request,lookup);
    if(response.ok&&year&&key.length<=700){
      const data=await response.clone().json();
      if(data.matched){
        if(recentContexts.size>=128)recentContexts.delete(recentContexts.keys().next().value);
        recentContexts.set(key,{time:Date.now(),data});
      }
    }
    return response;
  }
  catch(error){
    if(cached&&Date.now()-cached.time<86400000)return json({...cached.data,stale:true});
    console.warn('cultural-context unavailable',error.name);
    return json({matched:false,source:'Wikidata',unavailable:true},503);
  }
}
async function resolveCulturalContext(request,lookup){const u=new URL(request.url),title=(u.searchParams.get('title')||'').trim().slice(0,300),originalTitle=(u.searchParams.get('originalTitle')||'').trim().slice(0,300),releaseYear=u.searchParams.get('year'),mediaType=(u.searchParams.get('mediaType')||'OTHER').toUpperCase();if(title.length<1)return json({matched:false,source:'Wikidata',message:'작품 제목이 필요합니다.'},400);const language=/[가-힣]/.test(title)?'ko':'en';let best;
  const queries=[[title,language]];
  const refs=WORK_REFERENCES.filter(w=>w.title===title&&w.year===Number(releaseYear)&&w.mediaType===mediaType&&w.catalogStatus!=='quarantined');
  const alias=refs.length===1&&refs[0].aliases?.find(name=>/^[a-z]/i.test(name)&&name!==title);
  if(originalTitle&&originalTitle!==title)queries.push([originalTitle,'en']);
  else if(alias)queries.push([alias,'en']);
  else if(language!=='en')queries.push([title,'en']);
  for(const [query,lang] of queries){
    const search=await lookup({action:'wbsearchentities',search:query,language:lang,uselang:'ko',type:'item',limit:'8'});
    const ids=(search.search||[]).map(item=>item.id).filter(Boolean);
    if(!ids.length)continue;
    const detail=await lookup({action:'wbgetentities',ids:ids.join('|'),props:'labels|aliases|descriptions|claims',languages:'ko|en',languagefallback:'1'});
    for(const entity of Object.values(detail.entities||{})){
      const dates=claimYears(entity);
      if(releaseYear&&dates.length&&!dates.some(year=>Math.abs(year-Number(releaseYear))<=1))continue;
      const confidence=candidateScore(entity,{title,originalTitle:query===alias?alias:originalTitle,year:releaseYear,mediaType});
      if(!best||confidence>best.confidence)best={entity,confidence};
    }
    if(best?.confidence>=.65)break;
  }
  if(!best||best.confidence<.65)return json({matched:false,source:'Wikidata',confidence:best?.confidence||0});
  const awardIds=[...new Set(claimIds(best.entity,'P166'))].slice(0,40),countryIds=[...new Set(claimIds(best.entity,'P495'))].slice(0,6),related=[...awardIds,...countryIds].slice(0,50),labels=related.length?await lookup({action:'wbgetentities',ids:related.join('|'),props:'labels',languages:'ko|en',languagefallback:'1'}):{entities:{}},labelFor=id=>labels.entities?.[id]?.labels?.ko?.value||labels.entities?.[id]?.labels?.en?.value||id,toItems=ids=>ids.map(id=>({id,label:labelFor(id)})),rawAwards=toItems(awardIds),awards=authoritativeAwards(rawAwards,mediaType);return json({matched:true,entityId:best.entity.id,entityUrl:`https://www.wikidata.org/wiki/${best.entity.id}`,label:best.entity.labels?.ko?.value||best.entity.labels?.en?.value||title,awards,countries:toItems(countryIds),excludedAwardCount:Math.max(0,rawAwards.length-awards.length),confidence:best.confidence,source:'Wikidata',catalogVersion:2,awardCatalog:{literature:10,film:12,animation:7},properties:{awards:'P166',countries:'P495'}})}
async function bookPublishers(request,env){const u=new URL(request.url),title=(u.searchParams.get('title')||'').trim().slice(0,300),creator=(u.searchParams.get('creator')||'').trim().slice(0,200);if(!title)return json({publishers:[],message:'작품 제목이 필요합니다.'},400);const sources=[];if(env.GOOGLE_BOOKS_API_KEY)sources.push((async()=>{const url=new URL('https://www.googleapis.com/books/v1/volumes');url.searchParams.set('q',`intitle:${title}${creator?` inauthor:${creator}`:''}`);url.searchParams.set('langRestrict','ko');url.searchParams.set('maxResults','20');url.searchParams.set('key',env.GOOGLE_BOOKS_API_KEY);const response=await timedFetch(url);if(!response.ok)throw new Error(`Google Books ${response.status}`);const data=await response.json();return(data.items||[]).map(item=>item.volumeInfo?.publisher).filter(Boolean).map(name=>({name,source:'Google Books'}))})());sources.push((async()=>{const url=new URL('https://openlibrary.org/search.json');url.searchParams.set('q',title);url.searchParams.set('lang','ko');url.searchParams.set('limit','12');url.searchParams.set('fields','title,author_name,publisher,language');const response=await timedFetch(url,{headers:{'user-agent':'TasteConstellation/1.0'}});if(!response.ok)throw new Error(`Open Library ${response.status}`);const data=await response.json();return(data.docs||[]).filter(item=>item.language?.includes('kor')).flatMap(item=>(item.publisher||[]).map(name=>({name,source:'Open Library'})))})());const settled=await Promise.allSettled(sources),map=new Map;for(const item of settled.flatMap(result=>result.status==='fulfilled'?result.value:[])){const name=String(item.name||'').trim().slice(0,200),key=entityText(name);if(!key)continue;const previous=map.get(key)||{name,sources:[]};if(!previous.sources.includes(item.source))previous.sources.push(item.source);map.set(key,previous)}return json({publishers:[...map.values()].slice(0,12),language:'ko',sources:{googleBooks:!!env.GOOGLE_BOOKS_API_KEY,openLibrary:true}})}
