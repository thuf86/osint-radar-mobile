import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { TEST_IMAGE } from './test-image';
import { useSettings } from '@/store/settings';
import { TERMS_VERSION } from '@/i18n/legal';
import { secure } from './secure';
import { localReport,phoneMetadata } from './local';
import { localOCR } from './ocr';
import { braveReferences,catalog,gemini,googleReferences,ProviderError,states,summarize,tracked,vision,type Provider,type ReferenceTopic } from './providers';
import { PURPOSES,type AnalysisResult,type Depth,type Purpose,type Source,type Step } from './types';
export type { ReferenceTopic } from './providers';
export const keyFor={gemini:'geminiKey',search:'geminiKey',vision:'visionKey',brave:'braveKey'} as const;
export async function getStatus(){
 const apis=Object.fromEntries(await Promise.all((Object.keys(keyFor) as Provider[]).map(async name=>[name,(await secure.get(keyFor[name]))?states[name]??{state:'untested'}:{state:'not_configured'}]))) as Record<Provider,{state:import('./types').ApiState;reason?:string;retryAt?:string;model?:string}>;
 return {count:useSettings.getState().analysisCount,apis};
}
export async function testProvider(name:Provider){
 const key=await secure.get(keyFor[name]);if(!key)throw Error('MISSING_KEY');
 const model=useSettings.getState().fastModel;
 if(name==='gemini')await tracked('gemini',()=>gemini(key,model,'Reply only: OK'),model);
 if(name==='search')await tracked('search',async()=>{const r=await gemini(key,model,'Find the official Docker documentation, cite the website.',true);if(!r.grounded)throw new ProviderError(0,'NO_GROUNDING');},model);
 if(name==='brave')await braveReferences(key,'docker');
 if(name==='vision')await vision(key,TEST_IMAGE);
}
export async function getReferences(topic:ReferenceTopic):Promise<{provider:'google'|'brave'|'catalog';sources:Source[]}>{
 const official=catalog[topic];if(!official)throw Error('TOPIC');
 const google=await secure.get('geminiKey');if(google){try{const sources=await googleReferences(google,useSettings.getState().fastModel,topic);if(sources.length)return {provider:'google',sources};}catch{}}
 const key=await secure.get('braveKey');if(key){try{const sources=await braveReferences(key,topic);if(sources.length)return {provider:'brave',sources};}catch{}}
 return {provider:'catalog',sources:[official]};
}
export type AnalysisInput={kind:'phone';phone:string}|{kind:'username';username:string;authorized:boolean}|{kind:'image';uri:string;cloud:boolean};
export type AnalysisOptions={purpose:Purpose;depth:Depth;ai:boolean};
export async function analyze(input:AnalysisInput,options:AnalysisOptions):Promise<AnalysisResult>{
 const settings=useSettings.getState();if(settings.acceptedTerms!==TERMS_VERSION||!settings.purpose||!PURPOSES.includes(options.purpose))throw Error('CONSENT');
 const steps:Step[]=[];const sources:Source[]=[];
 const base={id:Crypto.randomUUID(),createdAt:new Date().toISOString(),purpose:options.purpose,steps,sources,report:{markdown:'',generatedBy:'rules' as const}};
 let result:AnalysisResult;
 if(input.kind==='phone'){
  result={...base,kind:'phone',data:phoneMetadata(input.phone,settings.lang)};steps.push({name:'metadata',status:'ok'});
 }else if(input.kind==='username'){
  const handle=input.username.trim();if(!input.authorized||!/^([A-Za-z0-9][A-Za-z0-9._-]{0,38})$/.test(handle))throw Error('AUTHORIZATION');
  result={...base,kind:'username',data:{username:handle,platforms:[{id:'github',name:'GitHub',status:'not_configured',profileUrl:'https://github.com/'+encodeURIComponent(handle)},{id:'gitlab',name:'GitLab',status:'not_configured',profileUrl:'https://gitlab.com/'+encodeURIComponent(handle)}]}};steps.push({name:'platforms',status:'skipped',reason:'MANUAL_LINKS'});
 }else{
  let extractedText='';
  try{
    if(input.cloud){const key=await secure.get('visionKey');if(!key)throw Error('MISSING_KEY');const file=new File(input.uri);if(file.size>5*1024*1024)throw Error('IMAGE_TOO_LARGE');extractedText=await vision(key,await file.base64());}
    else extractedText=await localOCR(input.uri);
    steps.push({name:'vision',status:'ok',reason:input.cloud?'CLOUD_OCR':'LOCAL_OCR'});
  }catch{
    if(input.cloud){try{extractedText=await localOCR(input.uri);steps.push({name:'vision',status:'ok',reason:'CLOUD_FALLBACK_LOCAL'});}catch{steps.push({name:'vision',status:'failed',reason:'CLOUD_OCR_FAILED'});}}
    else steps.push({name:'vision',status:'failed',reason:'LOCAL_OCR_FAILED'});
  }
  result={...base,kind:'image',data:{extractedText:extractedText.slice(0,30000),containsPeople:null,pages:[],similarImages:[]}};
 }
 result.report.markdown=localReport(result,settings.lang);
 if(options.ai){
  const key=await secure.get('geminiKey');
  if(key){
   const safe=result.kind==='phone'?{valid:result.data.valid,country:result.data.countryCode,callingCode:result.data.callingCode,lineType:result.data.lineType}:result.kind==='image'?{kind:'document OCR',textDetected:Boolean(result.data.extractedText)}:{kind:'authorized profile links',verification:'manual'};
   try{const r=await summarize(key,options.depth==='deep'?settings.deepModel:settings.fastModel,settings.fallbackModel,'Write concise technical notes in '+(settings.lang==='pt'?'Brazilian Portuguese':'English')+' on only these non-identifying facts. No identity, locations, ownership claims or invented sources. Data: '+JSON.stringify(safe));result.report={markdown:result.report.markdown+'\n\n## IA / AI\n'+r.text.slice(0,6000),generatedBy:'gemini'};steps.push({name:'synthesis',status:'ok'});}catch{steps.push({name:'synthesis',status:'failed',reason:'AI_FALLBACK'});}
  }else steps.push({name:'synthesis',status:'not_configured'});
 }else steps.push({name:'synthesis',status:'skipped'});
 settings.set({analysisCount:useSettings.getState().analysisCount+1});return result;
}
