import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { AtSign, Bug, Building, ChevronDown, ExternalLink, Globe, ImageIcon, KeyRound, LockKeyhole, Database, FileText, Network, Newspaper, Phone, Scale, Search, ShieldAlert, ShieldCheck, Unlock, type LucideIcon } from '@/components/icons';
import { Txt } from '@/components/Txt';
import { useT } from '@/i18n';
import type { ToolName, ToolResult } from '@/services/types';
import { useTheme } from '@/theme/ThemeProvider';
import { openUrl } from '@/utils/open-url';

const icons: Record<ToolName, LucideIcon> = { phone: Phone, domain: Globe, ip: Network, cnpj: Building, cve: Bug, web: Search, ocr: ImageIcon, profile: AtSign, privacy: LockKeyhole, sanctions: ShieldAlert, contracts: FileText, gazette: Newspaper, court: Scale, certs: ShieldCheck, breach: Unlock, base: Database };
const COLLAPSED = 4;

/** Resultado de uma consulta, com a origem sempre à vista. `first` é o número da primeira fonte.
 * Com um modelo respondendo, o cartão começa fechado: a resposta é o principal. */
export function ToolCard({ result: r, first, compact }: { result: ToolResult; first: number; compact: boolean }) {
  const t = useT();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const Icon = icons[r.tool];
  const hidden = compact && !open && (r.rows.length > 0 || r.sources.length > 0);
  const long = compact ? r.rows.length > 0 || r.sources.length > 0 : r.rows.length > COLLAPSED || r.sources.length > 3 || r.rows.some(([, v]) => v.length > 160);
  const rows = hidden ? [] : open ? r.rows : r.rows.slice(0, COLLAPSED);
  const sources = hidden ? [] : open ? r.sources : r.sources.slice(0, 3);
  return (
    <View className="gap-2.5 rounded-2xl bg-surface p-4">
      <View className="flex-row items-center gap-3">
        <Icon size={20} color={colors.accent} />
        <View className="flex-1">
          <Txt weight="semibold">{t.tools.names[r.tool]}</Txt>
          {r.target ? <Txt size="caption" weight={['web', 'base', 'gazette', 'breach', 'contracts'].includes(r.tool) ? 'regular' : 'mono'} tone="muted" selectable numberOfLines={3}>{r.target}</Txt> : null}
        </View>
      </View>
      {r.status === 'failed' ? <Badge tone="warn" label={r.error ?? t.apis.reasons.UNKNOWN} /> : null}
      {r.status === 'empty' ? <Badge tone="muted" label={t.tools.empty} /> : null}
      {rows.map(([k, v]) => (
        <View key={k}>
          <Txt size="caption" tone="muted">{k}</Txt>
          <Txt selectable numberOfLines={open ? undefined : 4}>{v}</Txt>
        </View>
      ))}
      {sources.map((s, i) => (
        <Pressable key={`${s.url}-${i}`} onPress={() => void openUrl(s.url)} accessibilityRole="link" accessibilityLabel={`${s.title}. ${s.domain}`} className="min-h-[48px] flex-row items-center gap-3 border-t border-line pt-2.5 active:opacity-70">
          <Txt size="caption" weight="mono" tone="accent">[{first + i}]</Txt>
          <View className="flex-1">
            <Txt weight="medium" numberOfLines={2}>{s.title}</Txt>
            <Txt size="caption" tone="muted" numberOfLines={open ? 6 : 2}>{s.snippet ? `${s.domain}. ${s.snippet}` : s.domain}</Txt>
          </View>
          <ExternalLink size={16} color={colors.muted} />
        </Pressable>
      ))}
      {long ? (
        <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} className="min-h-[44px] flex-row items-center gap-1.5 active:opacity-60">
          <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><ChevronDown size={18} color={colors.accent} /></View>
          <Txt size="caption" weight="semibold" tone="accent">{open ? t.common.less : t.common.more}</Txt>
        </Pressable>
      ) : null}
      {r.note && !hidden ? <Txt size="caption" tone="muted">{r.note}</Txt> : null}
      <Txt size="caption" tone="muted">{t.common.origin}: {r.origin}</Txt>
      {r.setup ? <Button variant="secondary" icon={KeyRound} label={t.tools.openSettings} onPress={() => router.navigate('/settings')} /> : null}
      {r.tool === 'profile' ? (
        <Button variant="secondary" label={t.tools.openProfile} onPress={() => router.push({ pathname: '/analysis/username', params: { handle: r.target.slice(1) } })} />
      ) : null}
    </View>
  );
}
