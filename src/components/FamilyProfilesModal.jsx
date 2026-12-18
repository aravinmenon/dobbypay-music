import React, { useEffect, useState } from 'react';
import { Baby, Loader2, Lock, Plus, Shield, Users, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  createFamilyProfile,
  fetchFamilyProfiles,
  fetchParentalSummary,
  setFamilyPin,
  switchFamilyProfile,
  updateProfileLimits,
} from '../services/familyClient';

const AVATARS = ['🎧', '🎸', '🎹', '🎤', '🧒', '🌟', '🚀', '🦊'];

export default function FamilyProfilesModal() {
  const {
    showFamilyModal,
    setShowFamilyModal,
    kidsGate,
    setKidsGate,
    triggerToast,
    refreshKidsGate,
  } = usePlayer();
  const [profiles, setProfiles] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [hasPin, setHasPin] = useState(false);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('🎧');
  const [kids, setKids] = useState(false);
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [summary, setSummary] = useState([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('profiles');

  const load = async () => {
    const data = await fetchFamilyProfiles();
    setProfiles(data.profiles || []);
    setActiveId(data.activeProfileId);
    setHasPin(!!data.hasPin);
  };

  useEffect(() => {
    if (!showFamilyModal) return undefined;
    let cancelled = false;
    load()
      .then(() => fetchParentalSummary().then((s) => { if (!cancelled) setSummary(s); }))
      .catch((err) => triggerToast?.(`⚠️ ${err.message}`));
    return () => { cancelled = true; };
  }, [showFamilyModal]);

  if (!showFamilyModal) return null;

  const onCreate = async () => {
    setBusy(true);
    try {
      await createFamilyProfile({ name: name || (kids ? 'Kids' : 'Profile'), avatar, kids });
      setName('');
      await load();
      await refreshKidsGate?.();
      triggerToast?.('Profile created');
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const onSwitch = async (profileId, isLeavingKids) => {
    setBusy(true);
    try {
      const data = await switchFamilyProfile(profileId, isLeavingKids ? pin : undefined);
      setActiveId(data.activeProfileId);
      if (data.gate) setKidsGate?.(data.gate);
      await refreshKidsGate?.();
      triggerToast?.(`Switched to ${data.profile?.name || 'profile'}`);
      setPin('');
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const onSavePin = async () => {
    setBusy(true);
    try {
      await setFamilyPin(newPin, pin || undefined);
      setHasPin(true);
      setNewPin('');
      setPin('');
      triggerToast?.('Parental PIN saved');
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const activeKids = profiles.find((p) => p.id === activeId);

  return (
    <div className="modal-overlay" onClick={() => setShowFamilyModal(false)} role="presentation">
      <div className="modal-content family-modal glass-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <header className="cast-modal-header">
          <h2><Users size={18} /> Family profiles</h2>
          <button type="button" className="control-btn" onClick={() => setShowFamilyModal(false)} aria-label="Close"><X size={18} /></button>
        </header>

        <div className="family-tabs">
          <button type="button" className={`sp-chip ${tab === 'profiles' ? 'active' : ''}`} onClick={() => setTab('profiles')}>Profiles</button>
          <button type="button" className={`sp-chip ${tab === 'parental' ? 'active' : ''}`} onClick={() => setTab('parental')}>Parental</button>
        </div>

        {tab === 'profiles' && (
          <>
            <ul className="family-profile-list">
              {profiles.map((p) => {
                const leavingKids = kidsGate?.kids && !p.kids;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`family-profile-row ${activeId === p.id ? 'active' : ''}`}
                      disabled={busy}
                      onClick={() => onSwitch(p.id, leavingKids)}
                    >
                      <span className="family-avatar">{p.avatar}</span>
                      <span>
                        <strong>{p.name}</strong>
                        <small>{p.kids ? 'Kids mode' : 'Standard'} · {p.historyCount || 0} plays</small>
                      </span>
                      {p.kids ? <Baby size={16} /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>

            {kidsGate?.kids && (
              <label className="family-pin-field">
                <Lock size={14} /> PIN to leave Kids
                <input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
              </label>
            )}

            <div className="family-create">
              <h3><Plus size={14} /> Add profile (max 5)</h3>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
              <div className="family-avatars">
                {AVATARS.map((a) => (
                  <button key={a} type="button" className={avatar === a ? 'active' : ''} onClick={() => setAvatar(a)}>{a}</button>
                ))}
              </div>
              <label className="family-kids-toggle">
                <input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} />
                Kids profile (filters explicit, hides social / Hum Search)
              </label>
              <button type="button" className="plan-cta" disabled={busy} onClick={onCreate}>
                {busy ? <Loader2 className="spin" size={16} /> : null} Create
              </button>
            </div>
          </>
        )}

        {tab === 'parental' && (
          <div className="family-parental">
            <h3><Shield size={16} /> Parental PIN & limits</h3>
            <label className="family-pin-field">
              Current PIN (if set)
              <input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} />
            </label>
            <label className="family-pin-field">
              New PIN (4–6 digits)
              <input type="password" inputMode="numeric" maxLength={6} value={newPin} onChange={(e) => setNewPin(e.target.value)} />
            </label>
            <button type="button" className="sp-chip" disabled={busy} onClick={onSavePin}>
              {hasPin ? 'Update PIN' : 'Set PIN'}
            </button>

            {activeKids?.kids && (
              <div className="family-limits">
                <button
                  type="button"
                  className="sp-chip"
                  onClick={async () => {
                    try {
                      await updateProfileLimits(activeKids.id, { dailyLimitMinutes: 60, bedtimeHour: 21 }, pin);
                      triggerToast?.('Kids limits set: 60 min / bedtime 21:00');
                    } catch (err) {
                      triggerToast?.(`❌ ${err.message}`);
                    }
                  }}
                >
                  Apply 60 min + 9pm bedtime
                </button>
              </div>
            )}

            <h3>Weekly listening (kids)</h3>
            {summary.length === 0 ? (
              <p className="muted">No kids listening data yet.</p>
            ) : (
              <ul>
                {summary.map((row) => (
                  <li key={row.profile?.id}>
                    {row.profile?.avatar} {row.profile?.name}: <strong>{row.totalMinutes} min</strong> this week
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
