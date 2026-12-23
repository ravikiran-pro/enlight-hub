/** The Pause screen is arranged by what is happening, not by technique. */
export const SITUATIONS: Array<{ id: string; title: string; practiceIds: string[] }> = [
  { id: 'scroll', title: 'I am about to scroll', practiceIds: ['intention-before-opening', 'after-send', 'urge-observation', 'boredom'] },
  { id: 'restless', title: 'I am restless', practiceIds: ['breathing', 'stillness', 'silent-sitting', 'walking'] },
  { id: 'tense', title: 'I feel tense', practiceIds: ['sound-silence', 'body-scan', 'breathing'] },
  { id: 'talking', title: 'I keep interrupting', practiceIds: ['urge-to-interrupt', 'impulse-pause'] },
  { id: 'working', title: 'I want to practise while working', practiceIds: ['next-action', 'effort-non-forcing', 'divided-attention', 'door-anchor'] },
  { id: 'everyday', title: 'During ordinary things', practiceIds: ['eating', 'walking', 'first-reading', 'morning-intention'] },
  { id: 'understand', title: 'I want to understand something', practiceIds: ['habit-reconstruction', 'counterexample', 'belief-investigation', 'thought-observation', 'evening-review'] },
];
