import {Buffer} from 'node:buffer';
import {readFile} from 'node:fs/promises';
// Small multilingual concept dictionary. Only these generic vocabulary terms go to Commons,
// never raw messages, personal details, pictures, or conversation history.
const entries=[
 ['rice','🍚','ข้าว|ข้าวสวย|ข้าวสุก|米饭|米飯|白饭|白飯|cooked rice|white rice|bowl of rice','cooked white rice bowl','rice'],
 ['apple','🍎','แอปเปิล|แอปเปิ้ล|苹果|蘋果|an apple','apple fruit','apple'],
 ['banana','🍌','กล้วย|香蕉|a banana','banana fruit','banana'],
 ['orange','🍊','ส้ม|橙子|橘子|an orange','orange fruit','orange'],
 ['watermelon','🍉','แตงโม|西瓜','watermelon fruit','watermelon'],
 ['grape','🍇','องุ่น|葡萄|grapes','grapes fruit','grape'],
 ['bread','🍞','ขนมปัง|面包|麵包','bread loaf','bread'],
 ['egg','🥚','ไข่|鸡蛋|雞蛋|an egg','chicken egg','egg'],
 ['milk','🥛','นม|牛奶|glass of milk','glass of milk','milk'],
 ['water','💧','น้ำ|น้ำเปล่า|水|drinking water','glass of drinking water','water'],
 ['coffee','☕','กาแฟ|咖啡|cup of coffee','cup of coffee','coffee'],
 ['tea','🍵','ชา|茶|cup of tea','cup of tea','tea'],
 ['carrot','🥕','แครอท|胡萝卜|胡蘿蔔','carrot vegetable','carrot'],
 ['tomato','🍅','มะเขือเทศ|西红柿|西紅柿|番茄','tomato vegetable','tomato'],
 ['umbrella','☂️','ร่ม|雨伞|雨傘|an umbrella','open umbrella','umbrella'],
 ['book','📖','หนังสือ|书|書|a book','open book','book'],
 ['pencil','✏️','ดินสอ|铅笔|鉛筆','pencil stationery','pencil'],
 ['pen','🖊️','ปากกา|笔|筆|钢笔|鋼筆','writing pen','pen'],
 ['cup','☕','ถ้วย|杯子|a cup|mug','ceramic cup','cup'],
 ['chair','🪑','เก้าอี้|椅子|a chair','wooden chair','chair'],
 ['table','','โต๊ะ|桌子|a table','wooden table','table'],
 ['phone','📱','โทรศัพท์|มือถือ|手机|手機|mobile phone|smartphone','mobile phone','phone'],
 ['key','🔑','กุญแจ|钥匙|鑰匙|a key','metal key','key'],
 ['shoe','👟','รองเท้า|鞋|鞋子|shoes','shoe footwear','shoe'],
 ['bicycle','🚲','จักรยาน|自行车|自行車|bike','bicycle','bicycle'],
 ['car','🚗','รถยนต์|汽车|汽車|a car','car vehicle','car'],
 ['bus','🚌','รถบัส|公交车|公車|a bus','bus vehicle','bus'],
 ['train','🚆','รถไฟ|火车|火車','passenger train','train'],
 ['airplane','✈️','เครื่องบิน|飞机|飛機|plane','passenger airplane','airplane'],
 ['dog','🐶','สุนัข|หมา|狗|a dog','domestic dog','dog'],
 ['cat','🐱','แมว|猫|貓|a cat','domestic cat','cat'],
 ['bird','🐦','นก|鸟|鳥|a bird','bird animal','bird'],
 ['fish','🐟','ปลา|鱼|魚|a fish','fish animal','fish'],
 ['tree','🌳','ต้นไม้|树|樹|a tree','tree plant','tree'],
 ['flower','🌷','ดอกไม้|花|a flower','flower plant','flower'],
 ['building','🏢','ตึก|อาคาร|楼|樓|大楼|大樓|楼房|樓房|建筑物|建築物|a building','apartment building exterior','building'],
 ['house','🏠','บ้าน|房子|a house','house building','house'],
 ['sun','☀️','พระอาทิตย์|ดวงอาทิตย์|太阳|太陽|the sun','sun sky','sun'],
 ['moon','🌙','ดวงจันทร์|พระจันทร์|月亮|the moon','moon sky','moon'],
 ['clock','🕒','นาฬิกา|时钟|時鐘|a clock','wall clock','clock'],
 ['ball','⚽','ลูกบอล|球|a ball','soccer ball','ball'],
 ['airport','✈️','สนามบิน|机场|機場','airport terminal','airport'],
 ['passport','🛂','หนังสือเดินทาง|พาสปอร์ต|护照|護照','passport booklet','passport'],
 ['luggage','🧳','กระเป๋าเดินทาง|行李|行李箱|suitcase','travel suitcase luggage','suitcase'],
 ['ticket','🎫','ตั๋ว|บัตรโดยสาร|票|车票|車票|门票|門票','transport ticket','ticket'],
 ['taxi','🚕','แท็กซี่|出租车|出租車','taxi car','taxi'],
 ['metro','🚇','รถไฟใต้ดิน|地铁|地鐵|subway','metro subway train','metro'],
 ['hotel','🏨','โรงแรม|酒店|宾馆|賓館','hotel exterior','hotel'],
 ['bed','🛏️','เตียง|床','hotel bed','bed'],
 ['restaurant','🍽️','ร้านอาหาร|餐厅|餐廳|饭店|飯店','restaurant interior','restaurant'],
 ['menu','📋','เมนู|菜单|菜單','restaurant menu','menu'],
 ['noodles','🍜','ก๋วยเตี๋ยว|บะหมี่|面条|麵條|面|麵|noodle','bowl of noodles','noodle'],
 ['dumpling','🥟','เกี๊ยว|饺子|餃子|dumplings','Chinese dumplings food','dumpling'],
 ['hotpot','🍲','หม้อไฟ|火锅|火鍋|hot pot','Chinese hotpot food','hot'],
 ['chopsticks','🥢','ตะเกียบ|筷子','chopsticks utensils','chopsticks'],
 ['spoon','🥄','ช้อน|勺子','spoon utensil','spoon'],
 ['fork','🍴','ส้อม|叉子','fork utensil','fork'],
 ['bottle','🍼','ขวด|瓶子','water bottle','bottle'],
 ['money','💵','เงิน|钱|錢|现金|現金|cash','banknotes money','money'],
 ['wallet','👛','กระเป๋าสตางค์|钱包|錢包','wallet','wallet'],
 ['map','🗺️','แผนที่|地图|地圖','city street map','map'],
 ['toilet','🚻','ห้องน้ำ|厕所|廁所|洗手间|洗手間|restroom','public restroom sign','restroom'],
 ['shop','🛍️','ร้านค้า|商店|店铺|店鋪','shop storefront','shop'],
 ['market','🛒','ตลาด|市场|市場','street market','market'],
 ['hospital','🏥','โรงพยาบาล|医院|醫院','hospital exterior','hospital'],
 ['pharmacy','💊','ร้านขายยา|药店|藥店','pharmacy storefront','pharmacy'],
 ['stairs','🪜','บันได|楼梯|樓梯','stairs staircase','stairs'],
 ['elevator','🛗','ลิฟต์|电梯|電梯|lift','elevator doors','elevator'],
 ['bridge','🌉','สะพาน|桥|橋','road bridge','bridge'],
 ['temple','🏯','วัด|寺庙|寺廟','temple exterior','temple'],
 ['park','🌳','สวนสาธารณะ|公园|公園','public park','park'],
 ['bag','🎒','กระเป๋า|书包|書包|背包|backpack','backpack bag','backpack']
];
const clean=x=>String(x||'').trim().toLowerCase().replace(/^[\s"'“”‘’]+|[\s"'“”‘’。！？.!?]+$/gu,'');
const catalog=new Map(), aliases=new Map();
for(const [key,emoji,names,query,keyword] of entries){const value={key,emoji,query,keyword};catalog.set(key,value);for(const name of [key,...names.split('|')])aliases.set(clean(name),value);}
export function visualWord(...parts){
  for(const value of parts){
    if(typeof value!=='string')continue;
    const raw=clean(value);
    const stripped=raw.replace(/^(?:\/show\s+|(?:ขอ(?:ดู)?|ส่ง|ดู)?รูป(?:ภาพ)?(?:ของ)?\s*|(?:ขอ|ส่ง)?ภาพ(?:ของ)?\s*|(?:show|send)(?: me)? (?:a |an |the )?(?:photo|picture|image)(?: of)?\s+|(?:一张|发|看)?(?:图片|照片)\s*)/iu,'').replace(/\s*(?:ให้ดู(?:หน่อย)?|หน่อย|please|ครับ|ค่ะ|คะ)$/iu,'').trim();
    const hit=aliases.get(raw)||aliases.get(stripped);
    if(hit)return hit;
  }
  return null;
}
const RICE={title:'Bowl of white rice 01.jpg',author:'Douglas Perkins',license:'CC0 1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',source:'https://commons.wikimedia.org/wiki/File:Bowl_of_white_rice_01.jpg',url:'https://upload.wikimedia.org/wikipedia/commons/6/69/Bowl_of_white_rice_01.jpg'};
const bundled=new Map([['rice',{...RICE,file:'rice.jpg'}],...[
 ['apple','apple.png','Apple15112024.jpg','mali maeder','https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d5/Apple15112024.jpg/500px-Apple15112024.jpg'],
 ['building','building.jpg','Apartment building in Rio de Janeiro, Brazil.jpg','Wilfredor','https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Apartment_building_in_Rio_de_Janeiro,_Brazil.jpg/960px-Apartment_building_in_Rio_de_Janeiro,_Brazil.jpg'],
 ['banana','banana.jpg','Ripe-bananas.jpg','MartinThoma','https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Ripe-bananas.jpg/960px-Ripe-bananas.jpg']
].map(([key,file,title,author,url])=>[key,{file,title,author,url,license:'CC0 1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',source:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(title.replace(/ /g,'_'))}])]);
const cache=new Map();
const plain=x=>String(x||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim().slice(0,250);
function wikiURL(x){
  try{const u=new URL(x);return u.protocol==='https:'&&['upload.wikimedia.org','thumb.wikimedia.org'].includes(u.hostname)&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
function candidate(page,entry){
  const i=page?.imageinfo?.[0],meta=i?.extmetadata||{};
  if(!i||!['image/jpeg','image/png'].includes(i.mime))return null;
  const title=String(page.title||'').replace(/^File:/i,'');
  const descriptor=[title,plain(meta.ImageDescription?.value)].join(' ').toLowerCase();
  if(!new RegExp('\\b'+entry.keyword+'(?:s|es)?\\b','i').test(descriptor)||/logo|icon|cartoon|diagram|illustration|painting|flag|coat of arms|book cover|sexual|nude|gore|blood|weapon/i.test(descriptor))return null;
  const license=plain(meta.LicenseShortName?.value),author=plain(meta.Artist?.value);
  if(!/^(?:CC0(?:\s1\.0)?|public domain|CC BY(?:-SA)?\s[1-4]\.\d)$/i.test(license))return null;
  if(/^CC BY/i.test(license)&&!author)return null;
  const url=wikiURL(i.thumburl)||(i.size<=4_000_000?wikiURL(i.url):null);
  if(!url||!title)return null;
  const licenseUrl=String(meta.LicenseUrl?.value||'');
  if(/^CC BY/i.test(license)&&!/^https?:\/\/creativecommons\.org\//i.test(licenseUrl))return null;
  return {title,author,license,licenseUrl:/^https?:\/\/creativecommons\.org\//i.test(licenseUrl)?licenseUrl:'',source:'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(title.replace(/ /g,'_')),url};
}
export async function lookupPhoto(entry,fetcher=globalThis.fetch){
  if(!entry||!catalog.has(entry.key))return null;
  entry=catalog.get(entry.key); // Never trust caller-supplied query strings.
  const local=bundled.get(entry.key);
  if(local){
    try{return {...local,bytes:await readFile(new URL('../assets/photos/'+local.file,import.meta.url))};}
    catch{return local;} // Edge preview: no bundled local asset, use verified public URL.
  }
  const hit=cache.get(entry.key);
  if(hit&&hit.until>Date.now())return hit.photo;
  const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',generator:'search',gsrsearch:entry.query,gsrnamespace:'6',gsrlimit:'8',prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'640'});
  try{
    const r=await fetcher('https://commons.wikimedia.org/w/api.php?'+params,{headers:{'User-Agent':'TunaLearningCompanion/0.8 (educational vocabulary; https://t.me/tunafriendbot)'},signal:AbortSignal.timeout(6500)});
    if(!r.ok)return null;
    const payload=await r.json(),pages=payload.query?.pages||[];
    const photo=pages.sort((a,b)=>(a.index||0)-(b.index||0)).map(p=>candidate(p,entry)).find(Boolean)||null;
    if(cache.size>=64)cache.delete(cache.keys().next().value);
    cache.set(entry.key,{photo,until:Date.now()+(photo?3600000:120000)});
    return photo;
  }catch{return null;}
}
// Download a validated Wikimedia image for multipart upload if Telegram cannot fetch the URL.
export async function downloadPhoto(photo,fetcher=globalThis.fetch){
  if(photo?.bytes)return photo.bytes;
  const url=wikiURL(photo?.url);if(!url)return null;
  try{
    const r=await fetcher(url,{headers:{'User-Agent':'TunaLearningCompanion/0.8 (educational vocabulary; https://t.me/tunafriendbot)'},redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!r.ok||Number(r.headers.get('content-length'))>4_000_000||!r.body)return null;
    const reader=r.body.getReader(),chunks=[];let size=0;
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4_000_000){await reader.cancel();return null;}chunks.push(value);}
    const bytes=Buffer.concat(chunks,size);
    return (bytes[0]===0xff&&bytes[1]===0xd8)||(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))?bytes:null;
  }catch{return null;}
}
export function photoSearchLink(entry){
  return catalog.has(entry?.key)?'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search='+encodeURIComponent(catalog.get(entry.key).query):'';
}
export function photoCredit(photo){
  return [photo.title,photo.author?'Photo: '+photo.author:'Wikimedia Commons',photo.license,photo.source,photo.licenseUrl].filter(Boolean).join(' · ').slice(0,850);
}
