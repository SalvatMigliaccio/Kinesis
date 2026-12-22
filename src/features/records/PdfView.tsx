/**
 * PDF dentro l'app (RF-DOC-05 CA2, ADR-18): pdf.js in una WebView senza rete. Il documento passa
 * solo in memoria, nessun file in chiaro su disco.
 */
import { useAssets } from 'expo-asset';
import { useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { parseMessage, sendPdf, VIEWER_ASSET, type PdfViewProps } from './pdfViewer';

export function PdfView({ base64, onMessage }: PdfViewProps) {
  const web = useRef<WebView<object>>(null);
  const [assets] = useAssets([VIEWER_ASSET]);
  const uri = assets?.[0]?.localUri;
  if (!uri)
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#FFFFFF" />
      </View>
    );
  return (
    <WebView<object>
      ref={web}
      source={{ uri }}
      style={styles.web}
      originWhitelist={['file://*']}
      allowFileAccess
      // Solo la pagina del visualizzatore: i link dentro il PDF non portano altrove.
      onShouldStartLoadWithRequest={(r) => r.url === uri}
      setSupportMultipleWindows={false}
      domStorageEnabled={false}
      cacheEnabled={false}
      incognito
      setBuiltInZoomControls
      setDisplayZoomControls={false}
      onMessage={(e) => {
        const message = parseMessage(e.nativeEvent.data);
        if (message?.type === 'ready') sendPdf(base64, (m) => web.current?.postMessage(m));
        else if (message) onMessage(message);
      }}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  web: { flex: 1, backgroundColor: '#202124' },
});
