import { router } from 'expo-router';
import { AtSign, Image as ImageIcon, Phone } from 'lucide-react-native';
import { useLocale, useT } from '@/i18n';
import type { AnalysisResult } from '@/services/types';
import { targetOf } from '@/store/history';
import { Row } from './Row';

const icons = { phone: Phone, username: AtSign, image: ImageIcon };

export function HistoryRow({ item }: { item: AnalysisResult }) {
  const t = useT();
  const locale = useLocale();
  const target = targetOf(item);
  const time = new Date(item.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return (
    <Row
      icon={icons[item.kind]}
      mono={target !== null}
      title={target ?? t.kinds.image.short}
      detail={target ? `${t.kinds[item.kind].short}, ${time}` : time}
      onPress={() => router.push({ pathname: '/result/[id]', params: { id: item.id } })}
    />
  );
}
