import React, { useState } from 'react';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { forgotPassword, resetPasswordWithOtp } from '../services/authService';

export default function ForgotPasswordPanel({ onBack, triggerToast }) {
  const [step, setStep] = useState('request'); // request | reset
  const [identifier, setIdentifier] = useState('');
  const [channel, setChannel] = useState('email');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);

  const toast = (msg) => {
    if (typeof triggerToast === 'function') triggerToast(msg);
  };

  const requestOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const res = await forgotPassword({ identifier, channel });
      setInfo(res.message || 'If that account exists, an OTP was sent.');
      toast('📱 OTP requested');
      setStep('reset');
    } catch (err) {
      setError(err.message || 'Could not send OTP');
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await resetPasswordWithOtp({ identifier, code, newPassword });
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
    <div className="auth-forgot-panel" style={{ marginTop: 8 }}>
      <h3 style={{ margin: '0 0 8px', fontSize: '1.05rem', display: 'flex', gap: 8, alignItems: 'center' }}>
        <KeyRound size={18} /> Reset password
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: '0.82rem', opacity: 0.8 }}>
        Get a one-time code by email or WhatsApp, then set a new password.
      </p>

      {step === 'request' ? (
        <form onSubmit={requestOtp} style={{ display: 'grid', gap: 10 }}>
          <label style={{ fontSize: '0.8rem' }}>
            Email or username
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@domain.com"
              style={{ width: '100%', marginTop: 4 }}
            />
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className={channel === 'email' ? 'auth-gate-tab active' : 'auth-gate-tab'} onClick={() => setChannel('email')}>
              <Mail size={14} /> Email
            </button>
            <button type="button" className={channel === 'whatsapp' ? 'auth-gate-tab active' : 'auth-gate-tab'} onClick={() => setChannel('whatsapp')}>
              WhatsApp
            </button>
          </div>
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Sending…' : 'Send OTP'}
          </button>
        </form>
      ) : (
        <form onSubmit={submitReset} style={{ display: 'grid', gap: 10 }}>
          <label style={{ fontSize: '0.8rem' }}>
            OTP code
            <input
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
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
          <button type="button" className="auth-recheck-btn" onClick={() => setStep('request')} disabled={loading}>
            Resend OTP
          </button>
        </form>
      )}

      {info && <p style={{ color: '#86efac', fontSize: '0.8rem' }}>{info}</p>}
      {error && <p style={{ color: '#fca5a5', fontSize: '0.8rem' }}>{error}</p>}
      <button type="button" onClick={onBack} style={{ marginTop: 8, background: 'transparent', border: 0, color: '#93c5fd', cursor: 'pointer' }}>
        ← Back to sign in
      </button>
    </div>
  );
}
