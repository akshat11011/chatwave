/**
 * Run the demo bot on its own, against a server that was started with DEMO_BOT=0.
 *   npm run bot
 * Normally you don't need this: the API starts the bot itself (see src/index.ts).
 */
import { env } from '../src/config/env';
import { connectDB } from '../src/config/db';
import { startDemoBot } from '../src/demoBot';

const api = process.env.API_URL ?? `http://127.0.0.1:${env.port}`;
connectDB()
  .then(() => startDemoBot(api))
  .catch((err) => {
    console.error('[bot] failed:', err.message);
    process.exit(1);
  });
