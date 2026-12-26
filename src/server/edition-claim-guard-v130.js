// Evidence scope is bound to an exact edition, not to a similarly titled work.
// Reject contradictory pair claims before ranking AND again when building prose;
// structured factual repairs should be made in the source sheet, not in the UI.
const scopedClaimVetoH=[
 ['FILM|2009|마더',/유죄 판결을 받자/], // AN: investigation begins at detention/charge, not after verdict.
 ['MANGA|2026|블루 자이언트 모멘텀',/콩쿠르|음반 녹음|녹음실|개인 대회/],
 ['BOOK|1874|The Two Shipmates',/근속|연차|먼저 배에/],
 ['MANGA|2001|강철의 연금술사',/몸을 (?:전부 |통째로 )?잃은 형/],
 ['TV|2001|HERO (드라마)',/검사 시험/],
 ['FILM|2022|에브리씽 에브리웨어 올 앳 원스',/시간을 되돌릴 수 있어도|과거로 (?:돌아가|시간여행)/],
 ['BOOK|1897|드라큘라',/처음 들어온 이유는 환대|환대를 받으러/]
];
const blockedModeRelationsH=[
 // AN: independently reconfirmed generic community participation is not a DEEP structural analogy.
 ['deep','BOOK|2025|사랑해요 보물섬 남해 탐방','ANIME|2014|바라카몬'],
 ['deep','ANIME|1984|유리가면','BOOK|2022|유리가면: 무서운 아이'], // AQ: publisher credits original manga, not 1984 animation.
 ['story','FILM|2017|코코','TV|2017|작은 아씨들'], // Jo's wish to publish is NOT her family banning art.
 ['story','TV|2001|HERO (드라마)','FILM|2008|다크 나이트'], // No equivalent duty/conflict in evidence.
 ['idea','FILM|2022|에브리씽 에브리웨어 올 앳 원스','FILM|2013|어바웃 타임'], // Branching lives ≠ undoing a past event.
 // Independent I non-cohort panel: chronology/plot is not visual technique.
 // Keep the frozen score; quarantine these false claims in both directions.
 ['visual','FILM|1968|2001 스페이스 오디세이','FILM|2000|메멘토'],
 ['visual','FILM|1976|맨발의 눈길','TV|2016|디스 이즈 어스'],
 ['visual','ANIME|1997|소녀혁명 우테나','BOOK|1868|작은 아씨들'],
 ['visual','ANIME|1999|소녀혁명 우테나 - Adolescence 묵시록','BOOK|1868|작은 아씨들'],
 ['visual','TV|2013|더 폴','TV|2016|디스 이즈 어스']
];
const blockedModesH=new Set(blockedModeRelationsH.map(([m,...es])=>m+':'+es.sort().join('~')));
function allowsScopedClaimH(a,b,mode,body=''){
 const ks=[editionKey(a),editionKey(b)];
 return !blockedModesH.has(mode+':'+[...ks].sort().join('~'))&&!scopedClaimVetoH.some(([k,p])=>ks.includes(k)&&p.test(body||''));
}

const formSourceH=new Map([
 ['FILM|2014|위플래쉬',['https://www.mzed.com/courses/the-art-technique-of-film-editing','편집자 Tom Cross: 공연의 편집']],
 ['FILM|2010|블랙 스완',['https://britishcinematographer.co.uk/matthew-libatique-asc-black-swan/','촬영감독 Matthew Libatique: 무용수와 카메라']],
 ['FILM|2014|버드맨',['https://mande.net/btl/awards/contender-cinematographer-emmanuel-lubezki-birdman','촬영감독 Emmanuel Lubezki: 무대 뒤 동선과 연속성']],
 ['ANIME|2009|레드라인',['https://madhouse.co.jp/english/works/movie_redline/','매드하우스: 손그림 레이스 제작']]
]);
function editorialVisualH(a,b){
 const p=visualModeEvidence(a,b);if(!p?.explicit)return null;
 const keys=[editionKey(a),editionKey(b)];if(!keys.every(k=>formSourceH.has(k)))return null;
 return {...p,method:'reviewed-form-contrast',fields:['form'],citations:keys.map(k=>({edition:k,facet:'form',source:formSourceH.get(k)[0],label:formSourceH.get(k)[1],kind:'observed'}))};
}
