/** Subconjunto de Markdown que o relatório usa. Um só parser alimenta a tela e o PDF. */
export type Inline = { type: 'text' | 'bold' | 'code'; text: string } | { type: 'cite'; n: number };
export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'item'; marker: string; content: Inline[] };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    if (m[1]) out.push({ type: 'bold', text: m[1] });
    else if (m[2]) out.push({ type: 'code', text: m[2] });
    else if (m[3]) for (const n of m[3].split(',')) out.push({ type: 'cite', n: Number(n) });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

export function parseMarkdown(md: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = (): void => {
    if (paragraph.length) blocks.push({ type: 'paragraph', content: parseInline(paragraph.join(' ')) });
    paragraph = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const item = /^(?:([-*•])|(\d+)[.)])\s+(.+)$/.exec(line);
    if (!line) flush();
    else if (heading) { flush(); blocks.push({ type: 'heading', content: parseInline(heading[1]!.replace(/\*\*/g, '')) }); }
    else if (item) { flush(); blocks.push({ type: 'item', marker: item[2] ? `${item[2]}.` : '•', content: parseInline(item[3]!) }); }
    else paragraph.push(line);
  }
  flush();
  return blocks;
}
