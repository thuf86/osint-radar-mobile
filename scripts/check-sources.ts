/** Consulta de verdade cada fonte pública do chat. Mostra quem está fora do ar ou mudou, sem reprovar a compilação. */
import { pt } from '../src/i18n/pt.ts';
import { cnpjTool, cveTool, domainTool, ipTool, wikipedia } from '../src/services/lookups.ts';

const c = { t: pt, lang: 'pt' as const, locale: 'pt-BR' };
const show = (r: unknown): void => console.log(JSON.stringify(r).slice(0, 700));
show(await domainTool('example.com', c));
show(await domainTool('registro.br', c));
for (const ip of ['8.8.8.8', '200.160.2.3', '193.0.6.139', '1.1.1.1', '2001:4860:4860::8888']) show(await ipTool(ip, c));
show(await cveTool('CVE-2021-44228', c));
show(await cnpjTool('00394460005887', c));
show(await wikipedia('marco civil da internet', 'pt').catch(String));
for (const url of ['https://rdap.org/ip/8.8.8.8', 'https://rdap.arin.net/registry/ip/8.8.8.8', 'https://rdap.arin.net/registry/ip/200.160.2.3', 'https://rdap.arin.net/registry/ip/1.1.1.1', 'https://rdap.registro.br/ip/200.160.2.3', 'https://rdap.db.ripe.net/ip/8.8.8.8']) {
  for (const agent of ['node', 'okhttp/4.12.0']) {
    const r = await fetch(url, { headers: { 'user-agent': agent } }).catch((e: unknown) => String(e));
    console.log(agent, url, typeof r === 'string' ? r : `${r.status} ${r.url} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 90)}`);
  }
}
