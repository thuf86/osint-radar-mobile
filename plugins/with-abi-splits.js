const { withAppBuildGradle } = require('expo/config-plugins');

/** Um APK por arquitetura e um universal na mesma compilação. A lista vem de -PreactNativeArchitectures. */
module.exports = (config) =>
  withAppBuildGradle(config, (c) => {
    const g = c.modResults.contents;
    if (g.includes('universalApk')) return c;
    const block = `    splits {
        abi {
            enable true
            reset()
            include(*(findProperty('reactNativeArchitectures') ?: 'arm64-v8a').split(','))
            universalApk true
        }
    }
`;
    const next = g.replace(/(\n    namespace '[^']+'\n)/, `$1${block}`);
    if (next === g) throw new Error('with-abi-splits: o modelo do build.gradle mudou; revise o plugin');
    c.modResults.contents = next;
    return c;
  });
