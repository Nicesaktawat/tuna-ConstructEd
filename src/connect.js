import {setTimeout as sleep} from 'node:timers/promises';

export function describeConnectionError(error){
  const code=error?.cause?.code||error?.code;
  const safeCode=typeof code==='string'&&/^[A-Z0-9_]{1,50}$/.test(code)?code:'';
  if(code==='ENOTFOUND'||code==='EAI_AGAIN')return 'DNS lookup failed ('+safeCode+'). Check internet/DNS connectivity to api.telegram.org.';
  if(error?.name==='TimeoutError')return 'Connection timed out.';
  const message=String(error?.message||'Connection failed').replace(/https?:\/\/\S+/g,'[redacted]').slice(0,200);
  return message+(safeCode?' ('+safeCode+')':'');
}
export function isTransientConnectionError(error){
  const code=error?.cause?.code||error?.code;
  if(['ENOTFOUND','EAI_AGAIN','ECONNRESET','ECONNREFUSED','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH','EPIPE','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','UND_ERR_HEADERS_TIMEOUT'].includes(code))return true;
  if(error?.name==='TimeoutError'||error?.message==='fetch failed')return true;
  return /HTTP (?:429|5\d\d)\b/.test(String(error?.message||''));
}
export async function initializeTelegram({tg,commands,signal,log=console.error,wait=sleep}){
  let delay=3000;
  while(!signal?.aborted){
    try{
      const me=await tg.call('getMe',{},15000,signal);
      const hook=await tg.call('getWebhookInfo',{},15000,signal);
      if(hook.url)throw Error('Existing webhook detected. Polling cannot start safely; no webhook changes made.');
      await tg.call('setMyCommands',{commands},15000,signal);
      return me;
    }catch(error){
      if(signal?.aborted)return null;
      if(!isTransientConnectionError(error))throw error;
      log('Telegram connection unavailable: '+describeConnectionError(error)+' Retrying in '+delay/1000+'s (Ctrl+C to stop).');
      try{await wait(delay,undefined,{signal});}catch(error){if(signal?.aborted)return null;throw error;}
      delay=Math.min(30000,delay*2);
    }
  }
  return null;
}
