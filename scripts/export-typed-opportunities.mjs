import fs from 'node:fs';
const matrices=JSON.parse(fs.readFileSync(process.argv[2]||'/tmp/constellation-v130-typed-matrix.json'));
const inv=JSON.parse(fs.readFileSync('quality/reports/v130-edition-facets-inventory.json')).rows;
if(matrices.length!==556||inv.length!==556)throw Error('Wrong denominator');
const modes=['story','mood','idea','visual','deep','discovery'];
const csvCell=s=>'"'+String(s??'').replaceAll('"','""').replace(/^[=@+\-\t\r]/,m=>"'"+m)+'"';
const out=[['판본 식별자','제목','연도','매체','이용자 진입','18칸 중 고유 작품',...modes.flatMap(k=>[k+' 카드 수',k+' 다음 검수'])]];
for(const [i,r] of inv.entries()){
 const x=matrices[i];if(x.title!==r.title||x.mediaType!==r.mediaType||x.year!==r.year)throw Error('Row mismatch '+i);
 const f=Object.fromEntries(Object.entries(r.fields).map(([k,z])=>[k,!!z.source]));
 const qualified={story:f.story,mood:f.mood,idea:f.idea,visual:f.form,deep:(f.form||f.story)&&(f.idea||f.mood),discovery:Object.values(f).some(Boolean)};
 out.push([r.id,r.title,r.year,r.mediaType,r.bucket,x.canonicalUnique,...modes.flatMap(k=>{
  const n=x.tabCounts[k];
  return[n,n===3?'3장 제공 · 의미 별도 검수':!qualified[k]?r.fields[k]?.status==='not-applicable'?'비서사 · 모드 재설계 또는 정직한 보류':'판본 출처 보강 우선':k==='visual'&&r.mediaType==='BOOK'?'그림·지면 근거 여부 확인 (서술 시점만으로 불가)':'양쪽 구체적 연결 및 실제 후보 자격 검수'];
 })]);
}
fs.writeFileSync(process.argv[3]||'quality/reports/v130-typed-556-opportunities.csv','\ufeff'+out.map(l=>l.map(csvCell).join(',')).join('\n')+'\n');
