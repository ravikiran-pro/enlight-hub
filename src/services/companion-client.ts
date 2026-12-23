import { LocalCompanion, type CompanionProvider, type CompanionReply, type CompanionRequest } from '../domain/companion';
import type { Consent } from '../domain/types';

/**
 * The AI companion. The app talks only to the Return companion service
 * (server/index.mjs), which holds the model API key. The key is never in the app.
 *
 * Privacy rules enforced here:
 * - Nothing leaves the device unless `aiSharing` is on AND a service URL is configured.
 * - Only the chosen question, the approved lesson and practice text, and (if the person
 *   allowed memory) short pattern summaries are sent. Journal entries are never sent.
 * - Source ids in the reply are accepted only if they were offered in the request.
 *
 * When the service is unconfigured, offline, slow or refuses, the local companion answers.
 */

export const COMPANION_URL: string | undefined = process.env.EXPO_PUBLIC_RETURN_AI_URL || undefined;

export class RemoteCompanion implements CompanionProvider {
  readonly name = 'remote' as const;
  constructor(
    private readonly baseUrl: string,
    private readonly sharePatterns: boolean,
    private readonly timeoutMs = 15_000,
  ) {}

  async reply(request: CompanionRequest): Promise<CompanionReply> {
    // Without permission to use what the person recorded, no pattern leaves the phone.
    const req = this.sharePatterns ? request : { ...request, patterns: [] };
    const offered = new Set<string>([
      ...req.lessons.map((l) => l.id),
      ...req.practices.map((p) => p.id),
      ...req.patterns.map((p) => p.key),
    ]);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/companion`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: req.question.slice(0, 1000),
          style: req.style,
          lessons: req.lessons.map((l) => ({ id: l.id, title: l.title, body: l.body, attribution: l.attribution, sourceUrl: l.sourceUrl ?? null })),
          practices: req.practices.map((p) => ({ id: p.id, title: p.title, invitation: p.invitation, followUp: p.followUp })),
          patterns: req.patterns.map((p) => ({ key: p.key, sentence: p.sentence, matchCount: p.matchCount, contextCount: p.contextCount })),
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`companion service returned ${res.status}`);
      const data = (await res.json()) as { text?: unknown; sourceIds?: unknown };
      if (typeof data.text !== 'string' || data.text.trim().length === 0) throw new Error('empty reply');
      const sourceIds = Array.isArray(data.sourceIds)
        ? data.sourceIds.filter((id): id is string => typeof id === 'string' && offered.has(id))
        : [];
      return {
        text: data.text.slice(0, 2000),
        sourceIds: sourceIds.length > 0 ? sourceIds : [...offered].slice(0, 2),
        practiceId: req.practices[0]?.id ?? null,
        provider: 'remote',
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Choose the companion for this request. Returns the remote provider when allowed,
 * wrapped so that any failure falls back to the local companion.
 */
export function companionFor(consent: Consent): { provider: CompanionProvider; remoteReady: boolean } {
  const local = new LocalCompanion();
  if (!consent.aiSharing || !COMPANION_URL) return { provider: local, remoteReady: false };
  const remote = new RemoteCompanion(COMPANION_URL, consent.memory);
  return {
    remoteReady: true,
    provider: {
      name: 'remote',
      async reply(req) {
        try {
          return await remote.reply(req);
        } catch {
          return local.reply(req);
        }
      },
    },
  };
}
