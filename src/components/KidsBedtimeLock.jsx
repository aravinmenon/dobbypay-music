import React, { useEffect } from 'react';
import { Moon, Lock } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';

export default function KidsBedtimeLock() {
  const { kidsGate, setShowFamilyModal, audioRef, isPlaying, togglePlay } = usePlayer();
  const locked = !!(kidsGate?.kids && (kidsGate.bedtimeLock || kidsGate.limitHit));

  useEffect(() => {
    if (!locked) return undefined;
    try {
      audioRef?.current?.pause?.();
      if (isPlaying) togglePlay?.();
    } catch {}
    return undefined;
  }, [locked, audioRef, isPlaying, togglePlay]);

  if (!locked) return null;

  return (
    <div className="kids-bedtime-lock" role="alertdialog" aria-label="Listening paused">
      <div className="kids-bedtime-card glass-panel">
        <Moon size={36} color="#FFB347" />
        <h2>{kidsGate.bedtimeLock ? 'Bedtime break' : 'Daily limit reached'}</h2>
        <p>
          {kidsGate.bedtimeLock
            ? 'Music is paused for the night. Ask a parent to unlock with the parental PIN.'
            : `You've reached today's listening limit (${kidsGate.dailyLimitMinutes} minutes).`}
        </p>
        <button type="button" className="plan-cta" onClick={() => setShowFamilyModal(true)}>
          <Lock size={16} /> Parent unlock
        </button>
      </div>
    </div>
  );
}
