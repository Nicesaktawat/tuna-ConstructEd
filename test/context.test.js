import test from 'node:test';
import assert from 'node:assert/strict';
import {followupIntent,rememberLesson,tagLesson,selectLesson} from '../src/context.js';
test('deictic followups in Thai English Mandarin refer to a lesson, not an explicit new word',()=>{
 for(const phrase of ['แปลว่าไรอะ','แปลว่าไรอ่ะ','มันแปลว่าอะไร','ประโยคนี้แปลว่าอะไร','หมายถึงอะไร','what does that mean?','这句话是什么意思'])assert.equal(followupIntent(phrase),'meaning',phrase);
 for(const phrase of ['อ่านยังไง','ขอคำอ่านหน่อย','how do I pronounce it?','这个怎么读'])assert.equal(followupIntent(phrase),'reading');
 for(const phrase of ['你好 แปลว่าอะไร','hello แปลว่าไร','what does umbrella mean?','苹果是什么意思'])assert.equal(followupIntent(phrase),null,phrase);
});
test('Telegram queued messages resolve to the latest visible lesson, not a subsequently generated one',()=>{
 const s={};
 const first=rememberLesson(s,{turn:1,text:'我想学中文。',meaning:'ฉันอยากเรียนภาษาจีน'});
 tagLesson(s,first,{message_id:10});tagLesson(s,first,{message_id:11});
 const second=rememberLesson(s,{turn:2,text:'你喜欢什么颜色？',meaning:'คุณชอบสีอะไร'});
 tagLesson(s,second,{message_id:15});
 assert.equal(selectLesson(s,{message_id:13}).text,first.text);
 assert.equal(selectLesson(s,{message_id:16}).text,second.text);
 assert.equal(selectLesson(s,{message_id:17,reply_to_message:{message_id:11}}).text,first.text);
 assert.equal(selectLesson(s,{message_id:18,reply_to_message:{message_id:999}}),null);
});
