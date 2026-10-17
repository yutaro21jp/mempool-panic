import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';

// Installed production packages plus ws, which the Node receipt adapter uses
// despite its current devDependency declaration. nostr-wasm is optional and
// is not imported by the app's nostr-tools/pure, pool or nip19 entry points.
const lockText = await readFile(new URL('../package-lock.json', import.meta.url), 'utf8');
const lock = JSON.parse(lockText);
const root = new URL('../', import.meta.url);
const packages = Object.entries(lock.packages).filter(([path, info]) =>
  path && ((!info.dev && !info.devOptional) || path === 'node_modules/ws') && path !== 'node_modules/nostr-wasm');
const sections = [
  'MEMPOOL PANIC — installed dependency notices',
  `package-lock.json SHA-256: ${createHash('sha256').update(lockText).digest('hex')}`,
  'Includes installed production dependencies and the Node ws relay adapter.',
  'Some listed packages are not bundled into the browser. The unused optional',
  'nostr-wasm package is excluded. Fonts and adapted nostr-zap code also have',
  'separate notices linked from THIRD_PARTY.md.',
  '',
];
for (const [path, info] of packages) {
  const directory = new URL(`${path}/`, root);
  const metadata = JSON.parse(await readFile(new URL('package.json', directory), 'utf8'));
  if (metadata.version !== info.version) throw new Error(`Installed version differs from lock: ${path}`);
  const notices = (await readdir(directory, {withFileTypes:true})).filter(file =>
    file.isFile() && /^(licen[sc]e|copying|copyright|notice|unlicense)([._-].*)?$/i.test(file.name)).map(file=>file.name).sort();
  const texts = [];
  for (const file of notices) texts.push(`Source: ${path}/${file}\n\n${await readFile(new URL(file, directory), 'utf8')}`);
  if (!texts.length) {
    // These packages publish the full permission/copyright in their README.
    const readme = await readFile(new URL('README.md', directory), 'utf8');
    const license = readme.match(/^## license\s*\n([\s\S]+)$/im)?.[1];
    if (!license || !license.includes('Permission is hereby granted')) throw new Error(`No full notice found: ${path}`);
    texts.push(`Source: ${path}/README.md (License section)\n\n${license}`);
  }
  sections.push('='.repeat(72), `${metadata.name} ${metadata.version} — ${metadata.license ?? info.license}`, ...texts, '');
}
await writeFile(new URL('public/licenses/DEPENDENCY_NOTICES.txt', root), sections.join('\n'));
console.log(`Collected notices for ${packages.length} installed packages.`);
