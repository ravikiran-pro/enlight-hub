/**
 * Export Return's single-source-of-truth knowledge base (practices, lessons,
 * draft teacher paraphrases, questions, and facet tags) to JSON for the Python
 * backend (`backend/app/data/knowledge_base.json`).
 *
 * Run with: node scripts/export-kb.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outPath = resolve(root, 'backend/app/data/knowledge_base.json');
const cache = new Map();

function loadTs(filePath) {
  const full = filePath.endsWith('.ts')
    ? filePath
    : existsSync(filePath + '.ts')
      ? filePath + '.ts'
      : filePath;
  if (cache.has(full)) return cache.get(full).exports;
  const source = readFileSync(full, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName: full,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  cache.set(full, mod);
  const req = createRequire(full);
  const localRequire = (spec) => {
    if (spec.startsWith('.')) return loadTs(resolve(dirname(full), spec));
    return req(spec);
  };
  new Function('exports', 'require', 'module', '__filename', '__dirname', outputText)(
    mod.exports,
    localRequire,
    mod,
    full,
    dirname(full),
  );
  return mod.exports;
}

const { PRACTICES } = loadTs(resolve(root, 'src/domain/practices.ts'));
const { LESSONS } = loadTs(resolve(root, 'src/domain/lessons.ts'));
const { TEACHINGS } = loadTs(resolve(root, 'src/domain/teachings.ts'));
const { QUESTIONS } = loadTs(resolve(root, 'src/domain/questions.ts'));
const { SITUATIONS } = loadTs(resolve(root, 'src/domain/situations.ts'));
const { FACET_NAMES, PRACTICE_FACETS } = loadTs(resolve(root, 'src/domain/facets.ts'));

const payload = {
  version: 1,
  exportedAt: new Date().toISOString(),
  practices: PRACTICES,
  lessons: LESSONS.filter((l) => l.attribution === 'Return'),
  teachings: TEACHINGS,
  questions: QUESTIONS,
  situations: SITUATIONS,
  facets: FACET_NAMES,
  practiceFacets: PRACTICE_FACETS,
};

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

console.log(
  `Exported knowledge base to ${outPath}: ` +
    `${payload.practices.length} practices, ` +
    `${payload.lessons.length} Return lessons, ` +
    `${payload.teachings.length} draft teacher lessons, ` +
    `${payload.questions.length} questions`,
);
