// Resolve short, deictic questions to the lesson the learner could actually see.
export function followupIntent(input){
  const t=String(input||'').trim().replace(/[?!？。，.!…]+$/u,'').trim();
  if(/^(?:(?:แล้ว|อันนี้|อันนั้น|คำนี้|ประโยคนี้|ประโยคเมื่อกี้|เมื่อกี้|มัน|ที่พูดเมื่อกี้)\s*)?(?:แปล\s*(?:ว่า)?\s*(?:อะไร|ไร|ยังไง|อย่างไร)|หมาย(?:ความว่า|ถึง)\s*(?:อะไร|ไร)|แปลให้(?:ฟัง|หน่อย)?|แปลหน่อย|คือ(?:อะไร|ไร))\s*(?:อะ|อ่ะ|อ๊ะ|อ่ะนะ|นะ|ครับ|คะ|ค่ะ|หน่อย|เหรอ|หรอ|ดิ|เนี่ย)?$/iu.test(t)||
    /^(?:what (?:does|did) (?:it|that|this|the (?:last|previous) (?:sentence|word|phrase)|you) mean|what(?:'s| is) (?:the|its) meaning|(?:translate|explain) (?:it|that|this|the (?:last|previous) (?:sentence|word|phrase))(?: for me)?|meaning(?: please)?|什么意思|啥意思|这[句个]什么意思|那[句个]什么意思|刚才那句什么意思|翻译一下|这是什么意思|那是什么意思|这句话是什么意思|那句话是什么意思)$/iu.test(t))return 'meaning';
  if(/^(?:(?:แล้ว|คำนี้|ประโยคนี้|อันนี้|อันนั้น|เมื่อกี้|มัน)\s*)?(?:อ่าน(?:ว่า)?\s*(?:ยังไง|อย่างไร|อะไร|ไง)|ออกเสียง(?:ว่า)?\s*(?:ยังไง|อย่างไร|ไง)|ขอคำอ่าน|อ่านไม่ออก|ขอพินอิน|พินอิน(?:ของประโยคนี้)?|เขียนคำอ่าน)\s*(?:อะ|อ่ะ|นะ|ครับ|คะ|ค่ะ|หน่อย|ดิ)?$/iu.test(t)||
    /^(?:how (?:do|should) (?:i|you) (?:read|pronounce) (?:it|that|this)|pronunciation(?: please)?|pinyin(?: please)?|怎么读|怎么念|怎么发音|这个怎么读|那句怎么读|拼音(?:是什么)?|读音)$/iu.test(t))return 'reading';
  if(/^(?:ทำไม(?:ถึง)?ใช้(?:คำนี้|อันนี้|แบบนี้|ประโยคนี้)|อธิบาย(?:คำนี้|ประโยคนี้|อันนี้|เพิ่มเติม)(?:หน่อย)?|ทำไม(?:อะ|อ่ะ|นะ)?|why(?: is (?:it|that) (?:like that|used))?|why (?:this|that)|explain (?:that|this)(?: more)?|为什么|为什么这么说|解释一下)$/iu.test(t))return 'explain';
  // Explicit target words (e.g. 你好 แปลว่าอะไร) are NOT deictic questions.
  return null;
}
export function nativeText(value,lang){
  const scripts={th:/[\u0E00-\u0E7F]/u,en:/[A-Za-z]/u,zh:/\p{Script=Han}/u};
  return typeof value==='string'&&Boolean(value.trim())&&Boolean(scripts[lang]?.test(value));
}
export function rememberLesson(s,lesson){
  const entry={...lesson,ids:[]};
  const previous=s.lastSpoken;
  const existing=s.recentLessons||[];
  const legacy=previous&&!existing.some(e=>e.turn===previous.turn)?[previous]:[];
  s.lastSpoken=entry;
  s.recentLessons=[...existing,...legacy,entry].slice(-12);
  return entry;
}
export function tagLesson(s,lesson,message){
  const id=message?.message_id;
  if(!lesson||!Number.isSafeInteger(id))return;
  lesson.ids=[...new Set([...(lesson.ids||[]),id])].slice(-8);
  // Stored JSON loses object identity between requests, update both copies.
  for(const item of s.recentLessons||[])if(item.turn===lesson.turn)item.ids=lesson.ids;
  if(s.lastSpoken?.turn===lesson.turn)s.lastSpoken.ids=lesson.ids;
}
export function selectLesson(s,message={}){
  const entries=s.recentLessons||[];
  const quoted=message.reply_to_message?.message_id;
  if(Number.isSafeInteger(quoted)){
    const found=entries.find(e=>e.ids?.includes(quoted));
    if(found)return found;
    if(s.lastSpoken?.ids?.includes(quoted))return s.lastSpoken;
    // An explicit reply to an unknown message must not silently bind to a different lesson.
    return null;
  }
  if(Number.isSafeInteger(message.message_id)){
    let match=null,max=-1;
    for(const entry of entries)for(const id of entry.ids||[])if(id<message.message_id&&id>max){max=id;match=entry;}
    if(match)return match;
    // No new reply can have been visible if all known IDs are newer than the question.
    if(entries.some(e=>e.ids?.length))return [...entries].reverse().find(e=>!e.ids?.length)||null;
  }
  return s.lastSpoken||null; // Backward compatible with older saved profiles.
}
