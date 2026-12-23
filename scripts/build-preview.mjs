// Builds preview-web/return-preview.html: the whole app in one HTML file, for a quick look in a browser.
// Data lives in memory and is lost on reload. Reminders and other phone features do not work there.
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const out = 'dist-preview';
rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir ${out}`, {
  stdio: ['ignore', 'pipe', 'inherit'],
  env: { ...process.env, RETURN_WEB_PREVIEW: '1', EXPO_OFFLINE: '1', CI: '1' },
});
const dir = `${out}/_expo/static/js/web`;
const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
if (files.length !== 1) throw new Error(`expected one bundle, found ${files.length}`);
const js = readFileSync(`${dir}/${files[0]}`, 'utf8').replace(/<\/script/gi, '<\\/script');
const html = readFileSync(`${out}/index.html`, 'utf8')
  .replace(/<script src="[^"]*" defer><\/script>/g, '')
  .replace(/<link rel="icon"[^>]*>/, '');
const at = html.indexOf('</body>');
writeFileSync('preview-web/return-preview.html', `${html.slice(0, at)}<script>\n${js}\n</script>\n${html.slice(at)}`);
console.log('preview-web/return-preview.html written');
