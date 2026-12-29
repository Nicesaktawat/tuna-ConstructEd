import {Buffer} from 'node:buffer';
export function telegram(token){
  const base='https://api.telegram.org/bot'+token+'/';
  async function call(method,data={},timeout=40000,signal=null){
    const form=data instanceof FormData;
    const r=await fetch(base+method,{method:'POST',headers:form?{}:{'content-type':'application/json'},body:form?data:JSON.stringify(data),signal:signal?AbortSignal.any([AbortSignal.timeout(timeout),signal]):AbortSignal.timeout(timeout)});
    if(!r.ok)throw Error('Telegram '+method+' HTTP '+r.status);
    const payload=await r.json();if(!payload.ok)throw Error('Telegram '+method+' failed');
    return payload.result;
  }
  return {
    call,
    text:(id,text,extra={})=>call('sendMessage',{chat_id:id,text,...extra}),
    async file(fileId){const f=await call('getFile',{file_id:fileId});if(f.file_size>10_000_000)throw Error('Media too large');
      const r=await fetch('https://api.telegram.org/file/bot'+token+'/'+f.file_path,{signal:AbortSignal.timeout(30000)});
      if(!r.ok)throw Error('Telegram download failed');const bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>10_000_000)throw Error('Media too large');return bytes},
    async voice(id,bytes){const f=new FormData();f.set('chat_id',String(id));f.set('voice',new Blob([bytes],{type:'audio/ogg'}),'tuna.ogg');return call('sendVoice',f)},
    async photo(id,bytes,caption=''){if(typeof bytes==='string')return call('sendPhoto',{chat_id:id,photo:bytes,...(caption?{caption}:{})});const jpeg=bytes[0]===0xff&&bytes[1]===0xd8;const f=new FormData();f.set('chat_id',String(id));f.set('photo',new Blob([bytes],{type:jpeg?'image/jpeg':'image/png'}),jpeg?'lesson.jpg':'lesson.png');if(caption)f.set('caption',caption);return call('sendPhoto',f)}
  };
}
