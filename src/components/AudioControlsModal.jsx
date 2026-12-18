import React, { useState } from 'react';
import { X, Moon, Sliders, Waves, RotateCcw } from 'lucide-react';
import { usePlayer, EQ_FREQUENCIES, EQ_PRESETS } from '../context/PlayerContext';

function formatCountdown(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatFreq(hz) {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

export default function AudioControlsModal() {
  const {
    showAudioControls,
    setShowAudioControls,
    sleepTimerMode,
    sleepTimerRemainingSec,
    startSleepTimer,
    cancelSleepTimer,
    crossfadeSec,
    setCrossfadeSec,
    eqEnabled,
    eqPreset,
    eqBands,
    toggleEqEnabled,
    applyEqPreset,
    setEqBandGain,
    resetEq,
    playbackRate,
    setPlaybackRate,
    skipSilence,
    setSkipSilence,
    smartVolume,
    setSmartVolume,
  } = usePlayer();

  const [tab, setTab] = useState('eq'); // 'eq' | 'timer' | 'crossfade'

  if (!showAudioControls) return null;

  return (
    <div className="modal-backdrop" onClick={() => setShowAudioControls(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Audio Controls: Equalizer, Sleep Timer, Crossfade"
        style={{ maxWidth: 560 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Sliders size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>
                Studio Audio Controls
              </h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                10-Band Equalizer, Sleep Timer &amp; Crossfade
              </p>
            </div>
          </div>
          <button
            type="button"
            className="theme-modal-close-btn"
            onClick={() => setShowAudioControls(false)}
            aria-label="Close Audio Controls"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'flex', gap: 8, padding: '0 24px 12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`sp-chip ${tab === 'eq' ? 'active' : ''}`}
            onClick={() => setTab('eq')}
          >
            <Sliders size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Equalizer {eqEnabled ? '• ON' : ''}
          </button>
          <button
            type="button"
            className={`sp-chip ${tab === 'timer' ? 'active' : ''}`}
            onClick={() => setTab('timer')}
          >
            <Moon size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Sleep Timer {sleepTimerMode !== 'off' ? `(${sleepTimerMode === 'track' ? 'End of song' : formatCountdown(sleepTimerRemainingSec)})` : ''}
          </button>
          <button
            type="button"
            className={`sp-chip ${tab === 'crossfade' ? 'active' : ''}`}
            onClick={() => setTab('crossfade')}
          >
            <Waves size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />
            Crossfade {crossfadeSec > 0 ? `(${crossfadeSec}s)` : '(Gapless)'}
          </button>
        </div>

        <div className="theme-modal-body">
          {tab === 'eq' && (
            <div className="theme-section">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <button
                  type="button"
                  className={`sp-chip ${eqEnabled ? 'active' : ''}`}
                  onClick={toggleEqEnabled}
                >
                  {eqEnabled ? 'Equalizer ON' : 'Enable Equalizer'}
                </button>
                <button
                  type="button"
                  className="sp-chip"
                  onClick={resetEq}
                  title="Reset Equalizer to Flat"
                >
                  <RotateCcw size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                  Reset
                </button>
              </div>

              {/* Presets */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
                {Object.entries(EQ_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    className={`sp-chip ${eqEnabled && eqPreset === key ? 'active' : ''}`}
                    onClick={() => applyEqPreset(key)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* 10 Frequency Bands */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {EQ_FREQUENCIES.map((freq, idx) => {
                  const val = Number(eqBands[idx]) || 0;
                  return (
                    <div
                      key={freq}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '52px 1fr 48px',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        {formatFreq(freq)} Hz
                      </span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={val}
                        onChange={(e) => setEqBandGain(idx, Number(e.target.value))}
                        aria-label={`${freq} Hz band`}
                        style={{ accentColor: 'var(--spotify-green)', width: '100%' }}
                      />
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, textAlign: 'right' }}>
                        {val > 0 ? `+${val}` : val} dB
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'timer' && (
            <div className="theme-section">
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Automatically fade out audio smoothly and pause playback when the timer ends.
              </p>

              {sleepTimerMode !== 'off' && (
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    background: 'rgba(29, 185, 84, 0.14)',
                    border: '1px solid rgba(29, 185, 84, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 14,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                      {sleepTimerMode === 'track'
                        ? 'Stopping at end of current song'
                        : `Sleeping in ${formatCountdown(sleepTimerRemainingSec)}`}
                    </div>
                  </div>
                  <button type="button" className="sp-chip active" onClick={cancelSleepTimer}>
                    Cancel Timer
                  </button>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
                {[
                  { id: '15', label: '15 Minutes' },
                  { id: '30', label: '30 Minutes' },
                  { id: '60', label: '60 Minutes' },
                  { id: 'track', label: 'End of Song' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`theme-mode-card ${sleepTimerMode === opt.id ? 'selected' : ''}`}
                    onClick={() => startSleepTimer(opt.id)}
                    style={{
                      padding: 14,
                      cursor: 'pointer',
                      textAlign: 'center',
                      fontWeight: 700,
                      color: '#fff',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'crossfade' && (
            <div className="theme-section">
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Smoothly fade out the end of each song into the next track (0s = Gapless playback).
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 12 }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 700, minWidth: 68 }}>
                  {crossfadeSec === 0 ? 'Gapless' : `${crossfadeSec} sec`}
                </span>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={crossfadeSec}
                  onChange={(e) => setCrossfadeSec(Number(e.target.value))}
                  aria-label="Crossfade duration in seconds"
                  style={{ flex: 1, accentColor: 'var(--spotify-green)' }}
                />
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>8s</span>
              </div>

              {/* Playback Speed (0.5x - 2.0x) */}
              <div style={{ marginTop: 22, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Playback Speed (Pitch Preserved)</span>
                  <span className="sp-chip active" style={{ fontSize: '0.76rem' }}>{playbackRate.toFixed(2)}x</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={playbackRate}
                    onChange={(e) => setPlaybackRate(Number(e.target.value))}
                    aria-label="Playback speed"
                    style={{ flex: 1, accentColor: 'var(--spotify-green)' }}
                  />
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  {[0.75, 1.0, 1.25, 1.5, 2.0].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      className={`sp-chip ${Math.abs(playbackRate - spd) < 0.01 ? 'active' : ''}`}
                      onClick={() => setPlaybackRate(spd)}
                      style={{ fontSize: '0.74rem', padding: '3px 9px' }}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Skip Silence & Smart Volume */}
              <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Skip Silence</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Trim quiet dead air at track end</div>
                  </div>
                  <button
                    type="button"
                    className={`sp-chip ${skipSilence ? 'active' : ''}`}
                    onClick={() => setSkipSilence((p) => !p)}
                  >
                    {skipSilence ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.04)' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>Smart Volume (Loudness Normalization)</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Keep loudness consistent between tracks</div>
                  </div>
                  <button
                    type="button"
                    className={`sp-chip ${smartVolume ? 'active' : ''}`}
                    onClick={() => setSmartVolume((p) => !p)}
                  >
                    {smartVolume ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
