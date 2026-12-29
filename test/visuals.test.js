import test from 'node:test';
import assert from 'node:assert/strict';
import {visualWord,lookupPhoto,photoCredit,downloadPhoto} from '../src/visuals.js';
test('Thai, English and Mandarin concrete words map to the same emoji and safe noun',()=>{
 for(const s of ['ข้าว','rice','米饭','ส่งรูปข้าวให้ดูหน่อย'])assert.equal(visualWord(s).key,'rice');
 assert.equal(visualWord('apple').emoji,'🍎');assert.equal(visualWord('ความยุติธรรม'),null);
 assert.equal(visualWord('my private name is apple'),null);
});
test('verified rice photo is bundled and needs no network',async()=>{
 const p=await lookupPhoto(visualWord('米饭'),()=>{throw Error('No network')});
 assert.equal(p.bytes[0],0xff);assert.equal(p.bytes[1],0xd8);assert.match(photoCredit(p),/Douglas Perkins/);
});
test('Commons search only sends a generic catalog query and checks relevance/license/host',async()=>{
 const entry={key:'carrot',query:'private conversation must not be sent'};
 const photo=await lookupPhoto(entry,async url=>{
   const u=new URL(url);assert.equal(u.hostname,'commons.wikimedia.org');assert.equal(u.searchParams.get('gsrsearch'),'carrot vegetable');
   const info=(title,license,url,author='Photographer')=>({title:'File:'+title,imageinfo:[{mime:'image/jpeg',thumburl:url,extmetadata:{Artist:{value:author},LicenseShortName:{value:license},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'}}}]});
   return Response.json({query:{pages:[info('Carrot.jpg','All rights reserved','https://upload.wikimedia.org/x.jpg'),info('Carrot 2.jpg','CC BY 4.0','https://evil.example/a.jpg'),info('Carrot vegetable.jpg','CC BY 4.0','https://upload.wikimedia.org/good.jpg')]}});
 });
 assert.equal(photo.title,'Carrot vegetable.jpg');assert.match(photoCredit(photo),/Photographer/);assert.match(photoCredit(photo),/CC BY 4.0/);
});

test('apple, building and banana are bundled offline with real image bytes',async()=>{
 for(const [word,key,magic,author] of [['苹果','apple',0x89,'mali maeder'],['ตึก','building',0xff,'Wilfredor'],['香蕉','banana',0xff,'MartinThoma']]){
  const entry=visualWord(word);assert.equal(entry.key,key);
  const p=await lookupPhoto(entry,()=>{throw Error('offline')});
  assert.equal(p.bytes[0],magic);assert.match(photoCredit(p),new RegExp(author));
 }
 assert.equal(visualWord('楼').key,'building');
});
test('remote download handles safe image bytes and rejects unsafe URLs',async()=>{
 const bytes=Buffer.from([255,216,255,217]);
 const mock=async()=>new Response(bytes);
 assert.deepEqual(await downloadPhoto({url:'https://upload.wikimedia.org/photo.jpg'},mock),bytes);
 assert.equal(await downloadPhoto({url:'https://evil.example/photo.jpg'},()=>{throw Error('must not call')}),null);
 assert.equal(await downloadPhoto({url:'https://upload.wikimedia.org/photo.jpg'},async()=>new Response('not a picture')),null);
});
