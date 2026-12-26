import { useMutation,useQuery,useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { analyze,getStatus,type AnalysisInput,type AnalysisOptions } from '@/services/api';
import { useHistory } from '@/store/history';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';
export const useStatus=()=>useQuery({queryKey:['status'],queryFn:getStatus,retry:false});
export function useAnalysis(){
 const client=useQueryClient();const pt=useSettings(s=>s.lang==='pt');
 return useMutation({mutationFn:({input,options}:{input:AnalysisInput;options:AnalysisOptions})=>analyze(input,options),onSuccess:async result=>{await useHistory.getState().add(result);router.replace({pathname:'/result/[id]',params:{id:result.id}});},onError:()=>toast(pt?'Não foi possível analisar. Confira os dados e as permissões.':'Analysis failed. Check input and permissions.','error'),onSettled:()=>client.invalidateQueries({queryKey:['status']})});
}
