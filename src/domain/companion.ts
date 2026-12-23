import { getLesson, LESSONS } from './lessons';
import { PRACTICES, getPractice } from './practices';
import type { PatternCard } from './patterns';
import { labelOf } from './patterns';
import type { HelpStyle, Lesson, Practice, Profile } from './types';

export interface CompanionRequest {
  question: string;
  style: HelpStyle;
  profile: Profile;
  /** Patterns the person has not rejected. Only summaries leave the device, and only with consent. */
  patterns: PatternCard[];
  /** The lessons and practices that retrieval selected for this question. */
  lessons: Lesson[];
  practices: Practice[];
}

export interface CompanionReply {
  text: string;
  /** Lesson ids, practice ids and pattern keys used to write the reply. Shown by 'Why do you suggest this?'. */
  sourceIds: string[];
  /** A practice the person can start directly from the reply, if any. */
  practiceId: string | null;
  provider: 'local' | 'remote';
}

export interface CompanionProvider {
  readonly name: 'local' | 'remote';
  reply(req: CompanionRequest): Promise<CompanionReply>;
}

const STOP = new Set(['the', 'and', 'but', 'with', 'that', 'this', 'what', 'when', 'have', 'from', 'about', 'like', 'just', 'they', 'them', 'your', 'you', 'for', 'are', 'was', 'not', 'can', 'how', 'why', 'does', 'did', 'its', 'into', 'out', 'too', 'there']);

/** Light stemming so "scrolling", "scrolled" and "scroll" meet in the same place. */
export function stem(word: string): string {
  for (const suffix of ['ing', 'ed', 'es', 's']) {
    if (word.length > suffix.length + 3 && word.endsWith(suffix)) {
      return word.slice(0, -suffix.length);
    }
  }
  return word;
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
}

/**
 * Local retrieval over the approved lessons and practices. Scores topic and
 * situation-tag matches, so a question about phone use retrieves phone lessons.
 * Returns at most `limit` lessons and their linked practices.
 */
export function retrieve(question: string, limit = 2): { lessons: Lesson[]; practices: Practice[] } {
  const words = new Set(tokens(question));
  const scored = LESSONS.map((lesson) => {
    let score = 0;
    for (const t of lesson.topics) if (words.has(t)) score += 2;
    for (const w of tokens(lesson.title)) if (words.has(w)) score += 1;
    for (const w of tokens(lesson.body)) if (words.has(w)) score += 0.2;
    return { lesson, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const lessons = scored.slice(0, limit).map((x) => x.lesson);
  const practiceIds = new Set(lessons.flatMap((l) => l.practiceIds));
  const practices = PRACTICES.filter((p) => practiceIds.has(p.id) || p.situationTags.some((t) => words.has(t)))
    .filter((p) => p.phase === 'First app' || p.phase === 'Pilot')
    .slice(0, 3);
  return { lessons, practices };
}

function attributionNote(lesson: Lesson): string {
  if (lesson.attribution === 'Return') return '';
  return ` (${lesson.attribution}, paraphrased by Return. Read the source to check the wording and context.)`;
}

/**
 * Deterministic companion used when no AI service is configured or consent
 * has not been given. It only composes from approved lessons, practices and
 * the person's own patterns, so it cannot invent quotes or claim authority.
 */
export class LocalCompanion implements CompanionProvider {
  readonly name = 'local' as const;

  async reply(req: CompanionRequest): Promise<CompanionReply> {
    const lesson = req.lessons[0];
    const practice = req.practices[0] ?? (lesson ? getPractice(lesson.practiceIds[0] ?? '') : undefined);
    const pattern = req.patterns[0];
    const sourceIds: string[] = [];
    const parts: string[] = [];

    if (pattern && pattern.status !== 'rejected') {
      sourceIds.push(pattern.key);
      parts.push(`${pattern.sentence} Does that match what happened, or is something missing?`);
    }

    if (lesson) {
      sourceIds.push(lesson.id);
    }

    switch (req.style) {
      case 'gentle':
        if (lesson) parts.unshift(`${lesson.title}. ${lesson.body}${attributionNote(lesson)}`);
        if (practice) parts.push(`You could try “${practice.title}” for about ${Math.max(1, Math.round(practice.durationSec / 60))} minute${practice.durationSec > 60 ? 's' : ''}. Take it slowly.`);
        break;
      case 'direct':
        if (practice) parts.push(`Test it: ${practice.invitation} Then answer: ${practice.followUp}`);
        if (lesson) parts.push(`The idea behind it: ${lesson.body}${attributionNote(lesson)}`);
        break;
      case 'quiet':
        if (practice) parts.push(`${practice.invitation}`);
        break;
      case 'comparative': {
        const others = req.lessons.slice(0, 2);
        if (others.length >= 2) {
          parts.push(
            others
              .map((l) => `${l.title}: ${l.body}${attributionNote(l)}`)
              .join(' Compare the two: which one fits the moment you described?'),
          );
          others.forEach((l) => sourceIds.push(l.id));
        } else if (lesson) {
          parts.push(`${lesson.title}. ${lesson.body}${attributionNote(lesson)} Would a second, different approach help?`);
        }
        break;
      }
    }

    if (parts.length === 0) {
      parts.push(
        'I do not have a specific approach for that yet. Tell me about the last moment it came up: what happened just before, and what you did next. Meanwhile, try a short attention exercise.',
      );
      const fallback = getPractice('first-reading');
      if (fallback) sourceIds.push(fallback.id);
    }

    const practiceId = practice?.id ?? null;
    if (practiceId) sourceIds.push(practiceId);

    return {
      text: parts.join('\n\n'),
      sourceIds: [...new Set(sourceIds)],
      practiceId,
      provider: 'local',
    };
  }
}

/** Human-readable explanation for 'Why do you suggest this?'. */
export function explainSources(sourceIds: string[], patterns: PatternCard[]): Array<{ id: string; title: string; detail: string }> {
  return sourceIds.map((id) => {
    const lesson = getLesson(id);
    if (lesson) {
      return {
        id,
        title: lesson.title,
        detail: lesson.attribution === 'Return'
          ? 'An approved Return lesson, written in original words.'
          : `An approved lesson paraphrasing ${lesson.attribution}. Source: ${lesson.sourceUrl ?? 'not recorded'}`,
      };
    }
    const practice = getPractice(id);
    if (practice) {
      return { id, title: practice.title, detail: `A practice from the ${practice.area} area (${practice.phase}).` };
    }
    const pattern = patterns.find((p) => p.key === id);
    if (pattern) {
      return {
        id,
        title: `${labelOf(pattern.context)} and ${labelOf(pattern.behaviour)}`,
        detail: pattern.sentence,
      };
    }
    return { id, title: id, detail: 'Source not found in the current library.' };
  });
}
