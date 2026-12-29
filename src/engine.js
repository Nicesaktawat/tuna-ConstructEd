import {tripEvidence} from './trip.js';
export const LANG = {th:'Thai', en:'American English', zh:'Mandarin Chinese'};
export const STRATEGIES = ['recast','explicit','example','visual','audio','roleplay'];
export const SKILLS = ['vocabulary','grammar','conversation','comprehension','fluency'];
export const fresh = () => ({
  version:1, consent:false, native:null, target:null, voice:true, correction:'balanced',
  turn:0, lastUpdate:-1, history:[], concepts:{}, strategies:{}, pending:null,
  verified:0, attempted:0, practice:0, lastIntervention:-20, reading:true, lastSpoken:null, recentLessons:[], pinyin:null, learning:{modalities:{},hours:{},preference:null}
});
export const clip=(v,n=400)=>String(v??'').slice(0,n);
export function pickStrategy(s, key, excluded=null) {
  const choices=STRATEGIES.filter(x=>x!==excluded);
  const data=s.strategies[key]||{};
  const global={};for(const by of Object.values(s.strategies))for(const [name,row] of Object.entries(by)){const g=global[name]??={w:0,n:0};g.w+=row.w;g.n+=row.n;}
  const preferred=s.learning?.preference;
  const total=Object.values(data).reduce((a,v)=>a+v.n,0);
  const score=x=>{const d=data[x],g=global[x];const prior=(g?.w+1||1)/( (g?.n||0)+2);return (!d?2+prior:(d.w+1)/(d.n+2)+Math.sqrt(2*Math.log(total+1)/d.n))+(x===preferred?0.3:0)-Math.min(.35,((s.learning?.methodFeedback?.[x]?.confusion||0)+(s.learning?.methodFeedback?.[x]?.incorrect||0))*.04)+Math.min(.15,(s.learning?.methodFeedback?.[x]?.resolved||0)*.025)};
  return choices.sort((a,b)=>score(b)-score(a))[0];
}
export function mastery(c) {
  return (1+(c?.pass||0))/(2+(c?.pass||0)+(c?.fail||0));
}
export function conceptKey(skill,label) {
  return SKILLS.includes(skill)&&typeof label==='string'&&label.trim()
    ? skill+':'+label.toLowerCase().trim().replace(/\s+/g,' ').slice(0,70):null;
}
export const normalize=(x)=>String(x||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
// Match a transcribed/typed repeat conservatively; never remove tone marks or negation.
export function samePracticeAnswer(text,answer,target){
  const clean=v=>String(v||'').normalize('NFKC').toLowerCase().trim().replace(/[.!?。！？,，、;；:：]+$/u,'').replace(/\s+/gu,target==='zh'?'':' ');
  const a=clean(text),b=clean(answer);return Boolean(a&&b&&a===b);
}
export function guidedStatus(s,p,d,text,modality='text'){
  if(!p||p.kind!=='practice'||modality==='image'||!String(text||'').trim())return 'skipped';
  if(samePracticeAnswer(text,p.answer,s.target))return 'accepted';
  if(d.assessment==='skipped')return 'skipped';
  if(d.assessment==='correct'||d.communication==='understood')return 'accepted';
  if(d.communication==='partly_understood')return 'partial';
  if(d.assessment==='uncertain'||d.communication==='uncertain'||!['correct','incorrect'].includes(d.assessment))return 'uncertain';
  return 'incorrect';
}
export function guidedRetryBudget(s,p){
  const c=s.concepts[p?.key];
  // Previously verified learners, gentle mode, and learners who repeatedly skip
  // prefer flowing conversation over automatic retries. Explicit requests still work.
  return s.correction==='gentle'||(c?.pass||0)>0||(s.learning?.guidedSkips||0)>=2?0:1;
}
export function finishGuided(s,p,status){
  const c=s.concepts[p?.key];if(c){
    c.due=s.turn+(status==='accepted'?6:status==='partial'||status==='uncertain'?5:4);
    c.guided??={accepted:0,partial:0,uncertain:0,incorrect:0};
    if(status in c.guided)c.guided[status]++;
    c.lastGuidedAt=s.turn;
  }
  s.lastIntervention=s.turn;
}
export function dueConcept(s) {
  return Object.entries(s.concepts).filter(([,c])=>c.due<=s.turn&&(!s.trip||c.tripId===s.trip.id))
    .sort((a,b)=>a[1].due-b[1].due || mastery(a[1])-mastery(b[1]))[0]||null;
}
export function needsScaffold(s,text='') {
  const request=/(how (?:do|can|should) (?:i|you) say|how to say|translate|teach me|what does .* mean|พูด.*(?:ยังไง|อย่างไร)|แปล|ไม่รู้.*คำ|ไม่รู้.*พูด|อ่าน.*(?:ยังไง|อย่างไร|ไม่ออก)|คำอ่าน|ออกเสียง|pronounc|怎么读|怎么说|怎么讲|什么意思|翻译|教我)/iu.test(text);
  const scripts={th:/[\u0E00-\u0E7F]/u,en:/[A-Za-z]{2,}/u,zh:/\p{Script=Han}/u};
  const mixed=s.native!==s.target&&scripts[s.native]?.test(text)&&scripts[s.target]?.test(text);
  return request||Boolean(mixed);
}
export function plan(s, mode='chat', text='') {
  if(s.pending) return {action:'evaluate',...s.pending,nextStrategy:s.pending.kind==='practice'?pickStrategy(s,s.pending.key,s.pending.strategy):null};
  const forceTeach=mode==='chat'&&needsScaffold(s,text);
  if(forceTeach)return {action:'conversation',strategy:s.learning?.preference==='visual'?'visual':s.learning?.preference==='audio'?'audio':'explicit',canTeach:true,forceTeach:true};
  const due=dueConcept(s)||(mode==='test'?Object.entries(s.concepts).filter(([,c])=>!s.trip||c.tripId===s.trip.id).sort((a,b)=>a[1].due-b[1].due)[0]:null);
  if(due&&(mode==='test'||s.turn-s.lastIntervention>=3)) {
    return {action:'transfer',native:s.native,key:due[0],label:due[1].label,skill:due[1].skill,strategy:due[1].strategy};
  }
  if(mode==='test') return {action:'baseline',native:s.native};
  const recent=Object.entries(s.concepts).at(-1);
  return {action:'conversation',strategy:recent?pickStrategy(s,recent[0]):pickStrategy(s,'new'),canTeach:s.correction!=='gentle'||s.turn-s.lastIntervention>=4};
}
function record(s,p,success) {
  const c=s.concepts[p.key]; if(!c)return;
  c[success?'pass':'fail']++; c.due=s.turn+(success?Math.min(24,4*2**Math.min(c.pass,3)):2);
  const d=s.strategies[p.key]??={}; const v=d[p.strategy]??={n:0,w:0};v.n++;v.w+=Number(success);
  s.attempted++;s.verified+=Number(success);tripEvidence(s,p,success);
}
export function validTransfer(action,d) {
  return d.kind==='transfer_question'&&typeof d.question==='string'&&d.question.trim()&&typeof d.answer==='string'&&d.answer.trim()&&normalize(d.answer)&&!normalize(d.question).includes(normalize(d.answer))&&(action.action==='baseline'||d.novel===true);
}
export function fallbackTransfer(action) {
  if(action.action==='transfer'&&/past tense.*have|have.*past tense/i.test(action.label||'')){
    return {kind:'transfer_question',reply:'',question:({th:'ลองนึกว่าเมื่อวานกินอาหารเช้าที่คาเฟ่ เล่าเป็นภาษาอังกฤษหนึ่งประโยคด้วยตัวเองนะ 😊',zh:'想象昨天你在咖啡馆吃了早餐。请自己用完整的英语句子说出来。'}[action.native]||'Imagine you ate breakfast at a cafe yesterday. Tell me about it in one complete English sentence.'),answer:'I had breakfast at a cafe yesterday.',novel:true};
  }
  return null;
}
export function applyDecision(s, action, d, text, modality='text') {
  s.turn++;
  const reply=clip(d.reply,1200)||'Could you say that again?';
  let outcome='conversation';
  if(action.action==='evaluate') {
    const p=s.pending;
    const shown=s.concepts[p.key]?.lastGuidedAnswer;
    const copied=shown&&normalize(text)===normalize(shown);
    const targetScript={th:/[\u0E00-\u0E7F]/u,en:/[A-Za-z]/u,zh:/\p{Script=Han}/u};
    const nativePhonetic=modality==='text'&&targetScript[s.target]&&!targetScript[s.target].test(text);
    const requestedHelp=/คำอ่าน|อ่าน.*(?:ยังไง|อย่างไร|ไม่ออก)|แปล(?:ให้|ว่า|ยังไง)|ขอคำใบ้|hint|how to say|how.*pronounce|怎么读|翻译|提示/iu.test(text);
    const valid=!nativePhonetic&&!requestedHelp&&d.assessment==='correct' && d.assisted===false && !copied && modality!=='image' && text.trim().length>0;
    if((d.assessment==='skipped'&&!(p.kind==='practice'&&samePracticeAnswer(text,p.answer,s.target)))||!text.trim()||modality==='image') {
      if(s.concepts[p.key]) s.concepts[p.key].due=s.turn+1;
      s.pending=null;outcome='skipped';
    } else if(p.kind==='practice') {
      s.practice++;
      const c=s.concepts[p.key],status=guidedStatus(s,p,d,text,modality);
      finishGuided(s,p,status);
      if(c&&status==='incorrect')c.strategy=action.nextStrategy||pickStrategy(s,p.key,p.strategy);
      s.pending=null;outcome=status==='accepted'?'guided-practice':status==='partial'?'guided-partial':status==='uncertain'?'guided-uncertain':'reteach-needed';
      if(c&&status==='incorrect'&&d.practice_prompt&&(p.retries||0)<guidedRetryBudget(s,p)){
        s.pending={...p,strategy:c.strategy,tripId:c.tripId,tripScene:c.tripScene,question:clip(d.practice_prompt,400),issued:s.turn,retries:(p.retries||0)+1};
        const combined=reply+'\n\n'+s.pending.question;s.history.push({role:'user',content:clip(text,600)},{role:'assistant',content:clip(combined,800)});s.history=s.history.slice(-16);
        return {reply:combined,outcome:'adapted-retry'};
      }
    } else {
      if(p.kind==='transfer') {
        // An ambiguous transcript/assessment is missing evidence, not a failed learning outcome.
        if(d.assessment==='uncertain'){const c=s.concepts[p.key];if(c)c.due=s.turn+5;outcome='transfer-uncertain';}
        else {record(s,p,valid);outcome=valid?'independent-transfer':'transfer-not-verified';}
      }
      else outcome='baseline-only';
      s.pending=null;
    }
  } else if(action.action==='transfer'||action.action==='baseline') {
    if(!validTransfer(action,d))d=fallbackTransfer(action)||d;
    if(validTransfer(action,d)) {
      s.pending={kind:action.action,key:action.key||null,label:action.label||'general proficiency',skill:action.skill||'conversation',
        strategy:action.strategy||'roleplay',tripId:s.concepts[action.key]?.tripId,tripScene:s.concepts[action.key]?.tripScene,question:clip(d.question,500),answer:clip(d.answer,250),issued:s.turn};
      // Never give a correct answer in the learner-facing transfer prompt.
      s.lastIntervention=s.turn;outcome='transfer-issued';
      s.history.push({role:'user',content:clip(text,600)},{role:'assistant',content:s.pending.question});
      s.history=s.history.slice(-16);
      return {reply:s.pending.question,outcome};
    }
    return {reply:'Let’s continue our conversation for now. A new challenge will come later.',outcome:'invalid-transfer-prompt'};
  } else if(action.canTeach&&d.kind==='teach'&&d.label&&d.practice_prompt&&d.answer) {
    const key=conceptKey(d.skill,d.label);
    if(key) {
      const recentlyClosed=Object.entries(s.concepts).some(([k,c])=>Number.isInteger(c.lastGuidedAt)&&s.turn-c.lastGuidedAt<=4&&(k===key||samePracticeAnswer(d.answer,c.lastGuidedAnswer,s.target)));
      if(recentlyClosed&&!action.forceTeach){
        const next=({th:'ไปต่อกันนะ 😊 อยากลองใช้ในสถานการณ์ใหม่ หรือฝึกเรื่องอะไรต่อดี?',en:'Let’s move on 😊 Want to try a different situation or practice something new?',zh:'我们继续吧 😊 想试试新场景，还是练别的内容？'})[s.native]||'Let’s try something new.';
        s.history.push({role:'user',content:clip(text,600)},{role:'assistant',content:next});s.history=s.history.slice(-16);
        return {reply:next,outcome:'repeat-suppressed'};
      }
      if(!s.concepts[key]&&Object.keys(s.concepts).length>=60) {
        const oldest=Object.entries(s.concepts).sort((a,b)=>a[1].due-b[1].due)[0];delete s.concepts[oldest[0]];delete s.strategies[oldest[0]];
      }
      const c=s.concepts[key]??={label:clip(d.label,70),skill:d.skill,pass:0,fail:0,due:s.turn+2,strategy:action.strategy||'recast'};
      c.strategy=action.strategy||'recast';
      if(action.trip?.id===s.trip?.id&&s.trip){c.tripId=s.trip.id;c.tripScene=action.trip.scene;}
      c.lastGuidedAnswer=clip(d.answer,250);
      if(d.meaning)c.lastMeaning=clip(d.meaning,200);
      s.pending={kind:'practice',key,label:c.label,skill:c.skill,strategy:c.strategy,tripId:c.tripId,tripScene:c.tripScene,question:clip(d.practice_prompt,400),answer:clip(d.answer,250),issued:s.turn};
      s.lastIntervention=s.turn;outcome='guided-practice-issued';
      const combined=reply+'\n\n'+s.pending.question;
      s.history.push({role:'user',content:clip(text,600)},{role:'assistant',content:clip(combined,800)});s.history=s.history.slice(-16);
      return {reply:combined,outcome};
    }
  }
  s.history.push({role:'user',content:clip(text,600)},{role:'assistant',content:clip(reply,800)});s.history=s.history.slice(-16);
  return {reply,outcome};
}
export function learningEvidence(s) {
  const entries=Object.values(s.concepts);
  const lines=entries.sort((a,b)=>b.pass+b.fail-a.pass-a.fail).slice(0,8).map(c=>`• ${c.label}: ${c.pass} independent passes / ${c.pass+c.fail} attempts`);
  const strategyNames={recast:'natural correction',explicit:'explanation',example:'examples',visual:'pictures',audio:'listening',roleplay:'roleplay'};
  const totals={};for(const by of Object.values(s.strategies))for(const [key,v] of Object.entries(by)){const t=totals[key]??={w:0,n:0};t.w+=v.w;t.n+=v.n}
  const strategyLines=Object.entries(totals).map(([k,v])=>strategyNames[k]+': '+v.w+'/'+v.n+' independent passes');
  return ['📚 Your learning evidence',`Independent transfer: ${s.verified}/${s.attempted} (AI-assessed)`,`Guided practice attempts: ${s.practice}`,...lines, ...strategyLines, ...(s.learning?.preference?['Preferred method: '+s.learning.preference]:[]), ...(Object.entries(s.learning?.modalities||{}).length?['Practice inputs: '+Object.entries(s.learning.modalities).map(([k,v])=>k+' '+v).join(', ')]:[]),
    ...(Object.entries(s.learning?.methodFeedback||{}).length?['Reported method feedback (not mastery): '+Object.entries(s.learning.methodFeedback).map(([k,v])=>k+' '+(v.confusion||0)+' confusion / '+(v.incorrect||0)+' guided errors / '+(v.resolved||0)+' resolved').join(', ')]:[]),
    'Practice and baseline tasks do not count as mastery. Strategy outcomes are provisional associations, not causal proof; speech transcripts can contain errors.'].join('\n');
}


// Learner-facing recall of covered material, not an assessment dashboard.
const progressTopics=[
 [/order.*drink|drink.*order|beverage/i,'Ordering drinks','สั่งเครื่องดื่ม','点饮料'],
 [/restaurant|order(?:ing)?\s+food|order(?:ing)?\s+(?:rice|a meal)|food order/i,'Ordering food','สั่งอาหาร','点餐'],
 [/greet|salutation|hello/i,'Greetings','การทักทาย','打招呼'],
 [/introduc|self.intro/i,'Introducing yourself','การแนะนำตัว','自我介绍'],
 [/thank|gratitude/i,'Saying thank you','คำขอบคุณ','表达感谢'],
 [/hotel|check.in|accommodation/i,'Hotel check-in','เช็กอินโรงแรม','酒店入住'],
 [/taxi|transport|train|metro/i,'Getting around','การเดินทาง','交通出行'],
 [/direction|ask.*way/i,'Asking for directions','การถามทาง','问路'],
 [/price|pay|shopping/i,'Shopping and payment','ซื้อของและจ่ายเงิน','购物与付款']
];
function topicName(label,native){
 const value=String(label||'').trim();
 const row=progressTopics.find(x=>x[0].test(value));
 return row?row[({en:1,th:2,zh:3})[native]||1]:value?value[0].toUpperCase()+value.slice(1):'';
}
export function progress(s){
 const l=(th,en,zh)=>({th,en,zh})[s.native]||en;
 const groups=new Map();
 for(const [key,c] of Object.entries(s.concepts||{})){
  const title=topicName(c.label,s.native);
  if(!title)continue;
  const id=title.toLowerCase();
  const lesson=(s.recentLessons||[]).findLast(x=>x.key===key&&x.text===c.lastGuidedAnswer);
  const phrase=clip(c.lastGuidedAnswer||lesson?.text,100).trim();
  const meaning=clip(c.lastMeaning||lesson?.meaning,100).trim();
  const row={title,phrase,meaning,review:(c.fail||0)>0&&!(c.pass||0)};
  if(!groups.has(id))groups.set(id,row);
  else{
   const old=groups.get(id);old.review||=row.review;
   if(row.phrase){old.phrase=row.phrase;old.meaning=row.meaning;}
  }
 }
 // Recent actual teaching phrases without a concept key still count as covered, not mastered.
 for(const lesson of s.recentLessons||[]){
  if(!lesson?.text||lesson.key||[...groups.values()].some(r=>r.phrase===lesson.text))continue;
  const phrase=clip(lesson.text,100).trim();if(!phrase)continue;
  const meaning=clip(lesson.meaning,100).trim();
  groups.set('phrase:'+phrase,{title:meaning||phrase,phrase:meaning?phrase:'',meaning:'',review:false});
 }
 const rows=[...groups.values()];
 if(!rows.length)return l('📚 ยังไม่มีบทเรียนที่บันทึกไว้ เริ่มฝึกกันเลยนะ 😊','📚 No lessons covered yet. Let’s practice together! 😊','📚 还没有学习记录，一起开始练习吧！ 😊');
 const display=rows.slice(-7);
 const lines=display.map(x=>'• '+x.title+(x.phrase?' — '+x.phrase:''));
 const review=rows.find(x=>x.review);
 return [l('📚 สิ่งที่เราเรียนไปแล้ว','📚 What we’ve covered','📚 我们学过的内容'),'',...lines,...(review?['',l('บทที่น่าทบทวนต่อ: ','Next to review: ','接下来可以复习：')+review.title]:[])].join('\n');
}
