import {lookup} from 'node:dns/promises';
import {describeConnectionError} from './connect.js';

const host='api.telegram.org';
try{
  const addresses=await lookup(host,{all:true});
  console.log('DNS OK: '+host+' ('+addresses.length+' address(es))');
  // No bot token, credentials, or user data is sent.
  const r=await fetch('https://'+host+'/',{method:'HEAD',redirect:'manual',signal:AbortSignal.timeout(10000)});
  console.log('HTTPS OK: '+host+' (HTTP '+r.status+')');
  console.log('Network reachable. Try npm start.');
}catch(e){
  console.error('Network check failed: '+describeConnectionError(e));
  console.error('Check Wi-Fi/internet or try another trusted network, then run npm run network again.');
  process.exitCode=1;
}
