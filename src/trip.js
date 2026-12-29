// Travel goal is learner-controlled and separate from reservations/reminders.
const places=[
 ['zh','China',/จีน|เซี่ยงไฮ้|ปักกิ่ง|เฉิงตู|กวางโจว|เซินเจิ้น|ฉงชิ่ง|คุนหมิง|หางโจว|ซีอาน|ฮ่องกง|china|shanghai|beijing|chengdu|guangzhou|shenzhen|chongqing|kunming|hangzhou|xi'an|hong kong|中国|北京|上海|成都|广州|深圳|重庆|昆明|杭州|西安|香港/iu],
 ['en','United States',/อเมริกา|สหรัฐ|นิวยอร์ก|ลอสแอนเจลิส|ซานฟรานซิสโก|ชิคาโก|united states|\busa?\b|america|new york|los angeles|san francisco|chicago|美国|纽约|洛杉矶/iu],
 ['th','Thailand',/ประเทศไทย|เมืองไทย|กรุงเทพ|เชียงใหม่|ภูเก็ต|พัทยา|thailand|bangkok|chiang mai|phuket|pattaya|泰国|曼谷|清迈|普吉/iu]
];
const cities=[
 ['Shanghai',/เซี่ยงไฮ้|shanghai|上海/iu],['Beijing',/ปักกิ่ง|beijing|北京/iu],['Chengdu',/เฉิงตู|chengdu|成都/iu],['Guangzhou',/กวางโจว|guangzhou|广州/iu],['Shenzhen',/เซินเจิ้น|shenzhen|深圳/iu],['Chongqing',/ฉงชิ่ง|chongqing|重庆/iu],['Kunming',/คุนหมิง|kunming|昆明/iu],['Hong Kong',/ฮ่องกง|hong kong|香港/iu],['New York',/นิวยอร์ก|new york|纽约/iu],['Los Angeles',/ลอสแอนเจลิส|los angeles|洛杉矶/iu],['San Francisco',/ซานฟรานซิสโก|san francisco/iu],['Bangkok',/กรุงเทพ|bangkok|曼谷/iu],['Chiang Mai',/เชียงใหม่|chiang mai|清迈/iu],['Phuket',/ภูเก็ต|phuket|普吉/iu]
];
export const TRIP_SCENES=[
 {key:'airport',emoji:'✈️',th:'สนามบิน / ตม.',en:'Airport and immigration',zh:'机场与入境',task:'answer routine arrival questions and ask about baggage',match:/สนามบิน|ตม\.|ตรวจคนเข้าเมือง|airport|immigration|flight|机场|入境/iu},
 {key:'transport',emoji:'🚇',th:'เดินทาง / รถไฟ / แท็กซี่',en:'Transport',zh:'交通出行',task:'buy metro tickets, ask where to get off, and talk to a taxi driver',match:/รถไฟ|รถใต้ดิน|แท็กซี่|รถเมล์|เดินทาง|metro|train|taxi|transport|地铁|出租车|火车/iu},
 {key:'hotel',emoji:'🏨',th:'โรงแรม / เช็กอิน',en:'Hotel check-in',zh:'酒店入住',task:'check in, ask about the room and request help',match:/โรงแรม|ที่พัก|เช[็็ค]+ก?อิน|hotel|check.?in|住宿|酒店/iu},
 {key:'food',emoji:'🍜',th:'ร้านอาหาร / สั่งอาหาร',en:'Ordering food',zh:'餐厅点餐',task:'order from a menu, ask about ingredients, and request the bill',match:/ร้านอาหาร|สั่งอาหาร|กินข้าว|อาหาร|หม้อไฟ|หม่าล่า|restaurant|food|order food|点餐|餐厅|火锅/iu},
 {key:'shopping',emoji:'🛍️',th:'ช้อปปิ้ง / จ่ายเงิน',en:'Shopping and payment',zh:'购物与付款',task:'ask prices, quantities and payment options',match:/ช้อป|ซื้อของ|จ่ายเงิน|ตลาด|shopping|payment|market|购物|付款/iu},
 {key:'directions',emoji:'🗺️',th:'ถามทาง / เที่ยวสถานที่',en:'Directions and sightseeing',zh:'问路与观光',task:'ask where an attraction or restroom is and understand simple directions',match:/ถามทาง|สถานที่เที่ยว|เที่ยวสถานที่|สวนสนุก|ดิสนีย์|พิพิธภัณฑ์|ห้องน้ำ|directions|sightseeing|restroom|museum|disney|theme park|问路|景点|博物馆|迪士尼|洗手间/iu},
 {key:'help',emoji:'🆘',th:'ขอความช่วยเหลือ',en:'Asking for help',zh:'请求帮助',task:'ask for help with a lost item or communication difficulty',match:/ขอความช่วยเหลือ|ของหาย|lost item|help|求助|丢了/iu}
];
export function tripIntent(input,active){
 const t=String(input||'').trim();
 if(/แปล|พูด.*(?:ยังไง|อย่างไร)|how to say|translate|怎么说|翻译/i.test(t))return null;
 if(/^(?:\/trip\s+(?:off|stop)|เลิก(?:โหมด)?ทริป|จบทริป|หยุด(?:โหมด)?ท่องเที่ยว|stop trip mode|结束旅行模式)[.!?\s]*$/iu.test(t))return {kind:'off'};
 if(/^\/trip\s*$/i.test(t)||/^(?:แผน(?:เรียน)?(?:สำหรับ)?ทริป|ทริปของฉัน|trip plan|旅行学习计划)[?？\s]*$/iu.test(t))return {kind:'status'};
 const place=places.find(p=>p[2].test(t)),city=cities.find(c=>c[1].test(t))?.[0];
 const scenes=TRIP_SCENES.map(x=>({key:x.key,at:t.search(x.match)})).filter(x=>x.at>=0).sort((a,b)=>a.at-b.at).map(x=>x.key);
 const days=t.match(/(?:^|\s)(\d{1,2})\s*(?:วัน|days?|天)/iu);
 const travel=/^\/trip\s+|(?:มี|จะ|กำลัง|วางแผน|เตรียม|เดือนหน้า|พรุ่งนี้|อยาก).*?(?:ทริป|ไปเที่ยว|เดินทางไป)|ทริป(?:ไป)?|ไปเที่ยว|trip to|travel(?:ing|ling)? to|(?:去|到).*?(?:旅行|旅游)|(?:旅行|旅游).*?(?:去|到)/iu.test(t);
 if(travel&&place)return {kind:'start',target:place[0],destination:place[1],city,scenes,days:days?Number(days[1]):null};
 if(travel&&!place)return {kind:'ask'};
 if(active&&place&&(/^(?:จะ)?ไป|^ไปที่|^เมือง|^going to|^ไปประเทศ|^去|^到/iu.test(t)||/^\/trip /i.test(t)))return {kind:'update',target:place[0],destination:place[1],city,scenes,days:days?Number(days[1]):null};
 if(active&&/^(?:ต่อไป|เรื่องต่อไป|สถานการณ์ต่อไป|next scene|next situation|下一场景|下一个场景)[.!?\s]*$/iu.test(t))return {kind:'next'};
 if(active&&scenes.length&&/วันแรก|วันที่\s*\d|วัน(?:ที่)?สอง|วัน(?:ที่)?สาม|day\s*\d|first day|itinerary|แพลน|แผนการเดินทาง|行程|第[一二三四五六七八九十\d]+天/iu.test(t))return {kind:'itinerary',scenes};
 if(active&&scenes.length&&/^(?:อยาก|ขอ|ฝึก|เรียน|เริ่ม|เน้น|ต่อไป|practice|focus|learn|next|练|学)/iu.test(t))return {kind:'focus',scenes};
 return null;
}
export function tripScene(s){return TRIP_SCENES.find(x=>x.key===s.trip?.scene)||TRIP_SCENES[0];}
export function makeTrip(intent,now){return {id:String(now),target:intent.target,destination:intent.destination,city:intent.city||null,days:intent.days||null,scene:intent.scenes?.[0]||'airport',priority:intent.scenes?.length?intent.scenes:[],evidence:{}};}
export function tripContext(s){
 if(!s.trip||s.trip.target!==s.target)return null;
 const scene=tripScene(s);
 return {id:s.trip.id,destination:s.trip.destination,city:s.trip.city,days:s.trip.days,priority:s.trip.priority||[],scene:scene.key,task:scene.task,evidence:s.trip.evidence?.[scene.key]||{pass:0,attempt:0}};
}
export function tripEvidence(s,p,correct){
 if(!s.trip||p.tripId!==s.trip.id||!TRIP_SCENES.some(x=>x.key===p.tripScene))return;
 const e=(s.trip.evidence??={})[p.tripScene]??={pass:0,attempt:0};e.attempt++;e.pass+=Number(correct);if(correct&&p.key)e.covered=[...new Set([...(e.covered||[]),p.key])].slice(0,60);
}

export function nextTripScene(s){
 const ordered=[...new Set([...(s.trip?.priority||[]),...TRIP_SCENES.map(x=>x.key)])];
 const current=ordered.indexOf(s.trip?.scene);
 const rotated=ordered.slice(current+1).concat(ordered.slice(0,current));
 return rotated.find(k=>(s.trip?.evidence?.[k]?.covered||[]).length<2)||rotated[0]||'airport';
}
