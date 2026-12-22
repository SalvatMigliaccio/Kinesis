/** Dialogo con la pagina del visualizzatore PDF (scripts/pdf-viewer/viewer.js). */
export const VIEWER_ASSET = require('../../../assets/pdf/viewer.html') as number;

export type ViewerMessage =
  | { type: 'ready' }
  | { type: 'loaded'; pages: number }
  | { type: 'error'; code: 'password' | 'invalid' | 'page' };

export interface PdfViewProps {
  base64: string;
  onMessage: (message: ViewerMessage) => void;
}

export function parseMessage(data: unknown): ViewerMessage | null {
  try {
    const m = JSON.parse(String(data)) as ViewerMessage;
    return ['ready', 'loaded', 'error'].includes(m.type) ? m : null;
  } catch {
    return null;
  }
}

/** Multiplo di 4: ogni pezzo è base64 valido da solo. */
const CHUNK = 1024 * 1024;

export function sendPdf(base64: string, post: (message: string) => void): void {
  for (let i = 0; i < base64.length; i += CHUNK)
    post(JSON.stringify({ type: 'chunk', data: base64.slice(i, i + CHUNK) }));
  post(JSON.stringify({ type: 'end' }));
}
