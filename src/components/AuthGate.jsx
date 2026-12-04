import React, { useEffect, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import {
  Lock, Mail, User, Phone, ArrowRight,
  ShieldAlert, AlertCircle, CheckCircle2, LogIn, UserPlus,
  MessageCircle, RefreshCw, Smartphone, Download
} from 'lucide-react';
import DobbyPayLogo from './DobbyPayLogo';
import SupportChatWidget from './SupportChatWidget';
import ForgotPasswordPanel from './ForgotPasswordPanel';
import {
  requestAccountReactivation,
  notifyAdminWhatsAppAuto,
  getApiBase,
  setApiBaseOverride,
  clearDeadApiOverride
} from '../services/authService';
import { applyAppSurface } from '../utils/appSurface';
import { ensureApiAwake, startKeepAlivePing } from '../utils/coldStart';

function formatApkSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AuthGate() {
  useEffect(() => {
    applyAppSurface();
  }, []);

  const {
    loginUserAction,
    registerUserAction,
    triggerToast
  } = usePlayer();

  // Mode defaults to 'login'
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [formData, setFormData] = useState({
    identifier: '',
    username: '',
    fullName: '',
    email: '',
    phone: '',
    password: ''
  });
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const [approvalAlert, setApprovalAlert] = useState(null); // { user, error, adminWhatsApp }
  const [apiUrlDraft, setApiUrlDraft] = useState(() => {
    try { return getApiBase(); } catch { return ''; }
  });
  const [apiWakeMsg, setApiWakeMsg] = useState(null);
  const [apkReleases, setApkReleases] = useState({ latest: null, previous: null });

  useEffect(() => {
    let cancelled = false;
    ensureApiAwake({
      onStatus: (s) => {
        if (!cancelled) setApiWakeMsg(s.ready ? null : s.message);
      },
    }).finally(() => {
      if (!cancelled) setApiWakeMsg(null);
    });
    const stop = startKeepAlivePing();
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const endpoints = ['/api/apk/releases', '/downloads/apk-releases.json'];
      for (const url of endpoints) {
        try {
          const res = await fetch(url, { cache: 'no-store' });
          if (!res.ok) continue;
          const data = await res.json();
          if (cancelled) return;
          setApkReleases({
            latest: data.latest || data.releases?.[0] || null,
            previous: data.previous || data.releases?.[1] || null,
          });
          return;
        } catch {
          /* try next */
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setErrorMsg(null);
    setStatusMsg(null);
  };

  // Standard Username / Email + Password Login
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!formData.identifier || !formData.password) {
      setErrorMsg('Please enter your username/email and password.');
      if (typeof triggerToast === 'function') {
        triggerToast('⚠️ Please enter username/email and password');
      }
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setApprovalAlert(null);

    try {
      const res = await loginUserAction(formData.identifier, formData.password);
      
      if (res.success) {
        // Logged in!
        return;
      }

      if (res.notApproved || res.suspended) {
        setApprovalAlert({
          user: res.user,
          error: res.error,
          adminWhatsApp: res.adminWhatsApp || '+919597072006',
          suspended: !!res.suspended || res.user?.status === 'suspended',
          reactivationRequested: !!res.reactivationRequested || Number(res.user?.reactivation_requested) === 1
        });
        if (typeof triggerToast === 'function') {
          triggerToast(
            res.suspended || res.user?.status === 'suspended'
              ? '🚫 Account suspended — request reactivation'
              : '⏳ Account awaiting Admin & Super Admin approval'
          );
        }
        return;
      }

      if (res.userNotFound) {
        // User NOT found in users table: alert via toaster and automatically switch to Create Account mode!
        const idVal = formData.identifier.trim();
        const isEmail = idVal.includes('@');
        const defaultName = isEmail ? idVal.split('@')[0] : idVal;

        if (typeof triggerToast === 'function') {
          triggerToast(`⚠️ User "${idVal}" not found in database! Please register.`);
        }
        setErrorMsg(`User "${idVal}" is not registered. Please create an account below.`);

        setFormData(prev => ({
          ...prev,
          username: defaultName,
          fullName: defaultName,
          email: isEmail ? idVal : '',
          password: prev.password || ''
        }));

        // Switch to Create Account / Register tab!
        setMode('register');
        return;
      }

      if (res.wrongPassword) {
        if (typeof triggerToast === 'function') {
          triggerToast('❌ Incorrect password! Please check and try again.');
        }
        setErrorMsg('Incorrect password. Please verify your password and try again.');
        return;
      }

      // Other login error
      if (typeof triggerToast === 'function') {
        triggerToast(`❌ ${res.error || 'Login failed'}`);
      }
      setErrorMsg(res.error || 'Login failed. Please check your credentials.');
    } catch (err) {
      if (typeof triggerToast === 'function') {
        triggerToast(`❌ Login error: ${err.message}`);
      }
      setErrorMsg(err.message || 'Login error occurred.');
    } finally {
      setLoading(false);
    }
  };

  // Standard Registration
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!formData.username || !formData.email || !formData.password) {
      setErrorMsg('Please enter all required fields.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setApprovalAlert(null);

    try {
      const res = await registerUserAction({
        username: formData.username,
        email: formData.email,
        password: formData.password,
        fullName: formData.fullName || formData.username,
        phone: formData.phone
      });
      if (res.success) {
        // Switch to Login tab and pre-fill email
        const regEmail = formData.email;
        setMode('login');
        setFormData(prev => ({
          ...prev,
          identifier: regEmail,
          password: ''
        }));
        setApprovalAlert({
          isNewRegistration: true,
          user: res.user,
          error: res.message || 'Registration stored in database! Pending Admin & Super Admin approval.',
          adminWhatsApp: res.adminWhatsApp || '+919597072006',
          whatsappUrl: null,
          whatsappSent: !!res.whatsappSent,
          whatsappAutoConfigured: !!res.whatsappAutoConfigured,
        });

        // Auto-open WhatsApp approval message to Admin (wa.me) if API did not already send
        const waUrl = res.whatsappUrl;
        if (waUrl && !res.whatsappSent) {
          try {
            window.open(waUrl, '_blank', 'noopener,noreferrer');
          } catch (_) {}
          if (typeof triggerToast === 'function') {
            triggerToast('📱 Opening WhatsApp to notify Admin…');
          }
        } else if (res.whatsappSent && typeof triggerToast === 'function') {
          triggerToast('📱 WhatsApp sent to Admin automatically');
        } else if (typeof triggerToast === 'function') {
          triggerToast('📱 Tap “Notify Admin automatically” to silent-send (no compose screen)');
        }
      } else {
        const isConflict = res.alreadyExists || (res.error && res.error.toLowerCase().includes('already registered'));
        if (isConflict) {
          if (typeof triggerToast === 'function') {
            triggerToast('⚠️ Already registered! Switched to Sign In.');
          }
          setErrorMsg('This account already exists in database. Switched to Sign In. Please enter your password.');
          setFormData(prev => ({
            ...prev,
            identifier: prev.email || prev.username,
            password: ''
          }));
          setMode('login');
        } else {
          if (typeof triggerToast === 'function') {
            triggerToast(`❌ ${res.error || 'Registration failed'}`);
          }
          setErrorMsg(res.error || 'Registration failed.');
        }
      }
    } catch (err) {
      if (typeof triggerToast === 'function') {
        triggerToast(`❌ ${err.message || 'Registration failed'}`);
      }
      setErrorMsg(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };



  /** Silent server send — never opens wa.me compose / type-and-send UI. */
  const notifyAdminAutomatically = async () => {
    if (!approvalAlert?.user) return;
    setLoading(true);
    try {
      const res = await notifyAdminWhatsAppAuto(approvalAlert.user);
      setApprovalAlert((prev) => ({
        ...prev,
        whatsappSent: !!res.whatsappSent,
        whatsappUrl: null,
        whatsappAutoConfigured: !!res.whatsappAutoConfigured,
        error: res.whatsappSent
          ? 'Admin notified on WhatsApp automatically. Enter your password once approved.'
          : res.message || prev?.error,
      }));
      if (typeof triggerToast === 'function') {
        triggerToast(
          res.whatsappSent
            ? '📱 WhatsApp sent to Admin automatically'
            : `📱 ${res.message || 'Automatic WhatsApp not configured'}`
        );
      }
    } catch (err) {
      if (typeof triggerToast === 'function') {
        triggerToast(`📱 ${err.message || 'Automatic WhatsApp failed'}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReactivation = async () => {
    if (!approvalAlert?.user) return;
    setLoading(true);
    try {
      const res = await requestAccountReactivation(approvalAlert.user);
      setApprovalAlert((prev) => ({
        ...prev,
        reactivationRequested: true,
        error: res.message || 'Reactivation request sent to Super Admin.'
      }));
      triggerToast?.('📨 Reactivation request sent to Super Admin');
    } catch (err) {
      setErrorMsg(err.message || 'Could not request reactivation');
      triggerToast?.(`❌ ${err.message || 'Request failed'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-gate-page">
      <div className="auth-gate-backdrop" aria-hidden="true">
        <div className="auth-web-hero">
          <DobbyPayLogo size="large" />
          <p className="auth-web-hero-brand">Dobby Music</p>
          <p className="auth-web-hero-copy">
            Stream Indian hits on a cloud Express API — resume where you left off, tip artists,
            and manage approvals from the web console.
          </p>
          {(apkReleases.latest || apkReleases.previous) && (
            <div className="auth-apk-panel auth-apk-panel--hero">
              <div className="auth-apk-panel-title">
                <Smartphone size={16} />
                <span>Get the Android app</span>
              </div>
              <div className="auth-apk-actions">
                {apkReleases.latest && (
                  <a
                    className="auth-apk-btn auth-apk-btn--latest"
                    href={apkReleases.latest.latestUrl || apkReleases.latest.url}
                    download={apkReleases.latest.file || 'dobby-music-latest.apk'}
                  >
                    <Download size={16} />
                    <span>
                      Latest {apkReleases.latest.label}
                      {formatApkSize(apkReleases.latest.sizeBytes)
                        ? ` · ${formatApkSize(apkReleases.latest.sizeBytes)}`
                        : ''}
                    </span>
                  </a>
                )}
                {apkReleases.previous && (
                  <a
                    className="auth-apk-btn auth-apk-btn--prev"
                    href={apkReleases.previous.url}
                    download={apkReleases.previous.file}
                  >
                    <Download size={16} />
                    <span>Previous {apkReleases.previous.label}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="auth-gate-card">
        {/* Brand Header */}
        <div className="auth-gate-header">
          <DobbyPayLogo size="large" />
          <h1 className="auth-gate-title">
            {mode === 'register' ? 'Sign up for Dobby Music' : 'Log in to Dobby Music'}
          </h1>
        </div>

        {/* Pending Approval Alert Modal / Banner */}
        {approvalAlert && (
          <div className="auth-approval-alert-card" style={approvalAlert.isNewRegistration ? { borderColor: 'rgba(34, 197, 94, 0.4)', background: 'rgba(34, 197, 94, 0.08)' } : {}}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <div className="auth-approval-icon-box" style={approvalAlert.isNewRegistration ? { background: 'rgba(34, 197, 94, 0.15)' } : {}}>
                {approvalAlert.isNewRegistration ? (
                  <CheckCircle2 size={26} color="#22c55e" />
                ) : (
                  <ShieldAlert size={26} color="#f59e0b" />
                )}
              </div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <h3 style={{ margin: '0 0 4px 0', fontSize: '1rem', fontWeight: 800, color: approvalAlert.isNewRegistration ? '#22c55e' : (approvalAlert.suspended ? '#ef4444' : '#f59e0b') }}>
                  {approvalAlert.isNewRegistration
                    ? '🎉 Registration Stored to Database — Approval Pending'
                    : approvalAlert.suspended
                      ? (approvalAlert.reactivationRequested
                        ? '⏸ Suspended — Reactivation Requested'
                        : '🚫 Account Suspended by Super Admin')
                      : 'Admin / Super Admin Approval Required'}
                </h3>
                <p style={{ margin: '0 0 10px 0', fontSize: '0.82rem', color: '#e4e4e7', lineHeight: 1.45 }}>
                  {approvalAlert.isNewRegistration ? (
                    <>
                      Hello <strong>{approvalAlert.user?.name || approvalAlert.user?.username}</strong>! Your account has been registered in the MySQL database (Role: <strong>{approvalAlert.user?.role || 'client'}</strong>, Status: <span style={{ color: '#f59e0b' }}>pending</span>).
                      <br />
                      Before you can log in, an <strong>Admin</strong> or <strong>Super Admin</strong> must approve your account.
                      {approvalAlert.whatsappSent
                        ? ' Admin was notified on WhatsApp automatically — enter your password once approved.'
                        : ' Tap Notify Admin automatically below (silent send — no WhatsApp compose screen).'}
                    </>
                  ) : approvalAlert.suspended ? (
                    <>
                      Hello <strong>{approvalAlert.user?.name || approvalAlert.user?.username}</strong>! Your account is <strong style={{ color: '#ef4444' }}>suspended</strong>.
                      Login, liked songs sync and payments are blocked.
                      {approvalAlert.reactivationRequested
                        ? ' Your reactivation request is waiting for Super Admin.'
                        : ' Request reactivation below, or notify Super Admin automatically.'}
                    </>
                  ) : (
                    <>
                      Hello <strong>{approvalAlert.user?.name || approvalAlert.user?.username}</strong>! Your account is registered as <strong>{approvalAlert.user?.role || 'client'}</strong> (Status: <span style={{ color: '#f59e0b' }}>{approvalAlert.user?.status || 'pending'}</span>), but has not yet been approved by an Admin or Super Admin.
                    </>
                  )}
                </p>

                {/* WhatsApp Button + Re-check Button */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {approvalAlert.suspended && !approvalAlert.reactivationRequested && (
                    <button
                      type="button"
                      onClick={handleRequestReactivation}
                      className="auth-recheck-btn"
                      disabled={loading}
                    >
                      <RefreshCw size={15} />
                      <span>Request Reactivation</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={notifyAdminAutomatically}
                    className="auth-whatsapp-btn"
                    disabled={loading || !!approvalAlert.whatsappSent}
                    title="Sends silently via server API — does not open WhatsApp compose"
                  >
                    <MessageCircle size={18} fill="#ffffff" color="#22c55e" />
                    <span>
                      {approvalAlert.whatsappSent
                        ? 'Admin notified automatically'
                        : approvalAlert.suspended
                          ? 'Notify Super Admin automatically'
                          : 'Notify Admin automatically'}
                    </span>
                    {approvalAlert.whatsappSent ? <CheckCircle2 size={14} /> : null}
                  </button>

                  <button
                    type="button"
                    onClick={handleLoginSubmit}
                    className="auth-recheck-btn"
                    title="Click to log in once approved / reactivated"
                  >
                    <RefreshCw size={15} />
                    <span>Sign In Now</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {apiWakeMsg && (
          <div
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderRadius: 10,
              background: 'rgba(59,130,246,0.12)',
              border: '1px solid rgba(59,130,246,0.35)',
              fontSize: '0.8rem',
              color: '#bfdbfe',
            }}
          >
            {apiWakeMsg}
          </div>
        )}

        {/* Tab Switcher: Sign In vs Create Account */}
        {mode !== 'forgot' && (
        <div className="auth-gate-tabs">
          <button
            className={`auth-gate-tab ${mode === 'login' ? 'active' : ''}`}
            onClick={() => { setMode('login'); setErrorMsg(null); }}
          >
            <LogIn size={16} />
            <span>Sign In</span>
          </button>
          <button
            className={`auth-gate-tab ${mode === 'register' ? 'active' : ''}`}
            onClick={() => { setMode('register'); setErrorMsg(null); }}
          >
            <UserPlus size={16} />
            <span>Create Account</span>
          </button>
        </div>
        )}

        {/* Standard Error Alert */}
        {errorMsg && (
          <div className="auth-gate-error-banner" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Connection Settings — paste new public API URL without rebuilding APK */}
        {(errorMsg && /resolve host|Network error|Failed to fetch|timeout/i.test(String(errorMsg))) && (
          <div style={{
            marginBottom: 12,
            padding: '12px 14px',
            borderRadius: 10,
            background: 'rgba(255,107,0,0.1)',
            border: '1px solid rgba(255,107,0,0.35)'
          }}>
            <div style={{ fontSize: '0.8rem', color: '#ffb37a', marginBottom: 8, lineHeight: 1.4 }}>
              API unreachable. Use the Render Express URL ending with <code>/api</code> (default: <code>https://dobbypay-music.onrender.com/api</code>).
            </div>
            <div className="input-with-icon" style={{ marginBottom: 8 }}>
              <input
                type="url"
                value={apiUrlDraft}
                onChange={(e) => setApiUrlDraft(e.target.value)}
                placeholder="https://dobbypay-music.onrender.com/api"
                style={{ width: '100%' }}
              />
            </div>
            <button
              type="button"
              className="auth-recheck-btn"
              onClick={() => {
                clearDeadApiOverride(errorMsg || '');
                const result = setApiBaseOverride(apiUrlDraft.trim());
                if (!result.ok) {
                  setErrorMsg(result.error || 'Invalid API URL');
                  return;
                }
                setStatusMsg(`API saved: ${result.url || apiUrlDraft.trim()}. Try Log In again.`);
                setErrorMsg(null);
                if (typeof triggerToast === 'function') triggerToast('✅ Server URL saved');
              }}
            >
              <RefreshCw size={15} />
              <span>Save Server URL</span>
            </button>
          </div>
        )}

        {/* Confirmed Provider Status Notice */}
        {statusMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            borderRadius: '8px',
            background: 'rgba(34, 197, 94, 0.12)',
            border: '1px solid rgba(34, 197, 94, 0.4)',
            color: '#22c55e',
            fontSize: '0.82rem',
            marginBottom: '12px',
            lineHeight: 1.4
          }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
            <span>{statusMsg}</span>
          </div>
        )}

        {/* 1. DEFAULT: Standard Username / Email + Password Login Form */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="auth-form">
            <div className="form-group">
              <label>Email or Username</label>
              <div className="input-with-icon">
                <User size={16} className="input-icon" />
                <input
                  type="text"
                  name="identifier"
                  placeholder="Email or username"
                  value={formData.identifier}
                  onChange={handleChange}
                  required
                  autoFocus
                />
              </div>
            </div>

            <div className="form-group">
              <label>Password</label>
              <div className="input-with-icon">
                <Lock size={16} className="input-icon" />
                <input
                  type="password"
                  name="password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={loading}
              style={{ marginTop: '8px' }}
            >
              {loading ? 'Logging in...' : (
                <>
                  <span>Log In</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="auth-switch-hint">
              <button type="button" className="auth-text-link" onClick={() => { setMode('forgot'); setErrorMsg(null); }}>
                Forgot password?
              </button>
              {' · '}
              Don&apos;t have an account?{' '}
              <button type="button" className="auth-text-link" onClick={() => { setMode('register'); setErrorMsg(null); }}>
                Sign up
              </button>
            </p>
          </form>
        )}

        {mode === 'forgot' && (
          <ForgotPasswordPanel
            triggerToast={triggerToast}
            onBack={() => setMode('login')}
          />
        )}

        {/* Registration Form */}
        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="auth-form">
            <div className="form-group">
              <label>Full name</label>
              <div className="input-with-icon">
                <User size={16} className="input-icon" />
                <input
                  type="text"
                  name="fullName"
                  placeholder="Enter your name"
                  value={formData.fullName}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Username</label>
              <div className="input-with-icon">
                <User size={16} className="input-icon" />
                <input
                  type="text"
                  name="username"
                  placeholder="Choose a username"
                  value={formData.username}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Email</label>
              <div className="input-with-icon">
                <Mail size={16} className="input-icon" />
                <input
                  type="email"
                  name="email"
                  placeholder="name@domain.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Mobile (optional)</label>
              <div className="input-with-icon">
                <Phone size={16} className="input-icon" />
                <input
                  type="tel"
                  name="phone"
                  placeholder="Phone number"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Password</label>
              <div className="input-with-icon">
                <Lock size={16} className="input-icon" />
                <input
                  type="password"
                  name="password"
                  placeholder="Create a password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button
              type="submit"
              className="auth-submit-btn"
              disabled={loading}
              style={{ marginTop: '8px' }}
            >
              {loading ? 'Creating account...' : (
                <>
                  <span>Sign up</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <p className="auth-switch-hint">
              Already have an account?{' '}
              <button type="button" className="auth-text-link" onClick={() => { setMode('login'); setErrorMsg(null); }}>
                Log in
              </button>
            </p>
          </form>
        )}

        {(apkReleases.latest || apkReleases.previous) && (
          <div className="auth-apk-panel">
            <div className="auth-apk-panel-title">
              <Smartphone size={16} />
              <span>Download Android APK</span>
            </div>
            <p className="auth-apk-hint">
              Install on your phone (enable Install unknown apps). Prefer Latest unless you need the previous build.
            </p>
            <div className="auth-apk-actions">
              {apkReleases.latest && (
                <a
                  className="auth-apk-btn auth-apk-btn--latest"
                  href={apkReleases.latest.latestUrl || apkReleases.latest.url}
                  download={apkReleases.latest.file || 'dobby-music-latest.apk'}
                >
                  <Download size={16} />
                  <span>
                    Latest {apkReleases.latest.label}
                    {formatApkSize(apkReleases.latest.sizeBytes)
                      ? ` · ${formatApkSize(apkReleases.latest.sizeBytes)}`
                      : ''}
                  </span>
                </a>
              )}
              {apkReleases.previous && (
                <a
                  className="auth-apk-btn auth-apk-btn--prev"
                  href={apkReleases.previous.url}
                  download={apkReleases.previous.file}
                >
                  <Download size={16} />
                  <span>Previous {apkReleases.previous.label}</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Support chat only on login / registration screen */}
      <SupportChatWidget />
    </div>
  );
}
