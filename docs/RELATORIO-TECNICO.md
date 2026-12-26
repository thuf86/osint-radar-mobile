# Relatório técnico: OSINT Radar Mobile 1.0.0

Situação em 26/12/2026: **APK de release compilado, assinado e validado.** Compilação no GitHub Actions, assinatura fora dele.

## APKs

| | ARM64 (recomendado) | Universal |
|---|---|---|
| Arquivo | `OSINT-Radar-Mobile-v1.0.0.apk` | `OSINT-Radar-Mobile-v1.0.0-universal.apk` |
| Tamanho | 65.211.626 bytes (62,2 MB) | 133.635.143 bytes (127,4 MB) |
| Arquiteturas | arm64-v8a | arm64-v8a, armeabi-v7a, x86_64 |
| SHA-256 | `a13a2b129fa678bf06bb09ee3accc835132d20b379bf43e0e6c310964fafc26a` | `6a904764622ae8f21b9167d775d6b1caed5af37bd44a228c26e4d97bd471a7c0` |

- Pacote `com.osintradar.mobile.independent`, versão 1.0.0, código 2 (o código 1 foi a primeira entrega, com os botões que falhavam).
- Android 7.0 (API 24) ou superior; alvo API 36. Bibliotecas alinhadas a 16 KB.
- Assinatura v2 e v3, RSA de 4096 bits. Certificado SHA-256: `8ef916644f1bd323a2ab0c69a6074adea9ff5dbdb9a3999658b1f64a96164247`.
- Permissões finais: câmera, internet, estado da rede e biometria (duas entradas, uma para Androids antigos). Não é depurável; tráfego sem HTTPS bloqueado.

## Arquitetura

React Native 0.86.3, Expo SDK 57, Hermes, expo-router. Android 24 a 36, NDK 27.1, Gradle 9.3.1, AGP 8.12. Tudo roda no aparelho; as únicas conexões são HTTPS para `generativelanguage.googleapis.com`, `vision.googleapis.com` e `api.search.brave.com`, e só com chave cadastrada.

## Falhas encontradas e corrigidas

| Falha | Efeito | Correção |
|---|---|---|
| Apagar um banco inexistente era tratado como erro | "Apagar histórico e chaves" parava no meio e **deixava as chaves de API no aparelho** de quem nunca ativou o histórico cifrado | Caso tratado; cada item é apagado mesmo que outro falhe |
| Busca do Google comparava o endereço de redirecionamento com o domínio oficial | Nenhum resultado era aceito; a integração gastava cota e nunca aparecia | Aceita o link pelo site informado pelo Google |
| Sugestões de pesquisa do Google nunca eram exibidas | Descumpria a exibição exigida pelo Google | Exibidas junto dos resultados |
| Limite de 1200 tokens incluía o raciocínio do modelo | Resposta do Gemini podia vir vazia ou cortada | Limite de 4096 e aviso próprio |
| Segunda exportação do mesmo PDF | Falhava ao renomear por cima do arquivo anterior | Arquivo anterior é substituído |
| Nome do país dependia de `Intl.DisplayNames`, ausente no Hermes | No Android apareceria "BR", não "Brasil" | Tabela própria com 245 regiões |
| Link malformado em `osintradar-mobile://` | Podia travar ou derrubar o app (`decode-uri-component` vulnerável) | Versão corrigida em `vendor/` |
| Chave inválida: o Google responde 400 e a Brave 422 | Mostrava "HTTP_400", sem explicação | Todos os erros têm mensagem em português; 401 e 403 separados |
| Foto que levasse mais de 1 minuto com o bloqueio ativo | O app bloqueava e perdia a foto | Prazo de 5 minutos para câmera, galeria e compartilhamento |
| Bloqueio ativo e PIN do aparelho removido | Tela travada sem explicação | Continua bloqueado e explica o que fazer |
| Chave do banco perdida | Histórico cifrado nunca mais funcionava | O arquivo ilegível é descartado e um novo é criado |
| Aviso de erro atrás da janela de ajustes | Mensagem quase invisível | Mensagem dentro da janela |

## Falhas relatadas em celular real (Samsung), na primeira entrega

"Continuar" não trocava de tela, embora o aceite fosse gravado, e "Salvar" não respondia na tela da chave.

**Causa provável, não confirmada:** a biblioteca Reanimated 4.5.1. Há relatos públicos de animações contínuas que impedem a tela de se atualizar no React Native novo e de botões que não respondem em aparelhos Samsung. O defeito **não se reproduziu em emulador**, nem com animações ligadas e toque com movimento.

