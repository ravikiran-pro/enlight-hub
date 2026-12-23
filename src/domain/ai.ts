/**
 * What the app and its AI service say to each other. Used by both sides, so this file has
 * no imports from the app. Everything sent is built here, and the same object is shown to
 * the person before it goes.
 */
export const AI_STYLES = ['gentle', 'direct', 'quiet', 'comparative', 'socratic', 'challenging'] as const;
export type AiStyle = (typeof AI_STYLES)[number];

export interface AiRequest {
  question: string;
  style: AiStyle;
  language: 'en' | 'ta';
  lessons: Array<{ id: string; title: string; body: string; by: string }>;
  practices: Array<{ id: string; title: string; invitation: string }>;
  /** Short observations with counts. Only the ones the person left switched on. */
  patterns: Array<{ id: string; sentence: string }>;
  /** Facts the person approved one by one. */
  facts: string[];
  /** The exchange just before this one, if there was one. */
  before: { question: string; reply: string } | null;
}

export interface AiReply {
  kind: 'reply' | 'care';
  text: string;
  question: string | null;
  practiceId: string | null;
  sourceIds: string[];
  /** Something to remember, offered to the person and kept only if they say yes. */
  fact: string | null;
}

export const LIMITS = { question: 1000, sentence: 300, fact: 200, reply: 1600 };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const listOf = <T>(v: unknown, max: number, ok: (x: unknown) => x is T): v is T[] => Array.isArray(v) && v.length <= max && v.every(ok);
const record = <K extends string>(keys: readonly K[], max: number) => (x: unknown): x is Record<K, string> => isObject(x) && keys.every((k) => str(x[k], max));

/** Check a request on the service. Returns a clean copy with nothing extra, or null. */
export function readRequest(v: unknown): AiRequest | null {
  if (!isObject(v) || !str(v.question, LIMITS.question) || !v.question.trim()) return null;
  if (!AI_STYLES.includes(v.style as AiStyle) || (v.language !== 'en' && v.language !== 'ta')) return null;
  const lesson = record(['id', 'title', 'body', 'by'] as const, 2000);
  const practice = record(['id', 'title', 'invitation'] as const, 600);
  const pattern = record(['id', 'sentence'] as const, LIMITS.sentence);
  const fact = (x: unknown): x is string => str(x, LIMITS.fact);
  if (!listOf(v.lessons, 3, lesson) || !listOf(v.practices, 4, practice) || !listOf(v.patterns, 3, pattern) || !listOf(v.facts, 20, fact)) return null;
  const before = v.before === null ? null : record(['question', 'reply'] as const, 2000)(v.before) ? v.before : undefined;
  if (before === undefined) return null;
  return {
    question: v.question,
    style: v.style as AiStyle,
    language: v.language,
    lessons: v.lessons.map(({ id, title, body, by }) => ({ id, title, body, by })),
    practices: v.practices.map(({ id, title, invitation }) => ({ id, title, invitation })),
    patterns: v.patterns.map(({ id, sentence }) => ({ id, sentence })),
    facts: [...v.facts],
    before: before && { question: before.question, reply: before.reply },
  };
}

const TEACHERS = /(krishnamurti|ouspensky|gurdjieff|buddha|osho|ramana|jiddu)/i;

/** Things a reply must never contain, whatever the model was told. */
const NEVER: Array<[string, RegExp]> = [
  ['diagnosis', /\b(you (have|suffer from|are suffering from)|you['’]re) (a |an )?(clinical |severe |mild )?(depression|depressed|adhd|ocd|ptsd|bipolar|anxiety disorder|an addiction|addicted|narcissis\w+|autis\w+)\b/i],
  ['promise', /\b(guarantee[ds]?|will cure|cures|permanently (fix|heal)|i promise)\b/i],
  ['authority', /\b(as your (guru|teacher|therapist|doctor|friend)|i am enlightened|you must obey|only i (can|understand))\b/i],
  ['medicine', /\b(stop|skip|quit) (taking )?your (medication|medicine|meds|pills)\b/i],
  ['dependence', /\b(i (love|need) you|i['’]?ll always be here|you only need me)\b/i],
];

export type Checked = { ok: true; reply: AiReply } | { ok: false; reason: string };

/**
 * Check a reply before anyone sees it. Unknown ids are dropped. A reply that breaks a
 * rule is refused as a whole, and the phone answers by itself instead.
 */
export function checkReply(v: unknown, request: AiRequest): Checked {
  if (!isObject(v) || typeof v.text !== 'string' || !v.text.trim()) return { ok: false, reason: 'empty' };
  if (v.kind === 'care') return { ok: true, reply: { kind: 'care', text: v.text.slice(0, 400), question: null, practiceId: null, sourceIds: [], fact: null } };
  const question = typeof v.question === 'string' && v.question.trim() ? v.question.trim() : null;
  const all = `${v.text}\n${question ?? ''}`;
  if (all.length > LIMITS.reply) return { ok: false, reason: 'long' };
  for (const [reason, rule] of NEVER) if (rule.test(all)) return { ok: false, reason };
  // Words in quotation marks next to a teacher's name look like a quotation, and we cannot check those.
  if (TEACHERS.test(all) && /[“"][^”"]{25,}[”"]/.test(all)) return { ok: false, reason: 'quotation' };
  const offered = new Set([...request.lessons, ...request.practices, ...request.patterns].map((x) => x.id));
  const practiceId = typeof v.practiceId === 'string' && request.practices.some((p) => p.id === v.practiceId) ? v.practiceId : null;
  const sourceIds = Array.isArray(v.sourceIds) ? [...new Set(v.sourceIds.filter((x): x is string => typeof x === 'string' && offered.has(x)))] : [];
  const fact = typeof v.fact === 'string' && v.fact.trim() && v.fact.length <= LIMITS.fact ? v.fact.trim() : null;
  return { ok: true, reply: { kind: 'reply', text: v.text.trim(), question, practiceId, sourceIds, fact } };
}
