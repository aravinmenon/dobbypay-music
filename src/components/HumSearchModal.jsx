import React, { useEffect, useRef, useState } from 'react';
import { X, Mic, Square, Play, Plus, RotateCcw } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { CURATED_TRACKS } from '../data/indianMusicData';
import { getApiBase } from '../services/authService';
import { getSongCoverUrl } from '../services/phoneStorage';

const HUM_HISTORY_KEY = 'dobbypay_hum_history_v1';

export default function HumSearchModal() {
  const {
    showHumSearch,
    setShowHumSearch,
    playTrack,
    queue,
    currentUser,
    triggerToast,
  } = usePlayer();

  const [status, setStatus] = useState('idle'); // 'idle' | 'recording' | 'matching' | 'results' | 'nomatch'
  const [secondsLeft, setSecondsLeft] = useState(6);
  const [matches, setMatches] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem(HUM_HISTORY_KEY) || '[]'); } catch { return []; }
  });

  const mediaRecRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  const cleanupMedia = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
      try { mediaRecRef.current.stop(); } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      streamRef.current = null;
    }
  };

  useEffect(() => {
    if (!showHumSearch) cleanupMedia();
    return () => cleanupMedia();
  }, [showHumSearch]);

  if (!showHumSearch) return null;

  const uploadAudio = async (blob, durationSec) => {
    setStatus('matching');
    setErrorMsg('');
    try {
      const form = new FormData();
      form.append('audio', blob, 'hum.webm');
      form.append('durationSec', String(durationSec));
      form.append('userId', String(currentUser?.id || currentUser?.userId || 'guest'));
      form.append('catalog', JSON.stringify(CURATED_TRACKS.slice(0, 60)));

      const base = getApiBase().replace(/\/+$/, '');
      const url = base.endsWith('.php') ? '/api/search/hum' : `${base}/search/hum`;
      const res = await fetch(url, { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'Recognition failed');
      }
      if (data.matched && Array.isArray(data.matches) && data.matches.length > 0) {
        setMatches(data.matches);
        setStatus('results');
        const nextHist = [data.matches[0], ...history.filter((h) => h.title !== data.matches[0].title)].slice(0, 6);
        setHistory(nextHist);
        try { localStorage.setItem(HUM_HISTORY_KEY, JSON.stringify(nextHist)); } catch {}
      } else {
        setMatches([]);
        setStatus('nomatch');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Could not recognize audio');
      setStatus('nomatch');
    }
  };

  const startRecording = async () => {
    setErrorMsg('');
    setMatches([]);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecRef.current = recorder;

      const startedAt = Date.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const dur = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        cleanupMedia();
        uploadAudio(blob, dur);
      };

      recorder.start();
      setStatus('recording');
      setSecondsLeft(6);
      timerRef.current = setInterval(() => {
        setSecondsLeft((prev) => {
          if (prev <= 1) {
            if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
              mediaRecRef.current.stop();
            }
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (err) {
      cleanupMedia();
      setErrorMsg('Microphone permission denied. Please allow mic access to hum or sing.');
    }
  };

  const stopRecordingEarly = () => {
    if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
      mediaRecRef.current.stop();
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowHumSearch(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Hum or Sing to Search"
        style={{ maxWidth: 480 }}
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Mic size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0 }}>Hum or Sing to Search</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Hum a melody for 5–10 seconds to find the song
              </p>
            </div>
          </div>
          <button type="button" className="theme-modal-close-btn" onClick={() => setShowHumSearch(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {errorMsg && (
            <div style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.16)', color: '#fca5a5', fontSize: '0.82rem' }}>
              {errorMsg}
            </div>
          )}

          {/* Listening Circle */}
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            {status === 'recording' ? (
              <>
                <button
                  type="button"
                  onClick={stopRecordingEarly}
                  className="is-canvas-pulse"
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: '50%',
                    border: 'none',
                    background: '#ef4444',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Square size={28} fill="#fff" />
                </button>
                <div style={{ marginTop: 10, fontWeight: 800 }}>Listening… {secondsLeft}s (tap to stop)</div>
              </>
            ) : status === 'matching' ? (
              <div style={{ padding: 24, fontWeight: 700, color: 'var(--spotify-green)' }}>
                Matching your melody against catalog…
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={startRecording}
                  style={{
                    width: 88,
                    height: 88,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'var(--spotify-green, #1db954)',
                    color: '#000',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Mic size={34} />
                </button>
                <div style={{ marginTop: 10, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  Tap mic and hum or sing a tune
                </div>
              </>
            )}
          </div>

          {/* No Match State */}
          {status === 'nomatch' && (
            <div style={{ textAlign: 'center', padding: '10px 12px', borderRadius: 12, background: 'rgba(255,255,255,0.04)' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>No match, try again</div>
              <button type="button" className="sp-chip active" onClick={startRecording}>
                <RotateCcw size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} /> Try Again
              </button>
            </div>
          )}

          {/* Matches */}
          {status === 'results' && matches.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <strong style={{ fontSize: '0.84rem' }}>Top Matches</strong>
              {matches.map((m, idx) => (
                <div
                  key={`${m.id || m.title}-${idx}`}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.05)' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <img
                      src={getSongCoverUrl(m, 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=100')}
                      alt=""
                      style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'cover' }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{m.title}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {m.artist} · {Math.round((m.confidence || 0.75) * 100)}% match
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="sp-chip active"
                      style={{ padding: '4px 8px' }}
                      onClick={() => {
                        playTrack(m, matches);
                        setShowHumSearch(false);
                      }}
                      title="Play"
                    >
                      <Play size={12} />
                    </button>
                    <button
                      type="button"
                      className="sp-chip"
                      style={{ padding: '4px 8px' }}
                      onClick={() => {
                        if (Array.isArray(queue)) queue.push(m);
                        triggerToast(`Added "${m.title}" to queue`);
                      }}
                      title="Add to Queue"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Recent Identifications */}
          {history.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: 10 }}>
              <strong style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Recent Identifications</strong>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {history.map((h, i) => (
                  <button
                    key={i}
                    type="button"
                    className="sp-chip"
                    style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                    onClick={() => {
                      playTrack(h);
                      setShowHumSearch(false);
                    }}
                  >
                    {h.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
