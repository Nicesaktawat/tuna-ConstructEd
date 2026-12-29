import {decide} from './providers.js';
import {fresh,plan} from './engine.js';
import {describeConnectionError} from './connect.js';
import {telegram} from './telegram.js';
import {store} from './store.js';
const keys=['TELEGRAM_BOT_TOKEN','OPENAI_API_KEY','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
const missing=keys.filter(k=>!process.env[k]);
if(missing.length){console.log('Missing: '+missing.join(', '));process.exit(1)}
let ok=true;
try{const tg=telegram(process.env.TELEGRAM_BOT_TOKEN);const me=await tg.call('getMe');console.log('Telegram OK: https://t.me/'+me.username);const hook=await tg.call('getWebhookInfo');if(hook.url){ok=false;console.log('Webhook already exists; polling cannot be started safely.')}}catch(e){ok=false;console.log('Telegram check failed: '+describeConnectionError(e))}
try{const r=await fetch('https://api.openai.com/v1/models/'+encodeURIComponent(process.env.OPENAI_CHAT_MODEL||'gpt-4o-mini'),{headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('HTTP '+r.status);console.log('OpenAI chat model access OK (speech/image not exercised)')}catch(e){ok=false;console.log('OpenAI check failed: '+describeConnectionError(e))}
try{
 const s={...fresh(),native:'en',target:'th',consent:true};
 const input='Teach me how to say thank you in Thai';
 const d=await decide(s,plan(s,'chat',input),input);
 console.log('OpenAI structured Thai lesson OK:',d.kind);
 console.log('  Target:',d.model_sentence);
 console.log('  Meaning:',d.meaning);
 console.log('  Pronunciation:',d.reading||'(not available; use audio)');
 console.log('  Practice:',d.practice_prompt);
}catch(e){ok=false;console.log('OpenAI structured lesson failed:',String(e.message||'').replace(/https?:\/\/\S+/g,'[redacted]'),e.cause?.code||'')}
try{const db=store({...process.env,LOCAL_STORE:'false'});await db.get('0');await db.due(new Date().toISOString());console.log('Supabase schema read OK (writes not exercised)')}catch(e){ok=false;console.log('Supabase check failed: '+describeConnectionError(e))}
process.exitCode=ok?0:1;
