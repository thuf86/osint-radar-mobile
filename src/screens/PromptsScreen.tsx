import { useState } from 'react';
import { Badge } from '@/components/Badge';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Section } from '@/components/Card';
import { Plus, ScrollText } from '@/components/icons';
import { Input } from '@/components/Input';
import { Row, Rows } from '@/components/Row';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { fill, useT } from '@/i18n';
import { MAX_PROMPT, type SystemPrompt } from '@/services/prompt-presets';
import { listPrompts, usePrompts } from '@/store/prompts';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';

type Draft = { id?: string; name: string; content: string };

export default function PromptsScreen() {
  const t = useT();
  const lang = useSettings((s) => s.lang);
  const { custom, defaultId, setDefault, save, remove } = usePrompts();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [viewed, setViewed] = useState<SystemPrompt | null>(null);
  const row = (p: SystemPrompt) => (
    <Row
      key={p.id} icon={ScrollText} title={p.name} detail={p.content || t.prompts.none} onPress={() => setViewed(p)}
      right={p.id === defaultId ? <Badge tone="ok" label={t.prompts.default} /> : undefined}
    />
  );
  const store = () => {
    if (!draft) return;
    save(draft);
    setDraft(null);
    toast(t.prompts.saved, 'ok');
  };
  return (
    <Screen back title={t.prompts.title}>
      <Txt tone="muted">{t.prompts.intro}</Txt>
      <Section title={t.prompts.mine}>
        {custom.length ? <Rows>{custom.map(row)}</Rows> : <Txt tone="muted">{t.prompts.empty}</Txt>}
        <Button icon={Plus} label={t.prompts.add} onPress={() => setDraft({ name: '', content: '' })} />
      </Section>
      <Section title={t.prompts.builtin}>
        <Rows>{listPrompts([], lang).map(row)}</Rows>
      </Section>

      <BottomSheet visible={viewed !== null} title={viewed?.name ?? ''} onClose={() => setViewed(null)}>
        {viewed ? (
          <>
            <Txt selectable>{viewed.content || t.prompts.none}</Txt>
            {viewed.id === defaultId ? null : <Button label={t.prompts.makeDefault} onPress={() => { setDefault(viewed.id); setViewed(null); }} />}
            {viewed.builtin
              ? <Button variant="secondary" label={t.prompts.duplicate} onPress={() => { setViewed(null); setDraft({ name: fill(t.prompts.copyOf, { name: viewed.name }), content: viewed.content }); }} />
              : (
                <>
                  <Button variant="secondary" label={t.common.edit} onPress={() => { setViewed(null); setDraft({ id: viewed.id, name: viewed.name, content: viewed.content }); }} />
                  <Button variant="danger" label={t.prompts.remove} onPress={() => { remove(viewed.id); setViewed(null); toast(t.prompts.removed, 'ok'); }} />
                </>
              )}
          </>
        ) : null}
      </BottomSheet>
      <BottomSheet visible={draft !== null} title={draft?.id ? t.prompts.edit : t.prompts.add} onClose={() => setDraft(null)}>
        {draft ? (
          <>
            <Input label={t.prompts.name} value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} maxLength={60} autoCapitalize="sentences" />
            <Input
              label={t.prompts.content} hint={t.prompts.contentHint} value={draft.content} onChangeText={(content) => setDraft({ ...draft, content })}
              maxLength={MAX_PROMPT} multiline textAlignVertical="top" autoCapitalize="sentences" autoCorrect style={{ minHeight: 170, maxHeight: 280, paddingVertical: 14 }}
            />
            <Button label={t.common.save} disabled={!draft.name.trim() || !draft.content.trim()} onPress={store} />
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}
