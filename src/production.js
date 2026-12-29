import {createServer} from 'node:http';

export {createRateLimiter} from './rate-limit.js';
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
