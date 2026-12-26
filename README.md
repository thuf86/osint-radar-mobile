# OSINT Radar Mobile — 1.0.0
**Edição Android independente** do OSINT Radar, desenvolvida a partir da base Expo/React Native da edição Desktop. O projeto Desktop não é alterado.

## O que funciona sem computador e sem servidor
- Tela inicial, aceite de uso e finalidade, tema escuro/claro/sistema e PT-BR/EN.
- Metadados do telefone pelo plano numérico (libphonenumber-js), inteiramente local. Validade de formato não confirma que o número está ativo, titular, operadora atual ou localização física.
- Links oficiais GitHub/GitLab para conferência manual de contas próprias ou perfis institucionais autorizados. Não automatiza confirmação de identidade nem cruza perfis.
- OCR no próprio dispositivo, com modelo latino ML Kit incluído no build. Imagens reprocessadas, sem EXIF/GPS. Na opção Cloud Vision, somente com consentimento explícito por documento autorizado; se falhar, tenta OCR local.
- Notas técnicas determinísticas sem IA; Gemini opcional com somente dados não identificadores. Nenhum número, nome de usuário ou texto OCR bruto é enviado ao Gemini.
- Histórico temporário de até 50 resultados. Opcionalmente, SQLCipher usa uma chave aleatória de 256 bits armazenada por SecureStore e grava somente resumos sem identificadores. Histórico persistente não contém fotos, textos OCR, números completos, nomes de usuário nem links pessoais.
- Exportação PDF pelo mecanismo nativo Android, compartilhamento sob sua responsabilidade. Biometria/PIN do aparelho para controle de acesso à interface, opcional.
- Referências oficiais: Docker, OWASP, NIST e GitHub. Tenta Google Search Grounding, depois Brave Search, e finalmente o catálogo fixo se nenhuma busca retornar links HTTPS dos domínios oficiais.

## Integrações
Todas são opcionais. Configure no próprio celular em **Ajustes > Integrações opcionais**. Não há .env nem Firebase; nenhuma chave vem incluída.
- Gemini / Google Search: https://aistudio.google.com/apikey (a busca pode ter cota/billing distintos).
- Cloud Vision: https://console.cloud.google.com/apis/library/vision.googleapis.com (habilite API, faturamento/permissões quando exigidos).
- Brave Search: https://api-dashboard.search.brave.com/ (credencial opcional; confira o plano).
- Modelos inicial: Fast e Deep = gemini-2.5-flash (funcionou no teste anterior do proprietário); fallback configurável gemini-3.1-flash-lite. A disponibilidade atual depende do provedor e da sua conta.
- 503/404: para síntese Gemini, tenta uma vez outro modelo configurado. 429: não repete nem alterna modelo; aguarda cinco minutos na sessão e mantém o relatório local. Busca técnica pode usar outro provedor legitimamente contratado ou catálogo oficial, nunca contornar cotas do Google.
- Os estados refletem chamadas reais na sessão, não um indicador inventado. Uma chamada bem-sucedida não garante disponibilidade futura. Testes podem consumir cota.

## Gerar o APK — Windows (PowerShell 5.1 ou 7)
O computador é necessário apenas para **compilar** este código-fonte uma vez; após instalar o APK, o celular funciona por conta própria. Não precisa Docker, WSL, backend, localhost nem conta Expo.

Pré-requisitos de compilação: Node.js 22+ e JDK 17/21. Se não tiver:

    winget install -e --id OpenJS.NodeJS.LTS
    winget install -e --id Microsoft.OpenJDK.21

Reabra o PowerShell e confira node --version, java -version e keytool -help. Se necessário, configure JAVA_HOME e PATH para o JDK instalado. Reserve espaço em disco para Android SDK, NDK e Gradle (vários GB); internet disponível durante a compilação. O script verifica/instala os componentes Android SDK 36, Build-Tools, Platform-tools, NDK e CMake usando as ferramentas oficiais do Google; se faltar a ferramenta de linha de comando, baixa a versão 19.0 e confere o checksum publicado. Você precisa aceitar as licenças do SDK.

Na pasta extraída do ZIP:

    powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk.ps1

O script instala dependências, aplica patch de OCR reproduzível, roda TypeScript e testes, cria sua chave de assinatura de release, gera o Android, compila e copia o APK para:

    build\osint-radar-mobile-1.0.0-release.apk

A arquitetura padrão inclui ARM64 e ARMv7; para um APK menor em celulares ARM64, acrescente -Architectures arm64-v8a.

Guarde a pasta credentials em backup seguro, fora de compartilhamentos/repositórios. Ela contém a chave e senha da sua assinatura; será necessária para atualizar o mesmo aplicativo. O script não envia essas credenciais para serviços externos. Para instalar, transfira o APK ao celular e autorize a instalação pelo gerenciador de arquivos quando Android solicitar. A identidade Android é com.osintradar.mobile.independent, distinta da edição Desktop.

## Linux/macOS
Instale Node.js, JDK e Android SDK/NDK/CMake; configure ANDROID_HOME. Execute bash scripts/build-apk.sh. O script instala npm, testa, prepara o Android e assina o APK.

## Alternativa de compilação em nuvem
Caso prefira EAS Build, use uma conta Expo própria, crie/vincule seu projeto e configure a assinatura:

    npm ci
    npx eas-cli login
    npx eas-cli build:configure
    npx eas-cli build --platform android --profile preview

Isso envia o código do app para o serviço de compilação Expo. Não insira chaves de APIs nos arquivos do código: elas são cadastradas somente no aparelho. EAS poderá exigir configuração adicional, cadastro e/ou plano; esta rota não foi testada. O APK resultante não precisa de serviço Expo em execução.

## Prévia para desenvolvimento (não é o APK)
npm ci, npm run web. A prévia web serve para revisar UI e fluxo local. Não oferece OCR nativo, biometria ou histórico SQLCipher; chaves na prévia ficam somente em memória. Não é necessária para o usuário Android.

## Validação desta entrega
Consulte docs/VALIDACAO.md e capturas de tela de prévia em tamanho móvel. O código foi verificado com TypeScript, testes automatizados, geração de projeto Android e exportação do bundle Android. **O APK não foi produzido aqui**: o gerenciador de SDK e o wrapper Gradle não conseguiram obter dependências pela rede do ambiente de compilação. A confirmação de OCR, biometria, SQLCipher e compartilhamento PDF em dispositivo real exige o build Android e testes em aparelho. Não há resultados simulados apresentados como chamadas reais. 
