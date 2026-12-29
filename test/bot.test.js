import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBot} from '../src/bot.js';
import {fresh} from '../src/engine.js';
function setup(decideOverride,now=Date.now,voiceText="สวัสดี hello",adaptOverride,photos=async()=>null,drawOverride,immediatePictures=false){
 const state=new Map(),sent=[],media=[],spoken=[],photoDetails=[];
 const db={get:async id=>structuredClone(state.get(id)||fresh()),save:async(id,s)=>state.set(id,structuredClone(s)),delete:async id=>state.delete(id)};
 const tg={text:async(id,t,x)=>sent.push({id,t,x}),call:async()=>{},file:async()=>Buffer.from('test'),voice:async(id,b)=>media.push(['voice',id]),photo:async(id,b,caption)=>{media.push(['photo',id]);photoDetails.push({b,caption});return {message_id:1000+media.length,photo:[{file_id:'photo-file-'+media.length}]}}};
 const ai={adapt:adaptOverride,decide:decideOverride|| (async(s,a,input,img)=>({reply:img?'This is a photo.':'Hello! '+input,kind:'chat'})),transcribe:async(...args)=>typeof voiceText==='function'?voiceText(...args):voiceText,speak:async(text)=>{spoken.push(text);return Buffer.from('voice')},draw:drawOverride|| (async()=>Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'))};
 const handle=makeBot({tg,db,ai,now,photos,immediatePictures});let i=0;
 const msg=(x,id=1)=>handle({update_id:++i,message:{chat:{id,type:'private'},...x}});
 const cb=(data,id=1)=>handle({update_id:++i,callback_query:{id:'x',data,message:{chat:{id,type:'private'}}}});
 return {state,sent,media,spoken,photoDetails,msg,cb,handle};
}
async function onboard(x,id=1){await x.msg({text:'/start'},id);await x.cb('consent:yes',id);await x.cb('native:th',id);await x.cb('target:en',id)}
test('requires consent, supports three-language selection, isolates users',async()=>{const x=setup();await x.msg({text:'hello'});assert.match(x.sent.at(-1).t,/AI study companion/);assert.equal(x.state.size,0);await onboard(x);await x.msg({text:'hello สวัสดี'});assert.equal(x.state.get('1').target,'en');await x.msg({text:'hello'},2);assert.equal(x.state.has('2'),false)});
test('voice, photo, image request, progress and profile deletion',async()=>{const x=setup();await onboard(x);await x.msg({voice:{file_id:'v',duration:2}});assert.deepEqual(x.media.at(-1),['voice','1']);await x.msg({photo:[{file_id:'p'}]});assert.match(x.sent.at(-1).t,/photo/);await x.msg({text:'/show fruit'});assert.deepEqual(x.media.at(-1),['photo','1']);await x.msg({text:'/progress'});assert.match(x.sent.at(-1).t,/บทเรียน/);await x.msg({text:'/evidence'});assert.match(x.sent.at(-1).t,/Independent transfer/);await x.msg({text:'/delete'});assert.equal(x.state.size,0)});
test('duplicate update does not advance learning twice',async()=>{const x=setup();await onboard(x);const u={update_id:100,message:{chat:{id:1,type:'private'},text:'hi'}};await x.handle(u);await x.handle(u);assert.equal(x.state.get('1').turn,1)});
test('only supported native/target language pairs; reminder is explicit opt-in',async()=>{const x=setup();await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:zh');await x.cb('target:th');assert.equal(x.state.get('1').native,'zh');assert.equal(x.state.get('1').target,'th');await x.msg({text:'/remind'});assert.equal(x.state.get('1').reminderAt,undefined);await x.cb('zone:1');assert.ok(x.state.get('1').reminderAt);await x.msg({text:'/remind'});assert.equal(x.state.get('1').reminderAt,null)});

test('beginner sees native-script reading before retry and can hear target speech only',async()=>{
 const x=setup(async()=>({kind:'teach',reply:'Hello แปลว่าสวัสดี',model_sentence:'Hello',reading:'เฮลโล่',answer:'Hello',skill:'vocabulary',label:'greeting',practice_prompt:'ลองพูดตามนะ'}));
 await onboard(x);await x.msg({text:'hello อ่านยังไง'});
 const m=x.sent.at(-1);
 assert.match(m.t,/Hello/);assert.match(m.t,/คำอ่านโดยประมาณ: เฮลโล่/);
 assert.ok(m.t.indexOf('เฮลโล่')<m.t.indexOf('ลองพูดตามนะ'));
 await x.cb(m.x.reply_markup.inline_keyboard[0][0].callback_data);
 assert.deepEqual(x.spoken,['Hello']);
});
test('independent test never exposes reading or example audio',async()=>{
 const x=setup(async()=>({kind:'transfer_question',question:'ทักทายเพื่อนตอนเช้า',answer:'Good morning',model_sentence:'Good morning',reading:'กูด มอร์นิง',novel:true}));
 await onboard(x);await x.msg({text:'/test'});
 assert.equal(x.sent.at(-1).t,'ทักทายเพื่อนตอนเช้า');assert.equal(x.sent.at(-1).x,undefined);
 await x.msg({text:'/listen'});assert.equal(x.spoken.length,0);
 assert.match(x.sent.at(-1).t,/ลองตอบด้วยตัวเอง/);
});

test('Mandarin onboarding asks Pinyin literacy and displays both guides for Thai beginner',async()=>{
 const x=setup(async()=>({kind:'teach',reply:'แปลว่าสวัสดี',answer:'你好',model_sentence:'你好',pinyin:'nǐ hǎo',reading:'หนี ห่าว',skill:'vocabulary',label:'greeting',practice_prompt:'ลองพูดตามนะ'}));
 await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:th');await x.cb('target:zh');
 assert.match(x.sent.at(-1).t,/พินอิน/);
 await x.cb('pinyin:no');await x.msg({text:'สวัสดีภาษาจีนพูดยังไง'});
 assert.equal(x.state.get('1').pinyin,'no');assert.match(x.sent.at(-1).t,/nǐ hǎo/);assert.match(x.sent.at(-1).t,/หนี ห่าว/);
 await x.cb(x.sent.at(-1).x.reply_markup.inline_keyboard[0][0].callback_data);
 assert.equal(x.spoken.at(-1),'你好');
});
test('natural-language schedule asks zone, persists time, then can cancel',async()=>{
 const x=setup();await onboard(x);
 await x.msg({text:'สอนฉันทุกวันตอน 2 ทุ่ม'});assert.equal(x.state.get('1').scheduleDraft.time,'20:00');assert.equal(x.state.get('1').reminderAt,undefined);
 await x.cb('zone:0');assert.equal(x.state.get('1').schedule.zone,'Asia/Bangkok');assert.equal(x.state.get('1').schedule.time,'20:00');assert.match(x.sent.at(-1).t,/20:00/);
 await x.msg({text:'หยุดเตือน'});assert.equal(x.state.get('1').reminderAt,null);
});
test('natural image and audio requests send real media through bot adapter, and image input reaches AI',async()=>{
 const x=setup(async(s,a,input,image)=>({kind:'teach',reply:image?'นี่คือร่ม':'Umbrella แปลว่าร่ม',skill:'vocabulary',label:'umbrella',model_sentence:'Umbrella',reading:'อัมเบรลลา',image_prompt:'An umbrella',answer:'Umbrella',practice_prompt:'พูดตามนะ'}));
 await onboard(x);await x.msg({text:'ส่งรูป umbrella ให้ดูหน่อย'});assert.deepEqual(x.media.at(-1),['photo','1']);
 await x.msg({text:'อ่านให้ฟังหน่อย'});assert.equal(x.spoken.at(-1),'Umbrella');
 await x.msg({photo:[{file_id:'p'}],caption:'นี่แปลว่าอะไร'});assert.match(x.sent.at(-1).t,/นี่คือร่ม/);assert.equal(x.state.get('1').learning.modalities.image,1);
});
test('learning preference is durable and per-language profiles are restored',async()=>{
 const x=setup();await onboard(x);await x.msg({text:'ฉันชอบเรียนด้วยรูปภาพ'});
 assert.equal(x.state.get('1').learning.preference,'visual');
 await x.msg({text:'/settings'});await x.cb('native:th');await x.cb('target:zh');await x.cb('pinyin:no');
 assert.equal(x.state.get('1').learning.preference,null);
 await x.msg({text:'/settings'});await x.cb('native:th');await x.cb('target:en');
 assert.equal(x.state.get('1').learning.preference,'visual');
});
test('all six language pairs can onboard independently',async()=>{
 for(const native of ['th','en','zh'])for(const target of ['th','en','zh'])if(native!==target){
  const x=setup();await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:'+native);await x.cb('target:'+target);
  if(target==='zh')await x.cb('pinyin:yes');
  assert.equal(x.state.get('1').native,native);assert.equal(x.state.get('1').target,target);
 }
});
test('habit-based invitation requires explicit click to enable reminders',async()=>{
 const x=setup();await onboard(x);
 const s=x.state.get('1');s.timezone='Asia/Bangkok';s.learning.hours={19:3};s.learning.lastActivityAt=Date.now();x.state.set('1',s);
 await x.msg({text:'hello'});
 assert.equal(x.state.get('1').reminderAt,undefined);
 const row=x.sent.at(-1).x.reply_markup.inline_keyboard.at(-1);
 assert.equal(row[0].callback_data,'habit:19');
 await x.cb(row[0].callback_data);assert.equal(x.state.get('1').schedule.time,'19:00');
});
test('Thai meaning follow-up resolves previous Mandarin sentence without advancing or grading practice',async()=>{
 let calls=0;
 const x=setup(async()=>{calls++;return {kind:'teach',reply:'我想学中文。',model_sentence:'我想学中文。',meaning:'ฉันอยากเรียนภาษาจีน',pinyin:'wǒ xiǎng xué zhōngwén',reading:'หว่อ เสี่ยง เสวีย จงเหวิน',answer:'我想学中文。',skill:'conversation',label:'want to learn Mandarin',practice_prompt:'试着说一遍！'};});
 await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:th');await x.cb('target:zh');await x.cb('pinyin:no');
 await x.msg({text:'อยากเรียนจีนพูดยังไง'});
 assert.match(x.sent.at(-1).t,/ความหมาย: ฉันอยากเรียนภาษาจีน/);
 assert.match(x.sent.at(-1).t,/ลองพูดหรือพิมพ์/);
 const before=x.state.get('1');
 await x.msg({text:'แปลว่าไรอะ'});
 const after=x.state.get('1');
 assert.equal(calls,1);assert.equal(after.turn,before.turn);assert.equal(after.practice,before.practice);assert.deepEqual(after.pending,before.pending);
 assert.match(x.sent.at(-1).t,/我想学中文。/);assert.match(x.sent.at(-1).t,/ฉันอยากเรียนภาษาจีน/);
});
test('legacy lesson without cached meaning is explained with an explicit reference and no assessment',async()=>{
 const x=setup(async(s,a,input)=>{
  assert.equal(a.action,'clarify');assert.equal(a.reference.text,'我想学中文。');assert.equal(input,'แปลว่าไรอะ');
  return {kind:'chat',model_sentence:a.reference.text,meaning:'ฉันอยากเรียนภาษาจีน',reply:'หมายถึงอยากเรียนภาษาจีน',reading:'หว่อ เสี่ยง เสวีย จงเหวิน',pinyin:'wǒ xiǎng xué zhōngwén'};
 });
 await onboard(x);
 const s=x.state.get('1');s.target='zh';s.pinyin='no';s.lastSpoken={text:'我想学中文。',turn:2};s.turn=2;x.state.set('1',s);
 await x.msg({text:'แปลว่าไรอะ'});
 assert.match(x.sent.at(-1).t,/ความหมาย: ฉันอยากเรียนภาษาจีน/);assert.equal(x.state.get('1').turn,2);
});
test('clarification during an independent exercise pauses it without scoring or leaking hidden answer',async()=>{
 const x=setup();await onboard(x);
 const s=x.state.get('1');s.lastSpoken={text:'Hello',meaning:'สวัสดี',reading:'เฮลโล่',turn:1};s.pending={kind:'transfer',key:'x',answer:'A SECRET ANSWER',question:'Try a new greeting'};s.turn=1;x.state.set('1',s);
 await x.msg({text:'แปลว่าไรอะ'});
 assert.equal(x.state.get('1').pending,null);assert.equal(x.state.get('1').attempted,0);assert.doesNotMatch(x.sent.at(-1).t,/SECRET ANSWER/);
});
test('queued short question and reply-to voice both resolve the older visible lesson',async()=>{
 const x=setup(async()=>{throw Error('should use the saved meaning');});await onboard(x);
 const s=x.state.get('1');
 const first={text:'Hello',meaning:'สวัสดี',turn:1,ids:[10,11]},second={text:'Goodbye',meaning:'ลาก่อน',turn:2,ids:[15]};
 s.recentLessons=[first,second];s.lastSpoken=second;s.turn=2;x.state.set('1',s);
 await x.msg({text:'แปลว่าไรอะ',message_id:13});
 assert.match(x.sent.at(-1).t,/Hello/);assert.doesNotMatch(x.sent.at(-1).t,/Goodbye/);
 await x.msg({text:'แปลว่าไรอะ',message_id:20,reply_to_message:{message_id:11}});
 assert.match(x.sent.at(-1).t,/Hello/);assert.equal(x.state.get('1').turn,2);
});

test('the exact screenshot is an executable one-time Mandarin appointment, even mid-lesson',async()=>{
 const fixed=Date.parse('2026-12-28T17:52:00Z');
 const x=setup(async()=>{throw Error('schedule must not call tutor model')},()=>fixed);
 await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:th');await x.cb('target:zh');await x.cb('pinyin:no');
 const s=x.state.get('1');s.timezone='Asia/Bangkok';s.pending={kind:'practice',question:'ลองพูดตามนะ'};x.state.set('1',s);
 await x.msg({text:'นายสอนฉันวันนี้ 6 โมงเช้าได้ไหม ฉันจะตื่นมาเรียนจีน'});
 const after=x.state.get('1');assert.equal(after.schedule.mode,'once');assert.equal(after.schedule.date,'2026-12-29');assert.equal(after.schedule.target,'zh');assert.equal(after.reminderAt,'2026-12-28T23:00:00.000Z');assert.deepEqual(after.pending,s.pending);
 assert.match(x.sent.at(-1).t,/บันทึกนัดเรียนภาษาจีนแล้ว/);assert.match(x.sent.at(-1).t,/06:00/);assert.doesNotMatch(x.sent.at(-1).t,/ทุกวัน|คำอ่าน/);
});
test('one-time appointment asks timezone, and does not replace recurring schedule without consent',async()=>{
 const fixed=Date.parse('2026-12-28T17:52:00Z');const x=setup(undefined,()=>fixed);
 await onboard(x);await x.msg({text:'สอนฉันพรุ่งนี้ 06:00'});assert.equal(x.state.get('1').reminderAt,undefined);
 await x.cb('zone:0');assert.equal(x.state.get('1').schedule.mode,'once');assert.equal(x.state.get('1').schedule.date,'2026-12-30');
 const previous=x.state.get('1').reminderAt;
 await x.msg({text:'สอนฉันทุกวัน 19:00'});assert.equal(x.state.get('1').reminderAt,previous);assert.equal(x.state.get('1').scheduleDraft.awaitReplace,true);
 await x.cb('schedule:keep');assert.equal(x.state.get('1').reminderAt,previous);
 await x.msg({text:'สอนฉันทุกวัน 19:00'});await x.cb('schedule:replace');assert.equal(x.state.get('1').schedule.mode,'daily');
});
test('voice command bypasses lesson evaluation',async()=>{
 const fixed=Date.parse('2026-12-28T17:52:00Z');const x=setup(async()=>{throw Error('not a lesson')},()=>fixed,'ช่วยสอนฉันวันนี้ 6 โมงเช้า');
 await onboard(x);await x.msg({voice:{duration:2,file_id:'v'}});await x.cb('zone:0');assert.equal(x.state.get('1').schedule.mode,'once');assert.equal(x.state.get('1').schedule.time,'06:00');
});
test('past today time is not silently rescheduled and clarification preserves one-time frequency',async()=>{
 const fixed=Date.parse('2026-12-29T06:00:00Z');const x=setup(undefined,()=>fixed);await onboard(x);
 await x.msg({text:'สอนฉันวันนี้ 06:00 เวลาไทย'});assert.equal(x.state.get('1').reminderAt,undefined);assert.match(x.sent.at(-1).t,/ผ่านไปแล้ว/);
 await x.msg({text:'20:00'});assert.equal(x.state.get('1').schedule.mode,'once');assert.equal(x.state.get('1').schedule.date,'2026-12-29');assert.equal(x.state.get('1').schedule.time,'20:00');
});

test('screenshot confusion changes representation and does not grade or repeat a full lesson',async()=>{
 const calls=[];
 const x=setup(async()=>{throw Error('confusion must not call normal tutor or grader')},Date.now,'สวัสดี hello',async(s,ref,method)=>{
   calls.push(method);
   assert.equal(ref.text,'我六点会教你。');
   if(method==='chunks')return {explanation:'แยกคน เวลา และสิ่งที่จะทำก่อนนะ',chunks:[{text:'我',meaning:'ฉัน',reading:'หว่อ'},{text:'六点',meaning:'หกโมง',reading:'ลิ่วเตี่ยน'},{text:'会教你',meaning:'จะสอนเธอ'}]};
   if(method==='example')return {explanation:'ลองนึกว่าเรานัดเรียนกับเพื่อนตอนหกโมง เรากำลังบอกเวลา ไม่ได้ให้แปลคำถาม',example:'六点',example_meaning:'หกโมง',example_pinyin:'liù diǎn'};
   if(method==='visual')return {explanation:'ลองมองภาพนาฬิกาที่ชี้หกโมงและคนเตรียมหนังสือ',image_prompt:'Clock at six with a book on a desk'};
   throw Error('unexpected method');
 });
 await onboard(x);const s=x.state.get('1');s.target='zh';s.pinyin='no';s.turn=3;s.lastSpoken={text:'我六点会教你。',meaning:'ฉันจะสอนเธอตอนหกโมง',turn:3,strategy:'recast'};s.pending={kind:'practice',key:'x',question:'ลองพูดตาม',answer:'我六点会教你。'};x.state.set('1',s);
 await x.msg({text:'ฉันไม่เข้าใจ'});const first=x.sent.at(-1).t;assert.match(first,/六点 — หกโมง/);assert.doesNotMatch(first,/我六点会教你。/);
 await x.msg({text:'งงอ่ะ'});const second=x.sent.at(-1).t;assert.notEqual(second,first);assert.match(second,/ตัวอย่างในชีวิตจริง/);
 await x.msg({text:'ยังไม่เข้าใจ'});assert.deepEqual(calls,['chunks','example','visual']);assert.deepEqual(x.media.at(-1),['photo','1']);
 await x.msg({text:'ยังงง'});assert.match(x.sent.at(-1).t,/ติดตรงไหน/);
 const after=x.state.get('1');assert.equal(after.turn,3);assert.equal(after.practice,0);assert.equal(after.attempted,0);assert.equal(after.verified,0);assert.deepEqual(after.lastSpoken.repair.methods,['chunks','example','visual','diagnose']);assert.equal(after.learning.methodFeedback.recast.confusion,1);
 await x.msg({text:'เข้าใจแล้ว'});assert.equal(x.state.get('1').lastSpoken.repair.active,false);assert.equal(x.state.get('1').verified,0);
});
test('confusion about an independent exercise pauses it rather than falsely marking it wrong',async()=>{
 const x=setup(undefined,Date.now,'สวัสดี hello',async()=>({explanation:'แยกทีละส่วน',chunks:[{text:'Good',meaning:'ดี'},{text:'morning',meaning:'ตอนเช้า'}]}));
 await onboard(x);const s=x.state.get('1');s.turn=1;s.lastSpoken={text:'Good morning',meaning:'สวัสดีตอนเช้า',turn:1};s.pending={kind:'transfer',key:'q',answer:'HIDDEN ANSWER',question:'ทักทายเพื่อน'};x.state.set('1',s);
 await x.msg({text:'ไม่เข้าใจ'});assert.equal(x.state.get('1').pending,null);assert.equal(x.state.get('1').attempted,0);assert.doesNotMatch(x.sent.at(-1).t,/HIDDEN ANSWER/);
});
test('model that only restates the phrase cannot force a repeated lesson',async()=>{
 const x=setup(undefined,Date.now,'สวัสดี hello',async()=>({explanation:'สวัสดี',chunks:[{text:'Hello',meaning:'สวัสดี'}]}));
 await onboard(x);const s=x.state.get('1');s.lastSpoken={text:'Hello',meaning:'สวัสดี',turn:1};x.state.set('1',s);
 await x.msg({text:'งงอ่ะ'});assert.match(x.sent.at(-1).t,/ติดตรงไหน/);assert.doesNotMatch(x.sent.at(-1).t,/Hello/);
});
test('incorrect guided practice automatically changes approach, even without saying confused',async()=>{
 const methods=[];
 const x=setup(async()=>({kind:'chat',reply:'Incorrect',assessment:'incorrect',assisted:false}),Date.now,'สวัสดี hello',async(s,ref,method)=>{
  methods.push(method);return {explanation:'แยกคำทักทายและช่วงเวลานะ',chunks:[{text:'Good',meaning:'ดี'},{text:'morning',meaning:'เช้า'}]};
 });
 await onboard(x);const s=x.state.get('1');s.turn=1;s.lastSpoken={text:'Good morning',meaning:'สวัสดีตอนเช้า',turn:1,key:'g',strategy:'recast'};s.pending={kind:'practice',key:'g',answer:'Good morning',question:'ลองตอบ'};s.concepts.g={label:'greeting',pass:0,fail:0,due:2,strategy:'recast'};x.state.set('1',s);
 await x.msg({text:'Good night'});assert.deepEqual(methods,['chunks']);assert.match(x.sent.at(-1).t,/Good — ดี/);assert.equal(x.state.get('1').practice,1);assert.equal(x.state.get('1').verified,0);assert.equal(x.state.get('1').learning.methodFeedback.recast.incorrect,1);
});

test('rice vocabulary gets an emoji and real-photo button, not automatic image generation',async()=>{
 const {lookupPhoto}=await import('../src/visuals.js');
 const x=setup(async()=>({kind:'teach',reply:'ภาษาจีนใช้คำนี้นะ',model_sentence:'米饭',meaning:'ข้าวสวย',reading:'หมี่ฟ่าน',pinyin:'mǐ fàn',visual_query:'rice',answer:'米饭',skill:'vocabulary',label:'cooked rice',practice_prompt:'ลองพูดตาม'}),Date.now,'',undefined,lookupPhoto);
 await x.msg({text:'/start'});await x.cb('consent:yes');await x.cb('native:th');await x.cb('target:zh');await x.cb('pinyin:no');await x.msg({text:'ข้าว'});
 const lesson=x.sent.at(-1);assert.match(lesson.t,/🍚 米饭/);assert.equal(x.photoDetails.length,0);
 const button=lesson.x.reply_markup.inline_keyboard.flat().find(b=>b.callback_data.startsWith('photo:'));
 await x.cb(button.callback_data);assert.equal(x.photoDetails.length,1);
 assert.equal(x.photoDetails[0].b[0],0xff);assert.match(x.photoDetails[0].caption,/Douglas Perkins/);assert.match(x.photoDetails[0].caption,/CC0/);
});
test('confusion about known concrete vocabulary tries a real photo without calling repair model',async()=>{
 const {lookupPhoto}=await import('../src/visuals.js');
 const x=setup(async()=>{throw Error('not grading')},Date.now,'',async()=>{throw Error('not needed')},lookupPhoto);
 await onboard(x);const s=x.state.get('1');s.turn=1;s.lastSpoken={text:'rice',meaning:'ข้าวสวย',visualKey:'rice',turn:1};x.state.set('1',s);
 await x.msg({text:'งงอ่ะ'});assert.equal(x.photoDetails.length,1);assert.match(x.photoDetails[0].caption,/CC0/);assert.equal(x.state.get('1').lastSpoken.repair.methods.at(-1),'visual');
});
test('real-photo buttons cannot reveal independent test hints',async()=>{
 const x=setup();await onboard(x);const s=x.state.get('1');s.lastSpoken={text:'rice',meaning:'ข้าว',visualKey:'rice',turn:1};s.pending={kind:'transfer',answer:'rice',question:'What is this?'};x.state.set('1',s);
 await x.cb('photo:1');assert.equal(x.photoDetails.length,0);assert.match(x.sent.at(-1).t,/ลองตอบด้วยตัวเอง/);
});

test('apple photo button delivers bundled image when Commons is offline',async()=>{
 const {lookupPhoto}=await import('../src/visuals.js');
 const x=setup(undefined,Date.now,'',undefined,entry=>lookupPhoto(entry,()=>{throw Error('offline')}));
 await onboard(x);const s=x.state.get('1');s.turn=1;s.lastSpoken={text:'苹果',meaning:'แอปเปิล',visualKey:'apple',turn:1};x.state.set('1',s);
 await x.cb('photo:1');assert.equal(x.photoDetails[0].b[0],0x89);assert.match(x.photoDetails[0].caption,/mali maeder/);
});
test('explicit picture request falls back to labeled AI illustration',async()=>{
 const x=setup();await onboard(x);
 await x.msg({text:'/show umbrella'});assert.match(x.photoDetails[0].caption,/ภาพประกอบจาก AI/);
});
test('Thai learner can state a preference for remembering through pictures',async()=>{
 const x=setup();await onboard(x);await x.msg({text:'จำเป็นภาพน่าจะดี'});
 assert.equal(x.state.get('1').learning.preference,'visual');
});

test('unavailable prefetch shows only emoji, no photo button or failure bubble',async()=>{
 let attempts=0;
 const x=setup(async()=>({kind:'teach',reply:'ลองพูดนะ',model_sentence:'Umbrella',meaning:'ร่ม',reading:'อัมเบรลลา',visual_query:'umbrella',answer:'Umbrella',label:'umbrella',skill:'vocabulary',practice_prompt:'พูดตาม'}),Date.now,'',undefined,async()=>null,async()=>{attempts++;throw Error('image unavailable')});
 await onboard(x);await x.msg({text:'จำเป็นภาพน่าจะดี'});await x.msg({text:'ร่ม'});
 const m=x.sent.at(-1);assert.match(m.t,/☂️/);assert.equal(m.x.reply_markup.inline_keyboard.flat().some(b=>b.callback_data.startsWith('photo:')),false);
 assert.equal(x.photoDetails.length,0);assert.equal(attempts,1);
});
test('prefetched generated picture has labeled button and click does not regenerate',async()=>{
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');let calls=0;
 const x=setup(async()=>({kind:'teach',reply:'ลองพูดนะ',model_sentence:'Umbrella',meaning:'ร่ม',reading:'อัมเบรลลา',visual_query:'umbrella',answer:'Umbrella',label:'umbrella',skill:'vocabulary',practice_prompt:'พูดตาม'}),Date.now,'',undefined,async()=>null,async()=>{calls++;return png});
 await onboard(x);await x.msg({text:'จำเป็นภาพน่าจะดี'});await x.msg({text:'ร่ม'});
 const button=x.sent.at(-1).x.reply_markup.inline_keyboard.flat().find(b=>b.callback_data.startsWith('photo:'));
 assert.match(button.text,/AI/);assert.equal(calls,1);await x.cb(button.callback_data);assert.equal(calls,1);assert.match(x.photoDetails.at(-1).caption,/AI/);
});
test('trip goal switches to Mandarin, saves city and focus, and provides context to lesson',async()=>{
 let context;
 const x=setup(async(s,a)=>{context=a.trip;return {kind:'teach',reply:'ลองพูดนะ',model_sentence:'请给我菜单',meaning:'ขอเมนูหน่อย',reading:'ฉิ่ง เก่ย หว่อ ไช่ ตาน',pinyin:'qǐng gěi wǒ cài dān',answer:'请给我菜单',label:'request menu',skill:'conversation',practice_prompt:'ลองพูดตาม'};});
 await onboard(x);await x.msg({text:'ฉันมีทริปจีน ไปเซี่ยงไฮ้ 5 วัน อยากฝึกสั่งอาหาร'});
 let s=x.state.get('1');assert.equal(s.target,'zh');assert.equal(s.trip.city,'Shanghai');assert.equal(s.trip.days,5);assert.equal(s.trip.scene,'food');
 await x.cb('pinyin:no');await x.msg({text:'เริ่มเรียน'});assert.equal(context.scene,'food');assert.equal(context.city,'Shanghai');assert.equal(x.state.get('1').pending.tripScene,'food');
 await x.msg({text:'ฝึกถามทาง'});assert.equal(x.state.get('1').trip.scene,'directions');
 await x.msg({text:'ต่อไป'});assert.notEqual(x.state.get('1').trip.scene,'directions');
 await x.msg({text:'/trip off'});assert.equal(x.state.get('1').trip,null);
});
test('trip itinerary reorders practice topics according to stated plans',async()=>{
 const x=setup();await onboard(x);await x.msg({text:'/trip'});await x.msg({text:'China'});
 assert.equal(x.state.get('1').trip.destination,'China');
 await x.cb('pinyin:no');await x.msg({text:'วันแรกไปโรงแรม วันที่ 2 ไปดิสนีย์แลนด์ วันที่ 3 ไปกินอาหาร'});
 const trip=x.state.get('1').trip;assert.deepEqual(trip.priority,['hotel','directions','food']);assert.equal(trip.scene,'hotel');
});

const taxiTeach={kind:'teach',reply:'ลองเรียกแท็กซี่นะ',model_sentence:'我想叫出租车',meaning:'ฉันอยากเรียกแท็กซี่',reading:'หว่อ เสี่ยง เจี้ยว ชู จู เชอ',pinyin:'wǒ xiǎng jiào chū zū chē',answer:'我想叫出租车',label:'request taxi',skill:'conversation',practice_prompt:'ลองพูดตามนะ'};
async function taxiSetup(x){
 await onboard(x);await x.msg({text:'/settings'});await x.cb('native:th');await x.cb('target:zh');await x.cb('pinyin:no');
 await x.msg({text:'เรียกแท็กซี่พูดยังไง'});
}
test('exact Mandarin voice repeat overrides erroneous AI assessment and closes pending',async()=>{
 const x=setup(async(s,a)=>a.action==='evaluate'?{kind:'chat',assessment:'incorrect',reply:'ลองพูดใหม่',practice_prompt:'พูดซ้ำ',model_sentence:taxiTeach.answer}:taxiTeach,Date.now,'我想叫出租车。');
 await taxiSetup(x);await x.msg({voice:{file_id:'v',duration:3}});
 const s=x.state.get('1');assert.equal(s.pending,null);assert.equal(s.verified,0);assert.match(x.sent.at(-1).t,/สื่อความหมายได้แล้ว/);assert.doesNotMatch(x.sent.at(-1).t,/ลองพูดใหม่|พูดซ้ำ/);
});
test('communicatively equivalent answer advances even when form assessment is incorrect',async()=>{
 const x=setup(async(s,a)=>a.action==='evaluate'?{kind:'chat',assessment:'incorrect',communication:'understood',reply:'ผิด',next_prompt:'ถ้าคนขับถามว่าจะไปไหน จะตอบยังไง?'}:taxiTeach,Date.now,'我想打车');
 await taxiSetup(x);await x.msg({voice:{file_id:'v',duration:3}});
 assert.equal(x.state.get('1').pending,null);assert.match(x.sent.at(-1).t,/คนขับถาม/);assert.equal(x.state.get('1').verified,0);
});
test('guided voice recheck uses language hint without reference phrase and accepts a matching transcript',async()=>{
 let calls=[];
 const x=setup(async(s,a)=>a.action==='evaluate'?{kind:'chat',assessment:'incorrect',communication:'not_understood',reply:'ผิด'}:taxiTeach,Date.now,async(...args)=>{calls.push(args.slice(1));return calls.length===1?'หว่อ เสียง':taxiTeach.answer;});
 await taxiSetup(x);await x.msg({voice:{file_id:'v',duration:3}});
 assert.equal(calls.length,2);assert.deepEqual(calls[1],['voice.ogg','zh']);assert.match(x.sent.at(-1).t,/สื่อความหมายได้แล้ว/);assert.equal(x.state.get('1').pending,null);
});
test('conflicting voice transcripts do not force repeat or create independent evidence',async()=>{
 let count=0;
 const x=setup(async(s,a)=>a.action==='evaluate'?{kind:'chat',assessment:'incorrect',communication:'not_understood',reply:'ผิด'}:taxiTeach,Date.now,async()=>++count===1?'我想吃饭':'我想去酒店');
 await taxiSetup(x);await x.msg({voice:{file_id:'v',duration:3}});
 assert.match(x.sent.at(-1).t,/ไม่ได้แปลว่าเธอพูดผิด/);assert.equal(x.state.get('1').pending,null);assert.equal(x.state.get('1').attempted,0);
});
test('typed incorrect repair gets one optional retry, then clears pending',async()=>{
 const x=setup(async(s,a)=>a.action==='evaluate'?{kind:'chat',assessment:'incorrect',communication:'not_understood',reply:'ผิด'}:taxiTeach,Date.now,'',async()=>({explanation:'แบ่งประโยคเป็นสองส่วน',chunks:[{text:'我想',meaning:'ฉันอยาก'},{text:'叫出租车',meaning:'เรียกแท็กซี่'}]}));
 await taxiSetup(x);await x.msg({text:'我想吃饭'});assert.equal(x.state.get('1').pending.retries,1);
 await x.msg({text:'我想喝水'});assert.equal(x.state.get('1').pending,null);assert.match(x.sent.at(-1).t,/ไม่ต้องฝืน/);assert.equal(x.state.get('1').practice,2);
});
test('learner can skip a stuck prompt without awarding mastery',async()=>{
 const x=setup(async()=>taxiTeach);await taxiSetup(x);
 await x.msg({text:'พูดถูกแล้ว'});assert.equal(x.state.get('1').pending,null);assert.equal(x.state.get('1').verified,0);assert.equal(x.state.get('1').learning.guidedSkips,1);
});
test('English request to learn Thai switches from the old Thai-native pair without AI access',async()=>{
 const x=setup(async()=>{throw Error('provider offline')});
 await onboard(x);await x.msg({text:'Hi i want to learn thai'});
 const s=x.state.get('1');assert.equal(s.native,'en');assert.equal(s.target,'th');assert.ok(s.profiles['th:en']);
 assert.match(x.sent.at(-1).t,/Let’s learn Thai together/);
});
test('explicit translation request is not a language switch',async()=>{
 const x=setup();await onboard(x);await x.msg({text:'How do I say I want to learn Thai?'});
 assert.equal(x.state.get('1').native,'th');assert.equal(x.state.get('1').target,'en');
});
test('explicit apple lookup in English to Thai works without remote model and shows real photo button',async()=>{
 const {lookupPhoto}=await import('../src/visuals.js');
 const x=setup(async()=>{throw Error('provider offline')},Date.now,'',undefined,lookupPhoto);
 await onboard(x);await x.msg({text:'Hi i want to learn thai'});await x.msg({text:'How do I say Apple in Thai?'});
 const m=x.sent.at(-1);assert.match(m.t,/แอปเปิล/);assert.match(m.t,/apple/);assert.match(m.t,/built-in vocabulary/);assert.ok(m.x.reply_markup.inline_keyboard.flat().some(b=>b.callback_data.startsWith('photo:')));
 assert.equal(x.state.get('1').verified,0);
});

test('fresh start prompts explanation language and retains accumulated evidence when pair is selected',async()=>{
 const x=setup();await onboard(x);const s=x.state.get('1');s.verified=2;s.attempted=3;s.history=[{role:'user',content:'old session'}];s.pending={kind:'practice',key:'p',answer:'Hello'};x.state.set('1',s);
 await x.msg({text:'/start'});assert.match(x.sent.at(-1).t,/Which language do you prefer/);
 await x.cb('native:th');await x.cb('target:en');const after=x.state.get('1');assert.equal(after.verified,2);assert.equal(after.attempted,3);assert.deepEqual(after.history,[]);assert.equal(after.pending,null);
});
test('English-to-Thai rice lesson corrects invalid Thai-script reading using reviewed guide',async()=>{
 const x=setup(async()=>({kind:'teach',reply:'Here’s how to order rice.',model_sentence:'ขอข้าวหนึ่งจานครับ/ค่ะ',reading:'ขอ-ข้าว-หนึ่ง-จาน-ครับ/ค่ะ',meaning:'I would like one plate of rice.',answer:'ขอข้าวหนึ่งจานครับ/ค่ะ',skill:'conversation',label:'order rice',practice_prompt:'Try saying it.'}));
 await onboard(x);await x.msg({text:'Hi i want to learn thai'});await x.msg({text:'Can you teach me how to order rice in Thai'});
 assert.match(x.sent.at(-1).t,/Approximate pronunciation:.*khaw khao neung jaan khrap/);
 assert.doesNotMatch(x.sent.at(-1).t,/Approximate pronunciation: ขอ/);
});
test('cached Thai-script pronunciation never leaks as English guide on follow-up',async()=>{
 const x=setup();await onboard(x);await x.msg({text:'Hi i want to learn thai'});
 const s=x.state.get('1');s.lastSpoken={text:'ขอข้าวหนึ่งจานครับ/ค่ะ',turn:1,meaning:'I would like one plate of rice.',reading:'ขอ-ข้าว-หนึ่ง-จาน-ครับ/ค่ะ'};x.state.set('1',s);
 await x.msg({text:'How do I pronounce it?'});assert.match(x.sent.at(-1).t,/khaw khao neung jaan khrap/);
});

test('edge delivery sends prepared photo immediately without an isolate-dependent photo button',async()=>{
 const {lookupPhoto}=await import('../src/visuals.js');
 const x=setup(async()=>{throw Error('provider offline')},Date.now,'',undefined,lookupPhoto,undefined,true);
 await onboard(x);await x.msg({text:'Hi i want to learn thai'});await x.msg({text:'How do I say Apple in Thai?'});
 const m=x.sent.at(-1);assert.match(m.t,/แอปเปิล/);
 assert.equal(m.x.reply_markup.inline_keyboard.flat().some(b=>b.callback_data.startsWith('photo:')),false);
 assert.equal(x.photoDetails.length,1);assert.match(x.photoDetails[0].caption,/Apple15112024/);
});
