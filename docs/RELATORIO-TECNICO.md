# Relatório técnico: OSINT Radar Mobile 1.0.0

Situação em 25/12/2026: **código corrigido e testado no computador. APK ainda não gerado.** O ambiente de trabalho não alcança o Android SDK nem o Maven; a compilação foi preparada para o GitHub Actions e ainda não rodou lá.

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

## Privacidade e segurança

- **Telemetria do ML Kit:** a biblioteca traz um serviço que envia estatísticas ao Google. Foi removido do manifesto.
- **Cópia entre aparelhos:** `allowBackup=false` não a impede no Android 12+. Regras novas excluem todos os dados.
- **Apps recentes:** a miniatura da tela é desativada no Android 13+.
- **Permissões removidas:** vibração, leitura de fotos e as já bloqueadas. Devem restar câmera, internet, estado da rede e biometria; a lista final será conferida no APK.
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
| `npm ci` e `npm audit` | aprovado, 0 vulnerabilidades |
| `npm run typecheck` | aprovado |
| `npm test` | 22 de 22 (eram 11) |
| Expo Doctor | 19 de 21; as 2 restantes exigem acesso a servidores da Expo, bloqueado aqui |
| Expo Prebuild e manifesto | aprovado |
| Exportação do bundle Android | aprovada |
| Navegação na prévia web, tela de celular | sem erros de JavaScript e sem conexões externas |
| Gradle, assinatura, emulador | **não executados** |
| Celular físico | **não executado** |
| APIs reais | **não executadas**; os testes usam respostas controladas |

`tests/e2e/run.py` está pronto para conferir em emulador: OCR sem internet, câmera, PDF, banco cifrado, bloqueio por PIN, chaves e exclusão. Digital e rosto só podem ser confirmados em aparelho real.

## Limitações

- O OCR lê só alfabeto latino e pode errar.
- O tipo de linha vem do plano de numeração; portabilidade e titularidade não são consultadas.
- O bloqueio protege a interface. Em aparelho com root, os ajustes não sigilosos podem ser alterados.
