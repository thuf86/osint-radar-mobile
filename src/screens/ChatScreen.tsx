import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { Checkbox } from '@/components/Checkbox';
import { ArrowUp, Bot, Camera, Check, ChevronDown, Cpu, FileDown, Globe, ImageIcon, Images, MessageSquarePlus, ScrollText, Search, Square, X, type LucideIcon } from '@/components/icons';
import { MessageView } from '@/components/MessageView';
import { Row, Rows } from '@/components/Row';
import { Txt } from '@/components/Txt';
import { useStatus } from '@/hooks/queries';
import { useLocale, useT } from '@/i18n';
import { formatSize } from '@/services/hub';
import { exportChatPdf, SharingUnavailable } from '@/services/pdf';
import { CameraDenied, pickImage } from '@/services/pick-image';
import { discardTempFile } from '@/services/temp-files';
import { useChat } from '@/store/chat';
import { useModels } from '@/store/models';
import { findPrompt, listPrompts, usePrompts } from '@/store/prompts';
import { useSettings } from '@/store/settings';
import { toast } from '@/store/toast';
import { useTheme } from '@/theme/ThemeProvider';

type Sheet = 'engine' | 'prompt' | 'image' | null;

export default function ChatScreen() {
  const t = useT();
  const locale = useLocale();
  const { colors, name: theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const desktop = Platform.OS === 'web' && width >= 900;
  const { lang, chatWeb, set } = useSettings();
  const { installed, engine, setEngine } = useModels();
  const { custom, defaultId } = usePrompts();
  const { chats, activeId, draftPrompt, busy, fault, open, send, stop, setPrompt } = useChat();
  const chat = chats.find((c) => c.id === activeId);
  const messages = chat?.messages ?? [];
  const promptId = chat?.promptId ?? draftPrompt ?? defaultId;
  const geminiReady = useStatus().data?.apis.gemini.state !== 'not_configured';
  const model = installed.find((m) => m.file === engine);
  const engineName = engine === 'gemini' ? 'Gemini' : model?.name ?? t.chat.none;

  const [text, setText] = useState('');
  const [sheet, setSheet] = useState<Sheet>(null);
  const [image, setImage] = useState<string | null>(null);
  const [share, setShare] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Acompanha a resposta enquanto a pessoa estiver no fim da conversa.
  const list = useRef<FlatList>(null);
  const atEnd = useRef(true);
  const lastY = useRef(0);
  const follow = useCallback(() => {
    const go = () => { if (atEnd.current) list.current?.scrollToEnd({ animated: false }); };
    go();
    // A lista pode ainda não ter medido o último item neste momento.
    setTimeout(go, 60);
  }, []);
  useEffect(() => { atEnd.current = true; }, [activeId]);

  const go = (path: '/models' | '/prompts' | '/settings') => { setSheet(null); router.push(path); };
  const drop = () => { if (image) discardTempFile(image); setImage(null); setShare(false); };
  const submit = (value = text) => {
    if (busy || (!value.trim() && !image)) return;
    atEnd.current = true;
    // Libera a tela para a resposta.
    Keyboard.dismiss();
    void send(value, image ? { uri: image, share } : undefined);
    setText(''); setImage(null); setShare(false);
  };
  const attach = async (source: 'camera' | 'gallery') => {
    setSheet(null);
    try {
      const uri = await pickImage(source);
      if (uri) { drop(); setImage(uri); }
    } catch (e) {
      toast(e instanceof CameraDenied ? t.image.cameraDenied : t.image.failed, 'error');
    }
  };
  const exportPdf = async () => {
    if (!chat || exporting) return;
    setExporting(true);
    try { await exportChatPdf(chat, t, locale); } catch (e) {
      toast(e instanceof SharingUnavailable ? t.result.shareUnavailable : t.result.exportFailed, 'error');
    } finally { setExporting(false); }
  };

  const column = { width: '100%' as const, maxWidth: desktop ? 820 : undefined, alignSelf: 'center' as const };
  const iconButton = (Icon: LucideIcon, label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} className={`h-12 w-12 items-center justify-center rounded-full active:bg-raised ${disabled ? 'opacity-40' : ''}`}>
      <Icon size={22} color={colors.ink} />
    </Pressable>
  );
  const can = Boolean(text.trim() || image);

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-bg" style={{ paddingTop: insets.top }}>
      <View className="min-h-[60px] flex-row items-center gap-1 px-3" style={column}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.chat.engine}: ${engineName}`} onPress={() => setSheet('engine')} className="min-h-[48px] shrink flex-row items-center gap-2 rounded-full px-2 active:bg-raised">
          <Bot size={22} color={colors.accent} />
          <Txt weight="semibold" numberOfLines={1} className="shrink">{engineName}</Txt>
          <ChevronDown size={18} color={colors.muted} />
        </Pressable>
        <View className="flex-1" />
        {iconButton(ScrollText, `${t.chat.prompt}: ${findPrompt(promptId).name}`, () => setSheet('prompt'))}
        {messages.length ? iconButton(FileDown, t.chat.exportPdf, () => void exportPdf(), busy || exporting) : null}
        {messages.length ? iconButton(MessageSquarePlus, t.chat.newChat, () => open(null), busy) : null}
      </View>
      {fault ? <Txt tone="danger" className="px-4 pb-2">{t.history.fault}</Txt> : null}

      <FlatList
        ref={list}
        className="flex-1"
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={({ item, index }) => <MessageView message={item} last={index === messages.length - 1} onChooseModel={() => setSheet('engine')} />}
        ListEmptyComponent={
          <View className="flex-1 justify-center gap-5 py-6">
            <View className="gap-2">
              <Txt heading size="title" weight="bold">{t.chat.title}</Txt>
              <Txt tone="muted">{t.chat.intro}</Txt>
            </View>
            <View className="gap-2">
              {t.chat.examples.map((example) => (
                <Pressable key={example} accessibilityRole="button" accessibilityLabel={example} onPress={() => submit(example)} className="min-h-[52px] flex-row items-center gap-3 rounded-xl bg-surface px-4 py-3 active:bg-raised">
                  <Search size={18} color={colors.accent} />
                  <Txt className="flex-1">{example}</Txt>
                </Pressable>
              ))}
            </View>
            {installed.length ? null : <Button variant="ghost" icon={Cpu} label={t.chat.getModels} onPress={() => go('/models')} />}
          </View>
        }
        contentContainerStyle={{ ...column, flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, gap: 24 }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={8}
        onContentSizeChange={follow}
        onLayout={follow}
        scrollEventThrottle={32}
        onScroll={({ nativeEvent: e }) => {
          // Só um movimento para cima solta o acompanhamento: o conteúdo que cresce também gera este evento.
          const y = e.contentOffset.y;
          if (y + e.layoutMeasurement.height > e.contentSize.height - 80) atEnd.current = true;
          else if (y < lastY.current - 4) atEnd.current = false;
          lastY.current = y;
        }}
      />

      <View className="gap-2 border-t border-line px-3 pb-2 pt-2" style={column}>
        {image ? (
          <View className="gap-1">
            <View className="flex-row items-center gap-3">
              <Image source={{ uri: image }} accessibilityLabel={t.image.selected} style={{ width: 52, height: 52, borderRadius: 8 }} />
              <Txt tone="muted" className="flex-1">{t.chat.imageSent}</Txt>
              {iconButton(X, t.common.cancel, drop)}
            </View>
            {engine === 'gemini' ? <Checkbox label={t.chat.shareText} checked={share} onChange={setShare} /> : null}
          </View>
        ) : null}
        <View className="flex-row items-end gap-1 rounded-2xl border border-line bg-surface p-1">
          {iconButton(ImageIcon, t.chat.attach, () => setSheet('image'), busy)}
          <Pressable
            accessibilityRole="switch" accessibilityState={{ checked: chatWeb }} accessibilityLabel={t.chat.web}
            onPress={() => { set({ chatWeb: !chatWeb }); toast(chatWeb ? t.chat.webOff : t.chat.webOn); }}
            className={`h-12 w-12 items-center justify-center rounded-full ${chatWeb ? 'bg-raised' : ''}`}
          >
            <Globe size={22} color={chatWeb ? colors.accent : colors.muted} />
          </Pressable>
          <TextInput
            accessibilityLabel={t.chat.placeholder} placeholder={t.chat.placeholder} placeholderTextColor={colors.muted} selectionColor={colors.accent} keyboardAppearance={theme}
            value={text} onChangeText={setText} multiline maxLength={12_000} textAlignVertical="center"
            className="min-h-[48px] flex-1 px-2 py-3 font-sans text-body text-ink" style={{ maxHeight: 150 }}
          />
          <Pressable
            accessibilityRole="button" accessibilityLabel={busy ? t.chat.stop : t.chat.send} accessibilityState={{ disabled: !busy && !can }} disabled={!busy && !can}
            onPress={busy ? stop : () => submit()} className={`h-12 w-12 items-center justify-center rounded-xl ${busy || can ? 'bg-accent active:opacity-80' : 'bg-raised'}`}
          >
            {busy ? <Square size={18} color={colors['on-accent']} fill={colors['on-accent']} /> : <ArrowUp size={22} color={can ? colors['on-accent'] : colors.muted} />}
          </Pressable>
        </View>
        {engine === 'gemini' ? <Txt size="caption" tone="muted" className="px-1">{t.chat.cloudNotice}</Txt> : null}
      </View>

      <BottomSheet visible={sheet === 'engine'} title={t.chat.engine} onClose={() => setSheet(null)}>
        <Rows>
          {installed.map((m) => (
            <Row key={m.file} icon={Cpu} title={m.name} detail={`${m.quant}, ${formatSize(m.size, locale)}. ${t.chat.localDetail}`} right={engine === m.file ? <Check size={20} color={colors.accent} /> : <View />} onPress={() => { setEngine(m.file); setSheet(null); }} />
          ))}
          <Row icon={Globe} title="Gemini" detail={geminiReady ? t.chat.geminiDetail : t.chat.geminiMissing} right={engine === 'gemini' ? <Check size={20} color={colors.accent} /> : geminiReady ? <View /> : undefined} onPress={() => { if (!geminiReady) return go('/settings'); setEngine('gemini'); setSheet(null); }} />
          <Row icon={Search} title={t.chat.none} detail={t.chat.noneDetail} right={engine === 'none' ? <Check size={20} color={colors.accent} /> : <View />} onPress={() => { setEngine('none'); setSheet(null); }} />
        </Rows>
        <Button variant="secondary" label={t.chat.getModels} onPress={() => go('/models')} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'prompt'} title={t.chat.prompt} onClose={() => setSheet(null)}>
        <Rows>
          {listPrompts(custom, lang).map((p) => (
            <Row key={p.id} icon={ScrollText} title={p.name} detail={p.content || t.prompts.none} right={p.id === promptId ? <Check size={20} color={colors.accent} /> : <View />} onPress={() => { setPrompt(p.id); setSheet(null); }} />
          ))}
        </Rows>
        <Button variant="secondary" label={t.chat.managePrompts} onPress={() => go('/prompts')} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'image'} title={t.chat.attach} onClose={() => setSheet(null)}>
        <Button variant="secondary" icon={Camera} label={t.image.camera} onPress={() => void attach('camera')} />
        <Button variant="secondary" icon={Images} label={t.image.gallery} onPress={() => void attach('gallery')} />
      </BottomSheet>
    </KeyboardAvoidingView>
  );
}
