# Guarda da chave de assinatura

A chave prova ao Android que uma atualização vem de você. São dois arquivos:

- `release.keystore`: a chave
- `keystore.env`: a senha e o apelido da chave

**Se perder:** não há recuperação. O app instalado não recebe mais atualizações; será preciso desinstalar, o que apaga chaves de API, ajustes e histórico.
**Se vazar:** outra pessoa pode criar um app falso que se instala por cima do seu.

## Como guardar

1. Salve os dois arquivos em um gerenciador de senhas que aceite anexos (Bitwarden, 1Password, KeePassXC).
2. Faça uma segunda cópia fora do computador, em um pendrive cifrado (BitLocker ou VeraCrypt).
3. Teste a cópia: `keytool -list -keystore release.keystore` deve pedir a senha e mostrar `osint-radar-mobile`.
4. Apague os arquivos do celular e da pasta de downloads.

Não envie por e-mail ou mensagem, e não coloque em repositório, nem privado. A pasta `credentials/` já está no `.gitignore`.
