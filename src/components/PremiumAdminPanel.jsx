import React, { useEffect, useState } from 'react';
import { Crown, Loader2 } from 'lucide-react';
import {
  adminGrantPremium,
  adminRevokePremium,
  fetchRevenueDashboard,
} from '../services/premiumClient';
import { apiFetch } from '../services/authService';

export default function PremiumAdminPanel({ triggerToast }) {
  const [dash, setDash] = useState(null);
  const [userId, setUserId] = useState('');
  const [days, setDays] = useState(30);
  const [paymentId, setPaymentId] = useState('');
  const [busy, setBusy] = useState(false);
  const [tracks, setTracks] = useState([]);

  const load = async () => {
    try {
      setDash(await fetchRevenueDashboard());
      const res = await apiFetch('/admin/content/explicit');
      const data = await res.json().catch(() => ({}));
      if (res.ok) setTracks(data.tracks || []);
    } catch (err) {
      triggerToast?.(`⚠️ ${err.message}`);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const grant = async () => {
    setBusy(true);
    try {
      await adminGrantPremium({ userId, days: Number(days) || 30 });
      triggerToast?.('Premium granted');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await adminRevokePremium(userId);
      triggerToast?.('Premium revoked');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const refund = async () => {
    setBusy(true);
    try {
      const res = await apiFetch('/admin/premium/refund', {
        method: 'POST',
        body: JSON.stringify({ paymentId, reason: 'admin_refund', userId: userId || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Refund failed');
      triggerToast?.('Refund submitted');
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleExplicit = async (trackId, explicit) => {
    try {
      const res = await apiFetch('/admin/content/explicit', {
        method: 'POST',
        body: JSON.stringify({ trackId, explicit }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Tag failed');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    }
  };

  return (
    <section className="premium-admin glass-panel" style={{ marginTop: 16, padding: 14, borderRadius: 14, border: '1px solid rgba(255,255,255,0.08)' }}>
      <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 0 }}>
        <Crown size={16} color="#FF6B00" /> Premium & content (Super Admin)
      </h3>
      {dash ? (
        <div className="listen-dash-stats" style={{ marginBottom: 12 }}>
          <div className="listen-dash-stat"><strong>{dash.activeSubscribers}</strong><span>Active</span></div>
          <div className="listen-dash-stat"><strong>₹{dash.revenueInr}</strong><span>Revenue</span></div>
          <div className="listen-dash-stat"><strong>{dash.churnRate}%</strong><span>Churn</span></div>
          <div className="listen-dash-stat"><strong>{dash.trials}</strong><span>Trials</span></div>
        </div>
      ) : (
        <p className="muted">Loading revenue…</p>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
        <input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="User ID" style={{ flex: 1, minWidth: 120 }} />
        <input type="number" value={days} onChange={(e) => setDays(e.target.value)} placeholder="Days" style={{ width: 80 }} />
        <button type="button" className="sp-chip" disabled={busy || !userId} onClick={grant}>{busy ? <Loader2 className="spin" size={14} /> : null} Grant</button>
        <button type="button" className="sp-chip" disabled={busy || !userId} onClick={revoke}>Revoke</button>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        <input value={paymentId} onChange={(e) => setPaymentId(e.target.value)} placeholder="Razorpay payment ID" style={{ flex: 1, minWidth: 160 }} />
        <button type="button" className="sp-chip" disabled={busy || !paymentId} onClick={refund}>Refund</button>
      </div>

      <h4 style={{ margin: '8px 0' }}>Explicit content review</h4>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0, maxHeight: 180, overflow: 'auto' }}>
        {tracks.slice(0, 30).map((t) => (
          <li key={t.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: '0.82rem' }}>
            <span>{t.title} — {t.artist}</span>
            <button type="button" className="sp-chip" onClick={() => toggleExplicit(t.id, !Number(t.explicit_content))}>
              {Number(t.explicit_content) ? 'Clear E' : 'Mark E'}
            </button>
          </li>
        ))}
        {tracks.length === 0 && <li className="muted">No tracks (DB offline or empty).</li>}
      </ul>
    </section>
  );
}
