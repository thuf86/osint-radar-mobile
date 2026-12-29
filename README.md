# OSINT Radar Mobile 1.2.0

Aplicativo Android independente, em React Native e Expo. Depois de instalado, funciona só no celular: sem computador, servidor próprio, Docker, Firebase, Expo Go ou Metro. As APIs externas são opcionais.

Pacote `com.osintradar.mobile.independent` · Android 7.0 (API 24) ou superior · português do Brasil e inglês.

## O que faz

| Recurso | Onde roda | Limite |
|---|---|---|
| **Chat**: conversa e pedidos de pesquisa em texto livre | Modelo no aparelho, Gemini ou só consultas | O app decide as consultas por regras; o modelo só escreve |
| Consultas do chat: domínio, IP, CNPJ, CVE, web | RDAP, DNS, Internet Archive, BrasilAPI ou Minha Receita, NVD, Brave ou Wikipédia | Sem titular de domínio, sócios ou CPF. Telefone, e-mail e CPF nunca viram busca |
| **Bases públicas**: punições, compras públicas, diários oficiais, processo pelo número, certificados, falhas exploradas | Portal da Transparência, PNCP, Querido Diário, DataJud (CNJ), Cert Spotter, CISA | Transparência e DataJud pedem chave gratuita; a lista da CISA fica no aparelho |
| **Vazamentos**: senha, serviço e o próprio e-mail | Have I Been Pwned | Mostra que houve o vazamento, nunca os dados; o e-mail pede chave paga |
| **Minhas bases**: arquivos CSV, TXT e JSON adicionados por você | Banco SQLCipher próprio, no aparelho | Até 25 MB e 100 mil linhas; veja a triagem abaixo |
| **Modelos no aparelho** (GGUF), com e sem censura | No processador do celular, com llama.cpp | Aparelhos de 64 bits; o app diz antes se cada um cabe |
| **System prompts** prontos e criados por você | No aparelho | Até 6.000 caracteres |
| Telefone: formato, país, código e tipo de linha | No aparelho | Não identifica titular, operadora atual nem localização |
| Perfis autorizados: links oficiais do GitHub e do GitLab | No aparelho | Só monta os links; a conferência é manual |
| Texto de imagens (câmera ou galeria) | No aparelho, com ML Kit e modelo incluído no APK | Alfabeto latino; confira com o original |
| Cloud Vision | Google, só com autorização para cada imagem | Precisa de chave; se falhar, usa a leitura local |
| Notas da IA (Gemini) | Google, só se você marcar a opção | Recebe apenas país, código, tipo de linha e se há texto |
| Fontes técnicas | Busca do Google, depois Brave, depois catálogo do app | Só entram domínios oficiais; a tela mostra a origem |
| Histórico de análises | Memória, ou banco SQLCipher se ativado | O banco guarda resumos sem número, usuário nem texto lido |
| Conversas | Memória, ou banco SQLCipher se ativado | Se guardadas, ficam com o texto completo, cifradas |
| PDF e compartilhamento | No aparelho | O PDF contém os dados da consulta |
| Bloqueio por biometria ou PIN | No aparelho | Protege a interface; não substitui o bloqueio do celular |

## Modelos no aparelho

**Ajustes > Modelos no aparelho** mostra sugestões (Qwen 3.5 de 0.8B a 9B, padrão e sem censura), busca qualquer repositório GGUF do Hugging Face e importa arquivos do celular. Antes de baixar, cada versão recebe um veredito:

| Veredito | Regra |
|---|---|
| Compatível | Usa até 45% da memória e tem até 3,5 GB |
| Cabe, mas fica pesado | Usa até 68% da memória |
| Não cabe na memória | Passaria de 68%; o botão de baixar fica desligado |
| Falta espaço livre | Sobraria menos de 1 GB no aparelho |
| Formato não compatível | A arquitetura não existe na versão da llama.cpp incluída |

A memória usada é estimada em 1,12 × o arquivo + 0,55 GB. O download é do próprio Android, continua com o app fechado e só vale depois de conferidos tamanho, formato e SHA-256. Ao atualizar a `llama.rn`, rode `node scripts/generate-architectures.cjs`.

