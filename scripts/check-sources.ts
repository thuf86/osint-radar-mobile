/** Consulta de verdade cada fonte pública do chat. Mostra quem está fora do ar ou mudou, sem reprovar a compilação. */
import { pt } from '../src/i18n/pt.ts';
import { cnpjTool, cveTool, domainTool, ipTool, wikipedia } from '../src/services/lookups.ts';

const c = { t: pt, lang: 'pt' as const, locale: 'pt-BR' };
const show = (r: unknown): void => console.log(JSON.stringify(r).slice(0, 700));
show(await domainTool('example.com', c));
show(await domainTool('registro.br', c));
for (const ip of ['8.8.8.8', '200.160.2.3', '193.0.6.139', '1.1.1.1', '2001:4860:4860::8888']) show(await ipTool(ip, c));
show(await cveTool('CVE-2021-44228', c));
show(await cnpjTool('00000000000191', c));
show(await wikipedia('marco civil da internet', 'pt').catch(String));
// Quando algo falha acima, isto diz se foi o serviço ou a rede de onde o teste roda.
for (const url of ['https://brasilapi.com.br/api/cnpj/v1/00000000000191', 'https://minhareceita.org/00000000000191', 'https://data.iana.org/rdap/dns.json']) {
  const r = await fetch(url).catch((e: unknown) => String(e));
  console.log('http', url, typeof r === 'string' ? r : `${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 160)}`);
}
for (const agent of ['okhttp/4.12.0', 'OSINTRadarMobile/1.1 (Android; com.osintradar.mobile.independent)']) {
  const r = await fetch('https://pt.wikipedia.org/w/api.php?action=query&format=json&list=search&srsearch=dns', { headers: { 'user-agent': agent } });
  console.log('http wikipedia', agent, r.status, (await r.text()).slice(0, 160));
}
