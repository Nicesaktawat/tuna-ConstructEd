// Script-level validation: a guide must be readable in the learner's preferred script.
// This is not an acoustic pronunciation score or a guarantee of phonetic accuracy.
const latin=/\p{Script=Latin}/u,thai=/[\u0e00-\u0e7f]/u,han=/\p{Script=Han}/u;
export function validReading(value,native){
 if(typeof value!=='string'||!value.trim())return false;
 if(native==='en')return latin.test(value)&&!thai.test(value)&&!han.test(value);
 if(native==='th')return thai.test(value)&&!han.test(value);
 if(native==='zh')return (han.test(value)||latin.test(value))&&!thai.test(value);
 return false;
}
export function validPinyin(value){
 return typeof value==='string'&&latin.test(value)&&!thai.test(value)&&!han.test(value);
}
// Reviewed fallback for common exact Thai phrases, never guessing arbitrary transliteration.
const thaiGuides=new Map([
 ['สวัสดี','sà-wàt-dii (sa-wat-dee)'],
 ['สวัสดีครับ','sà-wàt-dii khráp (sa-wat-dee khrap)'],
 ['สวัสดีค่ะ','sà-wàt-dii khâ (sa-wat-dee kha)'],
 ['สวัสดีครับ/ค่ะ','sà-wàt-dii khráp / khâ (sa-wat-dee khrap / kha)'],
 ['ขอบคุณ','khàwp-khun (khop khun)'],
 ['ขอบคุณครับ','khàwp-khun khráp (khop khun khrap)'],
 ['ขอบคุณค่ะ','khàwp-khun khâ (khop khun kha)'],
 ['ขอข้าวหนึ่งจาน','khǎw khâao nùeng jaan (khaw khao neung jaan)'],
 ['ขอข้าวหนึ่งจานครับ','khǎw khâao nùeng jaan khráp (khaw khao neung jaan khrap)'],
 ['ขอข้าวหนึ่งจานค่ะ','khǎw khâao nùeng jaan khâ (khaw khao neung jaan kha)'],
 ['ขอข้าวหนึ่งจานครับ/ค่ะ','khǎw khâao nùeng jaan khráp / khâ (khaw khao neung jaan khrap / kha)'],
 ['ขอข้าวหนึ่งจานค่ะ/ครับ','khǎw khâao nùeng jaan khâ / khráp (khaw khao neung jaan kha / khrap)'],
 ['ขอน้ำหนึ่งแก้ว','khǎw náam nùeng gâew (khaw nam neung gaew)'],
 ['ขอน้ำหนึ่งแก้วครับ','khǎw náam nùeng gâew khráp (khaw nam neung gaew khrap)'],
 ['ขอน้ำหนึ่งแก้วค่ะ','khǎw náam nùeng gâew khâ (khaw nam neung gaew kha)'],
 ['แอปเปิล','aep-puhn (low, falling)'],
 ['แอปเปิ้ล','aep-puhn (low, falling)'],
 ['ข้าว','khâao (khao, falling tone)'],
 ['กาแฟ','gaa-faae (ga fae)']
]);
export function safeReading(s,phrase,reading){
 if(validReading(reading,s.native))return reading.trim();
 if(s.native==='en'&&s.target==='th')return thaiGuides.get(String(phrase||'').replace(/\s+/gu,'').replace(/[.!?。]+$/u,''))||'';
 return '';
}
export function safePinyin(s,pinyin){return s.target==='zh'&&validPinyin(pinyin)?pinyin.trim():'';}
export function hasReadingGuide(s,d){
 if(!d?.model_sentence?.trim())return true;
 const pinyin=safePinyin(s,d.pinyin);
 if(s.target==='zh'&&!pinyin)return false;
 return Boolean(safeReading(s,d.model_sentence,d.reading)||(s.target==='zh'&&s.pinyin==='yes'&&pinyin));
}
export function guideInstruction(s){
 if(s.native==='en')return 'PRONUNCIATION REQUIRED: reading MUST use only readable Latin/English letters, with optional accent marks or English tone notes. NEVER repeat Thai or Chinese characters in reading. Example for Thai: model_sentence="ขอข้าวหนึ่งจาน", reading="khǎw khâao nùeng jaan (khaw khao neung jaan)". For Mandarin give separate tone-marked Latin Pinyin. Meaning stays English. Choose one usable spoken example rather than a slash-separated phrase whenever possible.';
 if(s.native==='th')return 'PRONUNCIATION REQUIRED: reading must contain Thai-script phonetic approximations, never Chinese characters. Example hello = เฮลโล่. Mandarin pinyin is a separate field using Latin letters.';
 return 'PRONUNCIATION REQUIRED: reading must use familiar Mandarin characters or Latin phonetic spelling, never repeat Thai script. Supply Pinyin separately for Mandarin target.';
}
