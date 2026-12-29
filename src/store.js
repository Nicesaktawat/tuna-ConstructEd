import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import {fresh} from './engine.js';
export function store(config=process.env) {
  if(config.LOCAL_STORE==='true') return {
    async get(id){try{return JSON.parse(await readFile('.data/'+id+'.json','utf8'))}catch(e){if(e.code==='ENOENT')return fresh();throw e}},
    async save(id,s){await mkdir('.data',{recursive:true,mode:0o700});await writeFile('.data/'+id+'.tmp',JSON.stringify(s),{mode:0o600});await rename('.data/'+id+'.tmp','.data/'+id+'.json')},
    async due(now){const {readdir}=await import('node:fs/promises');const files=await readdir('.data').catch(e=>{if(e.code==='ENOENT')return [];throw e});const rows=await Promise.all(files.filter(f=>/^\d+\.json$/.test(f)).map(async f=>({learner_id:f.slice(0,-5),state:JSON.parse(await readFile('.data/'+f,'utf8'))})));return rows.filter(r=>r.state.reminderAt&&r.state.reminderAt<=now).slice(0,20)},
    async delete(id){const {unlink}=await import('node:fs/promises');await unlink('.data/'+id+'.json').catch(e=>{if(e.code!=='ENOENT')throw e})}
  };
  const url=config.SUPABASE_URL?.replace(/\/$/,'');
  const key=config.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)throw Error('Missing Supabase configuration');
  const endpoint=url+'/rest/v1/patience_learners';
  async function req(method,query='',body){
    const r=await fetch(endpoint+query,{method,headers:{apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key}),'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
    if(!r.ok)throw Error('Supabase HTTP '+r.status+' (check migration and service key)');
    return method==='GET'?r.json():undefined;
  }
  return {
    async get(id){const rows=await req('GET','?learner_id=eq.'+encodeURIComponent(id)+'&select=state');return rows[0]?.state||fresh()},
    async save(id,s){await req('POST','?on_conflict=learner_id',{learner_id:id,state:s,updated_at:new Date().toISOString()})},
    async due(now){return req('GET','?select=learner_id,state&state->>reminderAt=lte.'+encodeURIComponent(now)+'&limit=20')},
    async delete(id){await req('DELETE','?learner_id=eq.'+encodeURIComponent(id))}
  };
}
