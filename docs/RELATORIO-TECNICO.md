# Relatório técnico: OSINT Radar Mobile 1.2.0

Situação em 29/12/2026: **APK de release compilado, assinado e validado.** As seções das versões 1.1.0 e 1.0.0 ficam no fim.

## APKs

| | ARM64 (recomendado) | Universal |
|---|---|---|
| Arquivo | `OSINT-Radar-Mobile-v1.2.0.apk` | `OSINT-Radar-Mobile-v1.2.0-universal.apk` |
| Tamanho | 134.201.278 bytes (128,0 MB) | 214.325.340 bytes (204,4 MB) |
| SHA-256 | `b9ad79513a9beb3467895847def1c6b8997eafff03c8ace89a31480fa7679020` | `5651c0ddc74da2eb2053acae23ab118273b91993f1acaa52d38abaf1a721e9c4` |

- Versão 1.2.0, código 4, mesmo pacote, mesma chave e mesmas permissões da 1.1.0: instala por cima.
- Assinatura v2 e v3. Certificado SHA-256: `8ef916644f1bd323a2ab0c69a6074adea9ff5dbdb9a3999658b1f64a96164247`. Bibliotecas alinhadas a 16 KB.

## O que entrou

- **Bases públicas no chat:** empresas punidas (Portal da Transparência: CEIS, CNEP, CEPIM e leniência), contratos e licitações (PNCP), diários oficiais (Querido Diário), processo pelo número (DataJud), certificados (Cert Spotter) e falhas exploradas (CISA, com cópia no aparelho).
- **Vazamentos:** senha, serviço e o próprio e-mail, pelo Have I Been Pwned. A senha não sai do aparelho: só 5 caracteres do SHA-1. O e-mail exige chave paga e confirmação de que a pessoa pode consultá-lo.
- **Minhas bases:** arquivos CSV, TXT e JSON adicionados pela pessoa, em banco SQLCipher próprio. A triagem retira CPF, documento, nascimento, telefone e e-mail, e recusa senhas, cartões e cadastro de pessoas.
- Nenhuma função da 1.1.0 foi retirada.

## Falhas encontradas nos testes e corrigidas

| Falha | Correção |
|---|---|
| O Android entregava um código no lugar do nome do arquivo. A importação de GGUF da 1.1.0 recusaria qualquer arquivo | Nome e tamanho lidos do sistema, no módulo próprio |
| O PNCP derruba conexões com frequência | Novas tentativas e, se falhar, botão para a mesma pesquisa no site oficial |
| Busca em diários trazia palavras soltas de páginas diferentes | Palavras próximas primeiro |

## Testes da 1.2.0

| Verificação | Resultado |
|---|---|
| Typecheck, testes automáticos, `npm audit`, Expo Doctor | aprovado; 58 de 58; 0; 21 de 21 |
| Android 14, teste completo | 33 de 33 |
| Android 14, animações ligadas | aprovado |
| Android 14, instalação por cima da 1.1.0 | aprovado; histórico cifrado mantido |
| Android 8 e Android 16 (páginas de 16 KB), fluxo básico | 7 de 7 em cada |
| DataJud com a chave pública do CNJ | respondeu, em teste fora do aparelho |

**Não testado:** celular físico; Portal da Transparência, Have I Been Pwned por e-mail, Gemini e Brave com chave válida; modelos de 2B ou mais; digital e rosto. A importação de GGUF foi testada com um arquivo sintético, que não é um modelo de verdade.

## Limitações da 1.2.0

- A triagem das bases usa nomes de coluna e amostra do conteúdo, e pode errar nos dois sentidos.
- Planilha do Excel precisa ser salva como CSV.
- PNCP e Querido Diário são lentos e às vezes não respondem.
- Não constar nas listas de punição não prova regularidade em estados e municípios.

---

# Versão 1.1.0

Situação em 28/12/2026: **APK de release compilado, assinado e validado.** Compilação no GitHub Actions, assinatura fora dele. As seções sobre a 1.0.0 ficam no fim.

## APKs

| | ARM64 (recomendado) | Universal |
|---|---|---|
| Arquivo | `OSINT-Radar-Mobile-v1.1.0.apk` | `OSINT-Radar-Mobile-v1.1.0-universal.apk` |
| Tamanho | 134.078.398 bytes (127,9 MB) | 214.194.268 bytes (204,3 MB) |
| Arquiteturas | arm64-v8a | arm64-v8a, x86_64 |
| SHA-256 | `dbcd5848fca3247487cdcb2119ca85953ad8ff15ad7ce15f1b8d4fc2b49ff9dd` | `5dcc33eaca7f96e233bc0fded057107f65ffffc3ba61a2f7b99663b7c0791a65` |

