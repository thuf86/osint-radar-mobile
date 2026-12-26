const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

// Release: HTTPS obrigatório, sem exceções locais.
const RELEASE = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors><certificates src="system" /></trust-anchors>
  </base-config>
</network-security-config>
`;
// Debug: o Metro serve o JavaScript por HTTP no IP da rede local.
const DEBUG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true" />
</network-security-config>
`;

module.exports = (config) => {
  config = withAndroidManifest(config, (c) => {
    c.modResults.manifest.application[0].$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return c;
  });
  return withDangerousMod(config, [
    'android',
    async (c) => {
      for (const [variant, xml] of [['main', RELEASE], ['debug', DEBUG]]) {
        const dir = path.join(c.modRequest.platformProjectRoot, 'app/src', variant, 'res/xml');
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(path.join(dir, 'network_security_config.xml'), xml);
      }
      return c;
    },
  ]);
};
