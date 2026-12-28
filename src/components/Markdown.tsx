import { ScrollView, View } from 'react-native';
import { fill, useT } from '@/i18n';
import type { Source } from '@/services/types';
import { openUrl } from '@/utils/open-url';
import { parseMarkdown, type Inline } from '@/utils/markdown';
import { Txt } from './Txt';

/** As citações [n] abrem a fonte correspondente; número inexistente vira texto comum. */
export function Markdown({ text, sources }: { text: string; sources: Source[] }) {
  const t = useT();
  const inline = (nodes: Inline[]) =>
    nodes.map((n, i) => {
      if (n.type === 'link') {
        return <Txt key={i} tone="accent" weight="medium" accessibilityRole="link" onPress={() => void openUrl(n.url)}>{n.text}</Txt>;
      }
      if (n.type !== 'cite') {
        return n.type === 'text' ? n.text : <Txt key={i} weight={n.type === 'bold' ? 'semibold' : 'mono'}>{n.text}</Txt>;
      }
      const source = sources[n.n - 1];
      if (!source) return `[${n.n}]`;
      return (
        <Txt key={i} tone="accent" weight="medium" accessibilityRole="link" accessibilityLabel={fill(t.result.source, { n: n.n })} onPress={() => void openUrl(source.url)}>
          {`[${n.n}]`}
        </Txt>
      );
    });
  return (
    <View className="gap-2.5">
      {parseMarkdown(text).map((b, i) => {
        if (b.type === 'heading') return <Txt key={i} heading size="lead" weight="semibold" className={i ? 'mt-2' : ''}>{inline(b.content)}</Txt>;
        if (b.type === 'paragraph') return <Txt key={i} selectable>{inline(b.content)}</Txt>;
        if (b.type === 'code') {
          return (
            <ScrollView key={i} horizontal className="rounded-xl bg-raised" contentContainerStyle={{ padding: 12 }}>
              <Txt selectable size="caption" weight="mono">{b.text}</Txt>
            </ScrollView>
          );
        }
        if (b.type === 'table') {
          return (
            <View key={i} className="rounded-xl bg-raised px-3">
              {b.rows.map((row, r) => (
                <View key={r} className={`flex-row gap-3 py-2 ${r ? 'border-t border-line' : ''}`}>
                  {row.map((cell, c) => <Txt key={c} size="caption" weight={r ? 'regular' : 'semibold'} className="flex-1">{inline(cell)}</Txt>)}
                </View>
              ))}
            </View>
          );
        }
        return (
          <View key={i} className="flex-row gap-2.5">
            <Txt tone="accent">{b.marker}</Txt>
            <Txt selectable className="flex-1">{inline(b.content)}</Txt>
          </View>
        );
      })}
    </View>
  );
}
