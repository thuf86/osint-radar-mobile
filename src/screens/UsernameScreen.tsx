import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AnalysisForm } from '@/components/AnalysisForm';
import { Checkbox } from '@/components/Checkbox';
import { Input } from '@/components/Input';
import { useAnalysis } from '@/hooks/queries';
import { useT } from '@/i18n';

export default function UsernameScreen() {
  const t = useT();
  const analysis = useAnalysis();
  const [authorized, setAuthorized] = useState(false);
  // Vem do chat, quando a mensagem traz um @perfil. A autorização continua sendo marcada aqui.
  const { handle } = useLocalSearchParams<{ handle?: string }>();
  const [username, setUsername] = useState((handle ?? '').slice(0, 40));
  const [error, setError] = useState<string>();
  return (
    <AnalysisForm
      kind="username" submitLabel={t.username.submit} note={t.username.note} busy={analysis.isPending} disabled={!username.trim() || !authorized}
      onSubmit={(options) => {
        const value = username.trim().replace(/^@/, '');
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,37}[A-Za-z0-9_-]$/.test(value)) return setError(t.username.invalid);
        setError(undefined);
        analysis.mutate({ input: { kind: 'username', username: value, authorized }, options });
      }}
    >
      <Input
        label={t.username.label} placeholder={t.username.placeholder} hint={t.username.hint} error={error} value={username}
        onChangeText={setUsername} maxLength={40} mono
      />
      <Checkbox label={t.username.authorized} checked={authorized} onChange={setAuthorized} />
    </AnalysisForm>
  );
}
