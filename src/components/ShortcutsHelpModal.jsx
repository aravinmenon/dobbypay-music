import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

const SHORTCUTS = [
  { key: 'Space', desc: 'Play / Pause current track' },
  { key: '← / →', desc: 'Seek backward / forward 10 seconds' },
  { key: 'N / P', desc: 'Next / Previous track' },
  { key: 'M', desc: 'Mute / Unmute audio' },
  { key: 'L', desc: 'Like / Unlike current song' },
  { key: '?', desc: 'Open or close Keyboard Shortcuts' },
];

export default function ShortcutsHelpModal() {
  const { showShortcutsHelp, setShowShortcutsHelp } = usePlayer();
  if (!showShortcutsHelp) return null;

  return (
    <div className="modal-backdrop" onClick={() => setShowShortcutsHelp(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        style={{ maxWidth: 420 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Keyboard size={20} color="var(--spotify-green)" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0 }}>Keyboard Shortcuts</h2>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowShortcutsHelp(false)} aria-label="Close shortcuts">
            <X size={20} />
          </button>
        </div>
        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {SHORTCUTS.map((s) => (
            <div key={s.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.05)' }}>
              <span style={{ fontSize: '0.84rem' }}>{s.desc}</span>
              <kbd style={{ padding: '3px 8px', borderRadius: 6, background: 'rgba(255,255,255,0.14)', fontWeight: 800, fontSize: '0.78rem' }}>{s.key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
