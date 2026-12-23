import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CircleView } from '../src/domain/circles';
import { BLOCK_TEXT, RETREATS, changes, placeAt, totalOf } from '../src/domain/retreat';
import { createApp } from '../server/app';
import { Circles } from '../server/circles';
import { Ledger } from '../server/ledger';

describe('a quiet half day', () => {
  const r = { startedAt: 0, blocks: RETREATS[0]!.blocks };
  it('is as long as it says and every part has words', () => {
    expect(RETREATS.map((x) => totalOf(x.blocks))).toEqual([120, 250]);
    for (const x of RETREATS) for (const b of x.blocks) expect(BLOCK_TEXT[b.kind].text).toBeTruthy();
  });
  it('finds its place from the clock, even after the app was closed', () => {
    expect(placeAt(r, 0)).toMatchObject({ index: 0, left: 600 });
    expect(placeAt(r, 10 * 60_000)).toMatchObject({ index: 1, left: 1200 });
    expect(placeAt(r, 120 * 60_000)).toBeNull();
    expect(changes(r).map((c) => c.at / 60_000)).toEqual([10, 30, 45, 65, 90, 105, 115, 120]);
  });
});

describe('circles', () => {
  let server: Server;
  let url = '';
  let day = '2026-12-23';
  const ask = async (token: string, path: string, body?: unknown) => {
    const res = await fetch(`${url}/circles${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = (await res.json()) as { circles?: CircleView[]; error?: string };
    return { status: res.status, circles: data.circles ?? [], error: data.error };
  };
  const person = async () => ((await (await fetch(`${url}/install`, { method: 'POST' })).json()) as { token: string }).token;
  beforeEach(async () => {
    day = '2026-12-23';
    const now = () => new Date(`${day}T10:00:00Z`);
    const ledger = new Ledger({ perDay: 5, perMinute: 5, joinsPerDay: 100, monthlyUsd: 1, now });
    const circles = new Circles({ ledger, now });
    server = createApp({ provider: null, ledger, price: { input: 1, output: 1 }, also: circles.handle, forget: (x) => circles.forget(x) });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterEach(() => { server.closeAllConnections(); server.close(); });

  const group = async (n: number) => {
    const people = await Promise.all(Array.from({ length: n }, person));
    const made = (await ask(people[0]!, '', { name: 'காலை', alias: 'A' })).circles[0]!;
    for (const [i, p] of people.slice(1).entries()) expect((await ask(p, '/join', { code: made.code, alias: `P${i}` })).status).toBe(200);
    return { people, id: made.id, code: made.code! };
  };

  it('needs a known phone and a right code', async () => {
    expect((await ask('x'.repeat(30), '')).status).toBe(401);
    const a = await person();
    expect((await ask(a, '/join', { code: 'WRONG', alias: 'A' })).error).toBe('code');
    for (let i = 0; i < 9; i++) await ask(a, '/join', { code: 'WRONG', alias: 'A' });
    expect((await ask(a, '/join', { code: 'WRONG', alias: 'A' })).status).toBe(429);
  });
  it('shows a total only when three people shared, and never one person’s number', async () => {
    const { people, id } = await group(3);
    await ask(people[0]!, `/${id}/share`, { count: 4 });
    const two = await ask(people[1]!, `/${id}/share`, { count: 2 });
    expect(two.circles[0]!.week).toEqual({ people: 2, total: null });
    const three = await ask(people[2]!, `/${id}/share`, { count: 1 });
    expect(three.circles[0]!.week).toEqual({ people: 3, total: 7 });
    expect(three.circles[0]!.code).toBeNull();
    day = '2026-12-31';
    expect((await ask(people[0]!, '')).circles[0]!.week.total).toBeNull();
  });
  it('refuses outsiders, free text, links and silly numbers', async () => {
    const { people, id } = await group(2);
    const outsider = await person();
    expect((await ask(outsider, `/${id}/share`, { count: 1 })).status).toBe(404);
    expect((await ask(people[0]!, `/${id}/signal`, { signal: 'call me' })).status).toBe(400);
    for (const count of [-1, 1.5, 9999, '3']) expect((await ask(people[0]!, `/${id}/share`, { count })).status).toBe(400);
    for (const alias of ['www.x.com', '9876543210', '', 'a'.repeat(99)]) expect((await ask(outsider, '', { name: 'ok', alias })).status).toBe(400);
  });
  it('lets someone hide, report, remove and leave', async () => {
    const { people, id, code } = await group(3);
    const [a, b] = people as [string, string, string];
    const them = (await ask(b, '')).circles[0]!.members.find((m) => m.alias === 'P1')!;
    expect((await ask(b, `/${id}/report`, { memberId: them.id })).circles[0]!.members).toHaveLength(2);
    expect((await ask(a, '')).circles[0]!.members).toHaveLength(3);
    expect((await ask(b, `/${id}/remove`, { memberId: them.id })).status).toBe(403);
    const after = await ask(a, `/${id}/remove`, { memberId: them.id });
    expect(after.circles[0]!.members).toHaveLength(2);
    expect(after.circles[0]!.code).not.toBe(code);
    expect((await ask(b, `/${id}/leave`, {})).circles).toEqual([]);
  });
  it('forgets someone who deletes everything, and passes the circle on', async () => {
    const { people, id } = await group(2);
    await fetch(`${url}/install`, { method: 'DELETE', headers: { authorization: `Bearer ${people[0]}` } });
    const left = (await ask(people[1]!, '')).circles[0]!;
    expect(left).toMatchObject({ id, owner: true });
    expect(left.members).toHaveLength(1);
  });
});
