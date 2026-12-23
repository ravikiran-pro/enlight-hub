import { createHash, randomInt, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CIRCLE_LIMITS, ENOUGH, SIGNALS, type CircleView, type Signal } from '../src/domain/circles.ts';
import { bearer, send } from './app.ts';
import type { Ledger } from './ledger.ts';

interface Circle {
  id: string;
  name: string;
  code: string;
  owner: string;
  members: Record<string, { alias: string; blocked: string[] }>;
  /** Day, then member, then a number. */
  shares: Record<string, Record<string, number>>;
  signals: Array<{ memberId: string; signal: Signal; day: string }>;
}

interface State {
  circles: Record<string, Circle>;
  /** For the person who runs the service. Names only. */
  reports: Array<{ circle: string; member: string; alias: string; day: string }>;
}

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;

/** One person has a different id in each circle, so circles cannot be compared with each other. */
const memberId = (circle: string, token: string) => createHash('sha256').update(`${circle}:${token}`).digest('hex').slice(0, 16);

const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  return s && s.length <= max && !/https?:|www\.|@|\d{6,}/i.test(s) ? s : null;
};

export class Circles {
  private state: State = { circles: {}, reports: [] };
  private readonly tries = new Map<string, { day: string; n: number }>();
  private readonly options: { ledger: Ledger; file?: string; now?: () => Date };

  constructor(options: { ledger: Ledger; file?: string; now?: () => Date }) {
    this.options = options;
    if (options.file) {
      try {
        this.state = JSON.parse(readFileSync(options.file, 'utf8')) as State;
      } catch {
        /* first start */
      }
    }
  }

  private day(back = 0): string {
    return new Date((this.options.now?.() ?? new Date()).getTime() - back * DAY).toISOString().slice(0, 10);
  }

  private save(): void {
    const { file } = this.options;
    const [month, week] = [this.day(30), this.day(7)];
    for (const c of Object.values(this.state.circles)) {
      for (const d of Object.keys(c.shares)) if (d < month) delete c.shares[d];
      c.signals = c.signals.filter((s) => s.day > week);
    }
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.new`, JSON.stringify(this.state), { mode: 0o600 });
    renameSync(`${file}.new`, file);
  }

  private mine(token: string): Circle[] {
    return Object.values(this.state.circles).filter((c) => c.members[memberId(c.id, token)]);
  }

  private view(c: Circle, token: string): CircleView {
    const me = memberId(c.id, token);
    const blocked = c.members[me]?.blocked ?? [];
    const since = this.day(7);
    const sums = new Map<string, number>();
    for (const [d, by] of Object.entries(c.shares)) if (d > since) for (const [m, n] of Object.entries(by)) sums.set(m, (sums.get(m) ?? 0) + n);
    return {
      id: c.id,
      name: c.name,
      code: c.owner === me ? c.code : null,
      owner: c.owner === me,
      members: Object.entries(c.members).filter(([id]) => !blocked.includes(id)).map(([id, m]) => ({ id, alias: m.alias, me: id === me })),
      week: { people: sums.size, total: sums.size >= ENOUGH ? [...sums.values()].reduce((a, b) => a + b, 0) : null },
      sharedToday: c.shares[this.day()]?.[me] ?? null,
      signals: c.signals.filter((s) => !blocked.includes(s.memberId)),
    };
  }

  private remove(c: Circle, id: string): void {
    delete c.members[id];
    for (const by of Object.values(c.shares)) delete by[id];
    c.signals = c.signals.filter((s) => s.memberId !== id);
    const left = Object.keys(c.members);
    if (left.length === 0) delete this.state.circles[c.id];
    else if (c.owner === id) c.owner = left[0]!;
  }

  /** Called when someone deletes everything on their phone. */
  forget(token: string): void {
    for (const c of this.mine(token)) this.remove(c, memberId(c.id, token));
    this.save();
  }

  /** Returns true when the request was for circles. */
  handle = async (req: IncomingMessage, res: ServerResponse, input: unknown): Promise<boolean> => {
    const path = (req.url ?? '').split('?')[0]!.split('/').filter(Boolean);
    if (path[0] !== 'circles') return false;
    const token = bearer(req);
    const no = (status: number, error: string) => { send(res, status, { error }); return true; };
    if (!this.options.ledger.knows(token)) return no(401, 'unknown');
    const body = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
    const list = () => { this.save(); send(res, 200, { circles: this.mine(token).map((c) => this.view(c, token)) }); return true; };

    if (req.method === 'GET' && path.length === 1) return list();
    if (req.method !== 'POST') return no(404, 'not found');

    if (path.length === 1) {
      const [name, alias] = [clean(body.name, CIRCLE_LIMITS.name), clean(body.alias, CIRCLE_LIMITS.alias)];
      if (!name || !alias) return no(400, 'name');
      if (this.mine(token).length >= CIRCLE_LIMITS.perPerson) return no(409, 'many');
      const id = randomUUID();
      const me = memberId(id, token);
      this.state.circles[id] = { id, name, code: Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join(''), owner: me, members: { [me]: { alias, blocked: [] } }, shares: {}, signals: [] };
      return list();
    }

    if (path[1] === 'join') {
      // Codes are long, and one phone may only try a few a day, so guessing one is hopeless.
      const tried = this.tries.get(token);
      const n = tried?.day === this.day() ? tried.n + 1 : 1;
      this.tries.set(token, { day: this.day(), n });
      if (n > 10) return no(429, 'day');
      const alias = clean(body.alias, CIRCLE_LIMITS.alias);
      if (!alias) return no(400, 'name');
      const code = String(body.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const c = Object.values(this.state.circles).find((x) => x.code === code);
      if (!c) return no(404, 'code');
      const me = memberId(c.id, token);
      if (!c.members[me] && this.mine(token).length >= CIRCLE_LIMITS.perPerson) return no(409, 'many');
      if (!c.members[me] && Object.keys(c.members).length >= CIRCLE_LIMITS.members) return no(409, 'full');
      c.members[me] = { alias, blocked: c.members[me]?.blocked ?? [] };
      return list();
    }

    const c = this.state.circles[path[1] ?? ''];
    const me = c ? memberId(c.id, token) : '';
    // Someone who is not a member gets the same answer as for a circle that does not exist.
    if (!c || !c.members[me]) return no(404, 'not found');
    const other = String(body.memberId ?? '');
    switch (path[2]) {
      case 'leave':
        this.remove(c, me);
        return list();
      case 'share': {
        const count = body.count;
        if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > CIRCLE_LIMITS.share) return no(400, 'count');
        (c.shares[this.day()] ??= {})[me] = count;
        return list();
      }
      case 'signal':
        if (!SIGNALS.includes(body.signal as Signal)) return no(400, 'signal');
        c.signals = [...c.signals.filter((s) => !(s.memberId === me && s.day === this.day())), { memberId: me, signal: body.signal as Signal, day: this.day() }];
        return list();
      case 'block':
      case 'report': {
        const them = c.members[other];
        if (!them || other === me) return no(404, 'not found');
        c.members[me]!.blocked = [...new Set([...c.members[me]!.blocked, other])];
        if (path[2] === 'report') this.state.reports.push({ circle: c.id, member: other, alias: them.alias, day: this.day() });
        return list();
      }
      case 'remove':
        if (c.owner !== me) return no(403, 'owner');
        if (!c.members[other] || other === me) return no(404, 'not found');
        this.remove(c, other);
        // A new code, so the person cannot simply come back.
        c.code = Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
        return list();
      default:
        return no(404, 'not found');
    }
  };
}
