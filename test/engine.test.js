import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,plan,applyDecision,progress,learningEvidence,pickStrategy} from '../src/engine.js';
function learner(){return {...fresh(),consent:true,native:'th',target:'en'}}
const teach={kind:'teach',reply:'Try: I had lunch with my friends.',skill:'grammar',label:'past tense have',answer:'I had lunch with my friends.',practice_prompt:'Try saying it again.'};
const question={kind:'transfer_question',reply:'Hidden model commentary',question:'What did you eat yesterday evening?',answer:'I had dinner with my family.',novel:true};
function guided(s){applyDecision(s,plan(s),teach,'I go แล้วกินข้าว');return s;}
function transfer(s){s.pending=null;s.turn=8;const action=plan(s,'test');assert.equal(action.action,'transfer');const r=applyDecision(s,action,question,'/test');assert.equal(r.reply,question.question);assert.equal(s.pending.kind,'transfer');return s;}
test('guided practice is never independent evidence',()=>{const s=guided(learner());applyDecision(s,plan(s),{reply:'Great!',assessment:'correct',assisted:false},teach.answer);assert.equal(s.practice,1);assert.equal(s.verified,0);assert.equal(s.attempted,0)});
test('wrong practice changes the strategy, retries once',()=>{const s=guided(learner());const prev=s.pending.strategy;let r=applyDecision(s,plan(s),{reply:'Use past tense; here is another example.',assessment:'incorrect',practice_prompt:'Try again.'},'I have lunch');assert.equal(r.outcome,'adapted-retry');assert.notEqual(s.pending.strategy,prev);r=applyDecision(s,plan(s),{reply:'We can revisit later.',assessment:'incorrect',practice_prompt:'Again.'},'I have lunch');assert.equal(s.pending,null);assert.equal(s.attempted,0)});
test('novel transfer contributes evidence; guided attempt does not',()=>{const s=transfer(guided(learner()));applyDecision(s,plan(s),{reply:'Nice!',assessment:'correct',assisted:false},'I had pasta with my sister.');assert.equal(s.verified,1);assert.equal(s.attempted,1);assert.match(learningEvidence(s),/1\/1/)});
test('assisted or exact previously shown answer not verified',()=>{for(const [answer,assisted] of [['I had pasta.',true],[teach.answer,false]]){const s=transfer(guided(learner()));applyDecision(s,plan(s),{reply:'Good try.',assessment:'correct',assisted},answer);assert.equal(s.verified,0);assert.equal(s.attempted,1)}});
test('missing explicit assessment of independence is not credited',()=>{const s=transfer(guided(learner()));applyDecision(s,plan(s),{reply:'Good',assessment:'correct'},'I had pizza.');assert.equal(s.verified,0)});
test('baseline only, does not manufacture learning gain',()=>{const s=learner();applyDecision(s,plan(s,'test'),question,'/test');assert.equal(s.pending.kind,'baseline');applyDecision(s,plan(s),{reply:'Great!',assessment:'correct',assisted:false},'I had rice.');assert.equal(s.attempted,0)});
test('transfer prompt cannot disclose reference answer verbatim',()=>{const s=guided(learner());s.pending=null;s.turn=8;const r=applyDecision(s,plan(s,'test'),{...question,question:'Repeat: '+question.answer},'/test');assert.ok(!r.reply.includes(question.answer));assert.ok(!s.pending?.question.includes(s.pending?.answer))});
test('bandit selects untried strategies and records transfer rewards',()=>{const s=learner();s.strategies['x']={recast:{n:3,w:0}};assert.notEqual(pickStrategy(s,'x'),'recast')});
test('skip is not counted as failure',()=>{const s=transfer(guided(learner()));applyDecision(s,plan(s),{reply:'Okay!',assessment:'skipped'},'new topic');assert.equal(s.attempted,0)});
test('mixed-language help request creates explicit teaching action even in gentle mode',()=>{const s=learner();s.correction='gentle';s.lastIntervention=0;s.turn=1;const action=plan(s,'chat','I went to university แล้วก็กินข้าวกับเพื่อน');assert.equal(action.forceTeach,true);assert.equal(action.strategy,'explicit');assert.equal(action.canTeach,true)});
test('requested test selects learned concept even before scheduled review',()=>{const s=guided(learner());s.pending=null;assert.equal(plan(s,'test').action,'transfer')});
test('invalid past-have challenge has safe fallback without revealing answer',()=>{const s=guided(learner());s.pending=null;s.turn=8;const action=plan(s,'test');const result=applyDecision(s,action,{kind:'chat',reply:'invalid'},'/test');assert.equal(result.outcome,'transfer-issued');assert.equal(s.pending.kind,'transfer');assert.ok(!result.reply.toLowerCase().includes(s.pending.answer.toLowerCase()))});

