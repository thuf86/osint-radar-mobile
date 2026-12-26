import { View } from 'react-native';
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
