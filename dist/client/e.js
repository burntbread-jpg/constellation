// Loaded only by the v130 opt-in. Keep the actual comparison ahead of the
// synopsis; disclosure distinguishes a reading from independently cited facts.
const box=document.querySelector('#recommendations');
function update(){
 if(mode==='visual'&&box.querySelector('.rec-card')&&box.querySelectorAll('.rec-card').length<3&&!box.querySelector('[data-held-k]')){
  const note=document.createElement('p');note.dataset.heldK='';note.className='recommendation-loading';note.setAttribute('role','status');
  note.textContent='이 판본에서 비교할 시각 기법의 후보가 충분하지 않을 수 있어요. 다른 연결 방식도 살펴보세요.';box.append(note);
 }
 if(mode==='deep'&&box.textContent==='지금 이 관점으로 추천할 근거가 충분한 작품이 없어요.')box.textContent='이 판본은 다른 매체와 행동·결과를 대조할 근거가 아직 부족해요. 다른 탭은 계속 볼 수 있어요.';
 for(const card of box.querySelectorAll('article[data-card-id]')){
  const proof=works[card.dataset.cardId]?.modeEvidence,refs=proof?.citations;
  // A factual correction is not a verdict on the entire recommendation.
  if(proof?.legacyFactCorrections?.length&&!card.querySelector('[data-fact-correction-sources]')){
   const d=document.createElement('details'),summary=document.createElement('summary'),ul=document.createElement('ul'),seen=new Set();
   d.dataset.factCorrectionSources='';summary.textContent='사실 교정 출처 (연결 검증과 별도)';d.append(summary,ul);
   for(const r of proof.legacyFactCorrections){
    if(typeof r.source!=='string'||!r.source.startsWith('https://'))continue;
    const k=[r.edition,r.source].join('::');if(seen.has(k))continue;seen.add(k);
    const li=document.createElement('li'),a=document.createElement('a');a.href=r.source;a.rel='noopener noreferrer';a.target='_blank';
    a.textContent=r.edition.split('|').slice(2).join('|')+' · '+r.anchor;li.append(a);ul.append(li);
   }
   if(ul.childElementCount)card.append(d);
  }
  if(card.querySelector('[data-facet-sources]'))continue;
  if(!refs?.length)continue;
  const formK=proof.method==='edition-form-replacement-k',exact=formK||proof.method==='edition-pair-contrast',d=document.createElement('details'),s=document.createElement('summary'),ul=document.createElement('ul');
  d.dataset.facetSources='';s.textContent=exact?'두 작품의 장면과 출처':'두 작품의 출처';d.append(s);
  if(exact){
   card.querySelector('.reason').textContent=proof.bridge;
   card.querySelector('.bridge-note')?.remove();
   let badge=card.querySelector('.match-score');
   if(formK&&!badge){badge=document.createElement('span');badge.className='match-score';card.querySelector('.type')?.after(badge);}
   if(badge){badge.textContent=formK?'시각 기법 대조':'판본 대조';badge.title='출처를 확인한 두 작품의 연결 해석';}
   const editions=[...new Set(refs.map(x=>x.edition))];
   for(let i=0;i<proof.details.length;i++){
    const p=document.createElement('p'),strong=document.createElement('strong');
    strong.textContent='〈'+editions[i].split('|').slice(2).join('|')+'〉 ';
    p.append(strong,document.createTextNode(proof.details[i]));d.append(p);
   }
  }
  d.append(ul);const links=new Set();
  for(const r of refs){
   if(!r.source.startsWith('https://'))continue;
   const key=[r.edition,r.source,r.kind].join('::');if(links.has(key))continue;links.add(key);
   const li=document.createElement('li'),a=document.createElement('a');a.href=r.source;a.rel='noopener noreferrer';a.target='_blank';
   a.textContent=r.edition.split('|').slice(2).join('|')+' · '+r.label+' ('+(r.kind==='observed'?'자료에 명시':'자료에 근거한 해석')+')';li.append(a);ul.append(li);
  }
  if(ul.childElementCount)card.append(d);
 }
}
if(box){update();new MutationObserver(update).observe(box,{childList:true});}
