import { parseMarkdown, type Inline } from './markdown.ts';

export interface ReportHtmlInput {
  title: string;
  target: string;
  meta: string[];
  facts: [string, string][];
  markdown: string;
  sourcesTitle: string;
  sources: { title: string; url: string; domain: string }[];
  footer: string;
  lang: string;
}

export const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const inline = (nodes: Inline[]): string =>
  nodes
    .map((n) => {
      if (n.type === 'cite') return `<sup>[${n.n}]</sup>`;
      const t = escapeHtml(n.text);
      if (n.type === 'link') return `${t} (${escapeHtml(n.url)})`;
      return n.type === 'bold' ? `<strong>${t}</strong>` : n.type === 'code' ? `<code>${t}</code>` : t;
    })
    .join('');

/** Todo texto vem de terceiros ou da IA, então tudo é escapado antes de virar HTML. */
export function buildReportHtml(r: ReportHtmlInput): string {
  const body = parseMarkdown(r.markdown)
    .map((b) => {
      if (b.type === 'heading') return `<h2>${inline(b.content)}</h2>`;
      if (b.type === 'code') return `<pre>${escapeHtml(b.text)}</pre>`;
      if (b.type === 'table') return `<table>${b.rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</table>`;
      if (b.type === 'item') return `<p class="item"><span>${b.marker}</span><span>${inline(b.content)}</span></p>`;
      return `<p>${inline(b.content)}</p>`;
    })
    .join('');
  const facts = r.facts.map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(v)}</td></tr>`).join('');
  const sources = r.sources
    .map((s) => `<li>${escapeHtml(s.title)}<br><small>${escapeHtml(s.domain)}<br>${escapeHtml(s.url)}</small></li>`)
    .join('');
  return `<!DOCTYPE html><html lang="${escapeHtml(r.lang)}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
@page { margin: 18mm 16mm }
body { font: 11pt/1.5 sans-serif; color: #0F172A; margin: 0 }
header { border-bottom: 2px solid #0B6E86; padding-bottom: 10px; margin-bottom: 16px }
h1 { font-size: 19pt; margin: 0 } .target { font: 13pt monospace; margin: 4px 0; overflow-wrap: anywhere }
small, .meta, footer { color: #4A5A70; font-size: 9pt } h2 { font-size: 13pt; margin: 18px 0 6px; break-after: avoid }
p { margin: 0 0 8px } .item { display: flex; gap: 8px } li { margin-bottom: 8px; break-inside: avoid; overflow-wrap: anywhere }
table { border-collapse: collapse; width: 100%; margin-bottom: 8px } th, td { text-align: left; padding: 5px 8px 5px 0; border-bottom: 1px solid #C9D4E1; vertical-align: top }
pre { white-space: pre-wrap; overflow-wrap: anywhere; font: 9pt/1.45 monospace; background: #F3F6FA; padding: 8px }
th { width: 38%; font-weight: normal; color: #4A5A70 } footer { margin-top: 24px; border-top: 1px solid #C9D4E1; padding-top: 8px }
</style></head><body><header><h1>${escapeHtml(r.title)}</h1><div class="target">${escapeHtml(r.target)}</div>
<div class="meta">${r.meta.map(escapeHtml).join('<br>')}</div></header>
${facts ? `<table>${facts}</table>` : ''}${body}
${sources ? `<h2>${escapeHtml(r.sourcesTitle)}</h2><ol>${sources}</ol>` : ''}
<footer>${escapeHtml(r.footer)}</footer></body></html>`;
}
