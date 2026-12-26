import { Text, type TextProps } from 'react-native';

const sizes = { caption: 'text-caption', body: 'text-body', lead: 'text-lead', title: 'text-title', display: 'text-display' };
const tones = {
  ink: 'text-ink', muted: 'text-muted', accent: 'text-accent', 'on-accent': 'text-on-accent', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger',
};
const weights = { regular: 'font-sans', medium: 'font-medium', semibold: 'font-semibold', bold: 'font-bold', mono: 'font-mono' };

export type Tone = keyof typeof tones;
export interface TxtProps extends TextProps {
  size?: keyof typeof sizes;
  tone?: Tone;
  weight?: keyof typeof weights;
  heading?: boolean;
}

export function Txt({ size = 'body', tone = 'ink', weight = 'regular', heading, className = '', ...props }: TxtProps) {
  return (
    <Text
      accessibilityRole={heading ? 'header' : props.accessibilityRole}
      className={`${sizes[size]} ${tones[tone]} ${weights[weight]} ${className}`}
      {...props}
    />
  );
}
