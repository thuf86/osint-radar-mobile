# Verificação — Mobile 1.0.0

## Resultados
- npm run typecheck: aprovado (também sem cache .expo).
- npm test: 11 testes aprovados, incluindo plano numérico com número fictício reservado, remoção de identificadores para persistência, fallback Gemini 503, sem repetição após 429, restrição de fontes a HTTPS e domínios oficiais, escape HTML para PDF, tradução e contrastes.
- npx expo prebuild --platform android --clean --no-install: aprovado.
- npx expo export --platform android: bundle Hermes Android exportado; não equivale a APK.
- npx expo export --platform web: exportado para verificação de UI.
- Navegação automatizada Chromium, viewport 390×844: aceite, painel, análise local de número fictício, resultado, histórico, ajustes, tema claro/escuro e referência oficial Docker. Sem erros JavaScript, requisições externas ou overflow horizontal no fluxo sem chaves.
- Manifesto gerado: package distinto, backup Android desabilitado, HTTPS exclusivo no release, permissões sensíveis de telefone/contatos/SMS/localização removidas. SQLCipher habilitado no plugin Expo. Assinatura de release leva dados de keystore do usuário, não a chave debug do template.

## Pendências transparentes
- O ambiente não instalou os componentes Android: SDK Manager não conseguiu carregar os manifestos de repositório; download por Java do Gradle retornou Connection refused. Sem APK assinado para instalar.
- O script PowerShell foi revisado, mas não executado no Windows neste ambiente Linux. Execute no Windows com Node/JDK e internet; guarde a assinatura.
- Serviços reais Gemini, Google Search, Brave e Vision dependem das credenciais/plano do usuário; os testes de fallback/rede usam respostas controladas, não chaves reais.
- Teste Android em aparelho: instalação e abertura offline; galeria/câmera e OCR de documento sintético; biometria e retorno do background; histórico cifrado com reinício, remoção e falha controlada; exportação PDF; testes de cada API opcional.
- As imagens abaixo são capturas de prévia Web em dimensões móveis, não prova de execução no Android: 01-painel.png, 02-resultado.png, 03-ajustes.png.
