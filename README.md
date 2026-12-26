# OSINT Radar Mobile 1.0.0

Aplicativo Android independente, em React Native e Expo. Depois de instalado, funciona só no celular: sem computador, servidor próprio, Docker, Firebase, Expo Go ou Metro. As APIs externas são opcionais.

Pacote `com.osintradar.mobile.independent` · Android 7.0 (API 24) ou superior · português do Brasil e inglês.

## O que faz

| Recurso | Onde roda | Limite |
|---|---|---|
| Telefone: formato, país, código e tipo de linha | No aparelho | Não identifica titular, operadora atual nem localização |
| Perfis autorizados: links oficiais do GitHub e do GitLab | No aparelho | Só monta os links; a conferência é manual |
| Texto de imagens (câmera ou galeria) | No aparelho, com ML Kit e modelo incluído no APK | Alfabeto latino; confira com o original |
| Cloud Vision | Google, só com autorização para cada imagem | Precisa de chave; se falhar, usa a leitura local |
| Notas da IA (Gemini) | Google, só se você marcar a opção | Recebe apenas país, código, tipo de linha e se há texto |
| Fontes técnicas | Busca do Google, depois Brave, depois catálogo do app | Só entram domínios oficiais; a tela mostra a origem |
| Histórico | Memória, ou banco SQLCipher se ativado | O banco guarda resumos sem número, usuário nem texto lido |
| PDF e compartilhamento | No aparelho | O PDF contém os dados da consulta |
| Bloqueio por biometria ou PIN | No aparelho | Protege a interface; não substitui o bloqueio do celular |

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
Precisa de Node.js 22+ e JDK 17 ou 21. O script baixa o Android SDK se faltar:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk.ps1

### No Linux ou macOS
Precisa de Node.js 22+, JDK 17 ou 21 e `ANDROID_HOME`:

    bash scripts/build-apk.sh

Os APKs assinados ficam em `build/`: um por arquitetura e um universal.

## Atualizar o app

1. Aumente `version` e `versionCode` em `app.json`.
2. Compile e assine com **a mesma chave**. Coloque `release.keystore` e `keystore.env` na pasta `credentials/`; os scripts criam uma chave nova se ela estiver vazia, e uma chave nova não atualiza o app já instalado.
3. Instale por cima. Chaves de API, ajustes e histórico são mantidos.

Veja [docs/CHAVE-DE-ASSINATURA.md](docs/CHAVE-DE-ASSINATURA.md).

## Testes

    npm ci && npm run typecheck && npm test

`tests/e2e/run.py` usa o APK em um emulador. `npm run web` abre uma prévia da interface no computador, sem OCR, biometria nem banco cifrado.

## Estrutura

    app/          rotas (expo-router)
    src/screens   telas            src/components  componentes
    src/services  análise, APIs, OCR, banco, PDF, biometria
    src/store     ajustes e histórico       src/i18n  textos
    plugins/      assinatura, HTTPS obrigatório, privacidade, APK por arquitetura
    vendor/       dependência corrigida (veja o relatório técnico)
