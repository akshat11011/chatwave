import http from 'http';
import { env } from './config/env';
import { connectDB } from './config/db';
import { createApp } from './app';
import { initSocket } from './socket';
import { startDemoBot } from './demoBot';

async function main() {
  await connectDB();
  const server = http.createServer(createApp());
  initSocket(server);
  // 0.0.0.0 so a phone on the same Wi-Fi can connect.
  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
    // Built-in demo bot (set DEMO_BOT=0 to turn it off).
    if (process.env.DEMO_BOT !== '0') {
      startDemoBot(`http://127.0.0.1:${env.port}`).catch((err) => console.error('[bot] failed to start', err));
    }
  });
}

main().catch((err) => {
  console.error('[api] failed to start', err);
  process.exit(1);
});
