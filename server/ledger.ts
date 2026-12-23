import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

interface State {
  /** Hashed tokens. The token itself is only on the phone. */
  installs: Record<string, { day: string; count: number }>;
  /** New installs per hashed address today, to stop someone collecting tokens. */
  joins: { day: string; by: Record<string, number> };
  month: { key: string; usd: number };
}

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Who may ask, how often, and how much has been spent. It survives a restart when a file
 * is given. It never holds a question, a reply or an address.
 */
export class Ledger {
  private state: State = { installs: {}, joins: { day: '', by: {} }, month: { key: '', usd: 0 } };
  private readonly minute = new Map<string, number[]>();

  private readonly options: { file?: string; perDay: number; perMinute: number; joinsPerDay: number; monthlyUsd: number; now?: () => Date };

  constructor(options: { file?: string; perDay: number; perMinute: number; joinsPerDay: number; monthlyUsd: number; now?: () => Date }) {
    this.options = options;
    if (options.file) {
      try {
        this.state = { ...this.state, ...(JSON.parse(readFileSync(options.file, 'utf8')) as State) };
      } catch {
        /* first start */
      }
    }
  }

  private now(): Date {
    return this.options.now?.() ?? new Date();
  }
  private day(): string {
    return this.now().toISOString().slice(0, 10);
  }
  private save(): void {
    const { file } = this.options;
    if (!file) return;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(`${file}.new`, JSON.stringify(this.state), { mode: 0o600 });
    renameSync(`${file}.new`, file);
  }

  join(address: string): string | null {
    const day = this.day();
    if (this.state.joins.day !== day) this.state.joins = { day, by: {} };
    const who = hash(`${day}:${address}`);
    const count = (this.state.joins.by[who] ?? 0) + 1;
    if (count > this.options.joinsPerDay) return null;
    this.state.joins.by[who] = count;
    const token = randomBytes(32).toString('base64url');
    this.state.installs[hash(token)] = { day, count: 0 };
    this.save();
    return token;
  }

  knows(token: string): boolean {
    return token !== '' && hash(token) in this.state.installs;
  }

  leave(token: string): void {
    delete this.state.installs[hash(token)];
    this.save();
  }

  /** Count one question. Says why not when the answer is no. */
  ask(token: string): 'ok' | 'unknown' | 'slow' | 'day' {
    const id = hash(token);
    const mine = this.state.installs[id];
    if (!mine) return 'unknown';
    const at = this.now().getTime();
    const recent = (this.minute.get(id) ?? []).filter((x) => x > at - 60_000);
    if (recent.length >= this.options.perMinute) return 'slow';
    const day = this.day();
    if (mine.day !== day) Object.assign(mine, { day, count: 0 });
    if (mine.count >= this.options.perDay) return 'day';
    mine.count++;
    this.minute.set(id, [...recent, at]);
    this.save();
    return 'ok';
  }

  /**
   * Set money aside before calling the model, at the most the call can cost. Returns null
   * when that would pass the monthly limit, so the limit cannot be crossed even by many
   * calls at once.
   */
  reserve(usd: number): ((actual: number) => void) | null {
    const key = this.day().slice(0, 7);
    if (this.state.month.key !== key) this.state.month = { key, usd: 0 };
    if (this.state.month.usd + usd > this.options.monthlyUsd) return null;
    this.state.month.usd += usd;
    this.save();
    return (actual) => {
      if (this.state.month.key === key) this.state.month.usd = Math.max(0, this.state.month.usd - usd + actual);
      this.save();
    };
  }

  spent(): number {
    return this.state.month.usd;
  }
}
