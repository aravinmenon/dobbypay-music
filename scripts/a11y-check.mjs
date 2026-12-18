import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const failures = [];

const checkFile = (relPath, checks) => {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) {
    failures.push(`Missing file: ${relPath}`);
    return;
  }
  const content = fs.readFileSync(full, 'utf8');
  for (const { label, test } of checks) {
    if (!test(content)) {
      failures.push(`${relPath}: failed "${label}"`);
    }
  }
};

checkFile('dist/index.html', [
  { label: 'html lang attribute', test: (c) => /<html[^>]+lang=/i.test(c) },
  { label: 'title tag', test: (c) => /<title>[^<]+<\/title>/i.test(c) },
]);

checkFile('src/App.jsx', [
  { label: 'skip-to-content link', test: (c) => c.includes('skip-to-content') },
  { label: 'main landmark id', test: (c) => c.includes('id="main-content"') },
  { label: 'aria-live polite region', test: (c) => c.includes('aria-live="polite"') },
]);

checkFile('src/index.css', [
  { label: 'focus-visible indicator', test: (c) => c.includes(':focus-visible') },
  { label: 'prefers-reduced-motion media query', test: (c) => c.includes('prefers-reduced-motion') },
  { label: 'high contrast mode', test: (c) => c.includes('data-contrast="high"') },
]);

for (const comp of ['src/components/PodcastsView.jsx', 'src/components/SocialActivityModal.jsx', 'src/components/ShortcutsHelpModal.jsx']) {
  checkFile(comp, [
    {
      label: 'all <img> tags have alt attribute',
      test: (c) => {
        const imgs = c.match(/<img[\s\S]*?>/g) || [];
        return imgs.every((tag) => /\balt=/.test(tag));
      },
    },
    { label: 'aria-label attributes present', test: (c) => c.includes('aria-label=') },
  ]);
}

if (failures.length > 0) {
  console.error('A11y audit failed:\n' + failures.map((f) => ` - ${f}`).join('\n'));
  process.exit(1);
}

console.log('A11y audit passed: all checked landmarks, focus styles, reduced-motion, contrast, alt attributes, and ARIA labels are present.');
