import React, { useState } from 'react';
import { KeyRound, Mail, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { forgotPassword, resetPasswordWithOtp } from '../services/authService';

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

export default function ForgotPasswordPanel({ onBack, triggerToast }) {
  const [step, setStep] = useState('request'); // request | reset
  const [identifier, setIdentifier] = useState('');
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [channel, setChannel] = useState('email');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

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
      const deliveredViaEmail = String(res.channel || channel).toLowerCase() === 'email';
      toast(
        channel === 'whatsapp' && !deliveredViaEmail
          ? '📱 OTP sent to WhatsApp'
          : channel === 'whatsapp' && deliveredViaEmail
            ? '📧 WhatsApp unavailable — OTP emailed'
            : '📧 OTP sent to email'
      );
      setStep('reset');
    } catch (err) {
      setError(err.message || 'Could not send OTP');
      if (err.debugCode) {
        setCode(String(err.debugCode));
        setResetIdentifier(trimmed.toLowerCase());
        setStep('reset');
        setInfo(
          channel === 'whatsapp'
            ? 'WhatsApp delivery failed — use the code shown below (temporary fallback).'
            : 'Mail delivery failed — use the code shown below (temporary fallback).'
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
        Get a one-time code by email or WhatsApp, then set a new password.
      </p>

      {step === 'request' ? (
        <form onSubmit={requestOtp} style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8 }} role="tablist" aria-label="OTP delivery">
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'email'}
              className={channel === 'email' ? 'auth-gate-tab active' : 'auth-gate-tab'}
              onClick={() => switchChannel('email')}
            >
              <Mail size={14} /> Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={channel === 'whatsapp'}
              className={channel === 'whatsapp' ? 'auth-gate-tab active' : 'auth-gate-tab'}
              onClick={() => switchChannel('whatsapp')}
            >
              <MessageCircle size={14} /> WhatsApp
            </button>
          </div>

          {channel === 'whatsapp' ? (
            <label style={{ fontSize: '0.8rem' }}>
              Mobile number
              <input
                required
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                enterKeyHint="send"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="10-digit mobile number"
                style={{ width: '100%', marginTop: 4 }}
              />
            </label>
          ) : (
            <label style={{ fontSize: '0.8rem' }}>
              Email or username
              <input
                required
                type="text"
                inputMode="email"
                autoComplete="username"
                enterKeyHint="send"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@domain.com"
                style={{ width: '100%', marginTop: 4 }}
              />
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
