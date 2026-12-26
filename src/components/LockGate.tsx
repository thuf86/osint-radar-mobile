import { LockKeyhole } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, View } from 'react-native';
import { useT } from '@/i18n';
import { authenticate, canLock } from '@/services/biometrics';
import { useSettings } from '@/store/settings';
import { useTheme } from '@/theme/ThemeProvider';
import { Button } from './Button';
import { Txt } from './Txt';

const RELOCK_AFTER_MS = 60_000;

/** Pede biometria ao abrir e depois de 1 minuto em segundo plano. */
export function LockGate({ children }: { children: ReactNode }) {
  const t = useT();
  const { colors } = useTheme();
  const enabled = useSettings((s) => s.biometricLock);
  const [locked, setLocked] = useState(enabled);
  const leftAt = useRef<number | null>(null);
  const prompting = useRef(false);

  const unlock = useCallback(async () => {
    if (prompting.current) return;
    prompting.current = true;
    try {
      if (await canLock() && await authenticate(t.lock.prompt, t.common.cancel)) setLocked(false);
    } catch { /* fail closed */
    } finally {
      prompting.current = false;
    }
  }, [t]);

  useEffect(() => { if (locked) void unlock(); }, [locked, unlock]);
  useEffect(()=>{if(!enabled)setLocked(false);},[enabled]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') leftAt.current = Date.now();
      else if (state === 'active' && leftAt.current !== null) {
        if (useSettings.getState().biometricLock && Date.now() - leftAt.current > RELOCK_AFTER_MS) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <View className="flex-1">
      <View className="flex-1" importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}>{locked ? null : children}</View>
      {locked ? (
        <View className="absolute inset-0 items-center justify-center gap-5 bg-bg px-8" accessibilityViewIsModal>
          <LockKeyhole size={48} color={colors.accent} />
          <Txt heading size="title" weight="semibold">{t.lock.title}</Txt>
          <Button label={t.lock.unlock} onPress={() => void unlock()} />
        </View>
      ) : null}
    </View>
  );
}
