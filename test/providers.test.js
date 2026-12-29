import test from 'node:test';
import assert from 'node:assert/strict';
import {decide} from '../src/providers.js';
import {fresh,plan} from '../src/engine.js';
const full={kind:'teach',reply:'พูดว่า I had lunch. ใช้ had ในอดีตนะ',skill:'grammar',label:'past tense of have',practice_prompt:'ไหนลองพูดใหม่ซิ',question:'',answer:'I had lunch.',novel:false,assessment:'skipped',assisted:true,model_sentence:"I had lunch.",meaning:"ฉันกินอาหารกลางวัน",reading:"ไอ แฮด ลันช์"};
test('mixed-language requests constrain the model to structured teaching',async()=>{
  const orig=globalThis.fetch;
  try{
    let called=0;
    globalThis.fetch=async(url,opts)=>{
      called++;
      const body=JSON.parse(opts.body);
      assert.equal(body.response_format.type,'json_schema');
      assert.deepEqual(body.response_format.json_schema.schema.properties.kind.enum,['teach']);
      assert.match(body.messages[0].content,/give them the complete corrected target-language utterance/);
      assert.match(body.messages[0].content,/Thai phonetic spelling/);
      assert.ok(body.response_format.json_schema.schema.required.includes('reading'));
      return Response.json({choices:[{message:{content:JSON.stringify(full)}}]});
    };
    const s={...fresh(),native:'th',target:'en'};
    const input='I went to university แล้วก็กินข้าว';
    const d=await decide(s,plan(s,'chat',input),input);
    assert.equal(d.kind,'teach');assert.equal(called,1);
  }finally{globalThis.fetch=orig;}
});
test('invalid model transfer is retried, then replaced by safe fallback',async()=>{
  const orig=globalThis.fetch;
  try{
    let called=0;
    const invalid={...full,kind:'transfer_question',question:'Repeat: I had lunch.',answer:'I had lunch.',novel:true};
    globalThis.fetch=async()=>{called++;return Response.json({choices:[{message:{content:JSON.stringify(invalid)}}]})};
    const s={...fresh(),native:'th',target:'en'};
    const d=await decide(s,{action:'transfer',label:'past tense of have',strategy:'explicit'},'/test');
    assert.equal(called,2);assert.ok(!d.question.includes(d.answer));assert.equal(d.novel,true);
  }finally{globalThis.fetch=orig;}
});
test('image generation uses current model and reports safe API error codes',async()=>{
 const {draw}=await import('../src/providers.js');
 const original=globalThis.fetch,previous=process.env.OPENAI_IMAGE_MODEL;
 delete process.env.OPENAI_IMAGE_MODEL;
 try{
  globalThis.fetch=async(url,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.model,'gpt-image-2.6-flare');return Response.json({data:[{b64_json:Buffer.from('image').toString('base64')}]})};
  assert.equal((await draw('umbrella')).toString(),'image');
  globalThis.fetch=async()=>Response.json({error:{code:'model_not_found',message:'private request content'}},{status:400});
  await assert.rejects(draw('umbrella'),e=>e.message.includes('model_not_found')&&!e.message.includes('private request content'));
 }finally{globalThis.fetch=original;if(previous!==undefined)process.env.OPENAI_IMAGE_MODEL=previous;}
});
test('clarification sends exact reference and plain user text, excludes unrelated history',async()=>{
 const orig=globalThis.fetch;const s={...fresh(),native:'th',target:'zh',pinyin:'no',history:[{role:'assistant',content:'unrelated newer example'}]};
 try{
   globalThis.fetch=async(url,opts)=>{
     const body=JSON.parse(opts.body);
     assert.deepEqual(body.response_format.json_schema.schema.properties.kind.enum,['chat']);
     assert.equal(body.messages.at(-1).content[0].text,'แปลว่าไรอะ');
     assert.equal(body.messages.some(m=>m.content==='unrelated newer example'),false);
     assert.match(body.messages[0].content,/我想学中文/);
     return Response.json({choices:[{message:{content:JSON.stringify({...full,kind:'chat',model_sentence:'我想学中文。',meaning:'ฉันอยากเรียนภาษาจีน',reading:'หว่อ เสี่ยง เสวีย จงเหวิน',pinyin:'wǒ xiǎng xué zhōng wén'})}}]});
   };
   const r=await decide(s,{action:'clarify',intent:'meaning',reference:{text:'我想学中文。'}},'แปลว่าไรอะ');
   assert.equal(r.meaning,'ฉันอยากเรียนภาษาจีน');
 }finally{globalThis.fetch=orig;}
});
test('repair provider explicitly requests a new representation of the reference, not translation of confusion',async()=>{
 const {adapt}=await import('../src/providers.js');const old=globalThis.fetch;
 try{
  globalThis.fetch=async(url,opts)=>{
   const body=JSON.parse(opts.body);assert.equal(body.response_format.json_schema.name,'lesson_repair');
   assert.match(body.messages[0].content,/Split the exact reference/);assert.match(body.messages[0].content,/do NOT translate the confusion message/i);
   const request=JSON.parse(body.messages[1].content);assert.equal(request.reference.text,'我想学中文。');assert.deepEqual(request.previous,['previous explanation']);
   return Response.json({choices:[{message:{content:JSON.stringify({explanation:'เริ่มที่สรรพนามก่อน',chunks:[{text:'我',meaning:'ฉัน',reading:'หว่อ'},{text:'想学中文',meaning:'อยากเรียนภาษาจีน',reading:''}],example:'',example_meaning:'',example_reading:'',example_pinyin:'',image_prompt:''})}}]});
  };
  const r=await adapt({...fresh(),native:'th',target:'zh'},{text:'我想学中文。',meaning:'ฉันอยากเรียนภาษาจีน',repair:{explanations:['previous explanation']}},'chunks','งงอ่ะ');
  assert.equal(r.chunks.length,2);
 }finally{globalThis.fetch=old;}
});
test('transcription retry passes only the language hint, never the expected answer',async()=>{
 const {transcribe}=await import('../src/providers.js');const orig=globalThis.fetch;const before=process.env.OPENAI_STT_MODEL;
 process.env.OPENAI_STT_MODEL='gpt-4o-mini-transcribe';
 try{
  let count=0;
  globalThis.fetch=async(url,opts)=>{
   count++;assert.equal(opts.body.get('language'),count===1?null:'zh');assert.equal(opts.body.get('prompt'),null);
   return Response.json({text:'我想打车'});
  };
  await transcribe(Buffer.from('audio'));await transcribe(Buffer.from('audio'),'voice.ogg','zh');assert.equal(count,2);
 }finally{globalThis.fetch=orig;if(before===undefined)delete process.env.OPENAI_STT_MODEL;else process.env.OPENAI_STT_MODEL=before;}
});
test('truncated structured response is retried with compact output instruction',async()=>{
 const orig=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async()=>++calls===1?Response.json({choices:[{finish_reason:'length',message:{content:'{"kind":'}}]}):Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(full)}}]});
  const s={...fresh(),native:'th',target:'en'};
  const d=await decide(s,plan(s,'chat','how do I say lunch?'),'how do I say lunch?');
  assert.equal(d.kind,'teach');assert.equal(calls,2);
 }finally{globalThis.fetch=orig;}
});

