import test from 'node:test';
import assert from 'node:assert/strict';
import {reminderIntent,nextReminder,scheduleDay,setSchedule,observe} from '../src/learner.js';
import {runDueReminders} from '../src/reminders.js';
import {fresh} from '../src/engine.js';
test('schedule parses Thai, English and Mandarin daily instructions without guessing ambiguous times',()=>{
 assert.equal(reminderIntent('สอนฉันทุกวันเวลา 2 ทุ่ม').time,'20:00');
 assert.equal(reminderIntent('เตือนทุกวันเวลา ๑๙:๓๐').time,'19:30');
 assert.equal(reminderIntent('teach me every day at 7 pm').time,'19:00');
 assert.equal(reminderIntent('每天晚上八点半提醒我学习').time,'20:30');
 assert.equal(reminderIntent('สอนฉันทุกวันเวลานี้').now,true);
 assert.equal(reminderIntent('teach me every day').kind,'clarify');
 assert.equal(reminderIntent('สอนฉันคำนี้'),null);
});
test('Bangkok reminder recurs at exact local time, not UTC',()=>{
 const now=Date.parse('2026-12-29T10:00:00Z'),s=fresh();
 setSchedule(s,{time:'20:00'},'Asia/Bangkok',now);
 assert.equal(s.reminderAt,'2026-12-29T13:00:00.000Z');
 s.schedule.lastDay=scheduleDay(Date.parse(s.reminderAt),s.schedule.zone);
 assert.equal(nextReminder(s.schedule,Date.parse(s.reminderAt)),'2026-12-30T13:00:00.000Z');
 observe(s,'voice',now);assert.equal(s.learning.hours[17],1);
});
test('US repeated DST hour does not send twice on the same local date',()=>{
 const sch={zone:'America/New_York',time:'01:30',lastDay:null};
 const first=nextReminder(sch,Date.parse('2026-11-01T04:00:00Z'));
 assert.equal(first,'2026-11-01T05:30:00.000Z');
 sch.lastDay=scheduleDay(Date.parse(first),sch.zone);
 assert.equal(nextReminder(sch,Date.parse(first)),'2026-11-02T06:30:00.000Z');
});
test('due reminder dispatch sends once and advances record; cancelled learner is skipped',async()=>{
 const now=Date.parse('2026-12-29T13:00:00Z'),s={...fresh(),native:'th',target:'en',consent:true};
 setSchedule(s,{time:'20:00'},'Asia/Bangkok',now-60000);
 let state=s,sent=[];
 const db={due:async()=>[{learner_id:'1'}],get:async()=>structuredClone(state),save:async(id,v)=>{state=v}};
 const tg={text:async(id,t)=>sent.push(t)};
 assert.equal(await runDueReminders({db,tg,now}),1);assert.match(sent[0],/ถึงเวลาเรียนภาษาอังกฤษ/);
 assert.equal(state.reminderAt,'2026-12-30T13:00:00.000Z');
 assert.equal(await runDueReminders({db,tg,now}),0);
 state.reminderAt=null;assert.equal(await runDueReminders({db,tg,now}),0);
});
test('commands for one-time lessons in all three languages differ from translation requests and statements',()=>{
 for(const text of ['นายสอนฉันวันนี้ 6 โมงเช้าได้ไหม ฉันจะตื่นมาเรียนจีน','Can you teach me today at 6 am?','今天早上六点教我中文好吗']){
  const i=reminderIntent(text);assert.equal(i.mode,'once',text);assert.equal(i.day,0,text);assert.equal(i.time,'06:00',text);
 }
 assert.equal(reminderIntent('นายสอนฉันวันนี้ 6 โมงเช้าได้ไหม แปลเป็นภาษาจีน'),null);
 assert.equal(reminderIntent('I study every day at 6 am'),null);
 assert.equal(reminderIntent('Can you teach me tomorrow at 6').kind,'clarify');
 assert.equal(reminderIntent('สอนฉันพรุ่งนี้บ่าย 2 โมง').time,'14:00');
});
test('one-time reminder fires once and never becomes daily',async()=>{
 const now=Date.parse('2026-12-28T23:00:00Z');
 const s={...fresh(),native:'th',target:'zh',pinyin:'no',consent:true};
 setSchedule(s,{mode:'once',day:0,time:'06:00',target:'zh'},'Asia/Bangkok',now-60_000);
 assert.equal(s.reminderAt,new Date(now).toISOString());
 let state=s;const sent=[];
 const db={due:async()=>[{learner_id:'1'}],get:async()=>structuredClone(state),save:async(id,v)=>{state=v}};
 const tg={text:async(id,t)=>sent.push(t)};
 assert.equal(await runDueReminders({db,tg,now}),1);assert.equal(state.reminderAt,null);assert.equal(state.schedule,null);
 assert.equal(await runDueReminders({db,tg,now:now+86400000}),0);assert.equal(sent.length,1);
});
