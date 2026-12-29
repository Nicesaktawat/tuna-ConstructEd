import {safeReading,safePinyin,validReading} from './pronunciation.js';
import {vocabularyRequest,dictionaryDecision} from './vocabulary.js';
import {tripIntent,tripScene,makeTrip,TRIP_SCENES,tripContext,nextTripScene} from './trip.js';
import {visualWord,lookupPhoto,photoCredit,downloadPhoto} from './visuals.js';
import {LANG, fresh,plan,applyDecision,progress,learningEvidence,clip,samePracticeAnswer,guidedStatus,finishGuided,guidedRetryBudget} from './engine.js';
import {confusionIntent,chooseRepair,recordRepair,feedback,repairStrategy} from './adaptation.js';
import {followupIntent,nativeText,rememberLesson,tagLesson,selectLesson} from './context.js';
import {ZONES,reminderIntent,setSchedule,mediaIntent,preferenceIntent,observe,switchPair,languageGoal} from './learner.js';
const languages=[['th','ไทย'],['en','English (US)'],['zh','中文 (普通话)']];
const keyboards=(type,excluded=null)=>({inline_keyboard:languages.filter(([k])=>k!==excluded).map(([k,v])=>[{text:v,callback_data:type+':'+k}])});
const preferredLanguagePrompt='Which language do you prefer for explanations?\nอยากให้เราอธิบายด้วยภาษาอะไร? / 你希望用哪种语言解释？';
const readingLabel={th:'คำอ่านโดยประมาณ',en:'Approximate pronunciation',zh:'近似读音'};
const meaningLabel={th:'ความหมาย',en:'Meaning',zh:'意思'};
const listenLabel={th:'🔊 ฟังเสียงตัวอย่าง (AI)',en:'🔊 Listen to AI example',zh:'🔊 听 AI 示范'};
const lockedText={th:'ลองตอบด้วยตัวเองก่อนนะ แล้วค่อยฟังตัวอย่างได้ 😊',en:'Try answering on your own first, then we can listen together. 😊',zh:'先自己试着回答，再一起听示范吧。😊'};
const localized=(s,th,en,zh)=>({th,en,zh}[s.native]||en);
const pinyinPrompt=s=>localized(s,'ก่อนเริ่มเรียนจีน อ่านพินอิน (Pinyin) เป็นไหม? ไม่เป็นก็ไม่เป็นไร เราช่วยเขียนคำอ่านให้ 😊','Before we start Mandarin, can you read Pinyin? It’s okay if not!','开始前，你会读汉语拼音吗？不会也没关系。');
const pinyinKeys=s=>({inline_keyboard:[[{text:localized(s,'อ่านเป็น','Yes','会'),callback_data:'pinyin:yes'},{text:localized(s,'ยังอ่านไม่เป็น','Not yet','不会'),callback_data:'pinyin:no'}]]});
const zoneKeys={inline_keyboard:Object.entries(ZONES).map(([z,label],i)=>[{text:label,callback_data:'zone:'+i}])};
const scheduleText=s=>{
  const a=s.schedule, when=a.mode==='once'?a.date+' '+a.time:a.time, zone=ZONES[a.zone];
  const language=({th:{th:'ภาษาไทย',en:'ภาษาอังกฤษ',zh:'ภาษาจีน'},en:{th:'Thai',en:'English',zh:'Mandarin'},zh:{th:'泰语',en:'英语',zh:'中文'}})[s.native]?.[a.target||s.target]||a.target||s.target;
  return a.mode==='once'?localized(s,'✅ บันทึกนัดเรียน'+language+'แล้ว!\n'+when+' ('+zone+')\nถึงเวลาเราจะทักมาชวนเรียนครั้งเดียว 😊','✅ '+language+' lesson scheduled for '+when+' ('+zone+'). I’ll send one invitation.','✅ 已预约'+language+'学习：'+when+'（'+zone+'）。届时提醒一次。'):localized(s,'✅ บันทึกนัดเรียน'+language+'ทุกวันเวลา '+when+' ('+zone+') แล้ว พิมพ์หยุดเตือนเมื่อไรก็ได้ 😊','✅ Daily '+language+' practice scheduled at '+when+' ('+zone+'). Say “stop reminders” anytime.','✅ 每天 '+when+'（'+zone+'）提醒你学习'+language+'。随时可以说“停止提醒”。');
};
const privacy='I’m Tuna, an AI study companion, not a human. I use Telegram and an AI provider to process messages, voice and photos. Your recent conversation text, learning preferences, optional travel learning goal, aggregate study activity, optional reminder schedule and learning evidence are stored in our database. Raw voice and photos are not stored by our app, but platform/provider handling still applies. Avoid sensitive information. /delete removes your learning record from our database; it does not delete Telegram messages or provider records. If you are a child, use only with guardian/educator approval. Continue only if you agree.';
export function makeBot({tg,db,ai,now=Date.now,photos=lookupPhoto,immediatePictures=false}) {
  // Only ready media bytes are cached; never persist generated pictures or user data.
  const prepared=new Map(),failures=new Map(),generatedAt=new Map();
  const ttl=15*60000,limit=24;
  const getPrepared=key=>{const item=prepared.get(key);if(item&&item.expires>Date.now())return item;prepared.delete(key);return null;};
  const putPrepared=(key,item)=>{for(const [k,v] of prepared)if(v.expires<=Date.now())prepared.delete(k);if(prepared.size>=limit)prepared.delete(prepared.keys().next().value);const ready={...item,expires:Date.now()+ttl};prepared.set(key,ready);return ready;};
  const validImage=b=>b?.length>=8&&b.length<=4_000_000&&((b[0]===255&&b[1]===216)||(b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10));

  return async function handle(update){
    const cb=update.callback_query;
    const m=cb?.message||update.message;
    if(!m||m.chat.type!=='private')return;
    const id=String(m.chat.id);
    if(!/^\d+$/.test(id))return;
    const u=update.update_id;
    const s=await db.get(id);
    if(s.lastUpdate>=u){if(cb)await tg.call('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});return}
    const save=async()=>{s.lastUpdate=u;await db.save(id,s)};
    const send=(text,extra)=>tg.text(id,text,extra);
    const askPinyin=()=>send(pinyinPrompt(s),{reply_markup:pinyinKeys(s)});
    const askZone=()=>send(localized(s,'ใช้เขตเวลาไหน? เลือกก่อนนะ จะได้เตือนตรงเวลา','Which time zone should I use?','请选择提醒使用的时区。'),{reply_markup:zoneKeys});
    const finishSchedule=async intent=>{
      const zone=intent.zone||s.timezone;
      const requestedAt=intent.requestedAt??(Number.isSafeInteger(m.date)?m.date*1000:now());
      intent={...intent,requestedAt};
      if(intent.kind==='clarify'){
        s.scheduleDraft={...intent,awaitTime:true};await save();
        return send(localized(s,'อยากให้เตือนกี่โมง? เช่น 06:00 หรือ 2 ทุ่ม','What local time? For example 06:00 or 19:00.','几点提醒？例如 06:00。'));
      }
      if(!zone){s.scheduleDraft=intent;await save();return askZone();}
      if(intent.target&&intent.target===s.native){s.scheduleDraft=null;await save();return send(localized(s,'ภาษานี้เป็นภาษาแม่ที่ตั้งไว้ ลองเลือกภาษาเรียนใหม่ใน /settings ก่อนนะ','That is your native language. Change your learning language in /settings first.','这是你设置的母语，请先在 /settings 修改学习语言。'));}
      const candidate={...s};
      if(!setSchedule(candidate,intent,zone,now())){
        s.scheduleDraft={...intent,zone,kind:'clarify',awaitTime:true};await save();
        return send(localized(s,'เวลานั้นผ่านไปแล้วหรือยังระบุเวลาไม่ได้ ช่วยบอกวันและเวลาใหม่หน่อยนะ เช่น พรุ่งนี้ 06:00','That time has passed or couldn’t be resolved. Please choose a new day and time, e.g. tomorrow 06:00.','该时间已过或无法确定，请选择新日期和时间，例如明天 06:00。'));
      }
      if(s.reminderAt&&!intent.confirmReplace&&(s.reminderAt!==candidate.reminderAt||s.schedule?.mode!==candidate.schedule.mode||s.schedule?.target!==candidate.schedule.target)){
        s.scheduleDraft={...intent,zone,awaitReplace:true};await save();
        const a=candidate.schedule;const preview=(a.mode==='once'?a.date:localized(s,'ทุกวัน','Daily','每天'))+' '+a.time+' ('+ZONES[a.zone]+')';
        return send(localized(s,'มีนัดอยู่แล้ว ต้องการเปลี่ยนเป็นนัดใหม่นี้ไหม?\n'+preview,'You already have a scheduled reminder. Replace it with this new one?\n'+preview,'已有学习提醒。要替换为新的时间吗？\n'+preview),{reply_markup:{inline_keyboard:[[{text:localized(s,'เปลี่ยนเป็นนัดใหม่','Replace','替换'),callback_data:'schedule:replace'},{text:localized(s,'เก็บนัดเดิม','Keep existing','保留原提醒'),callback_data:'schedule:keep'}]]}});
      }
      Object.assign(s,candidate);await save();return send(scheduleText(s));
    };
    const cancelSchedule=async()=>{s.schedule=null;s.reminderAt=null;s.scheduleDraft=null;await save();return send(localized(s,'ยกเลิกนัดเรียนและการเตือนแล้วนะ 😊','Lesson reminder cancelled.','已取消学习提醒。'));};
    const routeSchedule=async input=>{
      let intent=reminderIntent(input);
      if(s.scheduleDraft?.awaitTime&&!intent){
        const parsed=reminderIntent('/remind '+input);
        if(parsed?.kind==='set')intent={...parsed,mode:s.scheduleDraft.mode||parsed.mode,day:parsed.day??s.scheduleDraft.day,zone:parsed.zone||s.scheduleDraft.zone,target:parsed.target||s.scheduleDraft.target,requestedAt:s.scheduleDraft.requestedAt};
      }
      if(intent?.kind==='cancel'){await cancelSchedule();return true;}
      if(intent){await finishSchedule(intent);return true;}
      return false;
    };
    const preparePicture=async(prompt,entry=visualWord(prompt),allowGenerate=false,lessonKey='')=>{
      const realKey=entry?'real:'+entry.key:null;
      const generatedKey='gen:'+id+':'+s.native+':'+s.target+':'+(entry?.key||lessonKey||clip(prompt,80)||s.turn);
      if(realKey){
        const hit=getPrepared(realKey);if(hit)return {key:realKey,...hit};
        if(!(failures.get(realKey)>Date.now())){
          try{
            const photo=await photos(entry);const bytes=photo&&await downloadPhoto(photo);
            if(validImage(bytes))return {key:realKey,...putPrepared(realKey,{bytes,kind:'real',credit:photoCredit(photo),label:(entry.emoji?entry.emoji+' ':'')+entry.key})};
          }catch{}
          failures.set(realKey,Date.now()+120000);
          if(failures.size>100)failures.delete(failures.keys().next().value);
        }
      }
      const existing=getPrepared(generatedKey);if(existing)return {key:generatedKey,...existing};
      if(!allowGenerate||!prompt||Date.now()-(generatedAt.get(id)||s.lastImageAt||0)<120000)return null;
      // Attempt once per cooldown, even if the image service fails.
      if(generatedAt.size>=100)generatedAt.delete(generatedAt.keys().next().value);
      generatedAt.set(id,Date.now());
      try{
        const bytes=await ai.draw(entry?entry.query:prompt);
        if(!validImage(bytes))return null;
        s.lastImageAt=Date.now();
        return {key:generatedKey,...putPrepared(generatedKey,{bytes,kind:'ai',label:entry?.emoji||''})};
      }catch{return null;}
    };
    const deliverPicture=async ready=>{
      if(!ready)return null;
      const caption=ready.kind==='real'?ready.label+'\n'+ready.credit:localized(s,'ภาพประกอบจาก AI','AI-generated illustration','AI 生成插图');
      try{await tg.call('sendChatAction',{chat_id:id,action:'upload_photo'}).catch(()=>{});return await tg.photo(id,ready.bytes,caption);}
      catch{prepared.delete(ready.key);return null;}
    };
    const sendPicture=async(prompt,entry=visualWord(prompt),allowGenerate=true,silent=false)=>{
      const ready=await preparePicture(prompt,entry,allowGenerate);
      const sent=await deliverPicture(ready);
      if(sent){await save();return sent;}
      if(!silent)return send(entry?.emoji||localized(s,'🖼️','🖼️','🖼️'));
      return null;
    };
    const tripSummary=()=>{
      if(!s.trip)return localized(s,'อยากไปเที่ยวที่ไหน? เช่น “ฉันมีทริปจีน ไปเซี่ยงไฮ้ 5 วัน”','Where are you traveling? Try “I have a trip to China, Shanghai for 5 days”.','你要去哪里旅行？例如“我去泰国清迈旅游5天”。');
      const t=s.trip,scene=tripScene(s),title=t.city?t.city+' · '+t.destination:t.destination;
      return '✈️ '+title+(t.days?' · '+t.days+localized(s,' วัน',' days','天'):'')+'\n'+localized(s,'เราจะฝึกสถานการณ์ที่ได้ใช้จริงทีละเรื่อง','We’ll practice real travel situations one at a time.','我们会逐个练习真实旅行场景。')+'\n\n'+[...new Set([...(t.priority||[]),...TRIP_SCENES.map(x=>x.key)])].map(key=>TRIP_SCENES.find(x=>x.key===key)).filter(Boolean).map(x=>{const e=t.evidence?.[x.key];return (x.key===scene.key?'▶ ':'')+x.emoji+' '+(x[s.native]||x.en)+(e?.attempt?' · '+e.pass+'/'+e.attempt:'');}).join('\n')+'\n\n'+localized(s,'พิมพ์ “เริ่มเรียน” หรือเลือกเรื่องที่จะฝึกได้เลย บอกเมืองและกิจกรรมที่วางแผนไว้เพิ่มเติมได้','Say “start lesson” or choose a situation. Tell me more about the city and activities.','回复“开始学习”或选择场景，也可以告诉我城市和活动安排。');
    };
    const routeTrip=async raw=>{
      const intent=tripIntent(raw,s.trip)||(s.tripAwaitDestination?tripIntent('/trip '+raw,s.trip):null);
      if(!intent)return false;
      if(intent.kind==='off'){delete s.tripAwaitDestination;if(s.pending?.tripId===s.trip?.id)s.pending=null;s.trip=null;await save();await send(localized(s,'ออกจากโหมดทริปแล้วนะ กลับมาเรียนแบบปกติได้เลย','Travel mode is off. Let’s return to regular practice.','已退出旅行模式，继续普通练习吧。'));return true;}
      if(intent.kind==='status'||intent.kind==='ask'){if(!s.trip){s.tripAwaitDestination=true;await save();}await send(tripSummary());return true;}
      if(intent.kind==='next'){s.trip.scene=nextTripScene(s);s.pending=null;await save();await send(tripSummary());return true;}
      if(intent.kind==='itinerary'){s.trip.priority=intent.scenes;s.trip.scene=intent.scenes[0];s.pending=null;await save();await send(tripSummary());return true;}
      if(intent.kind==='focus'){
        s.trip.scene=intent.scenes[0];s.trip.priority=[...new Set([...intent.scenes,...(s.trip.priority||[])])];s.pending=null;await save();await send(tripSummary());return true;
      }
      if(intent.target===s.native){await send(localized(s,'ภาษาของจุดหมายเป็นภาษาแม่ของเธออยู่แล้ว เลือกภาษาเรียนอื่นหรือบอกทริปอื่นได้นะ','That destination uses your native language. Choose another learning destination.','目的地使用你的母语，请选择其他学习目的地。'));return true;}
      delete s.tripAwaitDestination;
      if(s.target!==intent.target)switchPair(s,s.native,intent.target,fresh());
      if(s.trip?.destination===intent.destination){
        if(intent.city)s.trip.city=intent.city;
        if(intent.days)s.trip.days=intent.days;
        if(intent.scenes.length){s.trip.scene=intent.scenes[0];s.trip.priority=[...new Set([...intent.scenes,...(s.trip.priority||[])])];}
      }else s.trip=makeTrip(intent,now());
      s.pending=null;await save();await send(tripSummary());
      if(s.target==='zh'&&!s.pinyin)await askPinyin();
      return true;
    };
    const clearConversation=()=>{
      if(s.pending?.key&&s.concepts[s.pending.key])s.concepts[s.pending.key].due=s.turn+4;
      s.pending=null;s.history=[];s.lastSpoken=null;s.recentLessons=[];
      delete s.setupFresh;
    };
    const routeLanguageGoal=async raw=>{
      const goal=languageGoal(raw);if(!goal||samePracticeAnswer(raw,s.pending?.answer,s.target))return false;
      // A request to learn the current native language signals a different learning pair.
      // Use the language of the request when it differs from the target, preserve old pair progress.
      const preferred=s.selectNative||s.native;
      const native=preferred&&preferred!==goal.target?preferred:goal.source!==goal.target?goal.source:null;
      if(!native){
        await send('Which language should I use to explain '+LANG[goal.target]+'?',{reply_markup:keyboards('native',goal.target)});
        return true;
      }
      switchPair(s,native,goal.target,fresh());if(s.setupFresh)clearConversation();else s.pending=null;await save();
      if(goal.target==='zh'&&!s.pinyin){await askPinyin();return true;}
      const message=localized(s,'ได้เลย! เราจะฝึก'+LANG[goal.target]+'ด้วยคำอ่าน ความหมาย และเสียง เริ่มจากเรื่องที่อยากพูดในชีวิตจริงได้เลย 😊','Of course! 😊 Let’s learn '+LANG[goal.target]+' together. I’ll explain in English, show approximate pronunciation, and help you practice with voice. What would you like to say first?','当然可以！😊 我们一起学习'+LANG[goal.target]+'，我会用中文解释意思、读音，并帮助你练习口语。你想先学什么？');
      await send(message);return true;
    };
    if(cb){
      await tg.call('answerCallbackQuery',{callback_query_id:cb.id});
      const [type,val]=String(cb.data||'').split(':');
      if(type==='consent'&&val==='yes'){
        s.consent=true;s.setupFresh=true;await save();return send(preferredLanguagePrompt,{reply_markup:keyboards('native')});
      }
      if(!s.consent)return;
      if(type==='photo'){
        if(['transfer','baseline'].includes(s.pending?.kind))return send(lockedText[s.native]);
        const lesson=(s.recentLessons||[]).find(e=>e.turn===Number(val)&&e.ids?.includes(cb.message?.message_id))||(s.recentLessons||[]).find(e=>e.turn===Number(val))||(val===String(s.lastSpoken?.turn)?s.lastSpoken:null);
        const entry=lesson&&visualWord(lesson.visualKey,lesson.text,lesson.meaning);
        if(!lesson)return;
        let ready=lesson.photoKey?getPrepared(lesson.photoKey):null;
        // Previously issued buttons can expire. Never regenerate from a callback.
        if(ready)ready={key:lesson.photoKey,...ready};
        else if(!lesson.photoKey&&entry)ready=await preparePicture(entry.query,entry,false);
        const pic=await deliverPicture(ready);if(!pic){await save();return send(entry?.emoji||'🖼️');}if(pic?.photo?.length){lesson.photoShown=true;for(const item of s.recentLessons||[])if(item.turn===lesson.turn)item.photoShown=true;if(s.lastSpoken?.turn===lesson.turn)s.lastSpoken.photoShown=true;}tagLesson(s,lesson,pic);await save();return;
      }
      if(type==='listen'){
        if(['transfer','baseline'].includes(s.pending?.kind))return send(lockedText[s.native]);
        const lesson=(s.recentLessons||[]).find(e=>e.turn===Number(val)&&e.ids?.includes(cb.message?.message_id))||(s.recentLessons||[]).find(e=>e.turn===Number(val))||(val===String(s.lastSpoken?.turn)?s.lastSpoken:null);
        if(!lesson)return send({th:'ลองกดฟังจากข้อความล่าสุดนะ',en:'Use the listen button on the latest lesson.',zh:'请使用最新课程里的试听按钮。'}[s.native]);
        try{const sent=await tg.voice(id,await ai.speak(lesson.text));tagLesson(s,lesson,sent);await save();}
        catch{return send({th:'ตอนนี้ส่งเสียงไม่ได้ ลองอีกครั้งนะ',en:'Audio unavailable. Try again.',zh:'暂时无法播放，请再试一次。'}[s.native]);}
        return;
      }
      if(type==='pinyin'&&s.target==='zh'&&['yes','no'].includes(val)){
        s.pinyin=val;await save();return send(localized(s,val==='yes'?'เยี่ยม! เราจะใส่พินอินกำกับให้นะ ลองคุยกันเลย':'ไม่เป็นไร! เราใส่พินอินพร้อมคำอ่านภาษาไทยกับปุ่มฟังเสียงให้นะ ลองคุยกันเลย 😊',val==='yes'?'Great! I’ll include Pinyin.':'No problem! I’ll add accessible pronunciation and audio.','好的，我们开始吧！'));
      }
      if(type==='habit'&&s.timezone&&!s.reminderAt&&/^([01]?[0-9]|2[0-3])$/.test(val)){return finishSchedule({kind:'set',time:val.padStart(2,'0')+':00',zone:s.timezone});}
      if(type==='schedule'&&s.scheduleDraft?.awaitReplace){
        if(val==='replace')return finishSchedule({...s.scheduleDraft,confirmReplace:true});
        if(val==='keep'){s.scheduleDraft=null;await save();return send(localized(s,'เก็บนัดเดิมไว้แล้ว','Kept your existing reminder.','已保留原提醒。'));}
      }
      if(type==='zone'&&s.scheduleDraft&&!s.scheduleDraft.awaitTime&&!s.scheduleDraft.awaitReplace){
        const zone=Object.keys(ZONES)[Number(val)];
        if(zone)return finishSchedule({...s.scheduleDraft,zone});
      }
      if(type==='native'&&LANG[val]){
        s.selectNative=val;await save();return send({th:'อยากเรียนภาษาอะไร?',en:'Which language are you learning?',zh:'你想学哪种语言？'}[val],{reply_markup:keyboards('target',val)});
      }
      if(type==='target'&&LANG[val]&&(s.selectNative||s.native)&&(s.selectNative||s.native)!==val){
        switchPair(s,s.selectNative||s.native,val,fresh());if(s.setupFresh)clearConversation();await save();
        if(val==='zh'&&!s.pinyin)return askPinyin();
        return send({th:'เฮ้! 👋 เราชื่อ Tuna นะ ไม่ต้องอ่านภาษาที่กำลังเรียนออกก็ได้ เราจะบอกคำอ่าน ความหมาย และให้ฟังเสียง ลองเล่าเรื่องวันนี้เป็นภาษาไทยก่อนก็ได้ 😊',en:'Hey! 👋 I’m Tuna. You don’t need to know the new script yet. I’ll help with pronunciation, meaning and audio. Start in English if you like!',zh:'你好！👋 我是 Tuna。不认识新语言的文字也没关系，我会教你读音和意思，还可以听示范。先用中文聊天吧！'}[s.native]);
      }
      return;
    }
    const text=String(m.text||m.caption||'');
    const cmd=text.trim().split(/\s+/)[0].split('@')[0].toLowerCase();
    if(cmd==='/delete'){for(const key of prepared.keys())if(key.startsWith('gen:'+id+':'))prepared.delete(key);generatedAt.delete(id);await db.delete(id);return send('Your stored learning profile has been deleted. Telegram messages and provider data are separate. /start to begin again.')}
    if(cmd==='/privacy')return send(privacy);
    if(!s.consent)return send(privacy,{reply_markup:{inline_keyboard:[[{text:'I agree · Start learning',callback_data:'consent:yes'}]]}});
    if(cmd==='/settings')return send(preferredLanguagePrompt,{reply_markup:keyboards('native')});
    if(cmd==='/start'||cmd==='/fresh'||/^(?:fresh start|start over|เริ่มใหม่|重新开始)[.!?\s]*$/iu.test(text.trim())){
      s.setupFresh=true;delete s.selectNative;await save();
      return send(preferredLanguagePrompt,{reply_markup:keyboards('native')});
    }
    if(!m.photo?.length&&!m.voice&&await routeLanguageGoal(text))return;
    if(s.setupFresh||!s.native||!s.target)return send(s.selectNative?({th:'อยากเรียนภาษาอะไร?',en:'Which language would you like to learn?',zh:'你想学哪种语言？'})[s.selectNative]:preferredLanguagePrompt,{reply_markup:s.selectNative?keyboards('target',s.selectNative):keyboards('native')});
    if(cmd==='/progress')return send(progress(s));
    if(cmd==='/evidence')return send(learningEvidence(s));
    if(cmd==='/pinyin'&&s.target==='zh')return askPinyin();
    if(s.target==='zh'&&s.pinyin&&/^(?:ตอนนี้)?(?:ฉัน|ผม|เรา)?\s*อ่าน(?:พินอิน|pinyin).*?(?:เป็นแล้ว|ได้แล้ว|รู้เรื่องแล้ว)|^(?:i can read pinyin now|我现在会拼音了)$/iu.test(text.trim())){
      s.pinyin='yes';await save();return send(localized(s,'เยี่ยมเลย เราจะใช้พินอินเป็นหลักแล้วนะ 😊','Great! I’ll use Pinyin as the main guide now.','太好了！以后主要用拼音。'));
    }
    if(cmd==='/schedule'||/^(?:นัดเรียน(?:ไว้)?กี่โมง|นัดไว้เมื่อไหร่|มีนัดเรียนไหม|when(?: is|'s) my (?:lesson|reminder)|next lesson time|我的(?:学习|上课)时间)[?？\s]*$/iu.test(text.trim())){
      return send(s.reminderAt&&s.schedule?scheduleText(s):localized(s,'ยังไม่มีนัดเรียนที่บันทึกไว้ ลองบอกวันและเวลาที่อยากเรียนได้เลย','No scheduled lesson yet. Tell me when you want to practice.','还没有预约，告诉我你想学习的时间。'));
    }
    if(cmd==='/remind'&&text.trim()==='/remind'){
      if(s.reminderAt||s.scheduleDraft)return cancelSchedule();
      return finishSchedule({kind:'set',mode:'daily',now:true});
    }
    if(!m.photo?.length&&await routeSchedule(text))return;
    if(!m.photo?.length&&await routeTrip(text))return;
    if(cmd==='/reading'){s.reading=s.reading===false;await save();return send({th:s.reading?'เปิดคำอ่านแล้ว 😊':'ปิดคำอ่านแล้ว พิมพ์ /reading เพื่อเปิดใหม่',en:'Pronunciation guides '+(s.reading?'on':'off')+'.',zh:s.reading?'已开启读音提示。':'已关闭读音提示。'}[s.native]);}
    if(cmd==='/listen'){
      if(['transfer','baseline'].includes(s.pending?.kind))return send(lockedText[s.native]);
      const lesson=selectLesson(s,m);
      if(!lesson)return send({th:'ยังไม่มีประโยคให้ฟัง ลองคุยกับเราก่อนนะ',en:'No example yet. Let’s chat first!',zh:'还没有示范句，先聊聊吧！'}[s.native]);
      try{tagLesson(s,lesson,await tg.voice(id,await ai.speak(lesson.text)));await save();}catch{return send('Audio unavailable. Try again.')}
      return;
    }
    if(cmd==='/voice'){s.voice=!s.voice;await save();return send('Voice responses '+(s.voice?'enabled (AI-generated).':'disabled.'))}
    if(cmd==='/gentle'){s.correction=s.correction==='gentle'?'balanced':'gentle';await save();return send('Correction mode: '+s.correction)}
    if(cmd==='/show'){
      const prompt=text.replace(/^\/show(?:@\w+)?\s*/i,'').trim();
      if(!prompt)return send('Try /show umbrella');
      if(['transfer','baseline'].includes(s.pending?.kind))return send(lockedText[s.native]);
      return sendPicture(prompt);
    }
    if(s.target==='zh'&&!s.pinyin){
      if(/^(อ่าน(?:พินอิน|pinyin)?เป็น|อ่านได้|อ่าน(?:พินอิน|pinyin)ได้|รู้เรื่อง|ได้|yes|会|懂|会拼音)$/iu.test(text.trim())){s.pinyin='yes';await save();return send(localized(s,'เยี่ยม เราจะใส่พินอินให้นะ','Great, I’ll include Pinyin.','好的，会加拼音。'));}
      if(/อ่าน.*ไม่(?:เป็น|ออก|รู้เรื่อง)|ไม่(?:เป็น|รู้เรื่อง)|not yet|no|不会|不懂/iu.test(text)){s.pinyin='no';await save();return send(localized(s,'เข้าใจแล้ว เราจะใส่พินอินและคำอ่านภาษาไทยให้นะ 😊','I’ll add accessible pronunciation and audio.','好的，会加读音辅助。'));}
      return askPinyin();
    }
    if(cmd.startsWith('/')&&cmd!=='/test')return send('Available: /start /progress /evidence /test /voice /listen /reading /gentle /remind /schedule /trip /show /privacy /delete');
    if(m.voice?.duration>120)return send('Please send a voice note under two minutes.');
    if(m.voice?.file_size>10_000_000)return send('Please send a smaller voice note.');
    let input=clip(text,1500), image=null, voiceBytes=null, modality='text';
    await tg.call('sendChatAction',{chat_id:id,action:'typing'}).catch(()=>{});
    if(m.voice){
      voiceBytes=await tg.file(m.voice.file_id);
      input=clip(await ai.transcribe(voiceBytes),1500);modality='voice';
      if(!input.trim()){
        if(s.pending?.kind==='practice'){
          s.turn++;s.practice++;finishGuided(s,s.pending,'uncertain');s.pending=null;await save();
          return send(localized(s,'เสียงเมื่อกี้เราถอดได้ไม่ชัด ไม่ได้แปลว่าเธอพูดผิดนะ 😊 ไปต่อได้เลย หรือส่งเสียงใหม่ถ้าอยากลองอีกครั้ง','I couldn’t transcribe that clearly. That doesn’t mean you said it wrong. We can move on, or try again if you want.','刚才的语音没转写清楚，不代表你说错了。我们可以继续，也可以再试一次。'));
        }
        return send(localized(s,'เสียงไม่ชัด ลองส่งอีกครั้งได้เลยนะ','I couldn’t hear that clearly. Could you try again?','刚才没听清，可以再试一次。'));
      }
    } else if(m.photo?.length){
      const photo=m.photo.at(-1);if(photo.file_size>10_000_000)return send('Please send a smaller image.');
      image=await tg.file(photo.file_id);input=input||'Please help me talk about this picture.';modality='image';
    }
    if(!input&&!image)return send('Send a text message, a voice note, or a photo.');
    if(modality==='voice'&&await routeLanguageGoal(input))return;
    if(modality==='voice'&&await routeSchedule(input))return;
    if(modality==='voice'&&await routeTrip(input))return;
    observe(s,modality);
    const moveOn=/^(?:ข้าม(?:คำนี้|ประโยคนี้|บทนี้)?|ไปต่อ(?:เลย)?|พอแล้ว|พูดถูกแล้ว|ฉันพูดถูกแล้ว|ผมพูดถูกแล้ว|skip(?: this)?|move on|i said it correctly|跳过|继续|我说对了)[.!?。！？\s]*$/iu.test(input.trim());
    if(!image&&moveOn&&s.pending){
      const p=s.pending;s.pending=null;s.turn++;
      if(p.kind==='practice'){finishGuided(s,p,'skipped');s.learning.guidedSkips=Math.min(20,(s.learning.guidedSkips||0)+1);}else if(s.concepts[p.key])s.concepts[p.key].due=s.turn+5;
      if(s.lastSpoken?.repair)s.lastSpoken.repair.active=false;
      for(const ref of s.recentLessons||[])if(ref.key===p.key&&ref.repair)ref.repair.active=false;
      s.history=[...s.history,{role:'user',content:clip(input,600)},{role:'assistant',content:'[Learner chose to move on; no mastery credit]'}].slice(-16);
      await save();return send(localized(s,'ได้เลย ไม่ต้องพูดซ้ำแล้ว 😊 ข้ามไปฝึกเรื่องอื่นกัน เดี๋ยวค่อยกลับมาทบทวน','Of course, no need to repeat. Let’s move on and review it later.','好，不用重复了。我们先练别的，以后再复习。'));
    }
    // Treat confusion as a learning-control signal, before any exercise grading.
    const signal=!image&&cmd!=='/test'?confusionIntent(input):null;
    const repairRef=signal?selectLesson(s,m):null;
    const exactAnswer=samePracticeAnswer(input,s.pending?.answer,s.target);
    const runRepair=async(signal,ref)=>{
      if(!ref){await save();return send(localized(s,'ไม่เป็นไรเลย 😊 ติดตรงไหนอยู่? ส่งประโยคที่งงมาได้ เราจะลองอธิบายอีกแบบ','No worries! Send me the part that is confusing, and we’ll try another way.','没关系！把不懂的地方发给我，我们换个方法。'));}
      const paused=['transfer','baseline'].includes(s.pending?.kind);
      if(paused){if(s.concepts[s.pending.key])s.concepts[s.pending.key].due=s.turn+1;s.pending=null;}
      const sync=()=>{
        for(const e of s.recentLessons||[])if(e.turn===ref.turn)Object.assign(e,ref);
        if(s.lastSpoken?.turn===ref.turn)Object.assign(s.lastSpoken,ref);
      };
      const previous=ref.repair?.methods?.at(-1)||ref.strategy;
      if(signal==='resolved'){
        feedback(s,previous,'resolved');if(s.pending?.kind==='practice'&&(s.pending.key===ref.key||s.pending.answer===ref.text)){finishGuided(s,s.pending,'skipped');s.pending=null;}if(ref.repair)ref.repair.active=false;sync();
        const msg=localized(s,'เยี่ยมเลย 😊 เราจำไว้ว่าวิธีนี้ช่วยให้เข้าใจขึ้น แต่ยังไม่ต้องรีบ เดี๋ยวค่อยลองใช้เองดูนะ','Nice! I’ll remember that this method felt helpful. When you’re ready, let’s try using it on your own.','太好了！我会记住这个方法让你感觉更容易理解。准备好后再试着独立使用。');
        s.history=[...s.history,{role:'user',content:clip(input,600)},{role:'assistant',content:msg}].slice(-16);await save();return send(msg);
      }
      if(signal==='confusion')feedback(s,previous,'confusion');
      if(signal==='incorrect')feedback(s,previous,'incorrect');
      const object=visualWord(ref.visualKey,ref.text,ref.meaning);
      // For a concrete word, a real object photo is a genuinely different representation.
      const firstObjectPhoto=object&&signal==='confusion'&&!ref.photoShown&&!ref.repair?.methods?.includes('visual')&&await preparePicture(object.query,object,false);
      let method=firstObjectPhoto?'visual':chooseRepair(s,ref,signal),data=null;
      if(firstObjectPhoto)data={explanation:localized(s,'ลองดูรูปของจริงก่อน แล้วค่อยเชื่อมกับคำศัพท์นี้นะ','Let’s connect the word to a real photo of the object.','先看实物照片，再把它和这个词联系起来。'),image_prompt:object.query,visual_query:object.key};
      if(!data&&!['diagnose','pause'].includes(method)&&ai.adapt){
        try{data=await ai.adapt(s,ref,method,input);}catch(e){console.error('Adapted lesson unavailable:',e.message?.replace(/https?:\/\/\S+/g,'[redacted]'));}
      }
      const lookup={chunks:localized(s,'ลองแยกเป็นคำสั้น ๆ กันนะ','Let’s break it into smaller pieces.','我们把它拆成几个小部分。'),example:localized(s,'เปลี่ยนเป็นตัวอย่างในชีวิตจริงนะ','Let’s try an everyday example.','换成生活中的例子吧。'),visual:localized(s,'คราวนี้ลองนึกเป็นภาพกันนะ','Let’s try a visual explanation.','这次用画面理解。'),audio:localized(s,'คราวนี้ลองฟังทีละส่วน ไม่ต้องรีบอ่าน','Let’s listen to small pieces, no rush.','这次慢慢听每一小段。'),roleplay:localized(s,'ลองนึกว่าเราอยู่ในสถานการณ์จริงกันนะ','Let’s try a little roleplay.','我们来做个小情景练习。')};
      const normalized=x=>String(x||'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
      const full=normalized(ref.text);
      const chunks=Array.isArray(data?.chunks)?data.chunks.filter(c=>c&&normalized(c.text)&&full.includes(normalized(c.text))&&nativeText(c.meaning,s.native)).slice(0,4):[];
      const uniqueChunks=chunks.filter((c,i)=>chunks.findIndex(v=>normalized(v.text)===normalized(c.text))===i);
      const explanation=nativeText(data?.explanation,s.native)?clip(data.explanation,650).trim():'';
      const repeated=[ref.meaning,...(ref.repair?.explanations||[])].some(x=>normalized(x)&&normalized(x)===normalized(explanation));
      const substantive=Boolean(explanation&&!repeated&&normalized(explanation)!==full);
      const chunked=uniqueChunks.length>=2&&uniqueChunks.every(c=>normalized(c.text)!==full);
      if(!['diagnose','pause'].includes(method)&&((method==='chunks'&&!chunked)||(!substantive&&!chunked)))method='diagnose';
      if(method==='visual'&&!data?.image_prompt&&!visualWord(ref.visualKey,ref.text,ref.meaning,data?.visual_query))method='diagnose';
      let answer=localized(s,'ไม่เป็นไรเลย ไม่ใช่ความผิดของเธอนะ 😊','No worries at all. You’re doing fine. 😊','没关系，慢慢来就好。😊');
      if(method==='pause'){
        if(s.pending?.kind==='practice'&&(s.pending.key===ref.key||s.pending.answer===ref.text)){finishGuided(s,s.pending,'skipped');s.pending=null;}
        answer+='\n\n'+localized(s,'วันนี้ไม่ต้องฝืนจำทั้งประโยคก็ได้นะ เราพักไว้ก่อน หรือเลือกแค่หนึ่งคำที่อยากเข้าใจก็ได้ พิมพ์ “คำอ่าน” “ความหมาย” หรือ “รูป” แล้วเราจะช่วยตรงนั้นทีละนิด','We don’t have to learn the whole sentence now. We can pause or focus on one part: pronunciation, meaning, or a picture.','不用勉强学完整句。我们可以休息一下，或只练一个部分：发音、意思或图片。');
      }else if(method==='diagnose'){
        answer+='\n\n'+localized(s,'อยากรู้ว่าติดตรงไหนมากที่สุด จะได้ช่วยให้ตรงจุด:\n• ความหมาย\n• คำอ่าน / ออกเสียง\n• การเรียงคำ\nหรืออยากให้ใช้รูป / ตัวอย่าง? พิมพ์เลือกได้เลยนะ','Which part is hardest: meaning, pronunciation, word order, or would pictures/examples help? Tell me one and we’ll work on it.','最难的是意思、发音还是语序？也可以选择图片或例子，我们专门练这一部分。');
      }else{
        answer+='\n\n'+lookup[method];
        if(substantive)answer+='\n'+explanation;
        if((method==='chunks'||method==='audio')&&chunked)answer+='\n\n'+uniqueChunks.map(c=>clip(c.text,100)+' — '+clip(c.meaning,140)+(validReading(c.reading,s.native)?' ('+clip(c.reading,100)+')':'')).join('\n');
        if(['example','roleplay','visual'].includes(method)&&data?.example&&normalized(data.example)!==full&&nativeText(data.example_meaning,s.native)){
          answer+='\n\n'+clip(data.example,120)+' — '+clip(data.example_meaning,160);
          const examplePinyin=safePinyin(s,data.example_pinyin),exampleReading=safeReading(s,data.example,data.example_reading);
          if(examplePinyin)answer+='\nPinyin: '+clip(examplePinyin,160);
          if(exampleReading)answer+='\n'+readingLabel[s.native]+': '+clip(exampleReading,160);
        }
        answer+='\n\n'+localized(s,'แบบนี้เข้าใจขึ้นไหม? บอกว่า “เข้าใจแล้ว” หรือ “ยังงง” ได้เลย เราจะเปลี่ยนวิธีให้อีก 😊','Does this feel clearer? Say “I get it now” or “still confused” and we’ll adapt again.','这样清楚一点了吗？告诉我“懂了”或“还是不懂”，我们可以再换个方法。');
      }
      if(signal==='incorrect'&&s.pending?.kind==='practice')answer+='\n\n'+localized(s,'ถ้าพร้อมลองอีกครั้งได้ หรือพิมพ์ “ข้าม” ไปต่อเลยนะ','Try once more if you want, or say “skip” to move on.','想再试一次就试试，也可以回复“跳过”。');
      if(paused)answer+='\n'+localized(s,'พักการทดสอบไว้ก่อนนะ','The independent test is paused.','先暂停独立测试。');
      recordRepair(ref,method,['diagnose','pause'].includes(method)?'':explanation||answer);
      sync();
      if(!['diagnose','pause'].includes(method)&&ref.key&&s.concepts[ref.key]){
        s.concepts[ref.key].strategy=repairStrategy(method);
        if(s.pending?.kind==='practice'&&s.pending.key===ref.key)s.pending.strategy=repairStrategy(method);
      }
      s.history=[...s.history,{role:'user',content:clip(input,600)},{role:'assistant',content:clip(answer,800)}].slice(-16);
      await save();const extra=method==='audio'&&!s.voice?{reply_markup:{inline_keyboard:[[{text:listenLabel[s.native],callback_data:'listen:'+ref.turn}]]}}:undefined;
      const sent=await send(answer,extra);
      tagLesson(s,ref,sent);await save();
      if(method==='visual'){const entry=visualWord(ref.visualKey,ref.text,ref.meaning,data?.visual_query,data?.example);const pic=await sendPicture(clip(data?.image_prompt||entry?.query,400),entry,true,true);if(pic?.photo?.length){ref.photoShown=true;sync();}tagLesson(s,ref,pic);await save();}
      if(method==='audio'&&(s.voice||signal==='audio')){
        try{const phrase=chunked?uniqueChunks.map(c=>c.text).join(s.target==='zh'?'。':'. '):ref.text;tagLesson(s,ref,await tg.voice(id,await ai.speak(phrase)));await save();}catch{await send(localized(s,'ตอนนี้เสียงไม่พร้อม ลองเลือกวิธีอื่นได้เลยนะ','Audio is unavailable; let’s try another method.','暂时无法发送语音，可以换一种方法。'));}
      }
      return;
    };
    if(signal&&!exactAnswer&&(signal==='confusion'||repairRef?.repair?.active))return runRepair(signal,repairRef);
    // Clarifying a previous lesson is not an answer to the current exercise.
    // Resolve from Telegram message order rather than the most recently generated lesson.
    const followup=!image&&cmd!=='/test'?followupIntent(input):null;
    if(followup){
      const reference=selectLesson(s,m);
      if(!reference){await save();return send(localized(s,'หมายถึงประโยคไหนเหรอ? ตอบกลับข้อความนั้นหรือส่งประโยคมาได้เลย 😊','Which sentence do you mean? Reply to it or send it to me.','你指哪一句？可以回复那条消息或把句子发给我。'));}
      const inTest=['transfer','baseline'].includes(s.pending?.kind);
      if(inTest){
        if(s.concepts[s.pending.key])s.concepts[s.pending.key].due=s.turn+1;
        s.pending=null; // A request for help abandons the independent attempt without scoring.
      }
      reference.reading=safeReading(s,reference.text,reference.reading);reference.pinyin=safePinyin(s,reference.pinyin);
      let explanation='';
      if(followup==='explain'||!nativeText(reference.meaning,s.native)||(followup==='reading'&&(!reference.reading||(s.target==='zh'&&!reference.pinyin)))){
        try{
          const d=await ai.decide(s,{action:'clarify',intent:followup,reference:{text:reference.text,meaning:reference.meaning||'',reading:reference.reading||'',pinyin:reference.pinyin||''}},input);
          if(d.model_sentence?.trim()===reference.text.trim()&&nativeText(d.meaning,s.native)){
            reference.meaning=d.meaning;reference.reading=safeReading(s,reference.text,d.reading)||reference.reading;reference.pinyin=safePinyin(s,d.pinyin)||reference.pinyin;
            if(followup==='explain'&&nativeText(d.reply,s.native))explanation=d.reply;
          }
        }catch{}
      }
      if(!nativeText(reference.meaning,s.native)){await save();return send(localized(s,'ขอโทษนะ ตอนนี้อธิบายประโยคนี้ไม่สำเร็จ ลองถามอีกครั้งได้เลย','Sorry, I couldn’t explain that sentence reliably. Try again.','抱歉，暂时无法准确解释这句话，请再试一次。'));}
      // Sync cached fields for legacy and persisted JSON copies without moving the lesson cursor.
      for(const e of s.recentLessons||[])if(e.turn===reference.turn)Object.assign(e,reference);
      if(s.lastSpoken?.turn===reference.turn)Object.assign(s.lastSpoken,reference);
      let answer=reference.text+'\n'+meaningLabel[s.native]+': '+reference.meaning;
      if(reference.pinyin&&s.target==='zh')answer+='\nPinyin: '+reference.pinyin;
      if(reference.reading&&(followup==='reading'||s.target!=='zh'||s.pinyin!=='yes'))answer+='\n'+readingLabel[s.native]+': '+reference.reading;
      if(followup==='reading'&&!reference.reading&&!reference.pinyin)answer+='\n'+localized(s,'ยังไม่มีคำอ่านที่มั่นใจ ลองกดฟังเสียงนะ','A reliable romanized guide is not available yet. Tap the audio example.','暂时没有可靠读音提示，可以听示范。');
      if(explanation&&!answer.includes(explanation))answer+='\n\n'+explanation;
      if(followup==='explain'&&!explanation)answer+='\n\n'+localized(s,'อยากให้เราอธิบายคำไหนเพิ่ม บอกได้เลยนะ','Tell me which word you’d like me to explain further.','想进一步了解哪个词，告诉我吧。');
      if(inTest)answer+='\n\n'+localized(s,'พักการทดสอบไว้ก่อนนะ ไว้พร้อมแล้วค่อยลองใหม่ 😊','Let’s pause the test for now and try again when you’re ready.','先暂停测试，准备好后再试。');
      s.history=[...s.history,{role:'user',content:clip(input,600)},{role:'assistant',content:clip(answer,800)}].slice(-16);
      await save();
      const sent=await send(answer,{reply_markup:{inline_keyboard:[[{text:listenLabel[s.native],callback_data:'listen:'+reference.turn}]]}});
      tagLesson(s,reference,sent);await save();
      if(modality==='voice'&&s.voice){try{tagLesson(s,reference,await tg.voice(id,await ai.speak(reference.text)));await save();}catch{}}
      return;
    }
    const preference=preferenceIntent(input);
    if(preference){s.learning.preference=preference;}
    const media=mediaIntent(input);
    const directWord=vocabularyRequest(input,s.target);
    const requestedVisual=directWord||visualWord(input);
    const activeTest=['transfer','baseline'].includes(s.pending?.kind);
    if(directWord&&!activeTest&&s.pending?.kind==='practice'){finishGuided(s,s.pending,'skipped');s.pending=null;}
    if(activeTest&&(media.image||media.audio)&&!image){await save();return send(lockedText[s.native]);}
    if(!image&&!activeTest&&/^(?:ขอ(?:ดู)?รูป(?:จริง)?(?:หน่อย)?|ส่งรูป(?:จริง)?(?:ให้ดู)?(?:หน่อย)?|รูปจริง|ดูรูปจริง|show (?:me )?(?:a |the )?(?:real )?(?:picture|photo)|看(?:真实)?图片|发(?:张)?照片)[!?。\s]*$/iu.test(input.trim())){
      const ref=selectLesson(s,m),entry=ref&&visualWord(ref.visualKey,ref.text,ref.meaning);
      if(entry){tagLesson(s,ref,await sendPicture(entry.query,entry,true));await save();return;}
    }
    if(media.audio&&!media.image&&!image&&s.lastSpoken&&/^(?:ส่งเสียง(?:ให้ฟัง)?(?:หน่อย)?|อ่านให้ฟัง(?:หน่อย)?|พูดให้ฟัง(?:หน่อย)?|ขอฟัง(?:เสียง)?(?:หน่อย)?|play (?:the )?audio|read it aloud|发语音|读给我听)[!.。\s]*$/i.test(input.trim())){
      const lesson=selectLesson(s,m);
      if(!lesson){await save();return send(localized(s,'หมายถึงประโยคไหนเหรอ? ส่งประโยคมาได้เลย','Which sentence do you mean?','你指哪一句？'));}
      try{tagLesson(s,lesson,await tg.voice(id,await ai.speak(lesson.text)));await save();}catch{return send(localized(s,'ตอนนี้ส่งเสียงไม่ได้','Audio unavailable.','语音暂不可用。'));}
      return;
    }
    if(preference&&!activeTest&&!image&&!media.image&&!media.audio){await save();return send(localized(s,'จำไว้แล้วนะ 😊 เราจะลองวิธีที่เธอชอบ แล้วดูว่าช่วยให้ตอบเองได้ดีขึ้นไหม','I’ll remember that preference and check whether it helps you answer independently.','记住了！我会尝试你喜欢的方式，并观察独立作答的效果。'));}
    if((image||media.image||media.audio)&&s.pending?.kind==='practice'){s.pending=null;}
    if(cmd==='/test'&&s.pending){s.pending=null;}
    const tripStart=s.trip&&/^(?:เริ่มเรียน|เริ่มฝึก|start lesson|start practice|开始学习|开始练习)[.!?\s]*$/iu.test(input)&&!activeTest;
    if(tripStart)s.pending=null;
    const action=(image||media.image||media.audio||(!s.pending&&requestedVisual&&cmd!=='/test'))&&!activeTest?{action:'conversation',strategy:media.image?'visual':media.audio?'audio':'explicit',canTeach:true,forceTeach:true,visualWord:requestedVisual?.key||null}:plan(s,cmd==='/test'?'test':'chat',input);
    if(tripStart){Object.assign(action,{action:'conversation',canTeach:true,forceTeach:true,strategy:s.learning?.preference||'roleplay'});delete action.kind;delete action.key;delete action.label;delete action.skill;delete action.question;delete action.answer;}
    const sceneForTest=action.tripScene||s.concepts[action.key]?.tripScene;
    const travel=tripContext(s);
    if(travel&&sceneForTest&&['transfer','evaluate'].includes(action.action)){const scene=TRIP_SCENES.find(x=>x.key===sceneForTest);if(scene)Object.assign(travel,{scene:scene.key,task:scene.task});}
    if(travel){action.trip=travel;if(action.action==='conversation'&&!action.forceTeach)action.strategy=s.learning?.preference||'roleplay';}
    action.inputModality=modality;
    let d;
    const isGuided=action.action==='evaluate'&&action.kind==='practice'&&!image;
    if(isGuided&&exactAnswer)action.exactGuidedMatch=true;
    // Dictionary-backed exact noun lookup remains useful even if the remote tutor is down.
    if(!image&&!activeTest&&directWord&&action.action==='conversation')d=dictionaryDecision(s,directWord);
    try{if(!d)d=await ai.decide(s,action,input,image);}catch(e){
      if(isGuided&&exactAnswer)d={kind:'chat',assessment:'correct',communication:'understood',assisted:true,reply:''};
      else{
        const status=String(e.message||'').match(/HTTP (\d{3})/)?.[1];
        const cause=String(e.cause?.code||'');
        const safeCause=/^[A-Z0-9_]{1,50}$/.test(cause)?cause:'';
        console.error('Lesson unavailable:',e.message?.replace(/https?:\/\/\S+/g,'[redacted]'),safeCause);
        await save();
        const reason=status?' (HTTP '+status+')':safeCause?' ('+safeCause+')':' (lesson validation)';
        return send(localized(s,'ตอนนี้บริการ AI ตอบไม่สำเร็จ'+reason+' ไม่ใช่ความผิดของเธอ ลองอีกครั้งได้เลยนะ','The AI service couldn’t respond'+reason+'. This isn’t your fault. Please try again.','AI 服务暂时无法响应'+reason+'，不是你的问题，请稍后再试。'));
      }
    }
    if(isGuided){
      const p=s.pending;
      let status=guidedStatus(s,p,d,input,modality),heard=input;
      // Only guided audio gets a second pass. Never prompt the transcriber with the expected phrase.
      if(voiceBytes&&['incorrect','uncertain','partial'].includes(status)){
        try{
          const alternative=clip(await ai.transcribe(voiceBytes,'voice.ogg',s.target),1500);
          if(!alternative.trim())status='uncertain';
          else if(!samePracticeAnswer(alternative,input,s.target)){
            if(samePracticeAnswer(alternative,p.answer,s.target)){status='accepted';heard=alternative;}
            else{status='uncertain';}
          } // matching transcripts may establish semantic mismatch, never pronunciation quality
        }catch{if(status==='incorrect')status='uncertain';}
      }
      const ref=selectLesson(s,m);
      const related=ref&&(ref.key===p.key||(!ref.key&&ref.text===p.answer));
      s.turn++;if(status!=='skipped')s.practice++;finishGuided(s,p,status);
      // At most one adapted retry for a clearly incorrect typed answer; voice ambiguity never forces repetition.
      if(status==='incorrect'&&modality!=='voice'&&related&&(p.retries||0)<guidedRetryBudget(s,p)){
        s.pending={...p,retries:1};
        const c=s.concepts[p.key];if(c)c.strategy=action.nextStrategy||c.strategy;
        return runRepair('incorrect',ref);
      }
      s.pending=null;
      if(related&&ref.repair){ref.repair.active=false;for(const e of s.recentLessons||[])if(e.turn===ref.turn&&e.repair)e.repair.active=false;if(s.lastSpoken?.turn===ref.turn&&s.lastSpoken.repair)s.lastSpoken.repair.active=false;}
      let msg;
      if(status==='accepted'){
        msg=modality==='voice'?localized(s,'เยี่ยมเลย! จากเสียงที่ถอดได้ สื่อความหมายได้แล้ว 😊','Nice! The transcript communicates the meaning. 😊','太好了！语音转写表达出意思了。😊'):localized(s,'เยี่ยมเลย! สื่อความหมายได้แล้ว 😊','Nice! You got the meaning across. 😊','太好了！意思表达清楚了。😊');
        if(modality==='voice')msg+='\n'+localized(s,'เราได้ยินเป็น: ','I heard: ','我听到的是：')+clip(heard,260);
        // A genuinely new conversational question is optional; never echo a retry or the same answer.
        const next=clip(d.next_prompt,180).trim();
        const retry=/พูด(?:ใหม่|ซ้ำ|อีก|ตาม)|ลอง(?:ใหม่|อีกครั้ง)|ประโยคเดิม|repeat|say (?:it |that )?again|try again|再说|重复|再试/iu;
        if(next&&nativeText(next,s.native)&&!retry.test(next)&&!samePracticeAnswer(next,p.question,s.native)&&!next.includes(p.answer))msg+='\n\n'+next;
        else msg+='\n\n'+localized(s,'ไปต่อกันนะ อยากลองใช้ในสถานการณ์ใหม่ไหม?','Let’s keep going. Want to try a new situation?','我们继续吧，想试试新场景吗？');
      }else if(status==='partial'){
        msg=localized(s,'พอเข้าใจสิ่งที่อยากสื่อแล้วนะ 😊 ไม่จำเป็นต้องพูดเหมือนตัวอย่างทุกคำ ไปต่อได้เลย','I get what you’re trying to say. You don’t have to repeat every word exactly. Let’s move on.','我能理解你想表达的意思。不必逐字重复，我们继续吧。');
      }else if(status==='uncertain'){
        msg=localized(s,'เมื่อกี้เรายังไม่แน่ใจว่าถอดเสียงหรือเข้าใจตรงไหม ไม่ได้แปลว่าเธอพูดผิดนะ 😊 ไปต่อได้เลย เดี๋ยวค่อยกลับมาทบทวน','I’m not sure I understood or transcribed that accurately. That doesn’t mean you got it wrong. Let’s move on and review later.','我不确定刚才理解或转写得是否准确，不代表你说错了。我们继续，以后再复习。');
        if(modality==='voice')msg+='\n'+localized(s,'ระบบถอดได้: ','Transcript: ','转写结果：')+clip(input,260);
      }else if(status==='skipped'){
        msg=nativeText(d.reply,s.native)&&!/(?:พูดใหม่|พูดซ้ำ|repeat|say again|重复)/iu.test(d.reply)?clip(d.reply,500):localized(s,'ได้เลย ไปต่อกันนะ 😊','Sure, let’s move on. 😊','好，我们继续吧。😊');
      }else if(modality==='voice'){
        msg=localized(s,'จากข้อความที่ถอดได้ ความหมายอาจยังต่างจากโจทย์ แต่เราไม่ตัดสินการออกเสียงจากข้อความนะ 😊','The transcript may have a different meaning from the task. I’m not judging your pronunciation from text. 😊','转写的意思可能与题目不同，但不会根据文字判断发音。😊');
        msg+='\n'+localized(s,'ระบบถอดได้: ','Transcript: ','转写结果：')+clip(heard,260);
        msg+='\n'+localized(s,'ตัวอย่าง: ','Example: ','示范：')+clip(p.answer,180)+'\n'+localized(s,'ไม่ต้องพูดซ้ำ ไปต่อกันก่อนนะ','No need to repeat. Let’s move on.','不用重复，我们继续吧。');
      }else{
        msg=localized(s,'ไม่ต้องฝืนจำประโยคนี้นะ 😊 ไปลองเรื่องอื่นก่อน เดี๋ยวค่อยกลับมาทบทวน','No need to keep repeating this. Let’s try something else and review later.','不用一直重复这句。先练别的，以后再复习。');
      }
      s.history=[...s.history,{role:'user',content:clip(input,600)},{role:'assistant',content:clip(msg,800)}].slice(-16);
      await save();const sent=await send(msg);
      if(modality==='voice'&&s.voice){try{await tg.voice(id,await ai.speak(clip(msg.split('\n')[0],300)));}catch{}}
      return sent;
    }
    // An uncertain independent assessment is missing evidence, not a learner failure.
    if(action.action==='evaluate'&&d.assessment==='uncertain'){
      d={...d,reply:localized(s,'ยังประเมินคำตอบนี้ไม่ได้แน่ชัดนะ ไม่หักคะแนน ไปต่อก่อนแล้วค่อยลองโจทย์ใหม่ 😊','I couldn’t assess that reliably. No penalty. Let’s try a different challenge later.','暂时无法可靠评估，不扣分。我们之后再试新题。'),model_sentence:'',reading:'',meaning:'',pinyin:'',practice_prompt:'',image_prompt:''};
    }
    if(d.practice_prompt&&!nativeText(d.practice_prompt,s.native))d.practice_prompt=localized(s,'ลองพูดหรือพิมพ์ประโยคนี้ตามเรานะ 😊','Try saying or typing this sentence. 😊','试着说或输入这句话吧。😊');
    const result=applyDecision(s,action,d,input,modality);
    if(result.outcome==='independent-transfer'){
      result.reply=localized(s,'เยี่ยมเลย! ตอบโจทย์ใหม่ด้วยตัวเองได้แล้ว 😊 ไปต่อกันนะ','Nice! You answered the new challenge independently. Let’s move on. 😊','太好了！你独立完成了新挑战。我们继续吧。😊');
      s.history.at(-1).content=result.reply;
    }
    const testing=['transfer','baseline'].includes(action.action)||['repeat-suppressed','independent-transfer'].includes(result.outcome);
    const phrase=testing?'':clip(d.model_sentence,300).trim();
    const reading=testing?'':clip(safeReading(s,d.model_sentence,d.reading),450).trim();
    const pinyin=testing?'':clip(safePinyin(s,d.pinyin),450).trim();
    const concept=s.concepts[action.key]||Object.values(s.concepts).find(c=>c.label===d.label);
    // Fade only for a practiced concept with repeated independent evidence; always show on direct requests.
    const wantsReading=/คำอ่าน|อ่าน|ออกเสียง|pronounc|怎么读|读音/iu.test(input)||action.forceTeach;
    const showReading=wantsReading||(s.reading!==false&&!(concept?.pass>=2));
    let message=result.reply,extra,lesson=null;const visual=!testing&&phrase?visualWord(phrase,d.meaning,d.visual_query):null;
    const wantVisual=!testing&&!activeTest&&(media.image||action.strategy==='visual'||action.nextStrategy==='visual'||s.learning?.preference==='visual');
    const imageEntry=visual||requestedVisual||visualWord(d.visual_query);
    const imagePrompt=clip(d.image_prompt||imageEntry?.query||(wantVisual&&/^[a-z][a-z -]{1,48}$/i.test(d.visual_query||'')?d.visual_query:''),400);
    const modelEmoji=typeof d.visual_emoji==='string'&&d.visual_emoji.length<=12&&/^\p{Extended_Pictographic}(?:[\uFE0F\u200D]|\p{Emoji_Modifier}|\p{Extended_Pictographic})*$/u.test(d.visual_emoji)?d.visual_emoji:'';
    const emoji=testing||activeTest?'':visual?.emoji||modelEmoji;
    const readyPicture=!testing&&!activeTest&&(imageEntry||(wantVisual&&imagePrompt))?await preparePicture(imagePrompt,imageEntry,Boolean(wantVisual&&imagePrompt),String(s.turn)):null;
    if(phrase){
      const meaning=nativeText(d.meaning,s.native)?clip(d.meaning,500).trim():'';
      lesson=rememberLesson(s,{text:phrase,turn:s.turn,meaning,reading,pinyin,visualKey:visual?.key||null,photoKey:readyPicture?.key||null,strategy:action.nextStrategy||action.strategy||'recast',key:s.pending?.kind==='practice'?s.pending.key:action.key||null});
      if(meaning){
        const invitation=s.pending?.kind==='practice'?'\n\n'+s.pending.question:'';
        let note=result.reply;
        if(invitation&&note.endsWith(invitation))note=note.slice(0,-invitation.length);
        message=phrase+'\n\n'+meaningLabel[s.native]+': '+meaning;
        if(nativeText(note,s.native)&&!note.includes(meaning)&&note.trim()!==phrase)message+='\n\n'+note;
        message+=invitation;
      }else if(!message.includes(phrase))message=phrase+'\n\n'+message;
      if((reading||pinyin)&&showReading){
        const guide=[pinyin?'Pinyin: '+pinyin:'',reading&&(s.target!=='zh'||s.pinyin!=='yes'||wantsReading)?readingLabel[s.native]+': '+reading:''].filter(Boolean).join('\n');
        const invitation=s.pending?.kind==='practice'?'\n\n'+s.pending.question:'';
        if(invitation&&message.endsWith(invitation))message=message.slice(0,-invitation.length)+'\n\n'+guide+invitation;
        else message+='\n\n'+guide;
      }
      if(showReading&&!reading&&!pinyin)message+='\n\n'+localized(s,'ยังไม่มีคำอ่านที่มั่นใจ ลองกดฟังเสียงตัวอย่างนะ','A reliable romanized guide is not available yet. Tap the audio example to hear it.','暂时没有可靠读音提示，可以听示范。');
      if(emoji)message=emoji+' '+message;
      const keys=[[{text:listenLabel[s.native],callback_data:'listen:'+s.turn}]];
      if(readyPicture&&!immediatePictures)keys.push([{text:readyPicture.kind==='real'?localized(s,'📷 ดูรูปจริง','📷 Real photo','📷 真实照片'):localized(s,'🖼️ ดูภาพประกอบ AI','🖼️ View AI illustration','🖼️ 查看AI插图'),callback_data:'photo:'+s.turn}]);
      extra={reply_markup:{inline_keyboard:keys}};
    }
    if(result.outcome==='independent-transfer'&&s.trip&&action.tripScene&&(s.trip.evidence?.[action.tripScene]?.covered||[]).length>=2){
      message+='\n\n'+localized(s,'เยี่ยมเลย! ตอบโจทย์ใหม่ด้วยตัวเองได้หลายแบบแล้ว อยากฝึกเรื่องถัดไป พิมพ์ “ต่อไป” ได้เลย','Nice! You’ve answered several new travel challenges independently. Say “next scene” to move on.','太好了！你独立完成了不同的旅行挑战。回复“下一个场景”继续。');
    }
    const hour=Object.entries(s.learning?.hours||{}).sort((a,b)=>b[1]-a[1])[0];
    if(!testing&&!activeTest&&!s.reminderAt&&s.timezone&&hour?.[1]>=3&&!s.learning.habitSuggested){
      s.learning.habitSuggested=true;
      const suggested=hour[0].padStart(2,'0')+':00';
      message+='\n\n'+localized(s,'สังเกตว่าชอบมาเรียนช่วง '+suggested+' อยากให้เราชวนเรียนเวลานี้ไหม?','You often practice around '+suggested+'. Want a daily invitation?','你常在 '+suggested+' 左右学习。要每天提醒吗？');
      const keys=extra?.reply_markup?.inline_keyboard||[];
      extra={reply_markup:{inline_keyboard:[...keys,[{text:localized(s,'เตือนเวลานี้','Remind me then','这个时间提醒'),callback_data:'habit:'+hour[0]}]]}};
    }
    await save();
    const sent=await send(message,extra);
    if(lesson){tagLesson(s,lesson,sent);await save();}
    if(readyPicture&&(wantVisual||immediatePictures)){const pic=await deliverPicture(readyPicture);if(lesson&&pic){tagLesson(s,lesson,pic);await save();}}
    if(!testing&&!activeTest&&((modality==='voice'&&s.voice)||media.audio||((s.learning?.preference==='audio'||action.strategy==='audio'||action.nextStrategy==='audio')&&phrase&&s.voice))){
      try{await tg.call('sendChatAction',{chat_id:id,action:'record_voice'});const audio=await ai.speak(phrase||result.reply);const voiceMessage=await tg.voice(id,audio);if(lesson){tagLesson(s,lesson,voiceMessage);await save();}}
      catch{await send('Voice reply unavailable right now. You can read the text above.')}
    }
  };
}
