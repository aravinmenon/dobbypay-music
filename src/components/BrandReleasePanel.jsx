import React, { useEffect, useState } from 'react';
import { Image, Smartphone, Upload, RefreshCw, Package, Play, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  fetchBrandRelease,
  uploadBrandLogo,
  releaseApkToWeb,
  generateApkAndRelease,
  fetchApkBuildStatus,
} from '../services/authService';

function formatSize(bytes) {
  const n = Number(bytes || 0);
  if (!n) return '';
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

/**
 * Shared Admin + Super Admin panel:
 * 1) Change logo (live on web)
 * 2) Generate APK (local PC with Gradle) OR upload APK
 * 3) Release to web login downloads
 */
export default function BrandReleasePanel({ accent = '#FF6B00', triggerToast }) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [branding, setBranding] = useState(null);
  const [apk, setApk] = useState(null);
  const [capability, setCapability] = useState(null);
  const [build, setBuild] = useState(null);
  const [version, setVersion] = useState('1.2.1');
  const [notes, setNotes] = useState('');
  const [logoPreview, setLogoPreview] = useState(null);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchBrandRelease();
      setBranding(data.branding || null);
      setApk(data.apk || null);
      setCapability(data.capability || null);
      setBuild(data.build || null);
      if (data.apk?.latest?.version) {
        const parts = String(data.apk.latest.version).split('.').map((x) => parseInt(x, 10) || 0);
        while (parts.length < 3) parts.push(0);
        parts[2] += 1;
        setVersion(parts.join('.'));
      }
    } catch (err) {
      toast(`❌ ${err.message || 'Failed to load Brand & APK'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (build?.status !== 'running') return undefined;
    const t = setInterval(async () => {
      try {
        const st = await fetchApkBuildStatus();
        setBuild(st);
        if (st.status === 'success') {
          toast(`✅ APK ${st.version || ''} released to web`);
          load();
        } else if (st.status === 'error') {
          toast(`❌ Build failed: ${st.message || 'unknown'}`);
        }
      } catch (_) {}
    }, 4000);
    return () => clearInterval(t);
  }, [build?.status]);

  const onLogoPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoPreview(URL.createObjectURL(file));
    setBusy('logo');
    try {
      const res = await uploadBrandLogo(file);
      setBranding(res);
      toast('✅ Logo updated — refresh login page to see it');
      window.dispatchEvent(new CustomEvent('dobby-branding-updated'));
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const onApkRelease = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!version.trim()) {
      toast('❌ Enter version like 1.2.1');
      return;
    }
    setBusy('release');
    try {
      const res = await releaseApkToWeb({ file, version: version.trim(), notes });
      setApk({
        latest: res.release || res.latest,
        previous: res.previous,
        releases: res.releases,
      });
      toast(`✅ Released ${res.release?.label || version} to web downloads`);
      await load();
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const onGenerate = async () => {
    setBusy('generate');
    try {
      const res = await generateApkAndRelease({ version: version.trim(), notes });
      if (res.started) {
        setBuild(res.status || { status: 'running', version });
        toast('⏳ Generating APK… this can take a few minutes');
      } else {
        toast(`ℹ️ ${res.error || res.capability?.hint || 'Upload APK instead (Render cannot build Android)'}`);
      }
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="brand-release-panel brand-release-loading">
        <RefreshCw size={18} className="animate-spin" />
        Loading Brand &amp; APK…
      </div>
    );
  }

  return (
    <div className="brand-release-panel" style={{ '--br-accent': accent }}>
      <div className="brand-release-howto">
        <strong>How it works</strong>
        <ol>
          <li>Upload a new logo → it appears on the web app immediately.</li>
          <li>
            Generate APK on this PC (<code>npm run cap:apk</code>) or upload a ready <code>.apk</code>.
          </li>
          <li>Release publishes to <code>/downloads</code> — Latest / Previous show on the login page.</li>
        </ol>
        {capability?.isRender && (
          <p className="brand-release-warn">
            <AlertTriangle size={14} /> Cloud host cannot run Android Gradle. Build on PC, then upload &amp; release here.
          </p>
        )}
      </div>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Image size={18} color={accent} />
          <h3>Change logo</h3>
        </div>
        <div className="brand-release-logo-row">
          <div className="brand-release-logo-preview">
            {(logoPreview || branding?.logoUrl) ? (
              <img src={logoPreview || branding.logoUrl} alt="Logo preview" />
            ) : (
              <span>Default bundled logo</span>
            )}
          </div>
          <label className={`staff-btn approve brand-file-btn ${busy === 'logo' ? 'is-busy' : ''}`}>
            {busy === 'logo' ? <RefreshCw size={14} className="animate-spin" /> : <Upload size={14} />}
            Upload logo
            <input type="file" accept="image/png,image/svg+xml,image/webp,image/jpeg" hidden onChange={onLogoPick} />
          </label>
        </div>
        <p className="brand-release-hint">PNG / SVG / WebP / JPG · max 4 MB</p>
      </section>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Smartphone size={18} color={accent} />
          <h3>Generate APK &amp; release to web</h3>
        </div>

        <div className="brand-release-fields">
          <label>
            Version
            <input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="1.2.1" />
          </label>
          <label>
            Release notes
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" />
          </label>
        </div>

        <div className="brand-release-actions">
          <button
            type="button"
            className="staff-btn fast"
            disabled={!!busy || build?.status === 'running'}
            onClick={onGenerate}
            title={capability?.hint || 'Generate'}
          >
            {busy === 'generate' || build?.status === 'running' ? (
              <RefreshCw size={14} className="animate-spin" />
            ) : (
              <Play size={14} />
            )}
            {build?.status === 'running' ? 'Building…' : 'Generate APK'}
          </button>

          <label className={`staff-btn approve brand-file-btn ${busy === 'release' ? 'is-busy' : ''}`}>
            {busy === 'release' ? <RefreshCw size={14} className="animate-spin" /> : <Package size={14} />}
            Upload APK &amp; release
            <input type="file" accept=".apk,application/vnd.android.package-archive" hidden onChange={onApkRelease} />
          </label>

          <button type="button" className="staff-ghost-btn" onClick={load} disabled={!!busy}>
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>

        {build?.status === 'running' && (
          <p className="brand-release-hint">Build running for v{build.version}… keep this panel open.</p>
        )}
        {build?.status === 'success' && (
          <p className="brand-release-ok">
            <CheckCircle2 size={14} /> {build.message || 'Published'}
          </p>
        )}
        {build?.status === 'error' && (
          <p className="brand-release-warn">
            <AlertTriangle size={14} /> {build.message}
          </p>
        )}

        <div className="brand-release-cli">
          <strong>CLI (same result):</strong>
          <code>npm run cap:apk:publish</code>
          <span>then Manual Deploy on Render if you commit the APK under public/downloads</span>
        </div>
      </section>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Package size={18} color={accent} />
          <h3>Live web releases</h3>
        </div>
        {apk?.latest ? (
          <ul className="brand-release-list">
            <li>
              <strong>Latest</strong> {apk.latest.label}
              {formatSize(apk.latest.sizeBytes) ? ` · ${formatSize(apk.latest.sizeBytes)}` : ''}
              <a href={apk.latest.latestUrl || apk.latest.url} download>
                Download
              </a>
            </li>
            {apk.previous && (
              <li>
                <strong>Previous</strong> {apk.previous.label}
                <a href={apk.previous.url} download>
                  Download
                </a>
              </li>
            )}
          </ul>
        ) : (
          <p className="brand-release-hint">No releases yet.</p>
        )}
      </section>
    </div>
  );
}
