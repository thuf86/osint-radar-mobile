import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarize,states,braveReferences} from './providers.ts';
test('Gemini 503 falls back once; no retry on 429, cooldown enforced',async()=>{
 const original=globalThis.fetch;const requestUrls:string[]=[];
 try{
  let mode='503';
  globalThis.fetch=async(u)=>{requestUrls.push(String(u));return mode==='429'?new Response('{}',{status:429}):requestUrls.length===1?new Response('{}',{status:503}):new Response(JSON.stringify({candidates:[{content:{parts:[{text:'OK'}]}}]}),{status:200});};
  const result=await summarize('fake','gemini-2.5-flash','gemini-3.1-flash-lite','Synthetic test');assert.equal(result.text,'OK');assert.equal(requestUrls.length,2);
  mode='429';requestUrls.length=0;await assert.rejects(summarize('fake','gemini-2.5-flash','gemini-3.1-flash-lite','Synthetic test'));assert.equal(requestUrls.length,1);assert(states.gemini?.retryAt);
  await assert.rejects(summarize('fake','gemini-2.5-flash','gemini-3.1-flash-lite','Synthetic test'));assert.equal(requestUrls.length,1);
 }finally{globalThis.fetch=original;delete states.gemini;}
});
test('Brave reference filters external and HTTP links',async()=>{
 const original=globalThis.fetch;
 try{globalThis.fetch=async()=>new Response(JSON.stringify({web:{results:[{title:'official',url:'https://docs.docker.com/engine/'},{title:'lookalike',url:'https://docs.docker.com.evil.example/'},{title:'unsafe',url:'http://docs.docker.com/'}]}}));
 const result=await braveReferences('fake','docker');assert.equal(result.length,1);assert.equal(result[0]?.domain,'docs.docker.com');}finally{globalThis.fetch=original;delete states.brave;}
});
