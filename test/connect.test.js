import test from 'node:test';
import assert from 'node:assert/strict';
import {initializeTelegram,describeConnectionError,isTransientConnectionError} from '../src/connect.js';

const dnsError=()=>Object.assign(new TypeError('fetch failed'),{cause:{code:'ENOTFOUND',hostname:'api.telegram.org'}});
test('startup retries DNS failure and only reports success after initialization',async()=>{
 const calls=[],delays=[],logs=[];let failures=2;
 const tg={call:async method=>{calls.push(method);if(method==='getMe'&&failures-- > 0)throw dnsError();if(method==='getMe')return {username:'testbot'};if(method==='getWebhookInfo')return {url:''};return true}};
 const out=await initializeTelegram({tg,commands:[],signal:new AbortController().signal,log:m=>logs.push(m),wait:async ms=>delays.push(ms)});
 assert.equal(out.username,'testbot');assert.deepEqual(delays,[3000,6000]);assert.match(logs[0],/DNS lookup failed \(ENOTFOUND\)/);assert.deepEqual(calls,['getMe','getMe','getMe','getWebhookInfo','setMyCommands']);
});
test('invalid token and existing webhook fail immediately without changing webhook',async()=>{
 let calls=[];
 const tg={call:async m=>{calls.push(m);throw Error('Telegram getMe HTTP 401')}};
 await assert.rejects(initializeTelegram({tg,commands:[],signal:new AbortController().signal}),/HTTP 401/);
 assert.deepEqual(calls,['getMe']);
 calls=[];tg.call=async m=>{calls.push(m);return m==='getMe'?{username:'bot'}:{url:'https://example.invalid/webhook'}};
 await assert.rejects(initializeTelegram({tg,commands:[],signal:new AbortController().signal}),/Existing webhook/);assert.deepEqual(calls,['getMe','getWebhookInfo']);
});
test('shutdown interrupts retry and errors redact URL secrets',async()=>{
 const controller=new AbortController();
 const result=await initializeTelegram({tg:{call:async()=>{throw dnsError()}},commands:[],signal:controller.signal,log:()=>{},wait:async()=>controller.abort()});
 assert.equal(result,null);
 assert.ok(isTransientConnectionError(dnsError()));assert.ok(!isTransientConnectionError(Error('HTTP 401')));
 assert.doesNotMatch(describeConnectionError(Error('failed https://api.telegram.org/botSECRET/getMe')),/SECRET/);
});
