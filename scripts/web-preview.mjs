// Anteprima web di sviluppo (`npm run web:preview`).
// Avvia il server di Expo sulla porta 8081 e un proxy sulla 8082 che aggiunge a ogni risposta gli
// header COOP/COEP richiesti da expo-sqlite sul web (SharedArrayBuffer). Il server di sviluppo di
// Expo li aggiunge al bundle ma non alla pagina HTML, quindi senza proxy il database non si apre.
// Aprire http://localhost:8082 . Solo per sviluppo: i dati nel browser NON sono cifrati.
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';

const EXPO_PORT = Number(process.env.EXPO_PORT ?? 8081);
const PORT = Number(process.env.PORT ?? 8082);
const ISOLATION_HEADERS = {
  'cross-origin-embedder-policy': 'credentialless',
  'cross-origin-opener-policy': 'same-origin',
};

const expo = spawn('npx', ['expo', 'start', '--port', String(EXPO_PORT)], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, BROWSER: 'none', CI: '1' },
});
expo.on('exit', (code) => process.exit(code ?? 0));

const server = http.createServer((req, res) => {
  const upstream = http.request(
    { host: '127.0.0.1', port: EXPO_PORT, method: req.method, path: req.url, headers: req.headers },
    (up) => {
      res.writeHead(up.statusCode ?? 502, { ...up.headers, ...ISOLATION_HEADERS });
      up.pipe(res);
    },
  );
  upstream.on('error', (error) => {
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Server di Expo non ancora pronto sulla porta ${EXPO_PORT}: ${error.message}`);
  });
  req.pipe(upstream);
});

// WebSocket (ricaricamento automatico e strumenti di sviluppo): inoltro trasparente.
server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(EXPO_PORT, '127.0.0.1', () => {
    const headers = Object.entries(req.headers)
      .flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => `${k}: ${x}`) : [`${k}: ${v}`]))
      .join('\r\n');
    upstream.write(`${req.method} ${req.url} HTTP/${req.httpVersion}\r\n${headers}\r\n\r\n`);
    if (head.length > 0) upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(
    `\nAnteprima web di Kinesis: http://localhost:${PORT}  (dati NON cifrati, solo prova)\n`,
  );
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    expo.kill(signal);
  });
}
