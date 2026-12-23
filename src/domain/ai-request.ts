import { getLanguage, t } from '../i18n';
import type { AiRequest } from './ai';
import type { CompanionRequest } from './companion';

export interface MemoryFact {
  id: string;
  /** Words the person approved, or wrote themselves. */
  text: string;
  createdAt: number;
}

export interface Included {
  patterns: boolean;
  facts: boolean;
  before: boolean;
}

/**
 * The exact object that goes to the service. The preview shows this same object, so what
 * the person reads and what is sent cannot differ. Moments themselves are never in it.
 */
export function buildAiRequest(req: CompanionRequest, extra: { facts: MemoryFact[]; before: { question: string; reply: string } | null; include: Included }): AiRequest {
  const { include } = extra;
  return {
    question: req.question.trim().slice(0, 1000),
    style: req.style,
    language: getLanguage(),
    lessons: req.lessons.slice(0, 3).map((l) => ({ id: l.id, title: l.title, body: l.body, by: l.attribution === 'Return' ? 'Return' : `paraphrase of ${l.attribution}` })),
    practices: req.practices.slice(0, 4).map((p) => ({ id: p.id, title: t(p.title), invitation: t(p.invitation) })),
    patterns: include.patterns ? req.patterns.slice(0, 3).map((p) => ({ id: p.key, sentence: p.sentence.slice(0, 300) })) : [],
    facts: include.facts ? extra.facts.slice(0, 20).map((f) => f.text.slice(0, 200)) : [],
    before: include.before && extra.before ? { question: extra.before.question.slice(0, 1000), reply: extra.before.reply.slice(0, 1000) } : null,
  };
}