## Minhas bases

Em **Ajustes > Minhas bases**, escolha um arquivo. Antes de gravar, o app mostra o que fica e o que sai:

- São retirados CPF, documento, nascimento, telefone e e-mail, inclusive dentro de textos.
- São recusados arquivos com senhas, códigos de acesso, cartões ou cadastro de pessoas (documento junto de outros dados pessoais). A regra existe para o app não virar buscador de dado vazado.
- A triagem é por nome de coluna e por amostra do conteúdo. Ela pode errar: confira o resumo antes de salvar.

O chat consulta as bases ligadas quando a mensagem pede uma pesquisa, traz um alvo (CNPJ, domínio, IP) ou cita o nome da base. Os resultados só vão ao Gemini se você permitir em cada base.

## Chaves de API

Nenhuma chave vem no app. Cadastre em **Ajustes > Integrações opcionais**. Elas ficam cifradas pelo Android Keystore.

- Gemini e Busca do Google: https://aistudio.google.com/apikey
- Cloud Vision: https://console.cloud.google.com/apis/library/vision.googleapis.com
- Brave Search: https://api-dashboard.search.brave.com/

**Sobre o `gemini-2.5-flash`, modelo padrão:** o Google restringiu o acesso a ele e passou a direcionar pedidos ao `gemini-3.5-flash-lite`. Se a sua conta receber 404, o app usa sozinho o modelo reserva, que já é o `gemini-3.5-flash-lite`. A tela mostra o modelo que respondeu de fato. Troque em **Ajustes > Modelos Gemini**.

Erros tratados: 401, 403, 404, 429 e 503, falta de internet e demora. Após um 429, o app espera no mínimo 5 minutos, ou o prazo pedido pelo provedor, e não troca de modelo para contornar a cota.

## Compilar

### Pelo GitHub
`.github/workflows/android.yml` roda os testes, compila uma arquitetura por máquina e usa o app em emuladores a cada envio. `emulador.yml` repete só os emuladores. Os APKs saem **sem assinatura**, como rascunho em Releases, para a chave nunca passar pelo GitHub. Para assinar:

    bash scripts/sign-apk.sh app-arm64-v8a-release-unsigned.apk

### No Windows
Aparelhos de 32 bits (armeabi-v7a) não são mais atendidos: a llama.cpp do app só existe em 64 bits.

Precisa de Node.js 22+ e JDK 17 ou 21. O script baixa o Android SDK se faltar:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk.ps1

### No Linux ou macOS
Precisa de Node.js 22+, JDK 17 ou 21 e `ANDROID_HOME`:

    bash scripts/build-apk.sh

Os APKs assinados ficam em `build/`: um por arquitetura e um universal.

## Atualizar o app

1. Aumente `version` e `versionCode` em `app.json`.
2. Compile e assine com **a mesma chave**. Coloque `release.keystore` e `keystore.env` na pasta `credentials/`; os scripts criam uma chave nova se ela estiver vazia, e uma chave nova não atualiza o app já instalado.
3. Instale por cima. Chaves de API, ajustes, modelos e histórico são mantidos.

Veja [docs/CHAVE-DE-ASSINATURA.md](docs/CHAVE-DE-ASSINATURA.md).

## Testes

    npm ci && npm run typecheck && npm test

`tests/e2e/run.py` usa o APK em um emulador. `npm run web` abre uma prévia da interface no computador, sem OCR, biometria nem banco cifrado.

## Estrutura

    app/          rotas (expo-router)
    src/screens   telas            src/components  componentes
    src/services  análise, APIs, OCR, banco, PDF, biometria
    src/store     ajustes, conversas, modelos, prompts e histórico       src/i18n  textos
    modules/      módulo Android próprio: memória, espaço e arquivos de modelos
    plugins/      assinatura, HTTPS obrigatório, privacidade, APK por arquitetura
    vendor/       dependência corrigida (veja o relatório técnico)
