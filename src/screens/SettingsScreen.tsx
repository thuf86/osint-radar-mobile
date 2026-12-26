import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FileText,Fingerprint,ShieldCheck,Trash2,KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { Platform,Switch,View } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Card,Section } from '@/components/Card';
import { Choice } from '@/components/Choice';
import { Input } from '@/components/Input';
import { Row,Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useStatus } from '@/hooks/queries';
import { useT } from '@/i18n';
import { authenticate,canLock } from '@/services/biometrics';
import { keyFor,testProvider } from '@/services/api';
import { modelName,states,type Provider } from '@/services/providers';
import { secure } from '@/services/secure';
import { PURPOSES } from '@/services/types';
import { useHistory } from '@/store/history';
import { useSettings,type Lang,type ThemeChoice } from '@/store/settings';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const names={gemini:'Gemini',search:'Google Search / Grounding',vision:'Cloud Vision',brave:'Brave Search'};
const links={gemini:'https://aistudio.google.com/apikey',vision:'https://console.cloud.google.com/apis/library/vision.googleapis.com',brave:'https://api-dashboard.search.brave.com/'};
export default function SettingsScreen(){
 const t=useT();const s=useSettings();const pt=s.lang==='pt';const {colors}=useTheme();const status=useStatus();const client=useQueryClient();
 const [sheet,setSheet]=useState<Provider|null>(null);
 const [key,setKey]=useState('');const [busy,setBusy]=useState(false);
 const [clear,setClear]=useState(false);const [model,setModel]=useState(false);
 const [fast,setFast]=useState(s.fastModel);const [deep,setDeep]=useState(s.deepModel);const [fallback,setFallback]=useState(s.fallbackModel);
 const fault=useHistory(h=>h.fault);
 const refresh=()=>client.invalidateQueries({queryKey:['status']});
 const act=async(fn:()=>Promise<void>)=>{setBusy(true);try{await fn();await refresh();toast(pt?'Concluído':'Done','ok');}catch{await refresh();toast(pt?'Não foi possível concluir. Confira a situação da API ou o armazenamento.':'Unable to complete. Check API status or storage.','error');}finally{setBusy(false);}};
 const open=(p:Provider)=>{setKey('');setSheet(p);};
 return <Screen tab title={t.settings.title}>
 <Card className="gap-2"><View className="flex-row items-center gap-2"><ShieldCheck size={22} color={colors.accent}/><Txt weight="semibold">OSINT Radar Mobile</Txt></View><Txt tone="muted">{pt?'Aplicativo independente. Sem servidor, Docker, conta ou computador conectado.':'Independent app. No server, Docker, account or connected computer.'}</Txt></Card>
 <Section title={pt?'Integrações opcionais':'Optional integrations'}>
 <Txt tone="muted" size="caption">{pt?'As chaves ficam no armazenamento seguro do dispositivo. Cada teste faz uma chamada real e pode consumir sua cota.':'Keys stay in secure device storage. Each test makes a real request and may consume quota.'}</Txt>
 <Rows>{(['gemini','search','vision','brave'] as Provider[]).map(p=><Row key={p} icon={KeyRound} title={names[p]} detail={status.data?.apis[p]?.state?t.apis[status.data.apis[p].state]:t.apis.not_configured} onPress={()=>open(p)}/>)}</Rows>
 <Button variant="secondary" label={pt?'Configurar modelos Gemini':'Configure Gemini models'} onPress={()=>{setFast(s.fastModel);setDeep(s.deepModel);setFallback(s.fallbackModel);setModel(true);}}/>
 </Section>
 <Section title={t.settings.preferences}>
 <Choice<ThemeChoice> label={t.settings.theme} value={s.theme} onChange={theme=>s.set({theme})} options={[{value:'dark',label:t.settings.dark},{value:'light',label:t.settings.light},{value:'system',label:t.settings.system}]}/>
 <Choice<Lang> label={t.settings.language} value={s.lang} onChange={lang=>s.set({lang})} options={[{value:'pt',label:'Português'},{value:'en',label:'English'}]}/>
 <Choice label={t.settings.purpose} value={s.purpose} onChange={purpose=>s.set({purpose})} options={PURPOSES.map(p=>({value:p,label:t.purpose[p]}))}/>
 </Section>
 <Section title={t.settings.security}>
 <Rows>{Platform.OS!=='web'?<>
 <Row icon={Fingerprint} title={t.settings.biometric} right={<Switch accessibilityLabel={t.settings.biometric} value={s.biometricLock} trackColor={{true:colors.accent,false:colors.line}} onValueChange={v=>void act(async()=>{if(!(await canLock())||!(await authenticate(t.lock.prompt,t.common.cancel)))throw Error('AUTH');s.set({biometricLock:v});})}/>}/>
 <Row title={pt?'Histórico cifrado':'Encrypted history'} detail={pt?'Gravar somente resumos sem identificadores':'Store only de-identified summaries'} right={<Switch accessibilityLabel={pt?'Histórico cifrado':'Encrypted history'} value={s.persistHistory} disabled={busy} onValueChange={v=>void act(async()=>{if(v){s.set({persistHistory:true});await useHistory.getState().restore();if(useHistory.getState().fault){s.set({persistHistory:false});throw Error('DATABASE');}}else{s.set({persistHistory:false});await useHistory.getState().clear();}})}/>}/>
 </>:<Row title={pt?'Prévia web':'Web preview'} detail={pt?'Armazenamento e OCR nativos indisponíveis.':'Native storage and OCR unavailable.'}/>}
 <Row icon={Trash2} title={pt?'Apagar histórico e chaves':'Clear history and keys'} tone="danger" onPress={()=>setClear(true)}/>
 </Rows>
 {fault?<Txt tone="danger">{pt?'Falha no armazenamento cifrado. Os dados atuais podem não ter sido gravados.':'Encrypted storage error. Current data may not be saved.'}</Txt>:null}
 </Section>
 <Section title={t.settings.about}><Rows><Row icon={FileText} title={t.settings.ethics} onPress={()=>router.push('/ethics')}/><Row icon={FileText} title={t.settings.privacy} onPress={()=>router.push('/privacy')}/></Rows><Txt tone="muted" size="caption">Android · 1.0.0</Txt></Section>
 <BottomSheet visible={sheet!==null} title={sheet?names[sheet]:''} onClose={()=>{if(!busy){setKey('');setSheet(null);}}}>
 {sheet==='search'?<Txt tone="muted">{pt?'Usa a mesma chave Gemini. O teste verifica grounding; uma cota de pesquisa independente pode se aplicar.':'Uses the Gemini key. The test checks grounding, which may have a separate quota.'}</Txt>:sheet?<><Input label={pt?'Nova chave de API':'New API key'} value={key} onChangeText={setKey} secureTextEntry autoComplete="off" importantForAutofill="no" mono/>
 <Button label={t.common.save} disabled={!key.trim()||busy} loading={busy} onPress={()=>void act(async()=>{const value=key.trim();if(!/^[A-Za-z0-9._-]{15,250}$/.test(value))throw Error('KEY');await secure.set(keyFor[sheet],value);delete states[sheet];if(sheet==='gemini')delete states.search;setKey('');})}/>
 <Button variant="ghost" label={pt?'Obter / gerenciar chave':'Get / manage key'} onPress={()=>openUrl(links[sheet])}/>
 <Button variant="danger" label={pt?'Remover chave':'Remove key'} disabled={busy} onPress={()=>void act(async()=>{await secure.remove(keyFor[sheet]);delete states[sheet];if(sheet==='gemini')delete states.search;setKey('');})}/></>:null}
 {sheet?<><Txt tone="muted" size="caption">{(status.data?.apis[sheet]?.reason ? (t.apis.reasons as Record<string,string>)[status.data.apis[sheet].reason!.toLowerCase()]??status.data.apis[sheet].reason : undefined)??(pt?'O estado só muda após uma chamada real.':'Status changes after a real request.')}</Txt><Button variant="secondary" label={pt?'Testar API':'Test API'} disabled={busy} loading={busy} onPress={()=>void act(()=>testProvider(sheet))}/></>:null}
 </BottomSheet>
 <BottomSheet visible={model} title={pt?'Modelos Gemini':'Gemini models'} onClose={()=>setModel(false)}>
 <Input label="Fast" value={fast} onChangeText={setFast} mono/><Input label="Deep" value={deep} onChangeText={setDeep} mono/><Input label="Fallback" value={fallback} onChangeText={setFallback} mono/>
 <Txt tone="muted" size="caption">{pt?'Fallback apenas para modelo indisponível (503/404); não contorna cota 429.':'Fallback only on unavailable models (503/404); never bypasses 429 quota.'}</Txt><Button label={t.common.save} onPress={()=>void act(async()=>{s.set({fastModel:modelName(fast.trim()),deepModel:modelName(deep.trim()),fallbackModel:modelName(fallback.trim())});setModel(false);})}/>
 </BottomSheet>
 <BottomSheet visible={clear} title={pt?'Excluir dados locais?':'Delete local data?'} onClose={()=>setClear(false)}><Txt>{pt?'Remove histórico e credenciais deste aparelho. Essa ação não revoga as chaves nos provedores.':'Removes history and credentials from this device. Does not revoke provider keys.'}</Txt>
 <Button variant="danger" label={pt?'Excluir':'Delete'} disabled={busy} onPress={()=>void act(async()=>{s.set({persistHistory:false,analysisCount:0});await useHistory.getState().clear();await Promise.all([secure.remove('geminiKey'),secure.remove('visionKey'),secure.remove('braveKey')]);for(const p of Object.keys(states) as Provider[])delete states[p];setClear(false);})}/>
 <Button variant="ghost" label={t.common.cancel} onPress={()=>setClear(false)}/></BottomSheet>
 </Screen>;
}
