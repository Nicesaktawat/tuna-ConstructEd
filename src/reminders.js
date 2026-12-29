import {tripScene,tripContext} from './trip.js';
import {nextReminder,scheduleDay} from './learner.js';
import {plan,applyDecision,dueConcept} from './engine.js';
const LABEL={th:{en:'ภาษาอังกฤษ',zh:'ภาษาจีน'},en:{th:'Thai',zh:'Mandarin'},zh:{th:'泰语',en:'英语'}};
function greeting(s){
  const language=LABEL[s.native]?.[s.target]||s.target;
  return ({
    th:'ถึงเวลาเรียน'+language+'แล้ว! 😊 วันนี้ลองฝึกสั้น ๆ กันนะ พิมพ์ “เริ่มเรียน” ได้เลย หรือส่งเสียงมาก็ได้',
    en:'Time for '+language+' practice! 😊 Let’s do a little lesson. Say “start lesson” or send a voice note.',
    zh:'到'+language+'学习时间了！😊 我们练一小会儿吧。回复“开始学习”或发语音。'
  })[s.native]||'Time to practice! 😊';
}
export async function runDueReminders({db,tg,ai,now=Date.now()}){
  const rows=await db.due(new Date(now).toISOString());
  let delivered=0;
  for(const row of rows){
    // Re-read in case the learner cancelled since the scan.
    const s=await db.get(row.learner_id);
    if(!s.consent||!s.reminderAt||Date.parse(s.reminderAt)>now)continue;
    const target=s.schedule?.target||s.target;
    let text=greeting({...s,target});
    if(target===s.target&&s.trip){const scene=tripScene(s);text+='\n'+scene.emoji+' '+(s.native==='th'?'เตรียมทริป: ':s.native==='zh'?'旅行准备：':'Trip practice: ')+(scene[s.native]||scene.en);}
    if(target!==s.target){
      text+='\n'+({th:'เลือกภาษาเรียนใน /settings แล้วมาเริ่มกันนะ',en:'Choose the scheduled language in /settings to begin.',zh:'请在 /settings 选择预约的学习语言后开始。'}[s.native]||'');
    }else if(s.target==='zh'&&!s.pinyin){
      text+='\n'+({th:'เริ่มจากบอกเราก่อนว่าอ่านพินอินเป็นไหม?',en:'First tell me if you can read Pinyin.',zh:'先告诉我你会不会拼音。'}[s.native]||'');
    }else if(s.pending?.question){
      text+='\n\n'+s.pending.question;
    }else if(dueConcept(s)&&ai?.decide){
      try{
        const action=plan(s,'test');
        const travel=tripContext(s);if(travel)action.trip=travel;
        const decision=await ai.decide(s,action,'[Scheduled independent review; generate a new task]');
        const result=applyDecision(s,action,decision,'[Scheduled review]');
        if(result.outcome==='transfer-issued')text+='\n\n'+result.reply;
      }catch{} // A provider outage must not prevent a normal reminder.
    }
    if(s.schedule?.mode==='once'){
      s.schedule=null;s.reminderAt=null;
    }else if(s.schedule){
      s.schedule.lastDay=scheduleDay(now,s.schedule.zone);
      s.reminderAt=nextReminder(s.schedule,now);
    }else s.reminderAt=new Date(now+86400000).toISOString(); // Legacy opt-in records.
    // Schedule state first to prevent repeated sends after a delivery error.
    await db.save(row.learner_id,s);
    try{await tg.text(row.learner_id,text);delivered++;}catch{}
  }
  return delivered;
}
