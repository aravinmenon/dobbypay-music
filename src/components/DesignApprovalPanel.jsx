import React, { useEffect, useState } from 'react';
import { Palette, CheckCircle2, Ban, RefreshCw, Sparkles, Clock } from 'lucide-react';
import { THEME_TEMPLATES } from './ThemeSettingsModal';
import {
  fetchAdminDesign,
  applyGlobalDesign,
  reviewDesignRequest,
} from '../services/authService';

/**
 * Admin & Super Admin panel:
 * 1) Click any template to apply to ALL pages immediately.
 * 2) Approve or reject user-submitted design change requests.
 */
export default function DesignApprovalPanel({ accent = '#FF6B00', triggerToast }) {
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [active, setActive] = useState(null);
  const [requests, setRequests] = useState([]);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchAdminDesign();
      setActive(data.active || null);
      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (err) {
      toast(`❌ ${err.message || 'Failed to load design templates'}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleApplyTemplate = async (tpl) => {
    setBusyId(`tpl_${tpl.id}`);
    try {
      const res = await applyGlobalDesign({
        templateId: tpl.id,
        themeMode: tpl.defaultMode || active?.themeMode || 'dark',
        customColors: { primary: tpl.primaryColor, secondary: tpl.secondaryColor },
      });
      setActive(res.active);
      window.dispatchEvent(new CustomEvent('dobby-design-updated', { detail: res.active }));
      toast(`🎨 Applied "${tpl.name}" to all pages`);
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setBusyId('');
    }
  };

  const handleReview = async (reqItem, action, scope = 'user') => {
    setBusyId(reqItem.id);
    try {
      const res = await reviewDesignRequest(reqItem.id, action, scope);
      setActive(res.active);
      if (action === 'approve') {
        const eventPayload = scope === 'global' ? res.active : (res.userDesign || res.active);
        window.dispatchEvent(new CustomEvent('dobby-design-updated', { detail: eventPayload }));
      }
      toast(res.message || `Request ${action}d`);
      await load();
    } catch (err) {
      toast(`❌ ${err.message}`);
    } finally {
      setBusyId('');
    }
  };

  const pending = requests.filter((r) => r.status === 'pending');
  const history = requests.filter((r) => r.status === 'approved' || r.status === 'rejected');

  if (loading) {
    return (
      <div className="brand-release-panel brand-release-loading">
        <RefreshCw size={18} className="animate-spin" />
        Loading design templates…
      </div>
    );
  }

  return (
    <div className="brand-release-panel" style={{ '--br-accent': accent }}>
      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Palette size={18} color={accent} />
          <h3>Click a Template — Apply to All Pages</h3>
          <button
            type="button"
            className="staff-ghost-btn"
            style={{ marginLeft: 'auto' }}
            onClick={load}
            disabled={!!busyId}
          >
            <RefreshCw size={13} /> Refresh
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 10 }}>
          {THEME_TEMPLATES.filter((t) => t.id !== 'custom').map((tpl) => {
            const isActive = active?.templateId === tpl.id;
            const busy = busyId === `tpl_${tpl.id}`;
            return (
              <button
                key={tpl.id}
                type="button"
                disabled={!!busyId}
                onClick={() => handleApplyTemplate(tpl)}
                style={{
                  textAlign: 'left',
                  padding: 12,
                  borderRadius: 12,
                  background: isActive ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.03)',
                  border: isActive ? `2px solid ${tpl.primaryColor}` : '1px solid rgba(255,255,255,0.1)',
                  color: '#fff',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ height: 28, borderRadius: 8, background: tpl.gradient }} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <strong style={{ fontSize: '0.84rem' }}>{tpl.name}</strong>
                  {isActive && <CheckCircle2 size={15} color={tpl.primaryColor} />}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#a1a1aa' }}>
                  {busy ? 'Applying…' : isActive ? 'Active on all pages' : 'Click to apply'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <Clock size={18} color={accent} />
          <h3>User Design Change Requests ({pending.length} pending)</h3>
        </div>

        {pending.length === 0 ? (
          <p className="brand-release-hint">
            No pending requests. When a user selects a template and clicks “Request Admin Approval”, it appears here.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pending.map((r) => {
              const tpl = THEME_TEMPLATES.find((t) => t.id === r.templateId);
              const busy = busyId === r.id;
              return (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#fff' }}>
                      <Sparkles size={13} style={{ marginRight: 5, verticalAlign: 'middle', color: accent }} />
                      {r.userName} requested <strong>{tpl?.name || r.templateId}</strong> ({r.themeMode})
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#a1a1aa', marginTop: 2 }}>
                      {r.userEmail ? `${r.userEmail} · ` : ''}
                      {new Date(r.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="staff-btn approve"
                      disabled={busy}
                      onClick={() => handleReview(r, 'approve', 'user')}
                      title="Approve this UI design only for this user"
                    >
                      <CheckCircle2 size={14} /> Approve (User)
                    </button>
                    <button
                      type="button"
                      className="staff-btn approve"
                      disabled={busy}
                      onClick={() => handleReview(r, 'approve', 'global')}
                      title="Approve and apply to all users & pages"
                      style={{ background: 'rgba(139, 92, 246, 0.22)', borderColor: 'rgba(139, 92, 246, 0.5)' }}
                    >
                      <Sparkles size={14} /> Apply All
                    </button>
                    <button
                      type="button"
                      className="staff-btn reject"
                      disabled={busy}
                      onClick={() => handleReview(r, 'reject', 'user')}
                    >
                      <Ban size={14} /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="brand-release-card">
        <div className="brand-release-card-head">
          <CheckCircle2 size={18} color={accent} />
          <h3>Approval &amp; Review History ({history.length})</h3>
        </div>
        {history.length === 0 ? (
          <p className="brand-release-hint">
            No reviewed design requests yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {history.slice(0, 15).map((r) => {
              const tpl = THEME_TEMPLATES.find((t) => t.id === r.templateId);
              const isApproved = r.status === 'approved';
              return (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    flexWrap: 'wrap',
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.07)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.83rem', color: '#fff' }}>
                      {r.userName} · <strong>{tpl?.name || r.templateId}</strong> ({r.themeMode})
                    </div>
                    <div style={{ fontSize: '0.73rem', color: '#a1a1aa', marginTop: 2 }}>
                      Reviewed by {r.reviewedBy || 'Admin'}
                      {r.scope ? ` · Scope: ${r.scope === 'global' ? 'All Users' : 'User Only'}` : ''}
                      {r.reviewedAt ? ` · ${new Date(r.reviewedAt).toLocaleString()}` : ''}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '3px 10px',
                      borderRadius: 999,
                      background: isApproved ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.16)',
                      color: isApproved ? '#4ade80' : '#f87171',
                    }}
                  >
                    {isApproved ? 'Approved' : 'Rejected'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
