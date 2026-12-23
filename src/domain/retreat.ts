/** A quiet half day, alone and offline. The plan is fixed when it starts, so it survives a closed app. */
export type BlockKind = 'arrive' | 'sit' | 'walk' | 'eat' | 'rest' | 'work' | 'write' | 'close';

export interface Block {
  kind: BlockKind;
  minutes: number;
}

export interface Retreat {
  startedAt: number;
  blocks: Block[];
}

export const BLOCK_TEXT: Record<BlockKind, { title: string; text: string }> = {
  arrive: { title: 'Arrive', text: 'Tell the people who may need you. Put away what you will not use. Drink some water.' },
  sit: { title: 'Sit', text: 'Sit in any way that is comfortable. Sounds, breath, thoughts: nothing has to be held on to.' },
  walk: { title: 'Walk', text: 'Walk slowly, indoors or outside. Feel each foot meet the ground. Look up when you cross a road.' },
  eat: { title: 'Eat', text: 'Eat as you normally would, without reading or watching. Notice the first bite and the last.' },
  rest: { title: 'Rest', text: 'Lie down. Sleeping is allowed.' },
  work: { title: 'Work with the hands', text: 'Wash, sweep, cook or water the plants. One thing, a little slower than usual.' },
  write: { title: 'Write', text: 'On paper, if you can. What kept coming back this morning?' },
  close: { title: 'Come back', text: 'Before you turn to the phone, choose the first thing you will do with it.' },
};

const b = (kind: BlockKind, minutes: number): Block => ({ kind, minutes });

export const RETREATS: Array<{ id: string; label: string; blocks: Block[] }> = [
  { id: 'two-hours', label: 'Two hours', blocks: [b('arrive', 10), b('sit', 20), b('walk', 15), b('sit', 20), b('work', 25), b('write', 15), b('sit', 10), b('close', 5)] },
  { id: 'half-day', label: 'Half a day', blocks: [b('arrive', 15), b('sit', 25), b('walk', 20), b('sit', 25), b('work', 40), b('eat', 40), b('rest', 30), b('walk', 15), b('sit', 20), b('write', 15), b('close', 5)] },
];

export const totalOf = (blocks: Block[]): number => blocks.reduce((n, x) => n + x.minutes, 0);

export interface Place {
  index: number;
  block: Block;
  /** Seconds left in this part. */
  left: number;
}

/** Which part it is now, from the clock alone. Null when it is over. */
export function placeAt(r: Retreat, now: number): Place | null {
  let end = r.startedAt;
  for (const [index, block] of r.blocks.entries()) {
    end += block.minutes * 60_000;
    if (now < end) return { index, block, left: Math.ceil((end - now) / 1000) };
  }
  return null;
}

/** When each new part begins, for the gentle vibration. */
export function changes(r: Retreat): Array<{ at: number; block: Block | null }> {
  let at = r.startedAt;
  return r.blocks.map((x, i) => {
    at += x.minutes * 60_000;
    return { at, block: r.blocks[i + 1] ?? null };
  });
}
