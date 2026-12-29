const U='OSINTRadarMobile/1.2 (Android; com.osintradar.mobile.independent)';
const go=async(url,o={},n=700)=>{for(const ua of [U,'okhttp/4.12.0']){try{const t0=Date.now();const r=await fetch(url,{...o,headers:{'user-agent':ua,accept:'application/json',...(o.headers||{})},signal:AbortSignal.timeout(40000)});const t=await r.text();console.log('PROBE',r.status,Date.now()-t0+'ms',t.length,ua.slice(0,6),url,'\n   ',t.replace(/\s+/g,' ').slice(0,ua===U?n:80));}catch(e){console.log('PROBE ERR',ua.slice(0,6),url,String(e))}}};
await go('https://pncp.gov.br/api/search/?q=00000000000191&tipos_documento=contrato&ordenacao=-data&pagina=1&tam_pagina=5&status=todos',{},3000);
await go('https://pncp.gov.br/api/search/?q=drones&tipos_documento=edital&ordenacao=-data&pagina=1&tam_pagina=3&status=recebendo_proposta',{},2500);
await go('https://dadosabertos.compras.gov.br/modulo-contratos/1_consultarContratos?pagina=1&tamanhoPagina=10&niFornecedor=00000000000191&dataVigenciaInicialMin=2025-01-01&dataVigenciaInicialMax=2026-12-28',{},2500);
await go('https://api.queridodiario.ok.org.br/gazettes?querystring=%22drones%22&excerpt_size=300&number_of_excerpts=1&size=3&sort_by=descending_date',{},2500);
await go('https://api.certspotter.com/v1/issuances?domain=example.com&include_subdomains=true&expand=dns_names&expand=issuer',{},1200);
await go('https://crt.sh/?q=example.com&output=json&exclude=expired',{},500);
await go('https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',{},900);
await go('https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json',{},300);
await go('https://haveibeenpwned.com/api/v3/breaches?domain=adobe.com',{},1500);
await go('https://haveibeenpwned.com/api/v3/breach/Adobe',{},200);
await go('https://api.pwnedpasswords.com/range/21BD1',{headers:{'Add-Padding':'true'}},200);
await go('https://api.portaldatransparencia.gov.br/api-de-dados/ceis?codigoSancionado=00000000000191&pagina=1',{},300);
await go('https://api.portaldatransparencia.gov.br/v3/api-docs',{},300);
try{const d=await(await fetch('https://api.portaldatransparencia.gov.br/v3/api-docs',{headers:{'user-agent':U}})).json();for(const p of ['/api-de-dados/ceis','/api-de-dados/cnep','/api-de-dados/cepim','/api-de-dados/acordos-leniencia'])console.log('PROBE',p,JSON.stringify(d.paths[p]?.get?.parameters?.map(x=>x.name)));for(const k of Object.keys(d.components.schemas).filter(k=>/ceis|cnep|cepim|leni|sancion|sancao/i.test(k)))console.log('PROBE',k,JSON.stringify(Object.fromEntries(Object.entries(d.components.schemas[k].properties||{}).map(([a,b])=>[a,b.type||b.$ref]))))}catch(e){console.log('PROBE docs',String(e))}
await go('https://datajud-wiki.cnj.jus.br/api-publica/acesso/',{headers:{accept:'text/html'}},200);
const h=await fetch('https://datajud-wiki.cnj.jus.br/api-publica/acesso/',{headers:{'user-agent':U}}).then(r=>r.text()).catch(String);const m=/APIKey\s+([A-Za-z0-9+/=]{30,})/.exec(h);console.log('PROBE chave datajud publicada na wiki:',!!m);
if(m){for(const [tr,q] of [['tjmt',{match_all:{}}],['tst',{match_all:{}}]])await go(`https://api-publica.datajud.cnj.jus.br/api_publica_${tr}/_search`,{method:'POST',headers:{'content-type':'application/json',Authorization:'APIKey '+m[1]},body:JSON.stringify({size:1,query:q})},3000);}