**Correção:** o app deixou de usar a Reanimated nas próprias telas; o radar usa a animação nativa do React Native, que não disputa a atualização da tela; a janela inferior usa só a animação do sistema; a troca de telas ficou sem animação.

Também a pedido: seleção de uma, várias ou todas as finalidades, e botão para abrir o site de cada API.

## Privacidade e segurança

- **Telemetria do ML Kit:** a biblioteca traz um serviço que envia estatísticas ao Google. O destino foi removido do manifesto; no emulador, a biblioteca registrou que ele não existe e a fila ficou com 0 registros.
- **Cópia entre aparelhos:** `allowBackup=false` não a impede no Android 12+. Regras novas excluem todos os dados.
- **Apps recentes:** a miniatura da tela é desativada no Android 13+.
- **Permissões removidas:** vibração, leitura de fotos e as já bloqueadas. A lista final está na seção APKs.
- **Dependências:** de 11 alertas do `npm audit` para 0.
- **Sem chave de assinatura no GitHub:** o APK sai de lá sem assinatura.

## Melhorias

- Código do JavaScript 36% menor (7,5 para 4,8 MB), por incluir só os ícones usados.
- Textos do antigo Desktop removidos (conta, servidor, auditoria, planos).
- Modelo que de fato respondeu aparece na tela e no PDF; sugestões de modelos em Ajustes.
- Modelo reserva trocado para `gemini-3.5-flash-lite`, substituto indicado pelo Google. O padrão continua `gemini-2.5-flash`.
- Um APK por arquitetura e um universal.

## Testes

| Verificação | Resultado |
|---|---|
| `npm ci`, `npm audit` | aprovado, 0 vulnerabilidades conhecidas |
| `npm run typecheck`, `npm test` | aprovado, 22 de 22 (eram 11) |
| Expo Doctor e versões do SDK | aprovado, no GitHub |
| Prebuild, bundle e Gradle de release | aprovado |
| Assinatura (`apksigner verify`) e alinhamento (`zipalign -c -P 16`) | aprovado |

### Emulador, com o APK de release compilado (dados sintéticos)

| Aparelho virtual | Resultado |
|---|---|
| Android 14, sem Google Play, teste completo | 21 de 21 |
| Android 14, animações ligadas: aceite e gravação de chave | aprovado |
| Android 8, fluxo básico | 5 de 5 |
| Android 16, páginas de memória de 16 KB, fluxo básico | 5 de 5 |

O teste completo cobre, com o aparelho em modo avião quando se aplica: abertura sem servidor, aceite, telefone, PDF exportado duas vezes e lido, exclusão do histórico, perfis, OCR pela galeria (GPS e fabricante ausentes na cópia), câmera, chave cifrada e fora do log, recusa de chave falsa pelo Gemini e pela Brave, sites das APIs, catálogo local, banco cifrado após reinício, bloqueio por PIN (cancelar e abrir por link mantêm bloqueado; pede de novo após 1 minuto), temas, exclusão de chaves e banco, e links malformados.

Em duas rodadas anteriores o emulador do Android 14 congelou por inteiro depois do passo que abre quatro sites no navegador. Com esse passo no fim, a bateria terminou.

O emulador usa o APK universal com chave de teste; o ARM64 sai da mesma compilação, mas não roda nele.

**Não testado:** digital e rosto (só PIN), celular físico além do uso relatado acima, e APIs com chave válida. Com chave falsa, o Gemini e a Brave foram chamados de verdade e a recusa foi tratada.

## Limitações

- O OCR lê só alfabeto latino e pode errar.
- O tipo de linha vem do plano de numeração; portabilidade e titularidade não são consultadas.
- O bloqueio protege a interface. Em aparelho com root, os ajustes não sigilosos podem ser alterados.
- O Google restringiu o `gemini-2.5-flash`; contas novas podem receber 404 e cair no modelo reserva.
- Com navegação por três botões e aparelho em tema claro, a barra do sistema pode aparecer clara sob o tema escuro do app.
- O APK guarda, sem uso, o IP interno da máquina que compilou, gravado pelo React Native.

## Atualização futura

Veja "Atualizar o app" no README e o guia da chave. Os APKs sem assinatura ficam como rascunho de release no repositório privado; apague os antigos quando quiser.
