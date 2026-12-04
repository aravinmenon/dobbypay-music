import React, { useEffect, useState } from 'react';
import { KeyRound, Mail, MessageCircle, Phone, ShieldCheck, X } from 'lucide-react';
import { forgotPassword, getApiBase, resetPasswordWithOtp } from '../services/authService';

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

function normalizeMobileInput(value) {
  const digits = digitsOnly(value);
  // Keep country code if pasted (e.g. 91XXXXXXXXXX); otherwise cap at 10 local digits
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(0, 12);
  }
  return digits.slice(0, 15);
}

export default function ForgotPasswordPanel({ onBack, triggerToast }) {
  const [step, setStep] = useState('request'); // request | reset
  const [identifier, setIdentifier] = useState('');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [channel, setChannel] = useState('whatsapp');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [waReady, setWaReady] = useState(null);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${getApiBase()}/whatsapp/status`);
        const data = await res.json().catch(() => ({}));
        if (!cancelled) setWaReady(Boolean(data.autoConfigured));
      } catch {
        if (!cancelled) setWaReady(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const switchChannel = (next) => {
    setChannel(next);
    setIdentifier('');
    setError(null);
    setInfo(null);
  };

  const requestOtp = async (e) => {
    e?.preventDefault?.();
    const trimmed = String(identifier || '').trim();
    if (!trimmed) {
      setError(channel === 'whatsapp' ? 'Enter your mobile number' : 'Enter your email or username');
      return;
    }
    if (channel === 'whatsapp' && digitsOnly(trimmed).length < 10) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await forgotPassword({ identifier: trimmed, channel });
      if (res.success === false) {
        const fail = new Error(res.error || 'Could not send OTP');
        if (res.debugCode) fail.debugCode = res.debugCode;
        throw fail;
      }
      const nextIdent = res.resetIdentifier || trimmed;
      setResetIdentifier(nextIdent);
      if (res.debugCode) {
        setCode(String(res.debugCode));
        setInfo(
          res.message ||
            (channel === 'whatsapp'
              ? 'WhatsApp delivery unavailable — use the OTP shown below (or check email).'
              : 'OTP ready — code shown because mail delivery is in fallback mode.')
        );
      } else {
        setInfo(
          res.message ||
            (channel === 'whatsapp'
              ? 'If that mobile is registered, an OTP was sent on WhatsApp.'
              : 'If that account exists, an OTP was sent by email.')
        );
      }
      const deliveredChannel = String(res.channel || channel).toLowerCase();
      toast(
        deliveredChannel === 'whatsapp'
          ? '📱 OTP sent to WhatsApp'
          : deliveredChannel === 'email'
            ? channel === 'whatsapp'
              ? '📧 WhatsApp unavailable — OTP emailed'
              : '📧 OTP sent to email'
            : '🔑 OTP ready — use the on-screen code'
      );
      setStep('reset');
    } catch (err) {
      setError(err.message || 'Could not send OTP');
      if (err.debugCode) {
        setCode(String(err.debugCode));
        setResetIdentifier(
          err.resetIdentifier ||
            (channel === 'whatsapp' ? digitsOnly(trimmed) : trimmed.toLowerCase())
        );
        setStep('reset');
        setInfo(
          channel === 'whatsapp'
            ? 'WhatsApp delivery failed — use the OTP code filled in below (temporary fallback).'
            : 'Mail delivery failed — use the OTP code filled in below (temporary fallback).'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e) => {
    e?.preventDefault?.();
    setLoading(true);
    setError(null);
    try {
      const res = await resetPasswordWithOtp({
        identifier: resetIdentifier || identifier,
        code,
        newPassword,
      });
      if (!res.success) throw new Error(res.error || 'Reset failed');
      toast('✅ Password updated — sign in');
      onBack?.();
    } catch (err) {
      setError(err.message || 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-forgot-panel" style={{ marginTop: 8, position: 'relative' }}>
      <button
        type="button"
        className="auth-forgot-close"
        onClick={() => onBack?.()}
        aria-label="Close reset password"
        title="Close"
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          background: 'transparent',
          border: 0,
          color: '#a1a1aa',
          cursor: 'pointer',
          padding: 6,
          lineHeight: 0,
        }}
      >
        <X size={18} />
      </button>

      <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem', display: 'flex', gap: 8, alignItems: 'center', paddingRight: 28 }}>
        <KeyRound size={18} /> Reset password
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', opacity: 0.8 }}>
        Enter your registered mobile number or email, get a one-time code, then set a new password.
      </p>

      {step === 'request' ? (
        <form onSubmit={requestOtp} style={{ display: 'grid', gap: 10 }}>
          <div className="auth-gate-tabs" role="tablist" aria-label="OTP delivery" style={{ marginBottom: 4 }}>
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'whatsapp'}
              className={channel === 'whatsapp' ? 'auth-gate-tab active' : 'auth-gate-tab'}
              onClick={() => switchChannel('whatsapp')}
            >
              <MessageCircle size={14} /> WhatsApp
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'email'}
              className={channel === 'email' ? 'auth-gate-tab active' : 'auth-gate-tab'}
              onClick={() => switchChannel('email')}
            >
              <Mail size={14} /> Email
            </button>
          </div>

          {channel === 'whatsapp' ? (
            <label className="form-group" style={{ margin: 0 }}>
              Mobile number
              <div className="input-with-icon" style={{ marginTop: 4 }}>
                <Phone size={16} className="input-icon" aria-hidden />
                <span
                  style={{
                    position: 'absolute',
                    left: 36,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#a1a1aa',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    pointerEvents: 'none',
                  }}
                >
                  +91
                </span>
                <input
                  key="wa-phone"
                  required
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  enterKeyHint="send"
                  maxLength={15}
                  value={identifier}
                  onChange={(e) => setIdentifier(normalizeMobileInput(e.target.value))}
                  placeholder="10-digit mobile number"
                  aria-label="Mobile number"
                  style={{ paddingLeft: 72 }}
                />
              </div>
              <span style={{ display: 'block', marginTop: 6, fontSize: '0.72rem', opacity: 0.7 }}>
                Use the phone number saved on your account. OTP is sent on WhatsApp.
              </span>
              {waReady === false && (
                <span
                  style={{
                    display: 'block',
                    marginTop: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(251, 191, 36, 0.12)',
                    border: '1px solid rgba(251, 191, 36, 0.35)',
                    color: '#fbbf24',
                    fontSize: '0.75rem',
                    lineHeight: 1.4,
                  }}
                >
                  WhatsApp gateway not connected. Configure both on Render — Green API first
                  (GREEN_API_ID_INSTANCE + GREEN_API_TOKEN_INSTANCE, scan QR), then CallMeBot
                  fallback (CALLMEBOT_APIKEY + CALLMEBOT_PHONE=+919597072006). Until then OTP
                  shows on-screen.
                </span>
              )}
            </label>
          ) : (
            <label className="form-group" style={{ margin: 0 }}>
              Email or username
              <div className="input-with-icon" style={{ marginTop: 4 }}>
                <Mail size={16} className="input-icon" aria-hidden />
                <input
                  key="email-ident"
                  required
                  type="text"
                  inputMode="email"
                  autoComplete="username"
                  enterKeyHint="send"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="name@domain.com"
                  aria-label="Email or username"
                />
              </div>
            </label>
          )}

          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Sending…' : 'Send OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={submitReset} style={{ display: 'grid', gap: 10 }}>
          <p style={{ margin: 0, fontSize: '0.78rem', opacity: 0.75 }}>
            Enter the code sent via {channel === 'whatsapp' ? 'WhatsApp' : 'email'}.
          </p>
          <label style={{ fontSize: '0.8rem' }}>
            OTP code
            <input
              required
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              enterKeyHint="next"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              placeholder="6-digit code"
              style={{ width: '100%', marginTop: 4 }}
            />
          </label>
          <label style={{ fontSize: '0.8rem' }}>
            New password
            <input
              required
              type="password"
              minLength={6}
              autoComplete="new-password"
              enterKeyHint="done"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 6 characters"
              style={{ width: '100%', marginTop: 4 }}
            />
          </label>
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            <ShieldCheck size={16} />
            {loading ? 'Updating…' : 'Update password'}
          </button>
          <button
            type="button"
            className="auth-recheck-btn"
            onClick={() => requestOtp()}
            disabled={loading}
          >
            Resend OTP
          </button>
        </form>
      )}

      {info && <p style={{ color: '#86efac', fontSize: '0.8rem' }}>{info}</p>}
      {error && <p style={{ color: '#fca5a5', fontSize: '0.8rem' }}>{error}</p>}
      <button
        type="button"
        onClick={() => onBack?.()}
        style={{ marginTop: 8, background: 'transparent', border: 0, color: '#93c5fd', cursor: 'pointer' }}
      >
        ← Back to sign in
      </button>
    </div>
  );
}
