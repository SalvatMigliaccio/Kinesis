/** Anteprima web: la stessa pagina del visualizzatore in un iframe isolato. */
import { Asset } from 'expo-asset';
import { useEffect, useRef, useState } from 'react';

import { parseMessage, sendPdf, VIEWER_ASSET, type PdfViewProps } from './pdfViewer';

export function PdfView({ base64, onMessage }: PdfViewProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch(Asset.fromModule(VIEWER_ASSET).uri)
      .then((r) => r.text())
      .then((t) => alive && setHtml(t));
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    const listener = (e: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || e.source !== target) return;
      const message = parseMessage(e.data);
      if (message?.type === 'ready') sendPdf(base64, (m) => target.postMessage(m, '*'));
      else if (message) onMessage(message);
    };
    window.addEventListener('message', listener);
    return () => window.removeEventListener('message', listener);
  }, [base64, onMessage]);
  if (!html) return null;
  return (
    <iframe
      ref={frame}
      title="PDF"
      srcDoc={html}
      sandbox="allow-scripts"
      style={{ flex: 1, border: 0, background: '#202124' }}
    />
  );
}
