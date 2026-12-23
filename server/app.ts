import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { checkReply, readRequest } from '../src/domain/ai.ts';
import { needsCare } from '../src/domain/care.ts';
import type { Ledger } from './ledger.ts';
import { INSTRUCTIONS, userMessage } from './prompt.ts';
import { MAX_OUTPUT_TOKENS, type Provider } from './provider.ts';

const MAX_BYTES = 24 * 1024;

export interface AppOptions {
  /** Null while no key is set. The phone then answers by itself. */
  provider: Provider | null;
  ledger: Ledger;
  /** US dollars per million tokens. */
  price: { input: number; output: number };
  /** Set when a hosting service’s own proxy sits in front. */
  trustProxy?: boolean;
  /** Other parts of the service, such as circles. Returns true when it answered. */
  /** Remove this install from those other parts too. */
  forget?: (token: string) => void;
  also?: (req: IncomingMessage, res: ServerResponse, body: unknown) => Promise<boolean>;
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  let size = 0;
  const parts: Buffer[] = [];
  for await (const part of req) {
    size += (part as Buffer).length;
    if (size > MAX_BYTES) throw Object.assign(new Error('too large'), { status: 413 });
    parts.push(part as Buffer);
  }
  if (size === 0) return null;
  try {
    return JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw Object.assign(new Error('not JSON'), { status: 400 });
  }
}

export const bearer = (req: IncomingMessage): string => /^Bearer ([\w-]{20,})$/.exec(req.headers.authorization ?? '')?.[1] ?? '';

/** Nothing here logs or stores a question, a reply, a token or an address. */
export function createApp(o: AppOptions): Server {
  const address = (req: IncomingMessage) => {
    const forwarded = o.trustProxy ? String(req.headers['x-forwarded-for'] ?? '').split(',').pop()?.trim() : '';
    return forwarded || req.socket.remoteAddress || '';
  };

  const companion = async (req: IncomingMessage, res: ServerResponse, body: unknown) => {
    if (!o.provider) return send(res, 503, { error: 'off' });
    const allowed = o.ledger.ask(bearer(req));
    if (allowed === 'unknown') return send(res, 401, { error: 'unknown' });
    if (allowed !== 'ok') return send(res, 429, { error: allowed });
    const request = readRequest(body);
    if (!request) return send(res, 400, { error: 'request' });
    // The phone checks this first. Checked again so that danger never reaches a model.
    if (needsCare(request.question, request.before?.question)) return send(res, 200, { kind: 'care', text: '', question: null, practiceId: null, sourceIds: [], fact: null });

    // A token is never shorter than one byte, so counting bytes gives a safe upper limit.
    const most = (Buffer.byteLength(INSTRUCTIONS + userMessage(request)) + 1000) * o.price.input + MAX_OUTPUT_TOKENS * o.price.output;
    const settle = o.ledger.reserve(most / 1e6);
    if (!settle) return send(res, 503, { error: 'month' });
    try {
      const answer = await o.provider(request);
      settle((answer.inputTokens * o.price.input + answer.outputTokens * o.price.output) / 1e6);
      const checked = checkReply(answer.json, request);
      return checked.ok ? send(res, 200, checked.reply) : send(res, 422, { error: checked.reason });
    } catch {
      // It may or may not have been charged, so the reserved amount stays counted.
      return send(res, 502, { error: 'model' });
    }
  };

  return createServer((req, res) => {
    void (async () => {
      try {
        const path = (req.url ?? '').split('?')[0];
        if (req.method === 'GET' && path === '/health') return send(res, 200, { ok: true, ai: o.provider !== null });
        const body = await readBody(req);
        if (req.method === 'POST' && path === '/install') {
          const token = o.ledger.join(address(req));
          return token ? send(res, 200, { token }) : send(res, 429, { error: 'day' });
        }
        if (req.method === 'DELETE' && path === '/install') {
          o.forget?.(bearer(req));
          o.ledger.leave(bearer(req));
          return send(res, 200, { ok: true });
        }
        if (req.method === 'POST' && path === '/companion') return await companion(req, res, body);
        if (await o.also?.(req, res, body)) return;
        return send(res, 404, { error: 'not found' });
      } catch (e) {
        const status = (e as { status?: number }).status ?? 500;
        if (!res.headersSent) send(res, status, { error: status === 500 ? 'internal' : (e as Error).message });
      }
    })();
  });
}
