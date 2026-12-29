import 'dotenv/config';
import http from 'node:http';
import {
  getTelegramConfig,
  handleTelegramWebhookUpdate,
  startTelegramPolling,
  stopTelegramPolling,
  verifyTelegramWebhookSecret,
} from '../server/telegramBot.ts';

const cfg = getTelegramConfig();
if (!cfg.token) {
  console.error(
    'TELEGRAM_BOT_TOKEN topilmadi. .env yoki platforma Secrets sozlamasiga TELEGRAM_BOT_TOKEN qo\'shing.'
  );
  process.exit(1);
}

const mode = (process.env.TELEGRAM_MODE || 'polling').trim().toLowerCase();
const healthPort = Number(process.env.BOT_PORT || process.env.PORT || 3001);

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/health')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'inferno-mc-telegram-bot', mode }));
    return;
  }

  if (mode === 'webhook' && req.method === 'POST' && req.url === '/webhook') {
    const secret = req.headers['x-telegram-bot-api-secret-token'];
    if (!verifyTelegramWebhookSecret(typeof secret === 'string' ? secret : undefined)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
      return;
    }

    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        void handleTelegramWebhookUpdate(body);
      } catch {
        // ignore invalid JSON
      }
    });
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(healthPort, '0.0.0.0', () => {
  console.log(`[INFERNO MC Bot] Health server listening on :${healthPort} (mode: ${mode})`);
  if (mode !== 'webhook') {
    void startTelegramPolling();
  }
});

function shutdown(signal: string) {
  console.log(`[INFERNO MC Bot] ${signal} qabul qilindi, to'xtatilmoqda...`);
  stopTelegramPolling();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
