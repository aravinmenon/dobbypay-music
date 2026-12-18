import React, { useEffect, useState } from 'react';
import { Bluetooth, Cast, Loader2, Smartphone, Volume2, X, Wifi } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  connectDevice,
  disconnectDevice,
  discoverDevices,
  setCastVolume,
} from '../services/castService';

function iconFor(type) {
  if (type === 'bluetooth') return <Bluetooth size={18} />;
  if (type === 'chromecast' || type === 'android_cast') return <Cast size={18} />;
  if (type === 'dlna' || type === 'remote_playback') return <Wifi size={18} />;
  return <Smartphone size={18} />;
}

export default function CastDeviceModal() {
  const {
    showCastModal,
    setShowCastModal,
    audioRef,
    currentTrack,
    currentTime,
    isPlaying,
    volume,
    changeVolume,
    castDevice,
    setCastDevice,
    triggerToast,
  } = usePlayer();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');

  useEffect(() => {
    if (!showCastModal) return undefined;
    let cancelled = false;
    setLoading(true);
    discoverDevices(audioRef?.current)
      .then((list) => {
        if (!cancelled) setDevices(list);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showCastModal, audioRef]);

  if (!showCastModal) return null;

  const onConnect = async (device) => {
    setBusyId(device.id);
    try {
      if (device.id === 'local' || castDevice?.id === device.id) {
        const res = await disconnectDevice(audioRef?.current);
        setCastDevice?.(res.device);
        triggerToast?.('Playing on this device');
        return;
      }
      const res = await connectDevice(device, {
        audioEl: audioRef?.current,
        track: currentTrack,
        position: currentTime || 0,
        volume: volume ?? 1,
      });
      if (!res.ok) {
        triggerToast?.(`⚠️ ${res.error}`);
        return;
      }
      setCastDevice?.(res.device);
      triggerToast?.(`📡 Connected to ${res.device.name}`);
      // Keep MediaSession / sleep timer owning transport; cast mirrors current queue position
      if (isPlaying && audioRef?.current && device.type !== 'chromecast') {
        audioRef.current.play?.().catch(() => {});
      }
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="modal-overlay" onClick={() => setShowCastModal(false)} role="presentation">
      <div
        className="modal-content cast-modal glass-panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Connect to a device"
      >
        <header className="cast-modal-header">
          <h2><Cast size={18} /> Connect to a device</h2>
          <button type="button" className="control-btn" onClick={() => setShowCastModal(false)} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <p className="cast-modal-sub">
          Transfer playback to Chromecast, remote playback, or Bluetooth. Queue position stays in sync; Sleep Timer and MediaSession still apply.
        </p>

        {loading ? (
          <div className="cast-loading"><Loader2 className="spin" size={20} /> Scanning…</div>
        ) : (
          <ul className="cast-device-list">
            {devices.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className={`cast-device-row ${castDevice?.id === d.id ? 'active' : ''}`}
                  disabled={!!busyId || d.status === 'limited'}
                  onClick={() => onConnect(d)}
                >
                  <span className="cast-device-icon">{iconFor(d.type)}</span>
                  <span className="cast-device-meta">
                    <strong>{d.name}</strong>
                    <small>{d.type} · {d.status}</small>
                  </span>
                  {busyId === d.id ? <Loader2 className="spin" size={16} /> : null}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="cast-volume">
          <Volume2 size={16} />
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume ?? 1}
            aria-label="Device volume"
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              changeVolume?.(v);
              setCastVolume(v);
            }}
          />
        </div>
      </div>
    </div>
  );
}
