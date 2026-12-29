// Dictionary-backed fallback for explicit, common noun requests. No fabricated AI assessment.
import {visualWord} from './visuals.js';
const words={
 apple:['แอปเปิล','aep-puhn (low, falling tones)','apple','苹果','píng guǒ','ผิง กั่ว'],
 rice:['ข้าว','khâao','rice','米饭','mǐ fàn','หมี่ ฟ่าน'],
 banana:['กล้วย','glûai','banana','香蕉','xiāng jiāo','เซียง เจียว'],
 building:['ตึก','dtùek','building','大楼','dà lóu','ต้า โหลว'],
 coffee:['กาแฟ','gaa-faae','coffee','咖啡','kā fēi','คา เฟย'],
 water:['น้ำ','náam','water','水','shuǐ','สุ่ย'],
 taxi:['แท็กซี่','tháek-sîi','taxi','出租车','chū zū chē','ชู จู เชอ'],
 hotel:['โรงแรม','roong-raaem','hotel','酒店','jiǔ diàn','จิ่ว เตี้ยน'],
 passport:['หนังสือเดินทาง','nǎng-sǔe dooen-thaang','passport','护照','hù zhào','ฮู่ เจ้า'],
 airport:['สนามบิน','sà-nǎam-bin','airport','机场','jī chǎng','จี ฉ่าง'],
 menu:['เมนู','mee-nuu','menu','菜单','cài dān','ไช่ ตาน'],
 restaurant:['ร้านอาหาร','ráan aa-hǎan','restaurant','餐厅','cān tīng','ชาน ทิง'],
 tea:['ชา','chaa','tea','茶','chá','ฉา'],
 milk:['นม','nom','milk','牛奶','niú nǎi','หนิว หน่าย'],
 egg:['ไข่','khài','egg','鸡蛋','jī dàn','จี ต้าน'],
 bread:['ขนมปัง','khà-nǒm bpang','bread','面包','miàn bāo','เมี่ยน เปา'],
 cat:['แมว','maaeo','cat','猫','māo','เมา'],
 dog:['หมา','mǎa','dog','狗','gǒu','โก่ว'],
 book:['หนังสือ','nǎng-sǔe','book','书','shū','ซู'],
 umbrella:['ร่ม','rôm','umbrella','雨伞','yǔ sǎn','อวี่ ส่าน'],
 spoon:['ช้อน','cháwn','spoon','勺子','sháo zi','เสา จื่อ'],
 toilet:['ห้องน้ำ','hâwng náam','restroom','洗手间','xǐ shǒu jiān','สี่ โส่ว เจียน'],
 market:['ตลาด','dtà-làat','market','市场','shì chǎng','ซื่อ ฉ่าง'],
 temple:['วัด','wát','temple','寺庙','sì miào','ซื่อ เมี่ยว']
};
// Only direct noun questions with a recognized target, not arbitrary sentence translation.
export function vocabularyRequest(input,target){
 const t=String(input||'').trim().replace(/[?!。，。]+$/u,'').trim();
 const m=t.match(/^(?:how (?:do|can|should) (?:i|you) say|how to say|what is|what's|translate)\s+(.+?)\s+(?:in|into)\s+(thai|(?:mandarin\s+)?chinese|mandarin|(?:american\s+)?english)$/iu);
 if(m){
   const lang=/thai/i.test(m[2])?'th':/english/i.test(m[2])?'en':'zh';
   if(lang!==target)return null;
   return visualWord(m[1]);
 }
 const th=t.match(/^(?:คำว่า\s*)?(.+?)\s*(?:ภาษา)?(ไทย|จีน|อังกฤษ)(?:พูด(?:ว่า)?(?:ยังไง|อย่างไร)|เรียก(?:ว่า)?(?:อะไร|ยังไง)|แปลว่าอะไร)?$/u);
 if(th&&{ไทย:'th',จีน:'zh',อังกฤษ:'en'}[th[2]]===target)return visualWord(th[1]);
 const zh=t.match(/^(.+?)(泰语|英语|中文|汉语)怎么说$/u);
 if(zh&&{泰语:'th',英语:'en',中文:'zh',汉语:'zh'}[zh[2]]===target)return visualWord(zh[1]);
 return null;
}
export function dictionaryDecision(s,entry){
 const row=words[entry?.key];if(!row||!['en','th','zh'].includes(s.native)||!['en','th','zh'].includes(s.target)||s.native===s.target)return null;
 // Thai/English and Thai/Mandarin only where a native-script pronunciation guide exists.
 const englishThaiRead={apple:'แอปเปิล',rice:'ไรซ์',banana:'บะนานะ',building:'บิลดิง',coffee:'คอฟฟี',water:'วอเทอร์',taxi:'แท็กซี',hotel:'โฮเทล',passport:'พาสปอร์ต',airport:'แอร์พอร์ต',menu:'เมนู',restaurant:'เรสเทอรองต์',tea:'ที',milk:'มิลค์',egg:'เอ็ก',bread:'เบรด',cat:'แคต',dog:'ด็อก',book:'บุ๊ก',umbrella:'อัมเบรลลา',spoon:'สปูน',toilet:'เรสต์รูม',market:'มาร์เก็ต',temple:'เทมเพิล'};
 if(s.native==='zh')return null; // native-script Mandarin pronunciation of EN/TH needs the model
 const terms={th:row[0],en:row[2],zh:row[3]};
 const reading=s.target==='th'?row[1]:s.target==='zh'?(s.native==='th'?row[5]:row[4]):englishThaiRead[entry.key];
 if(!reading)return null;
 return {kind:'teach',reply:s.native==='en'?'Here’s the word from our built-in vocabulary. 😊':'คำนี้จากคลังคำศัพท์พื้นฐานของเรานะ 😊',skill:'vocabulary',label:entry.key,model_sentence:terms[s.target],meaning:terms[s.native],reading,pinyin:s.target==='zh'?row[4]:'',answer:terms[s.target],practice_prompt:s.native==='en'?'Try saying it once if you like.':'ลองพูดตามสักครั้งถ้าพร้อมนะ',visual_query:entry.key,visual_emoji:entry.emoji,assessment:'skipped',assisted:true};
}
