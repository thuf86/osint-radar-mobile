import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useT } from '@/i18n';
import { PURPOSES, type Depth, type Kind, type Purpose } from '@/services/types';
import { useStatus } from '@/hooks/queries';
import { useSettings } from '@/store/settings';
import { Checkbox } from './Checkbox';
import { Button } from './Button';
import { Choice } from './Choice';
import { MultiChoice } from './MultiChoice';
import { Radar } from './Radar';
import { Screen } from './Screen';
import { Txt } from './Txt';

interface Props {
  kind: Kind;
  submitLabel: string;
  note: string;
  busy: boolean;
  disabled?: boolean;
  onSubmit: (options: { purposes: Purpose[]; depth: Depth; ai: boolean }) => void;
  children: ReactNode;
}

/** Moldura comum das três análises: opções, aviso, envio e estado de espera. */
export function AnalysisForm({ kind, submitLabel, note, busy, disabled, onSubmit, children }: Props) {
  const t = useT();
  const [purposes, setPurposes] = useState<Purpose[]>(useSettings.getState().purposes);
  const [ai, setAi] = useState(false);
  const aiReady = useStatus().data?.apis.gemini.state !== 'not_configured';
  const [depth, setDepth] = useState<Depth>('fast');

  if (busy) {
    return (
      <Screen title={t.kinds[kind].title}>
        <View className="flex-1 items-center justify-center gap-3 pb-20" accessibilityLiveRegion="polite" accessible accessibilityLabel={`${t.running.title}. ${t.running.note}`}>
          <Radar size={196} active />
          <Txt heading size="lead" weight="semibold" className="mt-6 text-center">{t.running.title}</Txt>
          <Txt tone="muted" className="text-center">{t.running.note}</Txt>
        </View>
      </Screen>
    );
  }
  return (
    <Screen
      back
      title={t.kinds[kind].title}
      footer={<Button label={submitLabel} disabled={disabled} onPress={() => onSubmit({ purposes, depth, ai: ai && aiReady })} />}
    >
      {children}
      <Checkbox label={t.options.ai} hint={aiReady ? undefined : t.options.aiMissing} disabled={!aiReady} checked={ai && aiReady} onChange={setAi} />
      {ai && aiReady ? <Choice label={t.options.depth} value={depth} onChange={setDepth} options={[{ value: 'fast', label: t.options.fast }, { value: 'deep', label: t.options.deep }]} /> : null}
      <MultiChoice required label={t.options.purpose} value={purposes} onChange={setPurposes} options={PURPOSES.map((p) => ({ value: p, label: t.purpose[p] }))} />
      <Txt size="caption" tone="muted">{note}</Txt>
    </Screen>
  );
}
