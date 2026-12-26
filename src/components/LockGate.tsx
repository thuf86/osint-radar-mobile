import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { LockKeyhole } from '@/components/icons';
import { useT } from '@/i18n';
import { authenticate, canLock } from '@/services/biometrics';
import { relockLimit } from '@/services/external-activity';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from './Button';
import { Txt } from './Txt';

/** Pede biometria ou PIN ao abrir e ao voltar depois do prazo. Bloqueado, o conteúdo é desmontado, não só coberto. */
export function LockGate({ children }: { children: ReactNode }) {
  const t = useT();
  const { colors } = useTheme();
  const enabled = useSettings((s) => s.biometricLock);
  const [locked, setLocked] = useState(enabled);
  const [covered, setCovered] = useState(false);
  const [problem, setProblem] = useState<'failed' | 'missing' | null>(null);
  const left = useRef<{ at: number; limit: number } | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    setProblem(null);
    try {
      if (!(await canLock())) setProblem('missing');
      else if (await authenticate(t.lock.prompt, t.common.cancel)) setLocked(false);
      else setProblem('failed');
    } catch {
      setProblem('failed');
    } finally {
      prompting.current = false;
    }
  }, [t]);

  useEffect(() => { if (locked) void unlock(); }, [locked, unlock]);
  useEffect(() => { if (!enabled) setLocked(false); }, [enabled]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (!useSettings.getState().biometricLock) return;
      if (state === 'background') {
        left.current = { at: Date.now(), limit: relockLimit() };
        setCovered(true);
      } else if (state === 'active') {
        if (left.current && Date.now() - left.current.at > left.current.limit) setLocked(true);
        left.current = null;
        setCovered(false);
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <View className="flex-1">
      <View className="flex-1">{locked ? null : children}</View>
      {covered && !locked ? <View className="absolute inset-0 bg-bg" /> : null}
      {locked ? (
        <View className="absolute inset-0 items-center justify-center gap-5 bg-bg px-8" accessibilityViewIsModal>
          <LockKeyhole size={48} color={colors.accent} />
          <Txt heading size="title" weight="semibold">{t.lock.title}</Txt>
          {problem ? <Txt tone="muted" className="text-center" accessibilityLiveRegion="polite">{t.lock[problem]}</Txt> : null}
          <Button label={t.lock.unlock} onPress={() => void unlock()} />
        </View>
      ) : null}
    </View>
  );
}
