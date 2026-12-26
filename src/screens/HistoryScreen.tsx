import { router } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { HistoryRow } from '@/components/HistoryRow';
import { Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useT } from '@/i18n';
import { useHistory } from '@/store/history';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';

export default function HistoryScreen() {
  const t = useT();
  const pt=useSettings(s=>s.lang==='pt');
  const persisted=useSettings(s=>s.persistHistory);
  const { items, clear, fault } = useHistory();
  const [confirming, setConfirming] = useState(false);
  return (
    <Screen tab title={t.history.title}>
      {fault?<Txt tone="danger">{pt?'Falha de armazenamento.':'Storage error.'}</Txt>:null}
      {items.length ? (
        <>
          <Txt tone="muted">{pt?(persisted?'Registro cifrado: somente resumos sem identificadores são mantidos após fechar.':'Histórico temporário desta sessão.'):(persisted?'Encrypted history stores only de-identified summaries.':'Temporary session history.')}</Txt>
          <Rows>{items.map((r) => <HistoryRow key={r.id} item={r} />)}</Rows>
          <Button variant="danger" icon={Trash2} label={t.history.clear} onPress={() => setConfirming(true)} />
        </>
      ) : (
        <EmptyState title={t.history.emptyTitle} text={t.history.empty} action={<Button variant="secondary" label={t.history.start} onPress={() => router.navigate('/')} />} />
      )}
      <BottomSheet visible={confirming} title={t.history.confirmTitle} onClose={() => setConfirming(false)}>
        <Txt tone="muted">{t.history.confirm}</Txt>
        <Button variant="danger" label={t.history.clear} onPress={() => { void clear().then(()=>{setConfirming(false);toast(t.history.cleared,'ok');}).catch(()=>toast(pt?'Falha ao apagar histórico.':'Failed to clear history.','error')); }} />
        <Button variant="ghost" label={t.common.cancel} onPress={() => setConfirming(false)} />
      </BottomSheet>
    </Screen>
  );
}
