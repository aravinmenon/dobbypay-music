/**
 * Copy the built debug APK into public/downloads and update apk-releases.json.
 * Usage: node scripts/publish-apk.mjs [version]
 * Default version: package.json version
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = String(process.argv[2] || pkg.version).replace(/^v/, '');
const srcApk = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const outDir = path.join(root, 'public', 'downloads');
const manifestPath = path.join(outDir, 'apk-releases.json');
const fileName = `dobby-music-${version}.apk`;
const destApk = path.join(outDir, fileName);

if (!fs.existsSync(srcApk)) {
  console.error('APK not found. Run npm run cap:apk first.\n', srcApk);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

// Delete all previous APK files — keep only the current build
for (const existing of fs.readdirSync(outDir)) {
  if (/^dobby-music-.*\.apk$/i.test(existing) && existing !== fileName && existing !== 'dobby-music-latest.apk') {
    fs.unlinkSync(path.join(outDir, existing));
    console.log(`Deleted previous APK: ${existing}`);
  }
}

fs.copyFileSync(srcApk, destApk);

const latestLink = path.join(outDir, 'dobby-music-latest.apk');
fs.copyFileSync(srcApk, latestLink);

const sizeBytes = fs.statSync(destApk).size;
const entry = {
  version,
  label: `v${version}`,
  file: fileName,
  url: `/downloads/${fileName}`,
  latestUrl: '/downloads/dobby-music-latest.apk',
  sizeBytes,
  builtAt: new Date().toISOString(),
  channel: 'debug',
  notes: 'Android debug APK for sideload install',
};

const manifest = {
  app: 'Dobby Music',
  packageId: 'com.dobbypay.music',
  releases: [entry],
  latest: entry,
  previous: null,
  updatedAt: new Date().toISOString(),
};

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Published ${fileName} (${(sizeBytes / 1024 / 1024).toFixed(2)} MB)`);
console.log(`Latest → /downloads/dobby-music-latest.apk (current only; previous deleted)`);
