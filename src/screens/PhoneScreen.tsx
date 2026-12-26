import { useState } from 'react';
import { AnalysisForm } from '@/components/AnalysisForm';
import { Input } from '@/components/Input';
import { useAnalysis } from '@/hooks/queries';
import { useT } from '@/i18n';

export default function PhoneScreen() {
  const t = useT();
  const analysis = useAnalysis();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string>();
  return (
    <AnalysisForm
      kind="phone" submitLabel={t.phone.submit} note={t.phone.note} busy={analysis.isPending} disabled={!phone.trim()}
      onSubmit={(options) => {
        const value = phone.trim();
        if (!/^\+[\d\s().-]{7,24}$/.test(value)) return setError(t.phone.invalid);
        setError(undefined);
        analysis.mutate({ input: { kind: 'phone', phone: value }, options });
      }}
    >
      <Input
        label={t.phone.label} placeholder={t.phone.placeholder} hint={t.phone.hint} error={error} value={phone}
        onChangeText={setPhone} keyboardType="phone-pad" maxLength={25} mono
      />
    </AnalysisForm>
  );
}
