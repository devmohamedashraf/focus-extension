// Checks manifest.json and that every file the extension points to exists:
// files named in the manifest, and scripts, styles and images in each page.
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const errors = [];
const m = JSON.parse(readFileSync('manifest.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

if (m.manifest_version !== 3) errors.push('manifest_version must be 3');
if (!/^\d+(\.\d+){0,3}$/.test(m.version)) errors.push(`version "${m.version}" is not a Chrome version`);
if (pkg.version !== m.version) errors.push(`package.json version ${pkg.version} does not match manifest ${m.version}`);
if (!m.name || !m.description) errors.push('name and description are required');
if (m.description.length > 132) errors.push('description is longer than the 132 characters the store allows');

const files = new Set([
  m.background?.service_worker,
  m.action?.default_popup,
  m.options_ui?.page,
  ...Object.values(m.icons ?? {}),
  ...Object.values(m.action?.default_icon ?? {}),
  ...(m.web_accessible_resources ?? []).flatMap((r) => r.resources)
].filter(Boolean));

for (const page of readdirSync('.').filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(page, 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) files.add(ref);
}
for (const css of readdirSync('.').filter((f) => f.endsWith('.css'))) {
  for (const [, ref] of readFileSync(css, 'utf8').matchAll(/url\(["']?(?!data:)([^"')]+)["']?\)/g)) files.add(ref);
}
for (const f of files) if (!existsSync(f)) errors.push(`missing file: ${f}`);

if (errors.length) {
  console.error(errors.map((e) => `✖ ${e}`).join('\n'));
  process.exit(1);
}
console.log(`✔ manifest ${m.version}, ${files.size} referenced files present`);
