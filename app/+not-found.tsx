import { router } from 'expo-router';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { useT } from '@/i18n';

export default function NotFound() {
  const t = useT();
  return (
    <Screen>
      <EmptyState title={t.notFound.title} text={t.notFound.text} action={<Button variant="secondary" label={t.history.start} onPress={() => router.replace('/')} />} />
    </Screen>
  );
}
