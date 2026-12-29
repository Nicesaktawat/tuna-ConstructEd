import {setTimeout as sleep} from 'node:timers/promises';
import {telegram} from './telegram.js';
import {store} from './store.js';
import * as ai from './providers.js';
import {makeBot} from './bot.js';
import {runDueReminders} from './reminders.js';
import {initializeTelegram,describeConnectionError} from './connect.js';
import {createRateLimiter,createHealthServer} from './production.js';
if(process.env.NODE_ENV==='production'&&process.env.LOCAL_STORE==='true'){console.error('LOCAL_STORE is not permitted in production');process.exit(1)}
const required=['TELEGRAM_BOT_TOKEN','OPENAI_API_KEY',...(process.env.LOCAL_STORE==='true'?[]:['SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'])];
const missing=required.filter(k=>!process.env[k]);
if(missing.length){console.error('Missing environment variables: '+missing.join(', '));process.exit(1)}
const tg=telegram(process.env.TELEGRAM_BOT_TOKEN),db=store();
const handle=makeBot({tg,db,ai});
let offset=0,stop=false,lastReminderCheck=0,backoff=3000,ready=false,lastPollAt=0;
const rateLimit=createRateLimiter();
const health=process.env.PORT?createHealthServer({port:Number(process.env.PORT),isReady:()=>ready&&!stop&&Date.now()-lastPollAt<180000}):null;
const shutdown=new AbortController();
function stopPolling(){if(stop)process.exit(130);stop=true;ready=false;console.log('Stopping Tuna…');shutdown.abort();health?.close();}
process.on('SIGINT',stopPolling);process.on('SIGTERM',stopPolling);
const commands=[
  {command:'start',description:'Fresh start: choose languages'}, {command:'settings',description:'Choose learning languages'}, {command:'pinyin',description:'Change Mandarin reading support'}, {command:'progress',description:'Summary of topics learned'}, {command:'evidence',description:'Detailed learning evidence'},
  {command:'test',description:'Try an independent challenge'}, {command:'voice',description:'Toggle AI voice replies'},
  {command:'listen',description:'Listen to the last example'}, {command:'reading',description:'Toggle pronunciation guides'},
  {command:'gentle',description:'Toggle fewer corrections'}, {command:'schedule',description:'View your upcoming lesson'}, {command:'remind',description:'Opt in or out of daily practice reminders'}, {command:'trip',description:'Plan language practice for a trip'}, {command:'show',description:'Show a ready vocabulary picture'},
  {command:'privacy',description:'Privacy information'}, {command:'delete',description:'Delete your stored learning profile'}
];
let me;
try{
  // Verify server storage before registering readiness or contacting learners.
  await db.get('0');
  me=await initializeTelegram({tg,commands,signal:shutdown.signal});
}catch(e){
  console.error('Tuna could not start:',describeConnectionError(e));
  process.exitCode=1;
}
if(!me){stop=true;health?.close();}
else{ready=true;lastPollAt=Date.now();console.log('Tuna online: https://t.me/'+me.username);}
while(!stop){
  try{
    if(Date.now()-lastReminderCheck>60000){
      lastReminderCheck=Date.now();
      try{
        await runDueReminders({db,tg,ai});
      }catch(e){console.error('Reminder scan failed:', e.message?.replace(/https?:\/\/\S+/g,'[redacted]'))}
    }
    if(stop)break;
    const updates=await tg.call('getUpdates',{offset,timeout:25,allowed_updates:['message','callback_query']},35000,shutdown.signal);
    backoff=3000;lastPollAt=Date.now();
    for(const update of updates){
      try{
        const quota=rateLimit(update);
        if(quota.allowed)await handle(update);
        else{
          const cb=update.callback_query;
          const id=update.message?.chat?.id||cb?.message?.chat?.id;
          if(cb)await tg.call('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
          if(id&&quota.notify)await tg.text(id,'Let’s take a short break. You’ve reached the current practice limit. Please try again later.').catch(()=>{});
        }
      }
      catch(e){
        console.error('Update failed:',e.message?.replace(/https?:\/\/\S+/g,'[redacted]'));
        const id=update.message?.chat?.id||update.callback_query?.message?.chat?.id;
        if(id)await tg.text(id,'Something went wrong. Please try again.').catch(()=>{});
      }
      offset=update.update_id+1;
      if(stop)break;
    }
  }catch(e){if(stop)break;console.error('Polling failed:',describeConnectionError(e));await sleep(backoff,undefined,{signal:shutdown.signal}).catch(()=>{});backoff=Math.min(30000,backoff*2)}
}
