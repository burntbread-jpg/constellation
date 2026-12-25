// Loaded only by the v130 opt-in. Keep the actual comparison ahead of the
// synopsis; disclosure distinguishes a reading from independently cited facts.
const box=document.querySelector('#recommendations');
function update(){
 if(mode==='visual'&&box.querySelector('.rec-card')&&box.querySelectorAll('.rec-card').length<3&&!box.querySelector('[data-held-k]')){
  const note=document.createElement('p');note.dataset.heldK='';note.className='recommendation-loading';note.setAttribute('role','status');
  note.textContent='이 판본에서 비교할 시각 기법의 후보가 충분하지 않을 수 있어요. 다른 연결 방식도 살펴보세요.';box.append(note);
 }
 if(mode==='deep'&&box.textContent==='지금 이 관점으로 추천할 근거가 충분한 작품이 없어요.')box.textContent='이 판본은 다른 매체와 행동·결과를 대조할 근거가 아직 부족해요. 다른 탭은 계속 볼 수 있어요.';

}
if(box){update();new MutationObserver(update).observe(box,{childList:true});}
