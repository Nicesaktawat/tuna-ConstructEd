// Only learning-related preferences and aggregated activity are retained.
export const ZONES={
  'Asia/Bangkok':'Thailand · UTC+7','Asia/Shanghai':'China · UTC+8',
  'America/New_York':'US Eastern','America/Chicago':'US Central',
  'America/Denver':'US Mountain','America/Los_Angeles':'US Pacific','UTC':'UTC'
};
const fmtCache=new Map();
function formatter(zone){
  if(!fmtCache.has(zone))fmtCache.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));
  return fmtCache.get(zone);
}
export function localParts(now,zone){
  const p=Object.fromEntries(formatter(zone).formatToParts(new Date(now)).filter(p=>p.type!=='literal').map(p=>[p.type,Number(p.value)]));
  return p;
}
export const clock=(h,m)=>String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');
export function nextReminder(schedule,now=Date.now()){
  if(!schedule||!ZONES[schedule.zone]||!/^\d{2}:\d{2}$/.test(schedule.time))return null;
  const [h,m]=schedule.time.split(':').map(Number);
  if(h>23||m>59)return null;
  // Enumerating actual elapsed minutes handles DST gaps and repeated local hours.
  const start=Math.floor(now/60000)*60000+60000;
  for(let t=start;t<=start+49*3600000;t+=60000){
    const p=localParts(t,schedule.zone);
    if(p.hour!==h||p.minute!==m)continue;
    const day=clock(p.month,p.day)+'-'+p.year;
    if(schedule.lastDay!==day)return new Date(t).toISOString();
  }
  return null;
}
export function scheduleDay(now,zone){
  const p=localParts(now,zone);return clock(p.month,p.day)+'-'+p.year;
}
function westernDigits(t){return t.replace(/[๐-๙]/g,c=>String(c.charCodeAt(0)-0x0e50));}
const thaiHours={'หนึ่ง':1,'สอง':2,'สาม':3,'สี่':4,'ห้า':5,'หก':6,'เจ็ด':7,'แปด':8,'เก้า':9,'สิบ':10,'สิบเอ็ด':11};
const chineseHours={'一':1,'二':2,'两':2,'兩':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10,'十一':11,'十二':12};
export function reminderIntent(input){
  const t=westernDigits(String(input||'')).trim();
  // Explicit translation requests are lesson content, not executable commands.
  if(/แปล(?:เป็น|ให้|ว่า|ยังไง|อย่างไร)|(?:how (?:do|can) (?:i|you) say|how to say|translate|what does .* mean)|怎么说|怎么讲|翻译|什么意思/i.test(t))return null;
  if(/^(?:\/remind\s+(?:off|stop)|หยุดเตือน|ยกเลิก(?:การ)?เตือน|ยกเลิกนัด(?:เรียน)?|ไม่ต้องเตือน|stop remind|cancel (?:my )?(?:reminder|lesson|appointment)|停止提醒|取消(?:提醒|预约))/i.test(t))return {kind:'cancel'};
  const daily=/ทุกวัน|ทุกเช้า|ทุกเย็น|ประจำวัน|every day|daily|每[天日]|每天/i.test(t);
  const day=/มะรืน|day after tomorrow|后天|後天/i.test(t)?2:/พรุ่งนี้|tomorrow|明天/i.test(t)?1:/วันนี้|today|今天/i.test(t)?0:null;
  const request=/เตือน|นัด(?:เรียน)?|ตั้งเวลา|ทัก(?:มา|หา).*?(?:เรียน|ฝึก)|ชวน(?:ฉัน|ผม|เรา)?(?:มา)?เรียน|(?:ช่วย|นาย|เธอ|คุณ|มึง|ตูน่า|tuna)?\s*สอน(?:ฉัน|ผม|เรา|หน่อย|ให้)|สอน.*(?:ได้ไหม|ได้มั้ย|ได้ปะ|นะ)|(?:ช่วย|ให้|พา|มาชวน).*?(?:เรียน|ฝึก)|(?:can|could|would|will) you (?:teach|remind|help|practice)|\b(?:remind me|teach me|schedule|book (?:a|my)|practice with me|let'?s (?:study|practice))\b|提醒我|教我|帮我(?:学习|练习)|约(?:课|时间)|一起(?:学|练)|给我上课/i.test(t);
  const slash=/^\/remind\s+/i.test(t);
  const possibleTime=/\bat\s+\d{1,2}\b|\d{1,2}[:.]\d{2}|\d{1,2}\s*(?:am|pm|โมง|ทุ่ม|นาฬิกา|点|點|h\b)|โมง|ทุ่ม|ตี[\sหนึ่งสองสามสี่ห้า\d]|[点點]|เวลานี้|ตอนนี้|this time|right now|现在|อีก\s*\d+\s*นาที|in\s+\d+\s+minutes?/i.test(t);
  // Avoid scheduling statements such as "I study every day at 6".
  if(!slash&&!(request&&(daily||day!==null||possibleTime)))return null;
  const mode=daily?'daily':(slash&&day===null?'daily':'once');
  const zone=Object.keys(ZONES).find(z=>t.toLowerCase().includes(z.toLowerCase()))||
    (/เวลา(?:ไทย|กรุงเทพ)|Thailand time|Bangkok time/i.test(t)?'Asia/Bangkok':/เวลาจีน|China time|北京时间/i.test(t)?'Asia/Shanghai':null);
  const target=/เรียน(?:ภาษา)?จีน|สอน(?:ภาษา)?จีน|ฝึก(?:ภาษา)?จีน|(?:learn|study|teach|practice) (?:me )?(?:Mandarin|Chinese)|(?:学|教|练)(?:习)?中文/i.test(t)?'zh':/เรียน(?:ภาษา)?อังกฤษ|สอน(?:ภาษา)?อังกฤษ|ฝึก(?:ภาษา)?อังกฤษ|(?:learn|study|teach|practice) (?:me )?English|(?:学|教|练)(?:习)?英语/i.test(t)?'en':/เรียน(?:ภาษา)?ไทย|สอน(?:ภาษา)?ไทย|ฝึก(?:ภาษา)?ไทย|(?:learn|study|teach|practice) (?:me )?Thai|(?:学|教|练)(?:习)?泰语/i.test(t)?'th':null;
  const base={mode,day,zone,target};
  const relative=t.match(/อีก\s*(\d+)\s*นาที|\bin\s+(\d+)\s+minutes?\b|(?:再过|再過)(\d+)分钟/i);
  if(relative){const minutes=Number(relative[1]||relative[2]||relative[3]);if(mode==='once'&&minutes>0&&minutes<=1440)return {kind:'set',...base,minutes};return {kind:'clarify',...base};}
  if(/เวลานี้|ตอนนี้|this time|right now|这个时间|现在/i.test(t)){
    // "Teach me now" is a lesson, not a scheduled action, unless recurring or explicitly dated.
    if(mode==='once'&&day===null&&!slash&&!/เตือน|นัด|remind|schedule|提醒/i.test(t))return null;
    return {kind:'set',...base,now:true};
  }
  let h,m=0;
  let x=t.match(/(?:^|[^\d])(\d{1,2})(?:[:.]([0-5]\d))\s*(a\.?m\.?|p\.?m\.?)?/i);
  if(x){h=Number(x[1]);m=Number(x[2]);if(x[3]){if(h<1||h>12)return {kind:'clarify',...base};h=h%12+(/^p/i.test(x[3])?12:0);}}
  else if((x=t.match(/(?:at\s+)?\b(\d{1,2})\s*(am|pm)\b/i))){if(Number(x[1])<1||Number(x[1])>12)return {kind:'clarify',...base};h=Number(x[1])%12+(x[2].toLowerCase()==='pm'?12:0);}
  else if((x=t.match(/(\d{1,2}|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|สิบเอ็ด)\s*ทุ่ม\s*(ครึ่ง)?/))){h=18+(thaiHours[x[1]]??Number(x[1]));m=x[2]?30:0;}
  else if(!/บ่าย\s*(?:\d|หนึ่ง|สอง|สาม|สี่|ห้า)/.test(t)&&(x=t.match(/(\d{1,2}|หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|สิบเอ็ด)\s*โมง\s*(เช้า|เย็น|บ่าย)?\s*(ครึ่ง)?/))){h=thaiHours[x[1]]??Number(x[1]);if(!x[2]&&h<12)return {kind:'clarify',...base};if((x[2]==='เย็น'||x[2]==='บ่าย')&&h<12)h+=12;if(x[2]==='เช้า'&&h>=1&&h<=5)h+=6;m=x[3]?30:0;}
  else if((x=t.match(/บ่าย\s*(\d{1,2}|หนึ่ง|สอง|สาม|สี่|ห้า)(?:\s*โมง)?\s*(ครึ่ง)?/))){h=12+(thaiHours[x[1]]??Number(x[1]));m=x[2]?30:0;}
  else if((x=t.match(/ตี\s*(\d{1,2}|หนึ่ง|สอง|สาม|สี่|ห้า)\s*(ครึ่ง)?/))){h=thaiHours[x[1]]??Number(x[1]);m=x[2]?30:0;}
  else if((x=t.match(/(\d{1,2})\s*นาฬิกา(?:\s*(\d{1,2})\s*นาที)?/))){h=Number(x[1]);m=Number(x[2]||0);}
  else if((x=t.match(/(上午|早上|下午|晚上|中午)?\s*(\d{1,2}|十一|十二|[一二两兩三四五六七八九十])\s*[点點](半|\d{1,2}分)?/))){h=chineseHours[x[2]]??Number(x[2]);m=x[3]==='半'?30:Number(x[3]?.replace('分','')||0);if(!x[1]&&h<12)return {kind:'clarify',...base};if(['下午','晚上'].includes(x[1])&&h<12)h+=12;}
  if(Number.isInteger(h)&&h>=0&&h<=23&&m>=0&&m<=59)return {kind:'set',...base,time:clock(h,m)};
  return {kind:'clarify',...base};
}
export function mediaIntent(t){
  return {
    image:/ขอ(?:ดู)?รูป|ส่งรูป|สร้างรูป|วาดรูป|ให้ดูรูป|ขอภาพ|ส่งภาพ|สร้างภาพ|มีรูป(?:ให้ดู|ไหม)|รูป.*ให้ดู|show (?:me )?(?:a |an |the )?(?:picture|image|photo)|(?:send|draw|generate) (?:me )?(?:a |an |the )?(?:picture|image|photo)|给我(?:看|发).*图|发(?:张|个)?图|画(?:一张|个)?图|看.*图片/i.test(t),
    audio:/ขอ(?:ฟัง|เสียง)|ส่งเสียง|พูดให้ฟัง|อ่านให้ฟัง|ออกเสียงให้ฟัง|(?:send|play|hear|listen to).*?(?:voice|audio|pronunciation)|read (?:it|this) aloud|发语音|读给我听|听.*发音/i.test(t)
  };
}
export function preferenceIntent(t){
  if(!/ชอบ|ถนัด|จำได้ดี|จำ(?:เป็น|แบบ|ด้วย|จาก)(?:รูป|ภาพ)|เรียน.*ง่าย|prefer|learn best|works for me|喜欢|更适合|记得住/i.test(t))return null;
  if(/รูป|ภาพ|visual|pictures|图|图片/i.test(t))return 'visual';
  if(/เสียง|ฟัง|audio|listen|听|语音/i.test(t))return 'audio';
  if(/ตัวอย่าง|example|例子/i.test(t))return 'example';
  if(/บทบาท|สถานการณ์|role.?play|场景/i.test(t))return 'roleplay';
  if(/อธิบาย|grammar|explain|解释/i.test(t))return 'explicit';
  return null;
}
export function observe(s,modality,now=Date.now()){
  const p=s.learning??={modalities:{},hours:{},preference:null};
  p.modalities??={};p.hours??={};
  p.modalities[modality]=(p.modalities[modality]||0)+1;
  if(s.timezone&&(!p.lastActivityAt||now-p.lastActivityAt>=30*60000)){const h=localParts(now,s.timezone).hour;p.hours[h]=(p.hours[h]||0)+1;}
  p.lastActivityAt=now;
}
export function localDate(now,zone,day=0){
  const p=localParts(now,zone);
  const date=new Date(Date.UTC(p.year,p.month-1,p.day+day));
  return date.toISOString().slice(0,10);
}
export function setSchedule(s,intent,zone,now=Date.now()){
  if(!ZONES[zone])return false;
  const requestedAt=intent.requestedAt??now;
  const time=intent.now?clock(localParts(requestedAt,zone).hour,localParts(requestedAt,zone).minute):intent.time;
  const schedule={mode:intent.mode||'daily',time,zone,lastDay:null,target:intent.target||s.target};
  let at=null;
  if(schedule.mode==='once'&&intent.minutes){
    const ms=requestedAt+intent.minutes*60000;
    if(ms>now){
      at=new Date(ms).toISOString();
      const p=localParts(ms,zone);schedule.time=clock(p.hour,p.minute);schedule.date=localDate(ms,zone);
    }
  }else if(schedule.mode==='once'&&Number.isInteger(intent.day)){
    schedule.date=localDate(requestedAt,zone,intent.day);
    // Fixed local date; never roll a past 'today' appointment into tomorrow.
    const start=Math.floor(now/60000)*60000+60000;
    for(let t=start;t<=start+73*3600000;t+=60000){
      const p=localParts(t,zone),date=p.year+'-'+clock(p.month,p.day).replace(':','-');
      if(date>schedule.date)break;
      if(date===schedule.date&&clock(p.hour,p.minute)===time){at=new Date(t).toISOString();break;}
    }
  }else{
    at=nextReminder(schedule,now);
    if(at&&schedule.mode==='once')schedule.date=localDate(Date.parse(at),zone);
  }
  if(!at)return false;
  s.timezone=zone;s.schedule=schedule;s.reminderAt=at;s.scheduleDraft=null;
  return true;
}
const pairFields=['turn','history','concepts','strategies','pending','verified','attempted','practice','lastIntervention','reading','lastSpoken','recentLessons','pinyin','learning','trip'];
export function switchPair(s,native,target,defaults){
  const previous=s.native&&s.target?s.native+':'+s.target:null,next=native+':'+target;
  if(previous!==next){
    const profiles=s.profiles??={};
    if(previous)profiles[previous]=Object.fromEntries(pairFields.filter(k=>s[k]!==undefined).map(k=>[k,structuredClone(s[k])]));
    const saved=profiles[next]||{};
    for(const k of pairFields){if(k in saved)s[k]=structuredClone(saved[k]);else if(k in defaults)s[k]=structuredClone(defaults[k]);else delete s[k];}
    delete profiles[next];
  }
  s.native=native;s.target=target;delete s.selectNative;
}

// Explicit first-person learning goal, not a translation request or ordinary practice sentence.
export function languageGoal(input){
 const t=String(input||'').trim();
 let m=t.match(/^(?:(?:hi|hey|hello)[!,.:\s]+)?(?:i\s+(?:want to|would like to|wanna|need to)\s+(?:learn|study|practice|practise)|(?:please\s+)?teach me)\s+(thai|mandarin(?: chinese)?|chinese|(?:american\s+)?english)(?:\s+(?:please|language))?[!?.\s]*$/iu);
 if(m)return {target:/^thai$/i.test(m[1])?'th':/english/i.test(m[1])?'en':'zh',source:'en'};
 m=t.match(/^(?:(?:สวัสดี|หวัดดี)[!,.\s]*)?(?:(?:ฉัน|ผม|เรา|หนู)\s*)?(?:อยากเรียน|อยากฝึก|ขอเรียน|ช่วยสอน)(?:ภาษา)?(ไทย|อังกฤษ|จีน)(?:หน่อย|ครับ|ค่ะ|นะ|ได้ไหม|ได้มั้ย)?[!?.\s]*$/u);
 if(m)return {target:{ไทย:'th',อังกฤษ:'en',จีน:'zh'}[m[1]],source:'th'};
 m=t.match(/^(?:(?:你好|嗨)[，,！!\s]*)?(?:我想|我希望|我要|请教我)(?:学习|学|练习)?(泰语|泰文|英语|英文|中文|汉语|普通话)[。！!？?\s]*$/u);
 if(m)return {target:/泰/.test(m[1])?'th':/英/.test(m[1])?'en':'zh',source:'zh'};
 return null;
}
