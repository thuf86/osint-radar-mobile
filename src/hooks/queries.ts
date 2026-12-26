import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useT } from '@/i18n';
import { analyze, getStatus, type AnalysisInput, type AnalysisOptions } from '@/services/api';
import { useHistory } from '@/store/history';
import { toast, useToast } from '@/store/toast';

export const useStatus = () => useQuery({ queryKey: ['status'], queryFn: getStatus, retry: false });

export function useAnalysis() {
  const client = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: ({ input, options }: { input: AnalysisInput; options: AnalysisOptions }) => analyze(input, options),
    onMutate: () => useToast.getState().hide(),
    onSuccess: async (result) => {
      await useHistory.getState().add(result);
      router.replace({ pathname: '/result/[id]', params: { id: result.id } });
    },
    onError: (e) => toast(e.message === 'INVALID_PHONE' ? t.phone.unknown : t.running.failed, 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: ['status'] }),
  });
}