test('matching an unseen reference is valid, not automatically copying',()=>{const s=transfer(guided(learner()));applyDecision(s,plan(s),{reply:'Nice!',assessment:'correct',assisted:false},question.answer);assert.equal(s.verified,1)});
test('typed Thai phonetic spelling is not independent Mandarin writing evidence',()=>{
 const s={...fresh(),native:'th',target:'zh',consent:true,pinyin:'no'};
 const lesson={...teach,reply:'你好',label:'greeting',skill:'vocabulary',answer:'你好'};
 applyDecision(s,plan(s),lesson,'สวัสดีพูดยังไง');
 s.pending=null;
 const action=plan(s,'test');
 applyDecision(s,action,{kind:'transfer_question',question:'ทักทายคนที่เพิ่งเจอกัน',answer:'你好',novel:true},'/test');
 applyDecision(s,plan(s),{reply:'ลองพูดตามได้เลย',assessment:'correct',assisted:false},'หนีห่าว');
 assert.equal(s.verified,0);assert.equal(s.attempted,1);
});
test('a learner-stated audio preference changes the selected teaching strategy',()=>{
 const s=learner();s.learning.preference='audio';
 assert.equal(plan(s,'chat','hello อ่านยังไง').strategy,'audio');
});
test('trip scenario records only independent transfer evidence, not guided or assisted answers',()=>{
 const s=learner();s.trip={id:'trip-1',target:'en',destination:'United States',scene:'food',evidence:{}};
 applyDecision(s,{...plan(s),trip:{id:'trip-1',scene:'food'}},teach,'teach me');
 applyDecision(s,plan(s),{reply:'Great',assessment:'correct',assisted:false},teach.answer);
 assert.deepEqual(s.trip.evidence,{});
 s.turn=8;transfer(s);applyDecision(s,plan(s),{reply:'Great',assessment:'correct',assisted:true},'I had pizza.');
 assert.equal(s.trip.evidence.food.pass,0);assert.equal(s.trip.evidence.food.attempt,1);
 transfer(s);applyDecision(s,plan(s),{reply:'Great',assessment:'correct',assisted:false},'I had noodles.');
 assert.equal(s.trip.evidence.food.pass,1);assert.equal(s.trip.evidence.food.attempt,2);assert.equal(s.trip.evidence.food.covered.length,1);
});
test('uncertain independent transcription is deferred, not credited or penalized',()=>{
 const s=transfer(guided(learner()));
 applyDecision(s,plan(s),{reply:'uncertain',assessment:'uncertain',assisted:false},'I had something','voice');
 assert.equal(s.attempted,0);assert.equal(s.verified,0);assert.equal(s.pending,null);
});
test('recently closed practice is not immediately reissued by model',()=>{
 const s=guided(learner());applyDecision(s,plan(s),{reply:'yes',assessment:'correct',assisted:true},teach.answer);
 const result=applyDecision(s,plan(s),teach,'okay');assert.equal(result.outcome,'repeat-suppressed');assert.equal(s.pending,null);
});
test('guided repeat budget adapts to verified knowledge and learner preference',async()=>{
 const {guidedRetryBudget}=await import('../src/engine.js');const s=guided(learner());assert.equal(guidedRetryBudget(s,s.pending),1);
 s.learning.guidedSkips=2;assert.equal(guidedRetryBudget(s,s.pending),0);
 s.learning.guidedSkips=0;s.concepts[s.pending.key].pass=1;assert.equal(guidedRetryBudget(s,s.pending),0);
});
test('learner summary lists covered topics without claiming mastery or changing scores',()=>{
 const s={...fresh(),native:'en',target:'th',verified:0,attempted:2,concepts:{
  'conversation:restaurant ordering':{label:'restaurant ordering',lastGuidedAnswer:'ขอข้าวหนึ่งจาน',pass:0,fail:2},
  'conversation:ordering food':{label:'ordering food',lastGuidedAnswer:'ขอข้าวกับไก่',pass:0,fail:0},
  'conversation:greetings':{label:'greetings',lastGuidedAnswer:'สวัสดีครับ',pass:0,fail:0},
  'conversation:ordering drinks':{label:'Ordering Drinks',lastGuidedAnswer:'ขอน้ำหนึ่งแก้ว',pass:0,fail:0}
 }};
 const snapshot=JSON.stringify(s),summary=progress(s);
 assert.match(summary,/What we’ve covered/);assert.match(summary,/Ordering food — ขอข้าวกับไก่/);assert.match(summary,/Greetings — สวัสดีครับ/);assert.match(summary,/Ordering drinks/);
 assert.match(summary,/Next to review: Ordering food/);assert.doesNotMatch(summary,/Independent transfer|0\/2|mastery/);assert.equal(JSON.stringify(s),snapshot);
 assert.match(learningEvidence(s),/Independent transfer: 0\/2/);
});
