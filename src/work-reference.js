function isGenericEditorial(text) {
  return /^(사람에게 다가갈수록 가시|위로 올라가고 싶은 욕망을|몸이 없는 관계 앞에서|잃어버린 것을 붙잡으려는|어른이 된다는 일을 가족|몸과 이름을 모두 바꿀|한 사람의 고독을 세계가|정의를 지키려는 선택이|기억이 만든 현실을|사랑이 끝난 뒤에도 관계|끝을 피할 수 없는 존재|진보라는 이름이 자연과)|(?:모습을 드러내는 순간까지 따라가는|한 장면 안에서 충돌시키는|앞에서 마지막 선택을 기다리는) 작품\.$/u.test(text);
}

function referenceKey(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

// @internal Normalize reviewed localized names without guessing from substring matches.
function cardTitleKey(refs){
  // @internal A canonical name or conflicting alias resolves only to itself.
  const names=new Map();
  for(const w of refs)for(const a of [w.title,...w.aliases||[]]){
    const k=referenceKey(a),t=referenceKey(w.cardFamily||w.title);
    if(k)names.set(k,names.has(k)&&names.get(k)!==t?k:t);
  }
  return s=>{const k=referenceKey(s);return names.get(k)||k};
}

// @internal Match localized catalog aliases, not all works with a similar
// @internal name. In particular, adaptations and unrelated books are distinct.
function archiveTitleIndex(rows,key){
  const index=new Map();
  const labels=w=>[key(w.title),key(w.originalTitle||w.original_title)].filter(Boolean);
  function add(row){
    if(!row)return;
    for(const label of labels(row)){
      if(!index.has(label))index.set(label,[]);
      index.get(label).push(row);
    }
  }
  rows.forEach(add);
  const has=work=>labels(work).some(label=>index.get(label)?.some(saved=>{
    const media=saved.mediaType||saved.media_type||saved.type;
    if(media&&media!=='OTHER'&&media!==(work.mediaType||work.type))return false;
    if(media==='BOOK'||media==='MANGA'){
      return missingCreator(saved.creator)||missingCreator(work.creator)||referenceKey(saved.creator)===referenceKey(work.creator);
    }
    const year=Number(saved.year||saved.release_year);
    return !year||!work.year||year===Number(work.year);
  }));
  return {add,has};
}

function missingCreator(value) {
  return /^(?:작자미상|미상|정보없음|제작진정보없음|영화|tv시리즈|일본애니메이션|애니메이션|도서|위키백과작품정보|wikipedia작품정보|wikidata작품정보)?$/u.test(referenceKey(value));
}

// @internal A corrected provider identity may coexist with historical, year-qualified links.
function publicReference(work) {
  return work.providerOnly ? {...work,legacyId:work.id,id:work.providerId} : work;
}

// @internal Supplement the v125 audit without transferring any edition cover by title alone.
function verifiedCover(item,work){
  if(!work.posterUrl&&item.id==='tmdb:movie:814681'&&Number(work.year)===2021)
    return 'https://jimff.org/db/9904_db/FILM_PHOTO//mm_348319e202464c.jpg';
  if(item.id==='tmdb:tv:84196'&&Number(work.year)===1997)
    return 'https://image.tmdb.org/t/p/original/rTel6bl56y8aJ48Hg7V4nihn2fA.jpg';
  if(item.id==='googlebooks:rpXAjwEACAAJ'&&work.id===item.id)
    return 'https://m.media-amazon.com/images/P/3770493826.01.L.jpg';
  if(item.id==='wikidata:Q13511909'&&Number(work.year)===2013)
    return 'https://d1admssb6xldlj.cloudfront.net/images/series/kv/arise_1_new.jpg';
  if((!item.id||item.id.startsWith('catalog:'))&&item.title==='눈길'&&item.mediaType==='BOOK'&&item.year===1977&&
     Number(work.year)===1977&&work.creator==='이청준'&&!work.posterUrl&&!/^(googlebooks|openlibrary):/.test(work.id||''))
    return 'https://image.yes24.com/goods/8153479/XL';
  return '';
}
function withWorkReference(work, references) {
  const media = work.mediaType || work.type;
  const titles = [work.title, work.originalTitle].map(referenceKey).filter(Boolean);
  const year = Number(work.year);
  const creator = referenceKey(work.creator);
  const matched = references.filter(item => item.catalogStatus!=='quarantined' && (!item.directOnly||item.id===work.id) &&
    (item.mediaType === media || (media === 'OTHER' && item.mediaType === 'GAME')) &&
    (year === item.year || ((!year || media==='BOOK' || media==='MANGA') && !missingCreator(creator) && creator === referenceKey(item.creator))) &&
    (!['BOOK','MANGA'].includes(media) || missingCreator(creator) || missingCreator(item.creator) ||
      creator === referenceKey(item.creator) || (work.id && (item.id===work.id || item.providerId===work.id))) &&
    [item.title, ...(item.aliases || [])].some(title => titles.includes(referenceKey(title))));
  const item = matched.find(ref => work.id && (ref.id===work.id || ref.providerId===work.id)) ||
    (matched.length===1 && matched[0]);
  if (!item) return work;
  // @internal A missing cover does not invalidate an independently reviewed credit or one-line review.
  if(missingCreator(creator)&&!missingCreator(item.creator))work={...work,creator:item.creator};
  if(item.editorialIntro&&(item.edited||!work.editorialIntro||isGenericEditorial(work.editorialIntro))){
    work={...work,editorialIntro:item.editorialIntro,...(item.edited?{quote:null}:{})};
  }
  // @internal Do not transfer a cover from one physical edition to another.
  const supplement=!item.posterUrl&&verifiedCover(item,work);
  if(supplement)return {...work,posterUrl:supplement,reviewedPosterUrl:supplement};
  if(!item.posterUrl || (item.searchOnly && item.id && (media==='BOOK'||media==='MANGA') &&
    work.id && ![item.id,item.providerId].includes(work.id)))return work;
  return {
    ...work,
    mediaType: item.mediaType,
    type: item.mediaType,
    year: work.year || item.year,
    posterUrl: item.posterUrl || work.posterUrl,
    reviewedPosterUrl: item.posterUrl,
    canonicalKey: work.canonicalKey || item.canonicalKey,
    description: work.description || item.description,
    editorialIntro: work.editorialIntro || item.editorialIntro,
    tags: work.tags?.length ? work.tags : item.tags,
    recognition: item.recognition,
    referenceCountries: item.countries,
    evidenceUrl: item.evidenceUrl,
    referenceId: publicReference(item).id,
    referenceSource: item.source
  };
}

function hasWorkRecognition(work) {
  return Boolean(work.recognition?.length || work.wikidata?.awards?.some(award =>
    award.canonical || award.tier === 'top' || work.wikidata.catalogVersion === 2));
}

// @internal Keep exact title, season and media matching the same before and after network results.
const searchMediaLabels = {영화:'FILM', 소설:'BOOK', 책:'BOOK', 애니:'ANIME', 애니메이션:'ANIME', 만화:'MANGA'};
const seasonSuffix = /(?:시즌\s*(\d+)|(\d+)\s*기|season\s*(\d+)|第\s*(\d+)\s*期)$/iu;
function reviewedTitleKey(title) {
  return referenceKey(String(title || '').trim().replace(seasonSuffix, (_, ko, term, en, ja) => '시즌' + (ko || term || en || ja)));
}

function reviewedQuery(query, exactCatalogTitles) {
  const qualifier = !exactCatalogTitles.has(referenceKey(query)) &&
    query.match(/(?:\s+|\s*\()(영화|소설|책|애니메이션|애니|만화)\)?$/u);
  const q = qualifier ? query.slice(0, qualifier.index).trim() : query;
  const mediaType = qualifier ? searchMediaLabels[qualifier[1]] : null;
  const key = reviewedTitleKey(q);
  return {q, mediaType, key};
}
