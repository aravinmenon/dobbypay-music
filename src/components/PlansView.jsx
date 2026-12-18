import React, { useEffect, useState } from 'react';
import { Check, Crown, Loader2, Sparkles, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  createCheckout,
  fetchEntitlements,
  fetchPlans,
  openRazorpayCheckout,
  startTrial,
  validatePromo,
  cancelPremium,
  resumePremium,
} from '../services/premiumClient';

const PERK_ROWS = [
  { key: 'adFree', label: 'Ad-free listening' },
  { key: 'unlimitedDownloads', label: 'Unlimited downloads' },
  { key: 'highQualityAudio', label: 'High quality audio (up to 320 kbps)' },
  { key: 'unlimitedSkips', label: 'Unlimited skips' },
];

export default function PlansView() {
  const { triggerToast, entitlements, refreshEntitlements, setActiveView, t } = usePlayer();
  const [plans, setPlans] = useState([]);
  const [promo, setPromo] = useState('');
  const [promoInfo, setPromoInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [invoices, setInvoices] = useState([]);
  const [subscription, setSubscription] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [p, ent] = await Promise.all([fetchPlans(), fetchEntitlements()]);
      setPlans(p.filter((x) => x.id !== 'free' || true));
      setSubscription(ent.subscription);
      setInvoices(ent.invoices || []);
      await refreshEntitlements?.(ent);
    } catch (err) {
      triggerToast?.(`⚠️ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onValidatePromo = async () => {
    try {
      const info = await validatePromo(promo);
      setPromoInfo(info);
      triggerToast?.(`✅ Promo ${info.code} applied`);
    } catch (err) {
      setPromoInfo(null);
      triggerToast?.(`❌ ${err.message}`);
    }
  };

  const checkout = async (planId) => {
    setBusy(planId);
    try {
      const payload = await createCheckout(planId, promoInfo?.code || promo || undefined);
      await openRazorpayCheckout(payload, async (done) => {
        await refreshEntitlements?.(done);
        triggerToast?.('🎉 Premium activated');
        await load();
      });
    } catch (err) {
      if (!/dismissed/i.test(err.message || '')) triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const trial = async () => {
    setBusy('trial');
    try {
      const data = await startTrial('premium_monthly');
      await refreshEntitlements?.(data);
      triggerToast?.('✨ 7-day free trial started');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const onCancel = async () => {
    setBusy('cancel');
    try {
      const data = await cancelPremium(false);
      await refreshEntitlements?.(data);
      triggerToast?.('Subscription will end at period end');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const onResume = async () => {
    setBusy('resume');
    try {
      const data = await resumePremium();
      await refreshEntitlements?.(data);
      triggerToast?.('Subscription resumed');
      await load();
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const free = plans.find((p) => p.id === 'free') || {
    id: 'free',
    name: 'Free',
    perks: { adFree: false, unlimitedDownloads: false, highQualityAudio: false, unlimitedSkips: false },
  };
  const paid = plans.filter((p) => p.tier === 'premium');

  return (
    <div className="view-content plans-view glass-panel">
      <header className="plans-hero">
        <button type="button" className="sp-chip" onClick={() => setActiveView('home')} aria-label="Back">
          <X size={16} /> Close
        </button>
        <h1><Crown size={22} color="#FF6B00" /> {t?.('premium.title') || 'Premium Plans'}</h1>
        <p>Choose Free, Monthly, Yearly, Student, or Family — payments via Razorpay (UPI, cards, netbanking, wallets).</p>
      </header>

      {loading ? (
        <div className="plans-loading"><Loader2 className="spin" size={22} /> Loading plans…</div>
      ) : (
        <>
          <section className="plans-current glass-panel">
            <h2>Current plan</h2>
            <p>
              <strong>{entitlements?.planId || subscription?.planId || 'free'}</strong>
              {' · '}
              {entitlements?.status || subscription?.status || 'active'}
              {entitlements?.renewalDate ? ` · renews ${new Date(entitlements.renewalDate).toLocaleDateString()}` : ''}
            </p>
            <div className="plans-actions">
              <button type="button" className="sp-chip" disabled={!!busy} onClick={trial}>
                <Sparkles size={14} /> Start free trial
              </button>
              {entitlements?.entitled && (
                <button type="button" className="sp-chip" disabled={!!busy} onClick={onCancel}>Cancel</button>
              )}
              {subscription?.cancelAtPeriodEnd && (
                <button type="button" className="sp-chip active" disabled={!!busy} onClick={onResume}>Resume</button>
              )}
            </div>
          </section>

          <section className="plans-promo">
            <input
              value={promo}
              onChange={(e) => setPromo(e.target.value)}
              placeholder="Promo code (e.g. WELCOME7)"
              aria-label="Promo code"
            />
            <button type="button" className="sp-chip" onClick={onValidatePromo}>Apply</button>
            {promoInfo && <span className="plans-promo-ok">{promoInfo.percentOff}% off</span>}
          </section>

          <section className="plans-grid">
            {paid.map((plan) => (
              <article key={plan.id} className={`plan-card ${entitlements?.planId === plan.id ? 'active' : ''}`}>
                <h3>{plan.name}</h3>
                <p className="plan-price">
                  ₹{plan.priceInr}
                  <span>/{plan.interval === 'yearly' ? 'yr' : 'mo'}</span>
                </p>
                <p className="plan-desc">{plan.description}</p>
                <ul>
                  {PERK_ROWS.map((row) => (
                    <li key={row.key}>
                      {plan.perks?.[row.key] ? <Check size={14} color="#22c55e" /> : <X size={14} color="#71717a" />}
                      {row.label}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="plan-cta"
                  disabled={!!busy || entitlements?.planId === plan.id}
                  onClick={() => checkout(plan.id)}
                >
                  {busy === plan.id ? <Loader2 className="spin" size={16} /> : null}
                  {entitlements?.planId === plan.id ? 'Current' : 'Subscribe'}
                </button>
              </article>
            ))}
          </section>

          <section className="plans-compare">
            <h2>Compare</h2>
            <div className="plans-table-wrap">
              <table className="plans-table">
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>{free.name}</th>
                    {paid.map((p) => <th key={p.id}>{p.name}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {PERK_ROWS.map((row) => (
                    <tr key={row.key}>
                      <td>{row.label}</td>
                      <td>{free.perks?.[row.key] ? 'Yes' : row.key === 'unlimitedSkips' ? 'Limited' : 'No'}</td>
                      {paid.map((p) => (
                        <td key={p.id}>{p.perks?.[row.key] ? 'Yes' : 'No'}</td>
                      ))}
                    </tr>
                  ))}
                  <tr>
                    <td>Max bitrate</td>
                    <td>{free.perks?.maxBitrateKbps || 160} kbps</td>
                    {paid.map((p) => (
                      <td key={p.id}>{p.perks?.maxBitrateKbps || 320} kbps</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="plans-invoices">
            <h2>Invoices & receipts</h2>
            {invoices.length === 0 ? (
              <p className="muted">No invoices yet.</p>
            ) : (
              <ul>
                {invoices.map((inv) => (
                  <li key={inv.id}>
                    {inv.id} · ₹{inv.amountInr} · {inv.status} · {new Date(inv.createdAt).toLocaleString()}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
