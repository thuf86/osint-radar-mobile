/** Subconjunto de Markdown que relatórios e respostas de modelos usam. Um só parser alimenta a tela e o PDF. */
export type Inline = { type: 'text' | 'bold' | 'code'; text: string } | { type: 'cite'; n: number } | { type: 'link'; text: string; url: string };
export type Block =
  | { type: 'heading'; content: Inline[] }
  | { type: 'paragraph'; content: Inline[] }
  | { type: 'item'; marker: string; content: Inline[] }
  | { type: 'code'; text: string }
  | { type: 'table'; rows: Inline[][][] };

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[(\d+(?:\s*,\s*\d+)*)\](?!\()|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ type: 'text', text: text.slice(last, m.index) });
    if (m[1]) out.push({ type: 'bold', text: m[1] });
    else if (m[2]) out.push({ type: 'code', text: m[2] });
    else if (m[3]) for (const n of m[3].split(',')) out.push({ type: 'cite', n: Number(n) });
    else if (m[4]) out.push({ type: 'link', text: m[4], url: m[5]! });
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
  let code: string[] | null = null;
  const closeCode = (): void => { if (code) blocks.push({ type: 'code', text: code.join('\n') }); code = null; };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      if (code) closeCode();
      else { flush(); code = []; }
      continue;
    }
    if (code) { code.push(raw); continue; }
    if (/^([-*_])(?:\s*\1){2,}$/.test(line)) { flush(); continue; }
    if (/^\|.*\|$/.test(line)) {
      flush();
      if (/^[|\s:-]+$/.test(line)) continue;
      const row = line.slice(1, -1).split('|').map((cell) => parseInline(cell.trim()));
      const previous = blocks.at(-1);
      if (previous?.type === 'table') previous.rows.push(row);
      else blocks.push({ type: 'table', rows: [row] });
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const item = /^(?:([-*•])|(\d+)[.)])\s+(.+)$/.exec(line);
    if (!line) flush();
    else if (heading) { flush(); blocks.push({ type: 'heading', content: parseInline(heading[1]!.replace(/\*\*/g, '')) }); }
    else if (item) { flush(); blocks.push({ type: 'item', marker: item[2] ? `${item[2]}.` : '•', content: parseInline(item[3]!) }); }
    else paragraph.push(line);
  }
  flush();
  closeCode();
  return blocks;
}
