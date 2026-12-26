const { AndroidConfig, withAndroidManifest, withDangerousMod, withMainActivity } = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');

const DOMAINS = ['root', 'file', 'database', 'sharedpref', 'external', 'device_root', 'device_file', 'device_database', 'device_sharedpref'];
const excludes = (indent) => DOMAINS.map((d) => `${indent}<exclude domain="${d}" path="." />`).join('\n');

// allowBackup="false" não impede a cópia direta entre aparelhos a partir do Android 12: só estas regras impedem.
const EXTRACTION = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>
${excludes('    ')}
  </cloud-backup>
  <device-transfer>
${excludes('    ')}
  </device-transfer>
</data-extraction-rules>
`;
const BACKUP = `<?xml version="1.0" encoding="utf-8"?>
<full-backup-content>
${excludes('  ')}
</full-backup-content>
`;

/** O ML Kit traz um serviço que envia estatísticas de uso ao Google. Sem ele, nada é registrado nem enviado. */
const TELEMETRY = 'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery';

module.exports = (config) => {
  config = withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:fullBackupContent'] = '@xml/no_backup';
    app.$['android:dataExtractionRules'] = '@xml/no_data_extraction';
    app.service = (app.service ?? []).filter((s) => s.$['android:name'] !== TELEMETRY);
    app.service.push({ $: { 'android:name': TELEMETRY, 'tools:node': 'remove' } });
    AndroidConfig.Manifest.ensureToolsAvailable(c.modResults);
    return c;
  });
  // A miniatura da lista de apps recentes pode mostrar um número ou documento, mesmo com o bloqueio ativo.
  config = withMainActivity(config, (c) => {
    const call = 'if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false)';
    if (!c.modResults.contents.includes(call)) {
      const next = c.modResults.contents.replace(/super\.onCreate\((null|savedInstanceState)\)\n/, (m) => `${m}    ${call}\n`);
      if (next === c.modResults.contents) throw new Error('with-privacy: o modelo da MainActivity mudou; revise o plugin');
      c.modResults.contents = next;
    }
    return c;
  });
  return withDangerousMod(config, ['android', async (c) => {
    const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'no_data_extraction.xml'), EXTRACTION);
    await fs.writeFile(path.join(dir, 'no_backup.xml'), BACKUP);
    return c;
  }]);
};
