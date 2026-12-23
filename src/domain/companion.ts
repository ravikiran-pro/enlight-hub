import { getLesson, isApproved, visibleLessons } from './lessons';
import { PRACTICES, getPractice } from './practices';
import type { PatternCard } from './patterns';
import { deriveTags, labelOf } from './patterns';
import { t } from '../i18n';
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
  // Themes let a question in Tamil find the same practices as one in English.
  const words = new Set([...tokens(question), ...deriveTags(question)]);
  const scored = visibleLessons().map((lesson) => {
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
    .slice(0, 3);
  return { lessons, practices };
}

function attributionNote(lesson: Lesson): string {
  if (lesson.attribution === 'Return') return '';
  return ` (${t('{name}, paraphrased by Return. Read the source to check the wording and context.', { name: lesson.attribution })})`;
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
      parts.push(`${pattern.sentence} ${t('Does that match what happened, or is something missing?')}`);
    }

    if (lesson) {
      sourceIds.push(lesson.id);
    }

    switch (req.style) {
      case 'gentle':
        if (lesson) parts.unshift(`${t(lesson.title)}. ${t(lesson.body)}${attributionNote(lesson)}`);
        if (practice) parts.push(practice.durationSec > 0 ? t('You could try “{title}”, about {n} min. Take it slowly.', { title: t(practice.title), n: Math.max(1, Math.round(practice.durationSec / 60)) }) : t('You could try “{title}”. Take it slowly.', { title: t(practice.title) }));
        break;
      case 'direct':
        if (practice) parts.push(t('Test it: {a} Then answer: {b}', { a: t(practice.invitation), b: t(practice.followUp) }));
        if (lesson) parts.push(`${t('The idea behind it:')} ${t(lesson.body)}${attributionNote(lesson)}`);
        break;
      case 'quiet':
        if (practice) parts.push(t(practice.invitation));
        break;
      case 'socratic':
        parts.length = 0;
        parts.push(pattern ? `${t('What was happening just before the last time?')} ${t('And was there a time it went differently?')}` : t('What was happening just before the last time?'));
        if (practice) parts.push(t(practice.followUp));
        break;
      case 'challenging':
        parts.push(t('What would show you that this explanation is wrong? Try to remember one time it did not happen.'));
        if (lesson?.contraryView) parts.push(`${t('Another view:')} ${t(lesson.contraryView)}`);
        if (practice) parts.push(t('Test it: {a} Then answer: {b}', { a: t(practice.invitation), b: t(practice.followUp) }));
        break;
      case 'comparative': {
        // Two different voices when there are two, otherwise the two closest lessons.
        const first = req.lessons[0];
        const second = req.lessons.find((l) => l.attribution !== first?.attribution) ?? req.lessons[1];
        const others = first && second ? [first, second] : [];
        if (others.length >= 2) {
          parts.push(
            others
              .map((l) => `${t(l.title)}: ${t(l.body)}${attributionNote(l)}`)
              .join('\n\n')
              .concat(`\n\n${t('They do not agree, and that is fine. Which one fits the moment you described?')}`),
          );
          others.forEach((l) => sourceIds.push(l.id));
        } else if (lesson) {
          parts.push(`${t(lesson.title)}. ${t(lesson.body)}${attributionNote(lesson)}${lesson.contraryView ? `\n\n${t('Another view:')} ${t(lesson.contraryView)}` : ''}`);
        }
        break;
      }
    }

    if (parts.length === 0) {
      parts.push(
        t('I do not have a specific approach for that yet. Tell me about the last moment it came up: what happened just before, and what you did next. Meanwhile, try a short attention exercise.'),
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
        title: t(lesson.title),
        detail: lesson.attribution === 'Return'
          ? t('A Return lesson, in our own words.')
          : `${isApproved(lesson) ? '' : `${t('Draft, not yet approved.')} `}${t('Our paraphrase of {name}. Source: {url}', { name: lesson.attribution, url: lesson.sourceUrl ?? '' })}`,
      };
    }
    const practice = getPractice(id);
    if (practice) {
      return { id, title: t(practice.title), detail: t('A practice from the Return library.') };
    }
    const pattern = patterns.find((p) => p.key === id);
    if (pattern) {
      return {
        id,
        title: `${labelOf(pattern.context)} → ${labelOf(pattern.behaviour)}`,
        detail: pattern.sentence,
      };
    }
    return { id, title: id, detail: t('Source not found in the current library.') };
  });
}
