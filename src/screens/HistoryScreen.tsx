import { router } from 'expo-router';
import { useState } from 'react';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Section } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { HistoryRow } from '@/components/HistoryRow';
import { MessageSquare, Trash2 } from '@/components/icons';
import { Pressable, View } from 'react-native';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useLocale, useT } from '@/i18n';
import { useChat } from '@/store/chat';
import { useHistory } from '@/store/history';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';

export default function HistoryScreen() {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const { persistHistory, persistChats } = useSettings();
  const { items, clear, fault } = useHistory();
  const { chats, open, remove, clear: clearChats, fault: chatFault } = useChat();
  const [confirming, setConfirming] = useState(false);
  const erase = async () => {
    setConfirming(false);
    const results = await Promise.allSettled([clear(), clearChats()]);
    if (results.some((r) => r.status === 'rejected')) toast(t.history.clearFailed, 'error');
    else toast(t.history.cleared, 'ok');
  };
  return (
    <Screen tab title={t.history.title}>
      {fault || chatFault ? <Txt tone="danger">{t.history.fault}</Txt> : null}
      {chats.length ? (
        <Section title={t.history.chats}>
          <Txt size="caption" tone="muted">{persistChats ? t.history.chatsPersisted : t.history.chatsTemporary}</Txt>
          <Rows>
            {chats.map((c) => (
              <View key={c.id} className="flex-row items-center">
                <View className="flex-1">
                  <Row icon={MessageSquare} title={c.title} detail={new Date(c.updatedAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })} right={<View />} onPress={() => { open(c.id); router.navigate('/'); }} />
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={`${t.history.removeChat}: ${c.title}`} onPress={() => void remove(c.id)} className="-mr-2 h-12 w-12 items-center justify-center rounded-full active:bg-raised">
                  <Trash2 size={19} color={colors.muted} />
                </Pressable>
              </View>
            ))}
          </Rows>
        </Section>
      ) : null}
      {items.length ? (
        <Section title={t.history.analyses}>
          <Txt size="caption" tone="muted">{persistHistory ? t.history.persisted : t.history.temporary}</Txt>
          <Rows>{items.map((r) => <HistoryRow key={r.id} item={r} />)}</Rows>
        </Section>
      ) : null}
      {chats.length || items.length ? (
        <Button variant="danger" icon={Trash2} label={t.history.clear} onPress={() => setConfirming(true)} />
      ) : (
        <EmptyState title={t.history.emptyTitle} text={t.history.empty} action={<Button variant="secondary" label={t.history.start} onPress={() => router.navigate('/')} />} />
      )}
      <BottomSheet visible={confirming} title={t.history.confirmTitle} onClose={() => setConfirming(false)}>
        <Txt tone="muted">{t.history.confirm}</Txt>
        <Button variant="danger" label={t.history.clear} onPress={() => void erase()} />
        <Button variant="ghost" label={t.common.cancel} onPress={() => setConfirming(false)} />
      </BottomSheet>
    </Screen>
  );
}
