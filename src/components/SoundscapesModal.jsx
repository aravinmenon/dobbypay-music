import React, { useEffect, useState } from 'react';
import { X, Volume2, Waves, Timer, Square } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { SOUNDSCAPES, soundscapeEngine } from '../services/soundscapeEngine';
import { apiFetch } from '../services/authService';

export default function SoundscapesModal() {
  const { showSoundscapes, setShowSoundscapes, triggerToast } = usePlayer();
  const [activeLayers, setActiveLayers] = useState({}); // { id: volume }
  const [pomodoroWork, setPomodoroWork] = useState(25);
  const [pomodoroBreak, setPomodoroBreak] = useState(5);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoPhase, setPomoPhase] = useState('focus'); // 'focus' | 'break'
  const [pomoSecLeft, setPomoSecLeft] = useState(25 * 60);

  useEffect(() => {
    if (!pomoRunning) return undefined;
    const id = setInterval(() => {
      setPomoSecLeft((prev) => {
        if (prev <= 1) {
          soundscapeEngine.playChime();
          if (pomoPhase === 'focus') {
            setPomoPhase('break');
            triggerToast('🔔 Focus session complete! Time for a break.');
            return pomodoroBreak * 60;
          } else {
            setPomoPhase('focus');
            triggerToast('🔔 Break over! Back to focus.');
            return pomodoroWork * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomoRunning, pomoPhase, pomodoroWork, pomodoroBreak]);

  if (!showSoundscapes) return null;

  const toggleLayer = (sc) => {
    if (activeLayers[sc.id] !== undefined) {
      soundscapeEngine.stopLayer(sc.id);
      const next = { ...activeLayers };
      delete next[sc.id];
      setActiveLayers(next);
      return;
    }
    if (Object.keys(activeLayers).length >= 3) {
      triggerToast('Mix up to 3 soundscape layers at a time');
      return;
    }
    soundscapeEngine.startLayer(sc.id, 0.6);
    setActiveLayers({ ...activeLayers, [sc.id]: 0.6 });
    apiFetch('analytics/event', {
      method: 'POST',
      body: JSON.stringify({ type: 'soundscape_play' }),
    }).catch(() => {});
  };

  const changeVolume = (id, vol) => {
    soundscapeEngine.setLayerVolume(id, vol);
    setActiveLayers((prev) => ({ ...prev, [id]: vol }));
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowSoundscapes(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Focus & Sleep Soundscapes"
        style={{ maxWidth: 580 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Waves size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Focus &amp; Sleep Soundscapes</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Mix up to 3 gapless ambient layers + Pomodoro timer
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowSoundscapes(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Pomodoro Focus Timer */}
          <div style={{ padding: '12px 14px', borderRadius: 12, background: 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Timer size={14} color="var(--spotify-green)" />
                POMODORO · {pomoPhase.toUpperCase()}
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 900 }}>{formatTimer(pomoSecLeft)}</div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="sp-chip"
                onClick={() => { setPomodoroWork(25); setPomodoroBreak(5); setPomoSecLeft(25 * 60); setPomoPhase('focus'); setPomoRunning(false); }}
              >
                25/5
              </button>
              <button
                type="button"
                className="sp-chip"
                onClick={() => { setPomodoroWork(50); setPomodoroBreak(10); setPomoSecLeft(50 * 60); setPomoPhase('focus'); setPomoRunning(false); }}
              >
                50/10
              </button>
              <button
                type="button"
                className={`sp-chip ${pomoRunning ? 'active' : ''}`}
                onClick={() => setPomoRunning((p) => !p)}
              >
                {pomoRunning ? 'Pause' : 'Start Focus'}
              </button>
            </div>
          </div>

          {/* Soundscape Layers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: 10 }}>
            {SOUNDSCAPES.map((sc) => {
              const isOn = activeLayers[sc.id] !== undefined;
              return (
                <div
                  key={sc.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,
                    background: isOn ? `${sc.color}22` : 'rgba(255,255,255,0.04)',
                    border: isOn ? `1.5px solid ${sc.color}` : '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleLayer(sc)}
                    style={{ background: 'none', border: 'none', color: '#fff', textAlign: 'left', fontWeight: 700, fontSize: '0.86rem', cursor: 'pointer', padding: 0 }}
                  >
                    {sc.name}
                  </button>
                  {isOn && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Volume2 size={13} color={sc.color} />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={activeLayers[sc.id]}
                        onChange={(e) => changeVolume(sc.id, Number(e.target.value))}
                        style={{ flex: 1, accentColor: sc.color }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {Object.keys(activeLayers).length > 0 && (
            <button
              type="button"
              className="sp-chip"
              onClick={() => {
                soundscapeEngine.stopAll();
                setActiveLayers({});
                triggerToast('Stopped all soundscapes');
              }}
              style={{ alignSelf: 'flex-end' }}
            >
              <Square size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} /> Stop All Soundscapes
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
