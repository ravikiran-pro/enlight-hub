/** The Pause screen is arranged by what is happening, not by technique. */
export const SITUATIONS: Array<{ id: string; title: string; practiceIds: string[] }> = [
  { id: 'scroll', title: 'I am about to scroll', practiceIds: ['intention-before-opening', 'after-send', 'urge-observation', 'boredom'] },
  { id: 'restless', title: 'I am restless', practiceIds: ['breathing', 'stillness', 'silent-sitting', 'walking'] },
  { id: 'tense', title: 'I feel tense', practiceIds: ['sound-silence', 'body-scan', 'breathing'] },
  { id: 'talking', title: 'I keep interrupting', practiceIds: ['urge-to-interrupt', 'impulse-pause'] },
  { id: 'working', title: 'I want to practise while working', practiceIds: ['next-action', 'effort-non-forcing', 'divided-attention', 'door-anchor'] },
  { id: 'attention', title: 'I want to train attention', practiceIds: ['attention-anchor', 'attention-switch', 'wide-view', 'thought-observation'] },
  { id: 'everyday', title: 'During ordinary things', practiceIds: ['quiet-time', 'eating', 'walking', 'first-reading', 'morning-intention'] },
  { id: 'understand', title: 'I want to understand something', practiceIds: ['habit-reconstruction', 'counterexample'] },
  { id: 'inside', title: 'Something inside me', practiceIds: ['fear-tree', 'competing-needs', 'feeling-place', 'belief-investigation'] },
  { id: 'bigger', title: 'Bigger questions', practiceIds: ['self-enquiry', 'impermanence'] },
  { id: 'ends', title: 'Morning and evening', practiceIds: ['dream-note', 'evening-review', 'gratitude'] },
];
