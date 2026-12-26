import { create } from 'zustand';
import { clearTempFiles } from '../services/temp-files';
import { loadHistory, saveHistory, wipeHistory } from '../services/database';
import { redact } from '../services/local';
import type { AnalysisResult } from '../services/types';
import { useSettings } from './settings';
interface HistoryState {items:AnalysisResult[];fault:boolean;add:(r:AnalysisResult)=>Promise<void>;restore:()=>Promise<void>;clear:()=>Promise<void>;}
let queue=Promise.resolve();
function serial(fn:()=>Promise<void>){const next=queue.then(fn);queue=next.catch(()=>{});return next;}
export const useHistory=create<HistoryState>()((set)=>({
 items:[],fault:false,
 add:async r=>{set(s=>({items:[r,...s.items].slice(0,50)}));const settings=useSettings.getState();if(settings.persistHistory)await serial(async()=>{if(useSettings.getState().persistHistory)await saveHistory(redact(r,settings.lang));}).catch(()=>set({fault:true}));},
 restore:async()=>{if(useSettings.getState().persistHistory)await serial(async()=>{const items=await loadHistory();set(s=>({items:[...s.items,...items.filter(x=>!s.items.some(y=>y.id===x.id))].slice(0,50),fault:false}));}).catch(()=>set({fault:true}));},
 clear:async()=>{clearTempFiles();set({items:[]});try{await serial(wipeHistory);set({fault:false});}catch(e){set({fault:true});throw e;}}
}));
export const targetOf=(r:AnalysisResult):string|null=>r.kind==='phone'?r.data.international:r.kind==='username'?'@'+r.data.username:null;
