import React, { useEffect, useRef, useState } from 'react';
import {
  X, Play, Pause, SkipBack, SkipForward, Heart, Mic, Car, Bluetooth
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { getSongCoverUrl } from '../services/phoneStorage';
import { getConnectedBluetoothDeviceName } from '../services/bluetoothAudio';
import { apiFetch } from '../services/authService';

export default function CarModeModal() {
  const {
    showCarMode,
    setShowCarMode,
    currentTrack,
    isPlaying,
    togglePlay,
    playNext,
    playPrev,
    likedTrackIds,
    toggleLike,
    setSearchQuery,
    setActiveView,
    triggerToast,
  } = usePlayer();

  const [autoEnableBt, setAutoEnableBt] = useState(() => {
    try { return localStorage.getItem('dobbypay_car_auto') === '1'; } catch { return false; }
  });
  const [btDevice, setBtDevice] = useState('');
  const [listeningVoice, setListeningVoice] = useState(false);
  const wakeLockRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem('dobbypay_car_auto', autoEnableBt ? '1' : '0'); } catch {}
  }, [autoEnableBt]);

  // Auto-enable when Bluetooth car device connects if enabled
  useEffect(() => {
    if (!autoEnableBt) return undefined;
    let cancelled = false;
    const checkBt = async () => {
      const name = await getConnectedBluetoothDeviceName();
      if (cancelled) return;
      setBtDevice(name || '');
      if (name && /car|auto|bt|audio|buds|handsfree/i.test(name) && !showCarMode) {
        setShowCarMode(true);
      }
    };
    checkBt();
    const id = setInterval(checkBt, 8000);
    return () => { cancelled = true; clearInterval(id); };
  }, [autoEnableBt, showCarMode]);

  // Keep screen awake + log Car Mode analytics
  useEffect(() => {
    if (!showCarMode) return undefined;
    apiFetch('analytics/event', {
      method: 'POST',
      body: JSON.stringify({ type: 'car_mode_start' }),
    }).catch(() => {});

    let released = false;
    if (navigator.wakeLock?.request) {
      navigator.wakeLock.request('screen')
        .then((sentinel) => {
          if (released) sentinel.release().catch(() => {});
          else wakeLockRef.current = sentinel;
        })
        .catch(() => {});
    }

    return () => {
      released = true;
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [showCarMode]);

  if (!showCarMode || !currentTrack) return null;

  const isLiked = likedTrackIds.includes(currentTrack.id);
  const coverSrc = getSongCoverUrl(currentTrack, '');

  const handleVoiceSearch = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      triggerToast('🎤 Voice search not supported in this browser — opening Search');
      setShowCarMode(false);
      setActiveView('search');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      setListeningVoice(true);
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setListeningVoice(false);
        if (transcript) {
          setSearchQuery(transcript);
          setShowCarMode(false);
          setActiveView('search');
          triggerToast(`🎤 Searching: "${transcript}"`);
        }
      };
      rec.onerror = () => {
        setListeningVoice(false);
        triggerToast('🎤 Could not hear voice — try again');
      };
      rec.onend = () => setListeningVoice(false);
      rec.start();
    } catch {
      setListeningVoice(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1300,
        background: '#000000',
        color: '#ffffff',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '20px clamp(16px, 5vw, 48px)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Car Mode High-Contrast Player"
    >
      {/* Top Bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Car size={24} color="#1db954" />
          <strong style={{ fontSize: '1.15rem', letterSpacing: '0.03em' }}>CAR MODE</strong>
          {btDevice && (
            <span className="sp-chip" style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Bluetooth size={13} color="#38bdf8" /> {btDevice}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className={`sp-chip ${autoEnableBt ? 'active' : ''}`}
            onClick={() => setAutoEnableBt((p) => !p)}
            style={{ fontSize: '0.78rem' }}
          >
            Auto-Bluetooth: {autoEnableBt ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => setShowCarMode(false)}
            aria-label="Exit Car Mode"
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: '#27272a',
              border: '2px solid #52525b',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={24} />
          </button>
        </div>
      </div>

      {/* Big Track Info */}
      <div style={{ textAlign: 'center', maxWidth: 680, margin: '0 auto', padding: '12px 0' }}>
        {coverSrc && (
          <img
            src={coverSrc}
            alt={currentTrack.title}
            style={{ width: 120, height: 120, borderRadius: 18, objectFit: 'cover', marginBottom: 16, border: '2px solid rgba(255,255,255,0.2)' }}
          />
        )}
        <h1 style={{ fontSize: 'clamp(1.7rem, 5vw, 2.8rem)', fontWeight: 900, margin: '0 0 8px', lineHeight: 1.15 }}>
          {currentTrack.title}
        </h1>
        <p style={{ fontSize: 'clamp(1rem, 3vw, 1.35rem)', color: '#d4d4d8', margin: 0, fontWeight: 600 }}>
          {currentTrack.artist || currentTrack.director}
        </p>
      </div>

      {/* Huge Touch Controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'clamp(14px, 4vw, 32px)', flexWrap: 'wrap', paddingBottom: 18 }}>
        <button
          type="button"
          onClick={() => toggleLike(currentTrack.id, currentTrack)}
          aria-label="Like Song"
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: isLiked ? '#1db954' : '#18181b',
            border: '2px solid rgba(255,255,255,0.25)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Heart size={30} fill={isLiked ? '#000' : 'none'} color={isLiked ? '#000' : '#fff'} />
        </button>

        <button
          type="button"
          onClick={playPrev}
          aria-label="Previous Track"
          style={{
            width: 80,
            height: 80,
            borderRadius: '50%',
            background: '#18181b',
            border: '2px solid rgba(255,255,255,0.3)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <SkipBack size={36} fill="#fff" />
        </button>

        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          style={{
            width: 108,
            height: 108,
            borderRadius: '50%',
            background: '#ffffff',
            border: 'none',
            color: '#000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {isPlaying ? <Pause size={48} fill="#000" /> : <Play size={48} fill="#000" style={{ marginLeft: 4 }} />}
        </button>

        <button
          type="button"
          onClick={playNext}
          aria-label="Next Track"
          style={{
            width: 80,
            height: 80,
            borderRadius: '50%',
            background: '#18181b',
            border: '2px solid rgba(255,255,255,0.3)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <SkipForward size={36} fill="#fff" />
        </button>

        <button
          type="button"
          onClick={handleVoiceSearch}
          aria-label="Voice Search"
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: listeningVoice ? '#ef4444' : '#18181b',
            border: '2px solid rgba(255,255,255,0.25)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <Mic size={30} />
        </button>
      </div>
    </div>
  );
}
