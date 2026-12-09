/**
 * Brand logo + APK release helpers for Admin / Super Admin.
 * Writable runtime data lives under /data (survives process restarts;
 * on Render free disk is still ephemeral across deploys).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const BRAND_DIR = path.join(DATA_DIR, 'branding');
const DOWNLOADS_DIR = path.join(DATA_DIR, 'downloads');
const PUBLIC_DOWNLOADS = path.join(ROOT, 'public', 'downloads');
const DIST_DOWNLOADS = path.join(ROOT, 'dist', 'downloads');
const BRANDING_META = path.join(BRAND_DIR, 'branding.json');
const BUILD_STATE_PATH = path.join(DATA_DIR, 'apk-build-state.json');

const apkBuildState = {
  status: 'idle', // idle | running | success | error
  startedAt: null,
  finishedAt: null,
  version: null,
  message: null,
  logTail: [],
};

function ensureDirs() {
  fs.mkdirSync(BRAND_DIR, { recursive: true });
  fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DOWNLOADS, { recursive: true });
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`);
}

export function getBranding() {
  ensureDirs();
  const meta = readJsonSafe(BRANDING_META, null);
  const candidates = [
    path.join(BRAND_DIR, 'logo.svg'),
    path.join(BRAND_DIR, 'logo.png'),
    path.join(BRAND_DIR, 'logo.webp'),
    path.join(BRAND_DIR, 'logo.jpg'),
    path.join(BRAND_DIR, 'logo.jpeg'),
  ];
  const logoFile = candidates.find((p) => fs.existsSync(p));
  if (!logoFile) {
    return {
      success: true,
      hasCustomLogo: false,
      logoUrl: null,
      updatedAt: meta?.updatedAt || null,
      updatedBy: meta?.updatedBy || null,
    };
  }
  const ext = path.extname(logoFile);
  const bust = meta?.updatedAt ? `?v=${encodeURIComponent(meta.updatedAt)}` : `?v=${fs.statSync(logoFile).mtimeMs}`;
  return {
    success: true,
    hasCustomLogo: true,
    logoUrl: `/branding/logo${ext}${bust}`,
    fileName: path.basename(logoFile),
    updatedAt: meta?.updatedAt || null,
    updatedBy: meta?.updatedBy || null,
  };
}

export function saveLogoFile(buffer, originalName, updatedBy = 'staff') {
  ensureDirs();
  const ext = path.extname(String(originalName || '')).toLowerCase();
  const allowed = ['.png', '.svg', '.webp', '.jpg', '.jpeg'];
  if (!allowed.includes(ext)) {
    throw Object.assign(new Error('Logo must be PNG, SVG, WebP, or JPG'), { status: 400 });
  }
  if (!buffer?.length) {
    throw Object.assign(new Error('Empty logo file'), { status: 400 });
  }
  if (buffer.length > 4 * 1024 * 1024) {
    throw Object.assign(new Error('Logo max size is 4 MB'), { status: 400 });
  }

  // Remove previous logo variants
  for (const e of allowed) {
    const prev = path.join(BRAND_DIR, `logo${e}`);
    if (fs.existsSync(prev)) fs.unlinkSync(prev);
  }

  const dest = path.join(BRAND_DIR, `logo${ext}`);
  fs.writeFileSync(dest, buffer);

  const meta = {
    updatedAt: new Date().toISOString(),
    updatedBy,
    fileName: path.basename(dest),
    sizeBytes: buffer.length,
  };
  writeJson(BRANDING_META, meta);
  return { ...getBranding(), meta };
}

export function resolveLogoPath(fileName) {
  ensureDirs();
  const safe = path.basename(String(fileName || ''));
  if (!/^logo\.(png|svg|webp|jpe?g)$/i.test(safe)) return null;
  const full = path.join(BRAND_DIR, safe);
  return fs.existsSync(full) ? full : null;
}

function manifestCandidates() {
  return [
    path.join(DOWNLOADS_DIR, 'apk-releases.json'),
    path.join(PUBLIC_DOWNLOADS, 'apk-releases.json'),
    path.join(DIST_DOWNLOADS, 'apk-releases.json'),
  ];
}

export function readApkManifest() {
  ensureDirs();
  for (const file of manifestCandidates()) {
    if (!fs.existsSync(file)) continue;
    const data = readJsonSafe(file, null);
    if (data) return { ...data, _source: file };
  }
  return {
    app: 'Dobby Music',
    packageId: 'com.dobbypay.music',
    releases: [],
    latest: null,
    previous: null,
    updatedAt: null,
  };
}

function writeApkManifest(manifest) {
  ensureDirs();
  const clean = { ...manifest };
  delete clean._source;
  const targets = [
    path.join(DOWNLOADS_DIR, 'apk-releases.json'),
    path.join(PUBLIC_DOWNLOADS, 'apk-releases.json'),
  ];
  if (fs.existsSync(path.join(ROOT, 'dist'))) {
    fs.mkdirSync(DIST_DOWNLOADS, { recursive: true });
    targets.push(path.join(DIST_DOWNLOADS, 'apk-releases.json'));
  }
  for (const t of targets) {
    writeJson(t, clean);
  }
  return clean;
}

export function resolveApkPath(fileName) {
  const safe = path.basename(String(fileName || ''));
  if (!/^dobby-music[-a-zA-Z0-9.]+\.apk$/.test(safe) && safe !== 'apk-releases.json') {
    return null;
  }
  const candidates = [
    path.join(DOWNLOADS_DIR, safe),
    path.join(PUBLIC_DOWNLOADS, safe),
    path.join(DIST_DOWNLOADS, safe),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

export function publishApkBuffer({ buffer, version, notes = '', channel = 'debug', publishedBy = 'staff' }) {
  ensureDirs();
  const ver = String(version || '').trim().replace(/^v/i, '');
  if (!/^\d+\.\d+(\.\d+)?([.-][a-zA-Z0-9]+)?$/.test(ver)) {
    throw Object.assign(new Error('Version required like 1.2.1'), { status: 400 });
  }
  if (!buffer?.length) {
    throw Object.assign(new Error('APK file required'), { status: 400 });
  }
  if (buffer.length > 120 * 1024 * 1024) {
    throw Object.assign(new Error('APK max size is 120 MB'), { status: 400 });
  }

  const fileName = `dobby-music-${ver}.apk`;
  const latestName = 'dobby-music-latest.apk';

  // Delete all previous APK files in every downloads directory — keep only current
  for (const dir of [DOWNLOADS_DIR, PUBLIC_DOWNLOADS, DIST_DOWNLOADS]) {
    if (!fs.existsSync(dir)) continue;
    for (const existing of fs.readdirSync(dir)) {
      if (/^dobby-music-.*\.apk$/i.test(existing) && existing !== fileName && existing !== latestName) {
        try { fs.unlinkSync(path.join(dir, existing)); } catch { /* ignore */ }
      }
    }
  }

  const destPaths = [
    path.join(DOWNLOADS_DIR, fileName),
    path.join(PUBLIC_DOWNLOADS, fileName),
  ];
  if (fs.existsSync(path.join(ROOT, 'dist'))) {
    fs.mkdirSync(DIST_DOWNLOADS, { recursive: true });
    destPaths.push(path.join(DIST_DOWNLOADS, fileName));
  }

  for (const dest of destPaths) {
    fs.writeFileSync(dest, buffer);
  }

  for (const dir of [DOWNLOADS_DIR, PUBLIC_DOWNLOADS, DIST_DOWNLOADS]) {
    if (!fs.existsSync(dir) && dir === DIST_DOWNLOADS) continue;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, latestName), buffer);
  }

  const entry = {
    version: ver,
    label: `v${ver}`,
    file: fileName,
    url: `/downloads/${fileName}`,
    latestUrl: `/downloads/${latestName}`,
    sizeBytes: buffer.length,
    builtAt: new Date().toISOString(),
    channel,
    notes: String(notes || '').slice(0, 280) || `Released by ${publishedBy}`,
    publishedBy,
  };

  const manifest = {
    app: 'Dobby Music',
    packageId: 'com.dobbypay.music',
    releases: [entry],
    latest: entry,
    previous: null,
    updatedAt: new Date().toISOString(),
  };

  writeApkManifest(manifest);
  return { success: true, release: entry, latest: manifest.latest, previous: null, releases: manifest.releases };
}

