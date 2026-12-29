import test from 'node:test';
import assert from 'node:assert/strict';
import {confusionIntent,chooseRepair,recordRepair,feedback} from '../src/adaptation.js';
test('confusion and resolution in all three supported languages are learning control signals',()=>{
 for(const s of ['ฉันไม่เข้าใจ','งงอ่ะ','ยังงง','I don’t understand','I am confused','我不懂','还是不懂'])assert.equal(confusionIntent(s),'confusion',s);
 for(const s of ['เข้าใจแล้ว','I get it now','我懂了'])assert.equal(confusionIntent(s),'resolved',s);
 for(const s of ['ไม่เข้าใจ ภาษาจีนพูดยังไง','translate I don’t understand','我不懂怎么说'])assert.equal(confusionIntent(s),null,s);
});
test('strategy selection avoids repeated methods, uses preferences and asks for diagnosis',()=>{
 const s={learning:{preference:'visual'},strategies:{}},r={strategy:'recast'};
 assert.equal(chooseRepair(s,r),'chunks');recordRepair(r,'chunks','split');
 assert.equal(chooseRepair(s,r),'visual');recordRepair(r,'visual','picture');
 const next=chooseRepair(s,r);assert.notEqual(next,'chunks');assert.notEqual(next,'visual');recordRepair(r,next,'new');
 assert.equal(chooseRepair(s,r),'diagnose');recordRepair(r,'diagnose','');
 assert.equal(chooseRepair(s,r,'audio'),'audio');
 feedback(s,'chunks','confusion');assert.equal(s.learning.methodFeedback.explicit.confusion,1);assert.equal(s.verified,undefined);
});
