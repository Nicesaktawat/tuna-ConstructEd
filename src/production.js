import {createServer} from 'node:http';

function positiveInt(value,fallback){
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>0?n:fallback;
}

// Best effort per-process safeguards. No message content is stored here.
export function createRateLimiter(config=process.env,now=Date.now){
  const perMinute=positiveInt(config.TUNA_REQUESTS_PER_MINUTE,30);
  const perDay=positiveInt(config.TUNA_REQUESTS_PER_DAY,300);
  const globalPerDay=positiveInt(config.TUNA_GLOBAL_REQUESTS_PER_DAY,3000);
  const users=new Map();
  let global={day:-1,count:0};
  return function check(update){
    const cb=update.callback_query;
    const m=cb?.message||update.message;
    if(m?.chat?.type!=='private')return {allowed:true};
    // Privacy controls must remain available when the learner exhausts their quota.
    if(!cb&&/^\/(?:privacy|delete)(?:@\w+)?(?:\s|$)/i.test(m.text||''))return {allowed:true};
    const time=now(),minute=Math.floor(time/60000),day=Math.floor(time/86400000);
    if(global.day!==day)global={day,count:0};
    const id=String(m.chat.id);
    let row=users.get(id);
    if(!row||row.day!==day){
      if(users.size>=10000&&!users.has(id)){
        for(const [key,value] of users)if(value.day!==day)users.delete(key);
        if(users.size>=10000)return {allowed:false,notify:false};
      }
      row={day,minute,dayCount:0,minuteCount:0,warned:-1};
      users.set(id,row);
    }
    if(row.minute!==minute){row.minute=minute;row.minuteCount=0;}
    if(row.minuteCount>=perMinute||row.dayCount>=perDay||global.count>=globalPerDay){
      const notify=row.warned!==minute;
      row.warned=minute;
      return {allowed:false,notify};
    }
    row.minuteCount++;row.dayCount++;global.count++;
    return {allowed:true};
  };
}
export function createHealthServer({isReady,port,host='0.0.0.0'}){
  const server=createServer((req,res)=>{
    if(req.method!=='GET'||req.url!=='/healthz'){res.writeHead(404);res.end();return;}
    const ready=Boolean(isReady());
    res.writeHead(ready?200:503,{'content-type':'application/json','cache-control':'no-store'});
    res.end(JSON.stringify({status:ready?'ready':'unavailable'}));
  });
  server.listen(port,host);
  return server;
}