export function canBuildApkLocally() {
  const gradleBat = path.join(ROOT, 'android', 'gradlew.bat');
  const gradleSh = path.join(ROOT, 'android', 'gradlew');
  const hasGradle = fs.existsSync(gradleBat) || fs.existsSync(gradleSh);
  const hasAndroidSdk = Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT);
  const isRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID);
  return {
    available: hasGradle && !isRender,
    hasGradle,
    hasAndroidSdk,
    isRender,
    commands: {
      generate: 'npm run cap:apk',
      publish: 'npm run publish:apk',
      both: 'npm run cap:apk:publish',
    },
    hint: isRender
      ? 'Render cloud cannot run Android Gradle. Build APK on your PC, then upload & release here.'
      : hasGradle
        ? 'Local Android project found — you can start a generate job from this panel.'
        : 'Android folder / Gradle not found. Run Capacitor setup locally first.',
  };
}

function pushLog(line) {
  apkBuildState.logTail.push(String(line).slice(0, 500));
  if (apkBuildState.logTail.length > 40) apkBuildState.logTail.shift();
}

export function getApkBuildStatus() {
  return { ...apkBuildState, capability: canBuildApkLocally() };
}

export function startApkGenerate({ version, notes = '', publishedBy = 'staff' } = {}) {
  const capability = canBuildApkLocally();
  if (!capability.available) {
    return {
      success: false,
      started: false,
      capability,
      error: capability.hint,
      howTo: [
        'On your Windows PC with Android SDK:',
        '  npm run cap:apk:publish',
        'Or: build with npm run cap:apk, then upload the APK in this Admin panel and click Release to web.',
      ],
    };
  }
  if (apkBuildState.status === 'running') {
    return { success: false, started: false, error: 'A build is already running', status: getApkBuildStatus() };
  }

  const ver = String(version || readJsonSafe(path.join(ROOT, 'package.json'), { version: '1.0.0' }).version)
    .trim()
    .replace(/^v/i, '');

  apkBuildState.status = 'running';
  apkBuildState.startedAt = new Date().toISOString();
  apkBuildState.finishedAt = null;
  apkBuildState.version = ver;
  apkBuildState.message = 'Building APK…';
  apkBuildState.logTail = [];
  writeJson(BUILD_STATE_PATH, apkBuildState);

  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'npm.cmd' : 'npm';
  const child = spawn(cmd, ['run', 'cap:apk'], {
    cwd: ROOT,
    shell: true,
    env: process.env,
  });

  child.stdout?.on('data', (buf) => pushLog(buf.toString()));
  child.stderr?.on('data', (buf) => pushLog(buf.toString()));

  child.on('close', (code) => {
    if (code !== 0) {
      apkBuildState.status = 'error';
      apkBuildState.finishedAt = new Date().toISOString();
      apkBuildState.message = `Build failed (exit ${code})`;
      writeJson(BUILD_STATE_PATH, apkBuildState);
      return;
    }

    try {
      const srcApk = path.join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
      if (!fs.existsSync(srcApk)) {
        throw new Error('Built APK not found at android/app/build/outputs/apk/debug/app-debug.apk');
      }
      const buffer = fs.readFileSync(srcApk);
      const result = publishApkBuffer({
        buffer,
        version: ver,
        notes: notes || 'Generated from Admin panel',
        channel: 'debug',
        publishedBy,
      });
      apkBuildState.status = 'success';
      apkBuildState.finishedAt = new Date().toISOString();
      apkBuildState.message = `Published v${ver} to web downloads`;
      apkBuildState.release = result.release;
      writeJson(BUILD_STATE_PATH, apkBuildState);
    } catch (err) {
      apkBuildState.status = 'error';
      apkBuildState.finishedAt = new Date().toISOString();
      apkBuildState.message = err.message;
      writeJson(BUILD_STATE_PATH, apkBuildState);
    }
  });

  return {
    success: true,
    started: true,
    version: ver,
    status: getApkBuildStatus(),
    message: 'APK generate started. Poll /api/admin/apk/build-status',
  };
}

ensureDirs();
