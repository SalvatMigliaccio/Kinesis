// Visualizzatore PDF interno (ADR-18). L'app manda il file in base64 a pezzi; le pagine si
// disegnano solo quando stanno per comparire e si liberano quando sono lontane.
const { getDocument } = globalThis.pdfjsLib;
const container = document.getElementById('pages');
const MAX_CANVAS_PIXELS = 12_000_000;
let chunks = [];
let pdf = null;
const slots = [];

const send = (message) => {
  const text = JSON.stringify(message);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text);
  else window.parent.postMessage(text, '*');
};

const toBytes = (base64) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

// Font e decodificatori inclusi nella pagina, al posto degli scaricamenti di pdf.js.
class InlineBinaryDataFactory {
  async fetch({ filename }) {
    const data = window.__resources[filename];
    if (!data) throw new Error(`Risorsa non inclusa: ${filename}`);
    return toBytes(data);
  }
}

async function draw(slot) {
  if (slot.busy || slot.canvas) return;
  slot.busy = true;
  try {
    const page = await pdf.getPage(slot.number);
    const base = page.getViewport({ scale: 1 });
    // Più denso dello schermo, così resta leggibile anche ingrandendo.
    let scale =
      (slot.element.clientWidth / base.width) * Math.min(3, (window.devicePixelRatio || 1) * 1.5);
    const pixels = base.width * base.height * scale * scale;
    if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, viewport }).promise;
    page.cleanup();
    if (!slot.visible) return;
    slot.canvas = canvas;
    slot.element.replaceChildren(canvas);
  } finally {
    slot.busy = false;
  }
}

const layout = () => {
  const width = Math.min(document.documentElement.clientWidth - 16, 1100);
  for (const s of slots) {
    s.element.style.width = `${width}px`;
    s.element.style.height = `${Math.round(width * s.ratio)}px`;
  }
};

async function open(bytes) {
  try {
    pdf = await getDocument({
      data: bytes,
      BinaryDataFactory: InlineBinaryDataFactory,
      standardFontDataUrl: 'inline/',
      wasmUrl: 'inline/',
      useWorkerFetch: false,
      enableXfa: false,
      // Sempre i font inclusi: stesso aspetto su ogni dispositivo.
      useSystemFonts: false,
    }).promise;
    const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const slot = slots[Number(e.target.dataset.index)];
          slot.visible = e.isIntersecting;
          if (e.isIntersecting) draw(slot).catch(() => send({ type: 'error', code: 'page' }));
          else if (slot.canvas) {
            slot.canvas.width = 0;
            slot.canvas = null;
            slot.element.replaceChildren();
          }
        }
      },
      { rootMargin: '150% 0px' },
    );
    for (let n = 1; n <= pdf.numPages; n++) {
      const element = document.createElement('div');
      element.className = 'page';
      element.dataset.index = String(n - 1);
      slots.push({
        number: n,
        element,
        ratio: first.height / first.width,
        visible: false,
        busy: false,
        canvas: null,
      });
    }
    layout();
    for (const s of slots) container.append(s.element);
    for (const s of slots) observer.observe(s.element);
    window.addEventListener('resize', layout);
    send({ type: 'loaded', pages: pdf.numPages });
    // Le proporzioni delle altre pagine arrivano dopo, senza ritardare la prima.
    for (const s of slots.slice(1)) {
      const v = (await pdf.getPage(s.number)).getViewport({ scale: 1 });
      const ratio = v.height / v.width;
      if (Math.abs(ratio - s.ratio) > 0.001) {
        s.ratio = ratio;
        layout();
      }
    }
  } catch (e) {
    send({ type: 'error', code: e && e.name === 'PasswordException' ? 'password' : 'invalid' });
  }
}

function receive(event) {
  let message;
  try {
    message = JSON.parse(event.data);
  } catch {
    return;
  }
  if (message.type === 'chunk') chunks.push(message.data);
  else if (message.type === 'end') {
    const parts = chunks.map(toBytes);
    chunks = [];
    const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let offset = 0;
    for (const p of parts) {
      bytes.set(p, offset);
      offset += p.length;
    }
    open(bytes);
  }
}
// Su Android i messaggi dell'app arrivano a `document`, altrove a `window`.
window.addEventListener('message', receive);
document.addEventListener('message', receive);
send({ type: 'ready' });
