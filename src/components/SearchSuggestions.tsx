import { View } from 'react-native';
import { WebView } from 'react-native-webview';
import { openUrl } from '@/utils/open-url';

/**
 * Sugestões de pesquisa do Google. Exibi-las, sem alterar, é exigência dos termos do
 * Grounding with Google Search. Sem JavaScript; qualquer toque abre no navegador.
 */
export function SearchSuggestions({ html, label }: { html: string; label: string }) {
  return (
    <View className="h-[66px] overflow-hidden rounded-xl" accessibilityLabel={label}>
      <WebView
        source={{ html: `<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0">${html}</body>` }}
        originWhitelist={['*']}
        javaScriptEnabled={false}
        domStorageEnabled={false}
        allowFileAccess={false}
        setSupportMultipleWindows={false}
        style={{ backgroundColor: 'transparent' }}
        onShouldStartLoadWithRequest={({ url }) => {
          if (url === 'about:blank' || url.startsWith('data:')) return true;
          void openUrl(url);
          return false;
        }}
      />
    </View>
  );
}
