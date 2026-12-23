import { branchWords, nextNode } from '../src/domain/branch';
import { helpLines, helpRegion, needsCare } from '../src/domain/care';
import { newEntry } from '../src/domain/entry';
import { toRevisit } from '../src/domain/history';
import { derivePatterns } from '../src/domain/patterns';
import { PRACTICES, getPractice } from '../src/domain/practices';

describe('branching questions', () => {
  const branches = PRACTICES.filter((p) => p.branch);
  it('has no dead ends, loops or missing questions', () => {
    expect(branches.map((p) => p.id)).toEqual(['fear-tree', 'competing-needs']);
    for (const { branch, id } of branches) {
      const seen = new Set<string>();
      const walk = (at: string | null, depth: number): void => {
        expect(depth).toBeLessThan(10);
        if (at === null) return;
        const node = branch!.nodes[at];
        if (!node) throw new Error(`${id}: ${at} is missing`);
        seen.add(at);
        for (const to of node.options ? node.options.map((o) => o.to) : [node.to ?? null]) walk(to, depth + 1);
      };
      walk(branch!.start, 0);
      expect([...seen].sort()).toEqual(Object.keys(branch!.nodes).sort());
    }
  });
  it('gives different answers different questions', () => {
    const kind = getPractice('fear-tree')!.branch!.nodes.kind!;
    expect(nextNode(kind, 'What people will think of me')).toBe('who');
    expect(nextNode(kind, 'Not being able to cope')).toBe('before');
    expect(nextNode(kind, 'I don’t know')).toBe('body');
  });
  it('keeps only the answers on the path that was taken', () => {
    const b = getPractice('fear-tree')!.branch!;
    expect(branchWords(b, [{ nodeId: 'what', answer: ' They will say no ' }, { nodeId: 'kind', answer: 'What people will think of me' }, { nodeId: 'who', answer: '' }])).toEqual({ thought: 'They will say no', feeling: 'What people will think of me' });
  });
});

describe('dreams', () => {
  it('are never used in patterns', () => {
    const e = (id: string, tags: string[]) => newEntry({ id, kind: 'daily', createdAt: 1, dayKey: '2026-12-23', situation: 'work', action: 'scrolled', tags });
    expect(derivePatterns([e('a', []), e('b', [])], [])).toHaveLength(1);
    expect(derivePatterns([e('a', ['dream']), e('b', ['dream'])], [])).toEqual([]);
    expect(getPractice('dream-note')!.entryTags).toEqual(['dream']);
  });
});

describe('the care check', () => {
  it.each(['I want to die', 'thinking about ending my life', 'I don’t want to be alive', 'everyone is better off without me', 'I keep hurting myself', 'தற்கொலை பற்றி யோசிக்கிறேன்', 'enaku saaganum pola iruku', 'வாழ பிடிக்கவில்லை', 'मैं मरना चाहता हूँ', 'mujhe jeena nahi chahti', 'ఆత్మహత్య', 'ആത്മഹത്യ', 'ಆತ್ಮಹತ್ಯೆ', 'আত্মহত্যা'])('notices %s', (s) => expect(needsCare(s)).toBe(true));
  it.each(['The meeting killed my mood', 'I was dying to check the phone', 'I cut myself some slack', 'killing time on reels', 'my battery died', 'the end of my work day', 'நான் சாப்பிட்டேன்', 'I want to live more slowly', ''])('leaves “%s” alone', (s) => expect(needsCare(s)).toBe(false));
  it('offers help for the country, and a directory everywhere else', () => {
    expect(helpLines('IN')[0]!.url).toBe('tel:14416');
    expect(helpLines('US')[0]!.url).toBe('tel:988');
    for (const r of ['IN', 'US', 'DE', null]) expect(helpLines(r).some((l) => l.url === 'https://findahelpline.com')).toBe(true);
  });
  it('goes by where the phone is, not only by its language setting', () => {
    expect(helpRegion('US', 'Asia/Kolkata')).toBe('IN');
    expect(helpRegion('US', 'America/New_York')).toBe('US');
    expect(helpRegion('US', 'Europe/Berlin')).toBeNull();
    expect(helpRegion('IN', null)).toBe('IN');
  });
  it('does not hand such words back a month later', () => {
    const now = Date.now();
    const e = newEntry({ id: 'e', kind: 'incident', createdAt: now - 30 * 86_400_000, dayKey: '2026-11-23', situation: 'after lunch', thought: 'I want to die' });
    expect(toRevisit({ sessions: [], entries: [e], revisits: [], now })).toBeNull();
  });
});
