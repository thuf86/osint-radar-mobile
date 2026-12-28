import * as Clipboard from 'expo-clipboard';
import { memo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Button } from '@/components/Button';
import { Copy, ImageIcon, RefreshCw, type LucideIcon } from '@/components/icons';
import { Markdown } from '@/components/Markdown';
import { SearchSuggestions } from '@/components/SearchSuggestions';
import { ToolCard } from '@/components/ToolCard';
import { Txt } from '@/components/Txt';
import { fill, useLocale, useT } from '@/i18n';
import type { ChatError, ChatMessage } from '@/services/chat-types';
import type { ProviderCode } from '@/services/providers';
import { sourcesOf, useChat } from '@/store/chat';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

function Action({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className="min-h-[44px] flex-row items-center gap-2 pr-5 active:opacity-60">
      <Icon size={17} color={colors.muted} />
      <Txt size="caption" weight="medium" tone="muted">{label}</Txt>
    </Pressable>
  );
}

export const MessageView = memo(function MessageView({ message: m, last, onChooseModel }: { message: ChatMessage; last: boolean; onChooseModel: () => void }) {
  const t = useT();
  const locale = useLocale();
  const { colors } = useTheme();
  const loading = useChat((s) => (m.status === 'loading' ? s.loading : 0));
  const [showThought, setShowThought] = useState(false);

  if (m.role === 'user') {
    return (
      <View className="max-w-[88%] gap-1.5 self-end rounded-2xl rounded-br-md bg-raised px-4 py-3" accessibilityLabel={`${t.chat.you}: ${m.text || t.chat.imageSent}`}>
        {m.image ? (
          <View className="flex-row items-center gap-2">
            <ImageIcon size={16} color={colors.muted} />
            <Txt size="caption" tone="muted">{t.chat.imageSent}</Txt>
          </View>
        ) : null}
        {m.text ? <Txt selectable>{m.text}</Txt> : null}
      </View>
    );
  }

  const tools = m.tools ?? [];
  const busy = m.status === 'tools' || m.status === 'loading' || m.status === 'writing';
  const progress = m.status === 'tools' ? t.chat.working : m.status === 'loading' ? fill(t.chat.opening, { n: Math.round(loading) }) : m.status === 'writing' && !m.text ? t.chat.thinking : null;
  const errors: Partial<Record<ChatError, string>> = t.chat.errors;
  const error = m.error ? errors[m.error] ?? t.apis.reasons[m.error as ProviderCode] ?? t.apis.reasons.UNKNOWN : null;
  const numbered = tools.map((_, i) => 1 + tools.slice(0, i).reduce((n, x) => n + x.sources.length, 0));
  const meta = [m.model, m.speed ? fill(t.chat.speed, { n: m.speed.toLocaleString(locale, { maximumFractionDigits: 1 }) }) : ''].filter(Boolean).join(', ');
  return (
    <View className="gap-3">
      {tools.map((r, i) => <ToolCard key={i} result={r} first={numbered[i]!} compact={m.engine !== 'none'} />)}
      {m.thinking ? (
        <Pressable accessibilityRole="button" onPress={() => setShowThought(!showThought)} className="gap-2 border-l-2 border-line pl-3">
          <Txt size="caption" weight="medium" tone="muted">{t.chat.thought}</Txt>
          <Txt size="caption" tone="muted" numberOfLines={showThought ? undefined : 2} ellipsizeMode={busy && !showThought ? 'head' : 'tail'}>{m.thinking}</Txt>
        </Pressable>
      ) : null}
      {m.text ? <Markdown text={m.text} sources={sourcesOf(m)} /> : null}
      {progress ? (
        <View className="flex-row items-center gap-3 py-1" accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.accent} />
          <Txt tone="muted">{progress}</Txt>
        </View>
      ) : null}
      {m.links?.length ? (
        <View className="gap-1">
          <Txt size="caption" weight="medium" tone="muted">{t.result.sources}</Txt>
          {m.links.map((l) => (
            <Pressable key={l.url} accessibilityRole="link" onPress={() => void openUrl(l.url)} className="min-h-[40px] justify-center active:opacity-60">
              <Txt tone="accent" weight="medium" numberOfLines={1}>{l.title}</Txt>
            </Pressable>
          ))}
        </View>
      ) : null}
      {m.suggestionsHtml ? <SearchSuggestions html={m.suggestionsHtml} label={t.result.suggestions} /> : null}
      {error ? <Txt tone="danger" accessibilityLiveRegion="polite">{error}</Txt> : null}
      {m.status === 'stopped' ? <Txt size="caption" tone="muted">{t.chat.stopped}</Txt> : null}
      {m.full ? <Txt size="caption" tone="warn">{t.chat.full}</Txt> : null}
      {m.engine === 'none' && m.status === 'done' && last ? (
        <View className="gap-2">
          <Txt tone="muted">{tools.length ? t.chat.noModel : `${t.chat.nothing} ${t.chat.noModel}`}</Txt>
          <Button variant="secondary" label={t.chat.chooseModel} onPress={onChooseModel} />
        </View>
      ) : null}
      {!busy ? (
        <View>
          {m.text && meta ? <Txt size="caption" tone="muted">{meta}</Txt> : null}
          <View className="flex-row flex-wrap">
            {m.text ? <Action icon={Copy} label={t.chat.copy} onPress={() => void Clipboard.setStringAsync(m.text).then(() => toast(t.chat.copied, 'ok'))} /> : null}
            {last ? <Action icon={RefreshCw} label={m.status === 'failed' ? t.common.tryAgain : t.chat.again} onPress={() => void useChat.getState().regenerate()} /> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
});
