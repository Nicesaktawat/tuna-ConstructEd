// Self-reported difficulty is distinct from independently demonstrated learning.
const METHODS=['chunks','example','visual','audio','roleplay'];
const strategyFor={chunks:'explicit',example:'example',visual:'visual',audio:'audio',roleplay:'roleplay',diagnose:'explicit'};
export function confusionIntent(input){
  const t=String(input||'').trim();
  if(/(?:พูด|แปล|อ่าน).*(?:ยังไง|อย่างไร|ว่าอะไร)|how (?:do|can) (?:i|you) say|translate|怎么说|翻译/i.test(t))return null;
  if(/^(?:(?:ฉัน|ผม|เรา|หนู|ยัง|ก็|อันนี้|ประโยคนี้|มัน)\s*)*(?:ไม่เข้าใจ|ยังไม่เข้าใจ|งง|มึน|ไม่เก็ต|ไม่รู้เรื่อง|ยากไป|ยากเกินไป|สับสน|เข้าใจยาก|อธิบายใหม่|สอนใหม่|ขอวิธีอื่น)(?:\s|$|[อะอ่ะนะดิครับค่ะคะเลยมากทั้งหมด]|ตรง|คำ|ประโยค|เรื่อง|ทำไม|ช่วย)/iu.test(t)||
     /^(?:i (?:still )?(?:do not|don['’]?t) (?:understand|get it|get this)|i(?:'m| am) (?:still )?(?:confused|lost)|(?:still )?confused|(?:this is )?too hard|explain (?:it )?differently|try another way|i don['’]?t get (?:it|this)|我(?:还是|仍然)?不(?:明白|懂|理解)|还是不懂|不懂|没听懂|看不懂|太难了|换(?:个|种)方法|再解释一下)(?:$|[\s.!?？，。！]|这|那|啊|了)/iu.test(t))return 'confusion';
  if(/^(?:เข้าใจแล้ว|ตอนนี้เข้าใจแล้ว|อ๋อ(?: เข้าใจแล้ว)?|เก็ตแล้ว|เข้าใจละ|i (?:get it|understand) now|now i understand|got it now|我(?:现在)?懂了|明白了|我明白了)[\s.!?？，。！]*$/iu.test(t))return 'resolved';
  if(/^(?:ความหมาย|แปล|meaning|意思|词义)[\s.!?？，。！]*$/iu.test(t))return 'meaning';
  if(/^(?:คำอ่าน|ออกเสียง|อ่านไม่ออก|pronunciation|reading|读音|发音)[\s.!?？，。！]*$/iu.test(t))return 'audio';
  if(/^(?:เรียงคำ|ไวยากรณ์|โครงสร้าง|word order|grammar|语法|语序)[\s.!?？，。！]*$/iu.test(t))return 'chunks';
  if(/^(?:รูป|รูปภาพ|ภาพ|picture|image|图片|图)[\s.!?？，。！]*$/iu.test(t))return 'visual';
  if(/^(?:ตัวอย่าง|example|例子)[\s.!?？，。！]*$/iu.test(t))return 'example';
  return null;
}
export function feedback(s,method,kind){
  const l=s.learning??={modalities:{},hours:{},preference:null};
  const all=l.methodFeedback??={};const key=strategyFor[method]||method||'unknown';
  const row=all[key]??={confusion:0,resolved:0};row[kind]=(row[kind]||0)+1;
}
export function chooseRepair(s,reference,signal='confusion'){
  const state=reference.repair??={methods:[],explanations:[],active:true};
  const last=state.methods.at(-1)||reference.strategy;
  const used=new Set(state.methods);
  if(METHODS.includes(reference.strategy))used.add(reference.strategy);
  // The first intervention deliberately changes representation rather than repeating a translation.
  const target={meaning:'example',audio:'audio',chunks:'chunks',visual:'visual',example:'example'}[signal];
  if(target&&!used.has(target))return target;
  if(target&&state.methods.at(-1)==='diagnose')return target;
  if(!state.methods.length){const text=String(reference.text||'').trim();return !text||/\s/u.test(text)||[...text.matchAll(/\p{Script=Han}/gu)].length>1||/\p{Script=Thai}/u.test(text)?'chunks':'example';}
  if(state.methods.length>=3&&!state.methods.includes('diagnose'))return 'diagnose';
  if(last==='pause'&&signal==='confusion')return 'diagnose';
  const preferred=s.learning?.preference;
  // Prefer previously successful representations, but never retry a failed format in this sequence.
  const prior=method=>{const k=strategyFor[method];const data=Object.values(s.strategies||{}).reduce((a,v)=>{a.n+=v[k]?.n||0;a.w+=v[k]?.w||0;return a},{n:0,w:0});const f=s.learning?.methodFeedback?.[k];return (1+data.w)/(2+data.n)+(preferred===k ? 0.35 : 0)+(f?.resolved||0)*.05-((f?.confusion||0)+(f?.incorrect||0))*.05;};
  const choices=METHODS.filter(m=>!used.has(m)&&m!==last);
  return choices.sort((a,b)=>prior(b)-prior(a))[0]||'pause';
}
export function recordRepair(reference,method,explanation){
  const r=reference.repair??={methods:[],explanations:[],active:true};
  r.active=true;r.methods=[...r.methods,method].slice(-8);
  if(explanation)r.explanations=[...r.explanations,String(explanation).slice(0,600)].slice(-5);
}
export function repairStrategy(method){return strategyFor[method]||'explicit';}