test('English learner of Thai gets a retry when model repeats Thai script as pronunciation',async()=>{
 const orig=globalThis.fetch;let calls=0;
 const s={...fresh(),native:'en',target:'th'};
 const thaiLesson={...full,model_sentence:'ฉันอยากไปเที่ยว',answer:'ฉันอยากไปเที่ยว',meaning:'I want to travel',reply:'Let’s learn this phrase.',practice_prompt:'Try saying it.',reading:'ฉัน-อยาก-ไป-เที่ยว'};
 try{
  globalThis.fetch=async(url,opts)=>{
   calls++;const body=JSON.parse(opts.body);assert.match(body.messages[0].content,/Latin\/English letters/);
   if(calls===2)assert.match(body.messages.at(-1).content,/NEVER repeat Thai/);
   return Response.json({choices:[{message:{content:JSON.stringify({...thaiLesson,reading:calls===1?thaiLesson.reading:'chan yaak bpai thiao'})}}]});
  };
  const d=await decide(s,plan(s,'chat','how do I say I want to travel?'),'how do I say I want to travel?');
  assert.equal(calls,2);assert.equal(d.reading,'chan yaak bpai thiao');
 }finally{globalThis.fetch=orig;}
});
test('invalid Thai-script pronunciation after retry is omitted, not presented as English',async()=>{
 const orig=globalThis.fetch;let calls=0;
 const s={...fresh(),native:'en',target:'th'};
 const thaiLesson={...full,model_sentence:'ฉันอยากไปเที่ยว',answer:'ฉันอยากไปเที่ยว',meaning:'I want to travel',reply:'Let’s learn this phrase.',practice_prompt:'Try saying it.',reading:'ฉัน-อยาก-ไป-เที่ยว'};
 try{
  globalThis.fetch=async()=>{calls++;return Response.json({choices:[{message:{content:JSON.stringify(thaiLesson)}}]});};
  const d=await decide(s,plan(s,'chat','how do I say I want to travel?'),'how do I say I want to travel?');
  assert.equal(calls,2);assert.equal(d.reading,'');assert.equal(d.model_sentence,thaiLesson.model_sentence);
 }finally{globalThis.fetch=orig;}
});
test('direct teaching fills missing control fields locally instead of rejecting a valid English-to-Thai lesson',async()=>{
 const orig=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=async(url,opts)=>{
   calls++;const body=JSON.parse(opts.body);
   assert.equal(body.response_format.json_schema.name,'direct_lesson');
   assert.equal(body.response_format.json_schema.schema.properties.assessment,undefined);
   assert.equal(body.response_format.json_schema.schema.properties.answer,undefined);
   return Response.json({choices:[{message:{content:JSON.stringify({kind:'teach',model_sentence:'ขอบคุณ',meaning:'Thank you',reading:'khop khun',label:'',skill:'',reply:'',practice_prompt:''})}}]});
  };
  const s={...fresh(),native:'en',target:'th'};
  const q='Teach me how to say thank you in Thai';
  const d=await decide(s,plan(s,'chat',q),q);
  assert.equal(calls,1);assert.equal(d.answer,'ขอบคุณ');assert.equal(d.assessment,'skipped');assert.equal(d.assisted,true);assert.ok(d.practice_prompt);assert.ok(d.label);assert.ok(d.reply);
 }finally{globalThis.fetch=orig;}
});
test('missing native meaning repairs the actual previous structured response',async()=>{
 const orig=globalThis.fetch;let calls=0;
 const s={...fresh(),native:'en',target:'th'};
 try{
  globalThis.fetch=async(url,opts)=>{
   calls++;const body=JSON.parse(opts.body);
   if(calls===2){assert.equal(body.messages.at(-2).role,'assistant');assert.equal(JSON.parse(body.messages.at(-2).content).model_sentence,'ขอบคุณ');assert.match(body.messages.at(-1).content,/American English/);}
   return Response.json({choices:[{message:{content:JSON.stringify({kind:'teach',model_sentence:'ขอบคุณ',meaning:calls===1?'':'Thank you',reading:'khop khun'})}}]});
  };
  const q='Teach me how to say thank you in Thai';const d=await decide(s,plan(s,'chat',q),q);
  assert.equal(calls,2);assert.equal(d.meaning,'Thank you');
 }finally{globalThis.fetch=orig;}
});
test('focused recovery uses four content fields when model keeps returning an incomplete lesson',async()=>{
 const orig=globalThis.fetch;let calls=0;
 const s={...fresh(),native:'en',target:'th'};
 try{
  globalThis.fetch=async(url,opts)=>{
   calls++;const body=JSON.parse(opts.body);
   if(calls===3){assert.equal(body.response_format.json_schema.name,'phrase_translation');assert.deepEqual(Object.keys(body.response_format.json_schema.schema.properties),['model_sentence','meaning','reading','pinyin']);}
   return Response.json({choices:[{message:{content:JSON.stringify(calls===3?{model_sentence:'ขอบคุณ',meaning:'Thank you',reading:'khop khun',pinyin:''}:{kind:'teach',model_sentence:'ขอบคุณ',meaning:'',reading:''})}}]});
  };
  const q='Teach me how to say thank you in Thai';const d=await decide(s,plan(s,'chat',q),q);
  assert.equal(calls,3);assert.equal(d.meaning,'Thank you');assert.equal(d.answer,'ขอบคุณ');assert.equal(d.assessment,'skipped');
 }finally{globalThis.fetch=orig;}
});
