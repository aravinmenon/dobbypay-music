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
fs.copyFileSync(srcApk, destApk);

const latestLink = path.join(outDir, 'dobby-music-latest.apk');
fs.copyFileSync(srcApk, latestLink);

const sizeBytes = fs.statSync(destApk).size;
let manifest = { app: 'Dobby Music', packageId: 'com.dobbypay.music', releases: [] };
if (fs.existsSync(manifestPath)) {
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    /* keep default */
  }
}
if (!Array.isArray(manifest.releases)) manifest.releases = [];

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

manifest.releases = [
  entry,
  ...manifest.releases.filter((r) => r.version !== version),
].slice(0, 8);

manifest.latest = entry;
manifest.previous = manifest.releases[1] || null;
manifest.updatedAt = new Date().toISOString();

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Published ${fileName} (${(sizeBytes / 1024 / 1024).toFixed(2)} MB)`);
console.log(`Latest → /downloads/dobby-music-latest.apk`);
if (manifest.previous) {
  console.log(`Previous → ${manifest.previous.url} (${manifest.previous.label})`);
}
