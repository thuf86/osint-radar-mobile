const { withAppBuildGradle } = require('expo/config-plugins');

/**
 * Assina o release com a chave definida por variáveis de ambiente (ver scripts/build-apk.sh).
 * Sem elas o APK sai sem assinatura, e o Android recusa instalá-lo: nunca sai com a chave pública de debug.
 * No EAS Build a assinatura é injetada pelo próprio serviço, então o plugin não interfere.
 */
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    if (process.env.EAS_BUILD) return c;
    let g = c.modResults.contents;
    if (g.includes('OSINT_KEYSTORE_FILE')) return c;
    g = g.replace(
      /signingConfigs \{\n/,
      `signingConfigs {
        release {
            def keystorePath = System.getenv("OSINT_KEYSTORE_FILE")
            if (keystorePath) {
                storeFile file(keystorePath)
                storePassword System.getenv("OSINT_KEYSTORE_PASSWORD")
                keyAlias System.getenv("OSINT_KEY_ALIAS")
                keyPassword System.getenv("OSINT_KEYSTORE_PASSWORD")
            }
        }
`,
    );
    const before = g;
    g = g.replace(/(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/, '$1signingConfig System.getenv("OSINT_KEYSTORE_FILE") ? signingConfigs.release : null');
    if (g === before) throw new Error('with-release-signing: o modelo do build.gradle mudou; revise o plugin');
    c.modResults.contents = g;
    return c;
  });
