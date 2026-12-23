import { logicalDayKey } from './time';
import type { Entry } from './types';

/**
 * The fictional sample journey from the product walkthrough. It is loaded only
 * on request, marked `sample: true`, and removed in one step. A new real
 * profile starts empty.
 */
export function sampleJourney(now: number, startMinute: number): Entry[] {
  const DAY = 24 * 60 * 60 * 1000;
  // Monday is four days before Friday; the most recent sample day is yesterday.
  const days = [
    {
      situation: 'Stuck on a task',
      feeling: '',
      thought: 'I should be doing the report',
      action: 'Opened Instagram for 18 minutes',
      consequence: 'Felt relieved for a moment',
      intention: 'Came to answer a friend',
      tags: [],
    },
    {
      situation: 'Answered a friend',
      feeling: '',
      thought: '',
      action: 'Finished replying and moved to reels',
      consequence: '',
      intention: '',
      tags: [],
    },
    {
      situation: 'Stuck again at work',
      feeling: '',
      thought: '',
      action: 'Wrote the next step and went back to work',
      consequence: '',
      intention: '',
      tags: [],
    },
    {
      situation: 'Sent a message',
      feeling: '',
      thought: '',
      action: 'After Send, I put the phone down without a reminder',
      consequence: '',
      intention: '',
      tags: [],
    },
    {
      situation: 'Planned break',
      feeling: '',
      thought: '',
      action: 'Chose a 20-minute break and returned on time',
      consequence: '',
      intention: '',
      tags: [],
    },
  ];

  return days.map((d, i) => {
    const createdAt = now - (days.length - i) * DAY;
    return {
      id: `sample-${i + 1}`,
      kind: 'incident',
      createdAt,
      dayKey: logicalDayKey(new Date(createdAt), startMinute),
      situation: d.situation,
      feeling: d.feeling,
      thought: d.thought,
      action: d.action,
      consequence: d.consequence,
      intention: d.intention,
      tags: d.tags,
      source: 'user',
      practiceId: null,
      usefulness: null,
      difficulty: null,
      deleted: false,
      sample: true,
    } satisfies Entry;
  });
}
