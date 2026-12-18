import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X, Download, Pause, Play, Trash2, Wifi, HardDrive, ArrowUpDown, RefreshCw
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  getDownloadSettings,
  saveDownloadSettings,
  getDownloadedItems,
  getStorageUsageMb,
  pruneUnusedDownloads,
  removeDownloadedTrack,
  deleteAllDownloads,
  downloadTrackWithProgress,
} from '../services/downloadsManager';

export default function DownloadsModal() {
  const {
    showDownloads,
    setShowDownloads,
    currentTrack,
    playTrack,
    triggerToast,
  } = usePlayer();

  const [items, setItems] = useState(() => getDownloadedItems());
  const [settings, setSettings] = useState(() => getDownloadSettings());
  const [sortBy, setSortBy] = useState('recent'); // 'recent' | 'title' | 'size'
  const [activeJob, setActiveJob] = useState(null); // { track, progress, status: 'downloading'|'paused' }
  const abortRef = useRef(null);

  useEffect(() => {
    if (!showDownloads) return;
    pruneUnusedDownloads().then((res) => {
      setItems(res.items);
      if (res.removedCount > 0) {
        triggerToast(`🧹 Auto-removed ${res.removedCount} downloads unused for 60+ days`);
      }
    });
  }, [showDownloads]);

  useEffect(() => {
    saveDownloadSettings(settings);
  }, [settings]);

  const sortedItems = useMemo(() => {
    const arr = [...items];
    if (sortBy === 'title') return arr.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    if (sortBy === 'size') return arr.sort((a, b) => (b.sizeBytes || 0) - (a.sizeBytes || 0));
    return arr.sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0));
  }, [items, sortBy]);

  if (!showDownloads) return null;

  const usedMb = getStorageUsageMb(items);
  const limitMb = settings.storageLimitMb || 500;
  const usagePct = Math.min(100, Math.round((usedMb / limitMb) * 100));

  const startDownload = async (track) => {
    if (!track) return;
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setActiveJob({ track, progress: 0, status: 'downloading' });
    try {
      const updated = await downloadTrackWithProgress(track, {
        signal: ctrl.signal,
        onProgress: (pct) => setActiveJob((j) => (j ? { ...j, progress: pct } : null)),
      });
      setItems(updated);
      setActiveJob(null);
      triggerToast(`📥 Downloaded "${track.title}" for offline playback`);
    } catch (err) {
      if (err.name === 'AbortError') return;
      setActiveJob(null);
      triggerToast(`❌ ${err.message}`);
    }
  };

  const pauseDownload = () => {
    if (abortRef.current) abortRef.current.abort();
    setActiveJob((j) => (j ? { ...j, status: 'paused' } : null));
  };

  const resumeDownload = () => {
    if (activeJob?.track) startDownload(activeJob.track);
  };

  const cancelDownload = () => {
    if (abortRef.current) abortRef.current.abort();
    setActiveJob(null);
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowDownloads(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Smart Downloads Manager"
        style={{ maxWidth: 580 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Download size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Smart Downloads</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Offline songs, Wi-Fi rules &amp; 60-day auto-cleanup
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowDownloads(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Storage Usage Meter */}
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.05)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                <HardDrive size={15} color="var(--spotify-green)" />
                {usedMb} MB used of {limitMb} MB
              </span>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{items.length} songs</span>
            </div>
            <div className="listen-dash-bar-track">
              <div className="listen-dash-bar-fill" style={{ width: `${usagePct}%`, background: 'var(--spotify-green)' }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 10, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`sp-chip ${settings.wifiOnly ? 'active' : ''}`}
                onClick={() => setSettings((s) => ({ ...s, wifiOnly: !s.wifiOnly }))}
              >
                <Wifi size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                Wi-Fi Only: {settings.wifiOnly ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className={`sp-chip ${settings.autoDownloadLiked ? 'active' : ''}`}
                onClick={() => setSettings((s) => ({ ...s, autoDownloadLiked: !s.autoDownloadLiked }))}
              >
                Auto-Download Liked: {settings.autoDownloadLiked ? 'ON' : 'OFF'}
              </button>
              <select
                value={limitMb}
                onChange={(e) => setSettings((s) => ({ ...s, storageLimitMb: Number(e.target.value) }))}
                style={{ padding: '4px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.16)', fontSize: '0.76rem' }}
              >
                {[250, 500, 1000, 2000].map((mb) => (
                  <option key={mb} value={mb} style={{ background: '#18181c' }}>Limit: {mb} MB</option>
                ))}
              </select>
            </div>
          </div>

          {/* Download Current Song Button */}
          {currentTrack && (
            <button type="button" className="sp-chip active" onClick={() => startDownload(currentTrack)}>
              <Download size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              Download Current Song ({currentTrack.title})
            </button>
          )}

          {/* Active Download Progress */}
          {activeJob && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(29, 185, 84, 0.12)', border: '1px solid rgba(29,185,84,0.3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong style={{ fontSize: '0.84rem' }}>
                  {activeJob.status === 'paused' ? 'Paused: ' : 'Downloading: '}
                  {activeJob.track.title} ({activeJob.progress}%)
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  {activeJob.status === 'downloading' ? (
                    <button type="button" className="sp-chip" style={{ padding: '3px 8px' }} onClick={pauseDownload}>
                      <Pause size={12} /> Pause
                    </button>
                  ) : (
                    <button type="button" className="sp-chip active" style={{ padding: '3px 8px' }} onClick={resumeDownload}>
                      <RefreshCw size={12} /> Resume
                    </button>
                  )}
                  <button type="button" className="sp-chip" style={{ padding: '3px 8px', color: '#f87171' }} onClick={cancelDownload}>
                    Cancel
                  </button>
                </div>
              </div>
              <div className="listen-dash-bar-track">
                <div className="listen-dash-bar-fill" style={{ width: `${activeJob.progress}%`, background: '#1db954' }} />
              </div>
            </div>
          )}

          {/* Sort & Delete All */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ArrowUpDown size={14} color="#a1a1aa" />
              {['recent', 'title', 'size'].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`sp-chip ${sortBy === s ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                  onClick={() => setSortBy(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            {items.length > 0 && (
              <button
                type="button"
                className="sp-chip"
                style={{ color: '#f87171', fontSize: '0.74rem' }}
                onClick={async () => {
                  const empty = await deleteAllDownloads();
                  setItems(empty);
                  triggerToast('🗑️ Deleted all offline downloads');
                }}
              >
                <Trash2 size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} /> Delete All
              </button>
            )}
          </div>

          {/* Downloaded List */}
          <div style={{ maxHeight: 230, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {sortedItems.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px 0', fontSize: '0.84rem' }}>
                No offline downloads yet.
              </div>
            ) : (
              sortedItems.map((it) => (
                <div
                  key={it.id}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '7px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}
                >
                  <div style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => playTrack(it, sortedItems)}>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{it.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {it.artist || 'Unknown'} · {((it.sizeBytes || 0) / (1024 * 1024)).toFixed(1)} MB
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="sp-chip" style={{ padding: '4px 8px' }} onClick={() => playTrack(it, sortedItems)}>
                      <Play size={12} />
                    </button>
                    <button
                      type="button"
                      className="sp-chip"
                      style={{ padding: '4px 8px', color: '#f87171' }}
                      onClick={async () => {
                        const next = await removeDownloadedTrack(it.id);
                        setItems(next);
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
