import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Txt } from './Txt';

interface Props extends TextInputProps {
  label: string;
  hint?: string;
  error?: string;
  mono?: boolean;
}

export function Input({ label, hint, error, mono, ...props }: Props) {
  const { colors, name } = useTheme();
  const [focused, setFocused] = useState(false);
  const border = error ? 'border-danger' : focused ? 'border-accent' : 'border-line';
  return (
    <View className="gap-1.5">
      <Txt size="caption" weight="medium" tone="muted">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        keyboardAppearance={name}
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className={`min-h-[54px] rounded-xl border bg-surface px-4 text-lead text-ink ${mono ? 'font-mono' : 'font-sans'} ${border}`}
        {...props}
      />
      {error ? (
        <Txt size="caption" tone="danger" accessibilityLiveRegion="polite">{error}</Txt>
      ) : hint ? (
        <Txt size="caption" tone="muted">{hint}</Txt>
      ) : null}
    </View>
  );
}
