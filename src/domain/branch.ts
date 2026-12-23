import type { Branch, BranchNode, EntryPart } from './types';

export interface BranchStep {
  nodeId: string;
  /** The option chosen or the words written. Empty when skipped. */
  answer: string;
}

/** Where an answer leads. Null means the end. */
export function nextNode(node: BranchNode, answer: string): string | null {
  if (node.options) return (node.options.find((o) => o.label === answer) ?? node.options[node.options.length - 1]!).to;
  return node.to ?? null;
}

/** Only the answers on the path that was really taken, in the parts of a moment they belong to. */
export function branchWords(branch: Branch, path: BranchStep[], translate: (s: string) => string = (s) => s): Partial<Record<EntryPart, string>> {
  const out: Partial<Record<EntryPart, string>> = {};
  for (const { nodeId, answer } of path) {
    const node = branch.nodes[nodeId];
    const part = node?.write ?? node?.part;
    if (!part || !answer.trim()) continue;
    const text = node?.options ? translate(answer) : answer.trim();
    out[part] = out[part] ? `${out[part]}\n${text}` : text;
  }
  return out;
}
