import { useState } from 'react';
import { AnalysisForm } from '@/components/AnalysisForm';
import { Checkbox } from '@/components/Checkbox';
import { useSettings } from '@/store/settings';
import { Input } from '@/components/Input';
import { useAnalysis } from '@/hooks/queries';
import { useT } from '@/i18n';

export default function UsernameScreen() {
  const t = useT();
  const analysis = useAnalysis();
  const pt=useSettings(s=>s.lang==='pt');
  const [authorized,setAuthorized]=useState(false);
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string>();
  return (
    <AnalysisForm
      kind="username" submitLabel={t.username.submit} note={pt?'Abre perfis oficiais para verificação manual; não confirma identidade.':'Opens official profile links for manual verification; does not establish identity.'} busy={analysis.isPending} disabled={!username.trim() || !authorized}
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
      <Checkbox label={pt?'Conta própria ou perfil institucional com autorização':'My own account or authorized institutional profile'} checked={authorized} onChange={setAuthorized} />
    </AnalysisForm>
  );
}