- Versão 1.1.0, código 3, mesmo pacote e mesma chave da 1.0.0: instala por cima.
- Android 7.0 (API 24) ou superior, só 64 bits; alvo API 36. Bibliotecas alinhadas a 16 KB.
- Assinatura v2 e v3. Certificado SHA-256: `8ef916644f1bd323a2ab0c69a6074adea9ff5dbdb9a3999658b1f64a96164247`.
- Permissões: as mesmas da 1.0.0 (câmera, internet, estado da rede e biometria).
- O tamanho dobrou por causa da llama.cpp, em quatro variantes para processadores diferentes.

## O que entrou

- **Chat** como tela inicial. As consultas são escolhidas por regras, não pelo modelo: funcionam igual com qualquer modelo ou sem nenhum. O modelo só escreve, com os resultados numerados como contexto.
- **Consultas:** domínio (RDAP do registro oficial, DNS, Internet Archive), IP (RDAP), CNPJ (BrasilAPI, com Minha Receita de reserva), CVE (NVD) e web (Brave; Google pelo Gemini; Wikipédia sem chave). Titular de domínio, sócios e CPF nunca são lidos.
- **Modelos no aparelho:** llama.rn 0.13.1, só processador. Catálogo, busca no Hugging Face e importação de GGUF; veredito de memória, espaço e formato antes de baixar; SHA-256 conferido.
- **System prompts:** quatro prontos, mais a opção sem nenhum, e os criados pela pessoa. O app acrescenta só a data e, quando há consulta, os dados dela.
- **Conversas:** temporárias por padrão; guardadas em SQLCipher se a pessoa ativar. Copiar, parar, gerar de novo e PDF.
- **Privacidade:** telefone, e-mail e CPF são ocultados antes do Gemini e nunca viram busca. Texto lido de imagem e respostas de modelo local não vão para a nuvem.

## Falhas encontradas nos testes e corrigidas

| Falha | Correção |
|---|---|
| `rdap.org` recusava consultas (403) | Consulta direta aos registros oficiais, pela lista da IANA |
| Wikipédia recusava o nome genérico da biblioteca de rede do Android (403) | O app se identifica |
| BrasilAPI recusa algumas redes (403) | Segunda fonte com a mesma base |
| Teclado continuava aberto e cobria a resposta | Fecha ao enviar |
| Alerta novo no `node-forge`, ferramenta de compilação | Atualizado; `npm audit` em 0 |

## Testes da 1.1.0

| Verificação | Resultado |
|---|---|
| Typecheck, testes automáticos, `npm audit`, Expo Doctor | aprovado; 44 de 44; 0; 21 de 21 |
| As 7 sugestões de modelo no Hugging Face | existem, abertas e com tamanho conferido |
| Android 14, teste completo | 28 de 30 (veja abaixo) |
| Android 14, animações ligadas: aceite e gravação de chave | aprovado |
| Android 14, instalação por cima da 1.0.0 | aprovado; histórico cifrado mantido |
| Android 8 e Android 16 (páginas de 16 KB), fluxo básico | 7 de 7 em cada |

No teste completo, o Qwen 3.5 0.8B sem censura foi baixado, conferido, usado em modo avião e apagado. As duas reprovações foram do roteiro de teste, não do app:

- **Teclado:** nessa rodada o teclado do emulador não abriu. O mesmo passo foi aprovado no Android 8 e no 16.
- **Botão Parar:** o system prompt do passo anterior fez o modelo responder uma palavra, e não havia o que parar. O passo foi aprovado na rodada anterior, com o Qwen comum. Depois da entrega o roteiro foi corrigido, mas não foi executado de novo.

**Não testado:** celular físico, modelos de 2B ou mais, importação de GGUF, Gemini e Brave com chave válida, digital e rosto. A velocidade no emulador (6 a 17 tokens por segundo no 0.8B) não serve de previsão para um celular.

## Limitações da 1.1.0

- O veredito de memória é uma estimativa; com muitos apps abertos, um modelo "pesado" pode não abrir.
- Modelos pequenos erram e inventam. Os cartões de consulta são a informação confiável.
- Pedidos ao Hugging Face e às fontes revelam a elas o endereço de rede do aparelho.

---

# Versão 1.0.0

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
