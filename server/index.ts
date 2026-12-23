// The Return service. It holds the AI key, so the key is never inside the app.
// No packages to install. Needs Node 22.18 or newer. Run: npm run server
//
// Settings come from the environment. Put them in your hosting service’s settings page,
// or in a local .env file that git ignores. Never in the code and never in a chat.
//
//   OPENAI_API_KEY        without it the AI part is off and phones answer by themselves
//   RETURN_AI_MODEL       default gpt-6-luna
//   RETURN_PRICE_IN/OUT   US dollars per million tokens, default 0.10 and 0.50. Change with the model.
//   RETURN_MONTHLY_USD    hard limit for each month, default 5
//   RETURN_PER_DAY        questions for each phone and day, default 30
//   RETURN_DATA           where the counters are kept, default ./server-data/ledger.json
//   RETURN_CIRCLES        where circles are kept, default ./server-data/circles.json
//   RETURN_TRUST_PROXY    set to 1 behind a hosting service’s proxy
//   PORT                  default 8787

import { createApp } from './app.ts';
import { Circles } from './circles.ts';
import { Ledger } from './ledger.ts';
import { openAi } from './provider.ts';

const env = process.env;
const number = (name: string, otherwise: number): number => {
  const v = Number(env[name] || otherwise);
  if (!Number.isFinite(v) || v < 0) throw new Error(`${name} must be a number`);
  return v;
};

const key = env.OPENAI_API_KEY ?? '';
const model = env.RETURN_AI_MODEL || 'gpt-6-luna';
const ledger = new Ledger({ file: env.RETURN_DATA || './server-data/ledger.json', perDay: number('RETURN_PER_DAY', 30), perMinute: 6, joinsPerDay: 5, monthlyUsd: number('RETURN_MONTHLY_USD', 5) });
const circles = new Circles({ ledger, file: env.RETURN_CIRCLES || './server-data/circles.json' });
const port = number('PORT', 8787);

createApp({
  provider: key ? openAi({ key, model }) : null,
  ledger,
  price: { input: number('RETURN_PRICE_IN', 0.1), output: number('RETURN_PRICE_OUT', 0.5) },
  also: circles.handle,
  forget: (token) => circles.forget(token),
  trustProxy: env.RETURN_TRUST_PROXY === '1',
}).listen(port, () => console.log(`Return service on port ${port}. AI is ${key ? `on (${model})` : 'off: no key'}.`));
