import {telegram} from './lib/telegram.js';
import {store} from './lib/store.js';
import * as ai from './lib/providers.js';
import {makeBot} from './lib/bot.js';
import {runDueReminders} from './lib/reminders.js';
import {createRateLimiter} from './lib/rate-limit.js';
const env=Deno.env.toObject();
const secret=env.TUNA_WEBHOOK_SECRET;
const cronSecret=env.TUNA_CRON_SECRET;
const tg=telegram(env.TELEGRAM_BOT_TOKEN);
const db=store({...env,LOCAL_STORE:'false'});
// In a serverless isolate a prepared photo's cache may not survive the next update.
// Deliver available prepared media immediately rather than showing a broken button.
const handle=makeBot({tg,db,ai,immediatePictures:true});
const limit=createRateLimiter(env);
const json=(value:unknown,status=200)=>Response.json(value,{status});
function matches(a:string|null,b:string|undefined){
  if(!a||!b||a.length!==b.length)return false;
  let diff=0;
  for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
Deno.serve(async req=>{
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const webhook=matches(req.headers.get('x-telegram-bot-api-secret-token'),secret);
  const admin=matches(req.headers.get('x-tuna-cron-secret'),cronSecret);
  if(!webhook&&!admin)return json({error:'Unauthorized'},401);
  try{
    const body=await req.json();
    if(admin){
      if(body.admin==='health'){
        await db.get('0');
        const me=await tg.call('getMe');
        return json({ok:true,bot:me.username,version:'1.0.1'});
      }
      if(body.admin==='remind'){
        return json({ok:true,delivered:await runDueReminders({db,tg,ai:undefined})});
      }
      return json({error:'Unknown admin action'},400);
    }
    if(!Number.isSafeInteger(body.update_id))return json({error:'Invalid update'},400);
    if(limit(body).allowed){
      await handle(body);
    }else{
      const cb=body.callback_query;
      if(cb)await tg.call('answerCallbackQuery',{callback_query_id:cb.id}).catch(()=>{});
    }
    return json({ok:true});
  }catch(e){
    // Do not log message contents, media URLs or secret values.
    console.error('Tuna request failed',e?.name||'Error');
    return json({ok:false},500);
  }
});
