// Lists every sentence the app can show, so a translation can be checked for gaps.
// Run: node scripts/strings.mjs [--missing]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/** Lessons stay in English until they are approved. The rest holds no words for people. */
const SKIP_FILES = /teachings\.ts$|lessons\.ts$|sample\.ts$|ai\.ts$|i18n\/|\.web\.ts$|last-error|types\.ts$/;
/** Object keys that hold words for people. */
const KEYS = new Set(['title', 'label', 'text', 'invitation', 'followUp', 'care', 'area', 'ask', 'placeholder', 'question', 'hint', 'summary', 'task', 'detail', 'focus', 'message', 'yes', 'no', 'name', 'body', 'reason']);
const WORDS = new Set(['exception', 'planned', 'sample', 'you', 'gentle', 'direct', 'quiet', 'comparative', 'socratic', 'challenging', 'running', 'paused', 'finished', 'stopped', 'unsure']);
const ATTRS = new Set(['label', 'title', 'placeholder', 'hint', 'accessibilityLabel', 'less', 'more']);

function* files(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.tsx?$/.test(p) && !SKIP_FILES.test(p)) yield p;
  }
}

export function collect(root = 'src') {
  const found = new Map();
  for (const path of files(root)) {
    const src = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const add = (s, sure = false) => {
      const v = s.trim();
      // One lowercase word is an id unless the app really shows it.
      if (!/[A-Za-z]{2}/.test(v) || (!sure && /^[a-z0-9_.-]+$/.test(v) && !WORDS.has(v)) || /^#/.test(v) || /^(return:|\/|https?:)/.test(v)) return;
      found.set(v, path);
    };
    /** The strings an expression may turn into. */
    const strings = (n, sure = false) => {
      if (!n) return;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) add(n.text, sure);
      else if (ts.isConditionalExpression(n)) { strings(n.whenTrue, sure); strings(n.whenFalse, sure); }
      else if (ts.isBinaryExpression(n)) { strings(n.left); strings(n.right); }
      else if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) strings(n.expression);
      else if (ts.isArrayLiteralExpression(n)) n.elements.forEach((e) => strings(e));
      else if (ts.isElementAccessExpression(n)) strings(n.expression);
    };
    const visit = (n) => {
      if (ts.isCallExpression(n) && /^(t|setStatus|setProblem)$/.test(n.expression.getText(src))) strings(n.arguments[0], true);
      if (ts.isJsxElement(n)) {
        const raw = n.openingElement.attributes.properties.some((a) => a.name?.getText(src) === 'raw');
        if (!raw) for (const c of n.children) {
          if (ts.isJsxText(c)) add(c.text.replace(/\s+/g, ' ').replace(/&nbsp;/g, ' '));
          else if (ts.isJsxExpression(c)) strings(c.expression);
        }
      }
      if (ts.isJsxAttribute(n) && ATTRS.has(n.name.getText(src))) strings(ts.isJsxExpression(n.initializer ?? n) ? n.initializer.expression : n.initializer);
      if (ts.isPropertyAssignment(n) && KEYS.has(n.name.getText(src).replace(/['"]/g, ''))) strings(n.initializer);
      if (ts.isPropertyAssignment(n) && /^(steps|kinds)$/.test(n.name.getText(src))) strings(n.initializer);
      // Plain word lists and label tables: const X = [...] or { a: 'Word' } in capitals.
      if (ts.isVariableDeclaration(n) && /^[A-Z_0-9]+$/.test(n.name.getText(src)) && n.initializer) {
        const init = ts.isAsExpression(n.initializer) ? n.initializer.expression : n.initializer;
        if (ts.isStringLiteral(init) || ts.isArrayLiteralExpression(init)) strings(init);
        if (ts.isObjectLiteralExpression(init)) init.properties.forEach((p) => ts.isPropertyAssignment(p) && strings(p.initializer));
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return found;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const all = collect();
  const { TA } = await import('../src/i18n/ta.ts');
  const list = process.argv.includes('--missing') ? [...all].filter(([s]) => !(s in TA)) : [...all];
  for (const [s, path] of list) console.log(`${path.replace('src/', '')}\t${s}`);
}
