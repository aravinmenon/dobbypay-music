import React, { useEffect, useState } from 'react';
import { Sliders, ShieldAlert, RefreshCw, ToggleLeft, ToggleRight, Clock } from 'lucide-react';
import { fetchPlatformControl, updateFeatureFlags } from '../services/authService';

const SWITCH_ITEMS = [
  { key: 'walletVip', label: 'Wallet & DobbyPay VIP Buttons', desc: 'Show wallet balance & VIP pass in top bar and sidebar' },
  { key: 'videosPage', label: 'Music Videos Page', desc: 'Show Videos tab in desktop & mobile navigation' },
  { key: 'apkDownload', label: 'Android APK Download Button', desc: 'Show Download Latest APK on login screen' },
  { key: 'designRequests', label: 'User Design Template Requests', desc: 'Allow regular users to request UI template changes' },
  { key: 'premiumCheckout', label: 'Premium Plans & Razorpay', desc: 'Show Premium plans, trials, and checkout' },
  { key: 'castConnect', label: 'Cast & Connect Devices', desc: 'Show Connect to a device in player / Now Playing' },
  { key: 'familyProfiles', label: 'Family Profiles & Kids Mode', desc: 'Enable multi-profile picker and parental controls' },
  { key: 'musicQuiz', label: 'Music Quiz & Daily Challenges', desc: 'Show Games section and quiz leaderboards' },
];

export default function PlatformControlPanel({ accent = '#f59e0b', triggerToast }) {
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');
  const [flags, setFlags] = useState({
    walletVip: false,
    videosPage: true,
    apkDownload: true,
    designRequests: true,
    premiumCheckout: true,
    castConnect: true,
    familyProfiles: true,
    musicQuiz: true,
  });
  const [logs, setLogs] = useState([]);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchPlatformControl();
      if (data.flags) setFlags(data.flags);
      setLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
    } catch (err) {
      toast(`❌ ${err.message || 'Failed to load platform control'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleFlag = async (key) => {
    setSavingKey(key);
    try {
      const nextVal = !flags[key];
      const res = await updateFeatureFlags({ [key]: nextVal });
      if (res.flags) {
        setFlags(res.flags);
        window.dispatchEvent(new CustomEvent('dobby-features-updated', { detail: res.flags }));
      }
      if (Array.isArray(res.auditLogs)) setLogs(res.auditLogs);
      toast(`⚡ ${key} switched ${nextVal ? 'ON' : 'OFF'}`);
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setSavingKey('');
    }
  };

  if (loading) {
    return (
      <div className="brand-release-panel brand-release-loading">
        <RefreshCw size={18} className="animate-spin" />
        Loading feature switches &amp; audit log…
      </div>
    );
  }

  return (
    <div className="brand-release-panel" style={{ '--br-accent': accent }}>
      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Sliders size={18} color={accent} />
          <h3>Feature Switches (Live On / Off)</h3>
          <button
            type="button"
            className="staff-ghost-btn"
            style={{ marginLeft: 'auto' }}
            onClick={load}
            disabled={!!savingKey}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {SWITCH_ITEMS.map(({ key, label, desc }) => {
            const on = Boolean(flags[key]);
            const busy = savingKey === key;
            return (
              <div
                key={key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{label}</div>
                  <div style={{ fontSize: 12, opacity: 0.7 }}>{desc}</div>
                </div>
                <button
                  type="button"
                  disabled={!!savingKey}
                  onClick={() => toggleFlag(key)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    borderRadius: 999,
                    border: 0,
                    cursor: 'pointer',
                    fontWeight: 700,
                    fontSize: 12,
                    background: on ? '#10b981' : 'rgba(255,255,255,0.12)',
                    color: on ? '#000' : '#fff',
                    opacity: busy ? 0.6 : 1,
                  }}
                >
                  {on ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                  {busy ? 'Saving…' : on ? 'ON' : 'OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <ShieldAlert size={18} color={accent} />
          <h3>Audit Log ({logs.length})</h3>
        </div>

        {logs.length === 0 ? (
          <p style={{ opacity: 0.7, fontSize: 13, margin: 0 }}>
            No admin changes recorded yet. Toggle a switch, apply a design, or upload a logo/APK to see entries here.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: 8, maxHeight: 280, overflowY: 'auto' }}>
            {logs.map((entry) => (
              <div
                key={entry.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid rgba(255,255,255,0.07)',
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 700 }}>
                  <span>{entry.actor} ({entry.role}) — {entry.action}</span>
                  <span style={{ opacity: 0.65, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} /> {new Date(entry.at).toLocaleString()}
                  </span>
                </div>
                {(entry.target || entry.details) && (
                  <div style={{ opacity: 0.78, marginTop: 3 }}>
                    {entry.target ? `[${entry.target}] ` : ''}{entry.details}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
