import type { ApiState, Source } from './types';
export type Provider = 'gemini'|'search'|'vision'|'brave';
type State={state:ApiState;reason?:string;model?:string;retryAt?:string};
export const states:Partial<Record<Provider,State>>={};
export class ProviderError extends Error { readonly status:number;readonly code:string;constructor(status:number,code:string){super(code);this.status=status;this.code=code;} }
export async function request<T>(url:string, init:RequestInit, timeout=20000):Promise<T>{
  const controller=new AbortController(); const timer=setTimeout(()=>controller.abort(),timeout);
  try{
    const res=await fetch(url,{...init,signal:controller.signal});
    if(!res.ok) throw new ProviderError(res.status,res.status===429?'QUOTA':res.status===401||res.status===403?'AUTH':res.status===503?'UNAVAILABLE':res.status===404?'MODEL_NOT_FOUND':'HTTP_'+res.status);
    return await res.json() as T;
  }catch(e){if(e instanceof ProviderError) throw e; throw new ProviderError(0,'NETWORK');}
  finally{clearTimeout(timer);}
}
export async function tracked<T>(name:Provider, fn:()=>Promise<T>, model?:string):Promise<T>{
  const old=states[name];
  if(old?.retryAt && Date.parse(old.retryAt)>Date.now()) throw new ProviderError(429,'QUOTA');
  try{const value=await fn();states[name]={state:'operational',model};return value;}
  catch(e){const code=e instanceof ProviderError?e.code:'UNKNOWN';states[name]={state:'degraded',reason:code,model,...(code==='QUOTA'?{retryAt:new Date(Date.now()+300000).toISOString()}: {})};throw e;}
}
type GeminiResponse={candidates?:{content?:{parts?:{text?:string;thought?:boolean}[]};groundingMetadata?:{groundingChunks?:{web?:{uri?:string;title?:string}}[]}}[]};
export function modelName(value:string){if(!/^gemini-[a-z0-9.-]{1,70}$/.test(value)) throw new Error('INVALID_MODEL');return value;}
export async function gemini(key:string, model:string, prompt:string, grounding=false):Promise<{text:string;grounded:boolean;links:{url:string;title:string}[]}>{
  const r=await request<GeminiResponse>('https://generativelanguage.googleapis.com/v1beta/models/'+modelName(model)+':generateContent',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{maxOutputTokens:1200},...(grounding?{tools:[{googleSearch:{}}]}:{})})});
  const c=r.candidates?.[0];const text=c?.content?.parts?.filter(p=>!p.thought).map(p=>p.text??'').join('\n').trim();
  if(!text) throw new ProviderError(0,'EMPTY_RESPONSE');
  return {text,grounded:Boolean(c?.groundingMetadata?.groundingChunks?.length),links:(c?.groundingMetadata?.groundingChunks??[]).flatMap(chunk=>chunk.web?.uri?[{url:chunk.web.uri,title:chunk.web.title??'Official source'}]:[])};
}
export async function summarize(key:string,primary:string,fallback:string,prompt:string){
  let used=primary;
  const result=await tracked('gemini',async()=>{try{return await gemini(key,primary,prompt);}catch(e){if(e instanceof ProviderError && [503,404].includes(e.status)&&primary!==fallback){used=fallback;return gemini(key,fallback,prompt);}throw e;} },primary);
  if(states.gemini)states.gemini.model=used;return result;
}
type VisionResponse={responses?:{error?:{code?:number};fullTextAnnotation?:{text?:string};textAnnotations?:{description?:string}[]}[]};
export async function vision(key:string,base64:string):Promise<string>{
 return tracked('vision',async()=>{const r=await request<VisionResponse>('https://vision.googleapis.com/v1/images:annotate',{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({requests:[{image:{content:base64},features:[{type:'TEXT_DETECTION'}]}]})});
 const result=r.responses?.[0];if(!result||result.error)throw new ProviderError(result?.error?.code===8?429:400,result?.error?.code===8?'QUOTA':'VISION_ERROR');return result.fullTextAnnotation?.text??result.textAnnotations?.[0]?.description??'';});
}
export const catalog={
 docker:{title:'Docker — documentação oficial',url:'https://docs.docker.com/', domain:'docs.docker.com'},
 owasp:{title:'OWASP — projetos e referências',url:'https://owasp.org/',domain:'owasp.org'},
 nist:{title:'NIST — Computer Security Resource Center',url:'https://csrc.nist.gov/',domain:'csrc.nist.gov'},
 github:{title:'GitHub — documentação oficial',url:'https://docs.github.com/',domain:'docs.github.com'},
} satisfies Record<string,Source>;
export type ReferenceTopic=keyof typeof catalog;
export async function braveReferences(key:string,topic:ReferenceTopic):Promise<Source[]>{
 return tracked('brave',async()=>{const official=catalog[topic];const r=await request<{web?:{results?:{url:string;title:string}[]}}>('https://api.search.brave.com/res/v1/web/search?q='+encodeURIComponent(topic+' official documentation site:'+official.domain)+'&count=5',{headers:{'X-Subscription-Token':key,Accept:'application/json'}});return officialLinks(r.web?.results??[],topic);});
}

export function officialLinks(items:{url:string;title:string}[], topic:ReferenceTopic):Source[]{
 const official=catalog[topic];
 return items.flatMap(item=>{try{const u=new URL(item.url);return u.protocol==='https:'&&u.hostname===official.domain&&!u.username&&!u.password?[{url:u.href,title:String(item.title).slice(0,150),domain:u.hostname}]:[];}catch{return [];}}).slice(0,5);
}
export async function googleReferences(key:string,model:string,topic:ReferenceTopic):Promise<Source[]>{
 return tracked('search',async()=>{const r=await gemini(key,model,'Search for the official documentation of '+topic+' on '+catalog[topic].domain+'. Use official sources only.',true);if(!r.grounded)throw new ProviderError(0,'NO_GROUNDING');return officialLinks(r.links,topic);},model);
}
