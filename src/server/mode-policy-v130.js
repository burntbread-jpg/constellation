// Curated form links. Evidence is attached to a specific edition, not to a
// fuzzy title. The other cinematic approach may be a contrast, not a match.
const formExamples=new Map([
  ['FILM|2014|위플래쉬~FILM|2010|블랙 스완',['frame','드럼을 두드리는 손의 클로즈업과 니나의 몸에 붙어 도는 카메라. 무대 전체보다 연주자와 무용수의 몸이 먼저 압박을 보여준다.','스틱과 손을 잘라 붙이는 근접 숏','춤추는 니나의 움직임을 좇는 핸드헬드']],
  ['FILM|2014|위플래쉬~ANIME|2009|레드라인',['rhythm','앤드루의 스틱과 심벌 사이로 잘라 들어가던 박자가, 여기서는 바퀴와 노면 사이를 튀는 그림의 속도가 된다.','스틱과 심벌을 잘라 붙이는 박자','차량과 노면이 늘어지는 과장된 작화']],
  ['FILM|2014|위플래쉬~FILM|2014|버드맨',['camera','위플래쉬는 연주자의 긴장을 잘게 끊는다. 버드맨은 반대로 무대 뒤 복도를 끊기지 않는 듯 따라가며 긴장을 풀어 주지 않는다.','연주를 분절하는 빠른 컷','복도를 따라 끊기지 않는 듯 이어지는 촬영']]
]);
const formTerms={rhythm:'편집과 움직임의 박자',camera:'움직이는 시점',frame:'프레임 안의 배치',color:'색의 대비',space:'공간을 나누는 방식',line:'선과 형태의 움직임',time:'장면을 이어 붙이는 시간',viewpoint:'무엇을 보여 주고 가리는가',scale:'인물과 배경의 크기 차이',texture:'화면과 지면의 질감',light:'빛과 그림자의 배치',repetition:'이미지의 반복'};
const visualSeedWorks=[
  {id:'tmdb:movie:44214',title:'블랙 스완',originalTitle:'Black Swan',mediaType:'FILM',year:2010,creator:'대런 애러노프스키',description:'발레리나 니나는 백조와 흑조라는 다른 두 역할을 준비한다.',editorialIntro:'흑조 역까지 맡은 니나에게 완벽한 동작 하나가 낯선 몸처럼 다가온다.',posterUrl:'https://image.tmdb.org/t/p/w780/n7HKY5t09ZBv2KxMAQyEm17yrcv.jpg',evidenceUrl:'https://www.searchlightpictures.com/blackswan/'},
  {id:'tmdb:movie:194662',title:'버드맨',originalTitle:'Birdman or (The Unexpected Virtue of Ignorance)',mediaType:'FILM',year:2014,creator:'알레한드로 곤살레스 이냐리투',description:'슈퍼히어로를 연기했던 리건이 브로드웨이 무대에 연극을 올리려 한다.',editorialIntro:'객석에는 보이지 않는 복도에서도 리건의 공연은 계속된다.',posterUrl:'https://image.tmdb.org/t/p/w780/1gkCuaWZdzUfDazw6A1dvYfD8nz.jpg',evidenceUrl:'https://www.searchlightpictures.com/birdman'},
  ...WORK_REFERENCES.filter(w=>w.title==='레드라인'&&w.mediaType==='ANIME'&&w.year===2009).map(w=>({...w,id:w.providerId,source:'검수 카탈로그',description:'레이서 JP가 여러 행성에서 온 경쟁자들과 목숨을 건 자동차 경주에 참가한다.',evidenceUrl:'https://madhouse.co.jp/english/works/movie_redline/'}))
].filter(recommendationReadyForForm);
function recommendationReadyForForm(w){return !!(w.id&&w.title&&w.year&&w.creator&&w.posterUrl)}
// Two works can use the same broad axis incompatibly. Compare the observed
// device first. Prose must actually evoke something visible; change of
// narrator or chapter order alone is not photographed composition.
const formDevices=[
 /클로즈업|근접|밀착|가까이|얼굴 가까/,/고정|움직이지|정지|정면으로 멈/,/따라가|뒤따|뒤를 따|따라 이동|추적|핸드헬드/,
 /잘라|빠른 컷|교차|몽타주|삽입|짧은 쇼트/,/길게|롱테이크|오래 머무|긴 쇼트/,/대칭|중심축|중앙|정중앙/,
 /틀|창문|차창|문틀|창틀|사각형/,/역광|그림자|실루엣/,/반사|거울|유리/,/반복|되풀이/,/크기|작은|거대|광활/,
 /붉|빨강|적색/,/푸른|파란|청색/,/초록|녹색/,/실내|복도|계단|방 안/,/윤곽|외곽선|먹선|잉크|선화/,/수평|수직|가로|세로/,
 /카메라|쇼트|촬영|렌즈|앵글/,/텍스처|질감|표면|입자/
];
function presentForm(w,axis,text){
 if((w.mediaType||w.media_type)!=='BOOK')return true;
 return /묘사|이미지|눈동자|포스터|풍경|무늬|조명|반사|공간|시야|빛과|색채|강조|대비|보여|시각|시선|크기 차|옷의 색|카펫|배치|동선/.test(text)
  &&!(/서술 인칭|세대의 시간|시점에서 다음|문체|시기를 나누|인용문|부록/.test(text));
}
function visualModeEvidence(a,b){
  const ak=editionKey(a),bk=editionKey(b),explicit=formExamples.get(ak+'~'+bk)||formExamples.get(bk+'~'+ak);
  if(explicit)return {axis:explicit[0],score:1,evidence:explicit[1],details:formExamples.has(ak+'~'+bk)?explicit.slice(2):explicit.slice(2).reverse(),explicit:true};
  const left=visualFormProfiles.get(ak),right=visualFormProfiles.get(bk);
  if(!left||!right)return null;
  const overlap=[];
  for(const [axis,first] of left)for(const [other,second] of right){
    if(axis!==other||!formTerms[axis]||first===second)continue;
    if(!presentForm(a,axis,first)||!presentForm(b,axis,second))continue;
    const device=formDevices.filter(re=>re.test(first)&&re.test(second)).length;
    overlap.push({axis,first,second,device});
  }
  if(!overlap.length)return null;
  overlap.sort((x,y)=>y.device-x.device);
  const {axis,first,second,device}=overlap[0];
  return {axis,score:Math.min(.96,.62+Math.min(2,device)*.13+Math.min(2,overlap.length-1)*.035),details:[first,second],
    evidence:formTerms[axis]+' · 〈'+a.title+'〉: '+first+'. 〈'+b.title+'〉: '+second+'.'};
}
// QA-130-C/D/E: these legacy edition descriptions contain disproven or unsubstantiated
// scene details. No v128/v129 data migration: quarantine their old prose only
// in this opt-in candidate. Each may re-enter through independently cited facts.
const v130QuarantinedLegacy=new Set(['MANGA|1982|아키라','BOOK|2025|어스탐 경의 임사전언','FILM|2014|인터스텔라','MANGA|2007|잘 자, 푼푼','MANGA|2007|오야스미 푼푼','BOOK|2006|로드','ANIME|2024|지. -지구의 운동에 대하여-','ANIME|2004|몬스터','MANGA|1994|몬스터','FILM|2009|마더','BOOK|2022|하녀','FILM|2019|스토커 : 페르소나','TV|2025|보물섬','BOOK|1995|눈먼 자들의 도시']);
const v130PunpunEditions=new Set(['MANGA|2007|잘 자, 푼푼','MANGA|2007|오야스미 푼푼']);
const v130SameKnownEdition=(a,b)=>v130PunpunEditions.has(editionKey(a))&&v130PunpunEditions.has(editionKey(b));
const v130WeakRelationalClaims=[
 ['story','ANIME|1997|신세기 에반게리온 극장판 사도신생','FILM|2014|위플래쉬'],
 ['story','TV|2016|당신과 나, 그리고 그녀','MANGA|1998|배가본드'],
 ['discovery','ANIME|1995|공각기동대','FILM|1999|매트릭스'],
 // QA E: these earlier pair interpretations are not supported by their
 // scenes; a later independently sourced, differently substantiated link is
 // allowed. Frozen blind scores are not rewritten.
 ['discovery','MANGA|1970|도라에몽','ANIME|1984|바람계곡의 나우시카'],
 ['discovery','ANIME|2013|진격의 거인','FILM|1999|매트릭스'],
 ['story','FILM|2024|기생수: 이형기생','ANIME|1984|바람계곡의 나우시카'],
 ['discovery','BOOK|1968|안드로이드는 전기양의 꿈을 꾸는가?','ANIME|1997|퍼펙트 블루']
];
const v130WeakRelationKeys=new Set(v130WeakRelationalClaims.map(([mode,...pair])=>mode+'~'+pair.sort().join('~')));
const v130TrustsLegacy=(a,b,mode)=>!v130QuarantinedLegacy.has(editionKey(a))&&!v130QuarantinedLegacy.has(editionKey(b))&&!v130WeakRelationKeys.has(mode+'~'+[editionKey(a),editionKey(b)].sort().join('~'));
// Some draft sentences are shared across provider aliases and adaptations.
const v130DisprovenSourceText=t=>/자기 일기장에만 오늘 날짜를 있는 그대로 적는다|빈집에서 찾아낸 콜라|별의 움직임을 종이에 적는 순간 금서|집도의로서 자기 서명|아들의 사소한 버릇에서 수사를 다시 시작|자기 살인 사건의 결말을 취재하려고 자기 죽음부터 연기|둘이 떠나지 못한 가고시마|비자금의 규모를 안 순간 월급|격리된 사람들이 식량을 구하려면 먼저 눈을 뜰 수 있는|주운 카메라가 다시 식구들 앞에|사무실 규칙보다 중력의 법칙을 먼저|실종된 마일로를 찾는 데 도움이 될 수 있으나 자신의 도덕에 반하는 제안|수사관 알카라스는 자신의 도덕적 신념에 어긋나는 제안에 흔들린다\. 아이를 찾기 위해 원칙을 어디까지 양보할 수 있을까/.test(t||'');
function modeProof(source,target,mode){
  if(mode==='deep')return deepExactProofV130(source,target);
  if(!v130TrustsLegacy(source,target,mode))return independentFacetProof(source,target,mode)||typedFacetProofV130(source,target,mode);
  const prior=mode==='visual'?visualModeEvidence(source,target):null;
  if(prior?.explicit)return prior;
  const checked=independentFacetProof(source,target,mode)||typedFacetProofV130(source,target,mode);
  const candidate=checked||prior||(mode==='visual'?null:narrativeModeEvidence(source,target,mode));
  return candidate&&v130DisprovenSourceText(candidate.evidence)?null:candidate;
}
// Each tab owns selection weights. An optional editorial sentence does not
// enter the score; measured evidence confidence and cross-media distance do.
function modeRankPriority(mode,proof,context){
  const {overall,crossMedia,newToSession,related,tagSupport}=context,s=proof?.score||0;
  switch(mode){
    case 'story':return 8.9*s+.32*tagSupport+.22*overall; // corroborated action, conflict, consequence
    case 'mood':return 9.5*s+.12*overall; // strong affect beats topic and popularity
    case 'idea':return 9.2*s+.18*tagSupport; // actual question or two competing claims
    case 'visual':return 11.0*s+(proof?.explicit?4:0); // shared craft, not plot, award or genre
    case 'deep':return 8.7*s+(crossMedia?.4:0)+.16*Number(related); // comparable mechanism at a distance
    case 'discovery':return 7.6*s+(newToSession?.8:0)+(crossMedia?.33:0); // evidence still required
    default:return 0;
  }
}
