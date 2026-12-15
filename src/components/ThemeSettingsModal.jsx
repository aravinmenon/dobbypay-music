import React, { useState, useEffect } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { X, Sun, Moon, Check, Sparkles, Palette, Pipette, Send } from 'lucide-react';
import { requestDesignChange, applyGlobalDesign } from '../services/authService';

export const THEME_TEMPLATES = [
  {
    id: 'dobbypay',
    name: 'DobbyPay Orange',
    description: 'Official brand orange + bolt energy',
    primaryColor: '#FF6B00',
    secondaryColor: '#FF8533',
    gradient: 'linear-gradient(135deg, #FF8533 0%, #FF6B00 100%)',
    badge: 'Default'
  },
  {
    id: 'spotify',
    name: 'Spotify Emerald',
    description: 'Classic Spotify green',
    primaryColor: '#1DB954',
    secondaryColor: '#1ED760',
    gradient: 'linear-gradient(135deg, #1DB954 0%, #179b45 100%)',
    badge: 'Classic'
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    description: 'Magenta to violet',
    primaryColor: '#EC4899',
    secondaryColor: '#8B5CF6',
    gradient: 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 100%)',
    badge: 'Vibrant'
  },
  {
    id: 'sapphire',
    name: 'Midnight Sapphire',
    description: 'Deep ocean blue',
    primaryColor: '#0284C7',
    secondaryColor: '#38BDF8',
    gradient: 'linear-gradient(135deg, #0284C7 0%, #2563EB 100%)',
    badge: 'Calm'
  },
  {
    id: 'sunset',
    name: 'Royal Amber',
    description: 'Gold to fiery red',
    primaryColor: '#F59E0B',
    secondaryColor: '#EF4444',
    gradient: 'linear-gradient(135deg, #F59E0B 0%, #EF4444 100%)',
    badge: 'Warm',
    defaultMode: 'dark'
  },
  {
    id: 'sona-violet',
    name: 'Sona Violet',
    description: 'Deep purple glow + indigo pills',
    primaryColor: '#6C5CE7',
    secondaryColor: '#A855F7',
    gradient: 'linear-gradient(135deg, #6C5CE7 0%, #2E1065 100%)',
    badge: 'UI #1',
    defaultMode: 'dark'
  },
  {
    id: 'sky-glass',
    name: 'Sky Glass',
    description: 'Frosted sky blue glass cards',
    primaryColor: '#38BDF8',
    secondaryColor: '#60A5FA',
    gradient: 'linear-gradient(135deg, #7DD3FC 0%, #3B82F6 100%)',
    badge: 'UI #2',
    defaultMode: 'dark'
  },
  {
    id: 'coral-pulse',
    name: 'Coral Pulse',
    description: 'Vibrant coral red + clean cards',
    primaryColor: '#FF5E62',
    secondaryColor: '#FF8A65',
    gradient: 'linear-gradient(135deg, #FF5E62 0%, #FF7B54 100%)',
    badge: 'UI #3',
    defaultMode: 'light'
  },
  {
    id: 'panda-noir',
    name: 'Panda Noir',
    description: 'Obsidian dark + neon violet pill',
    primaryColor: '#8B5CF6',
    secondaryColor: '#06B6D4',
    gradient: 'linear-gradient(135deg, #0F172A 0%, #7C3AED 100%)',
    badge: 'UI #4',
    defaultMode: 'dark'
  },
  {
    id: 'vinyl-minimal',
    name: 'Vinyl Minimal',
    description: 'Studio white + monochrome ink',
    primaryColor: '#111827',
    secondaryColor: '#4B5563',
    gradient: 'linear-gradient(135deg, #F8FAFC 0%, #CBD5E1 100%)',
    badge: 'UI #5',
    defaultMode: 'light'
  },
  {
    id: 'warm-dusk',
    name: 'Warm Dusk',
    description: 'Dark espresso + peach-pink glow',
    primaryColor: '#FF8A65',
    secondaryColor: '#F06292',
    gradient: 'linear-gradient(135deg, #FF8A65 0%, #F06292 100%)',
    badge: 'UI #6',
    defaultMode: 'dark'
  },
  {
    id: 'royal-cobalt',
    name: 'Royal Cobalt',
    description: 'Bold royal blue + crisp accents',
    primaryColor: '#2563EB',
    secondaryColor: '#60A5FA',
    gradient: 'linear-gradient(135deg, #1D4ED8 0%, #3B82F6 100%)',
    badge: 'UI #7',
    defaultMode: 'dark'
  },
  {
    id: 'neon-orchid',
    name: 'Neon Orchid',
    description: 'Magenta to deep indigo gradient',
    primaryColor: '#D946EF',
    secondaryColor: '#6366F1',
    gradient: 'linear-gradient(135deg, #D946EF 0%, #4F46E5 100%)',
    badge: 'UI #8',
    defaultMode: 'dark'
  },
  {
    id: 'amber-studio',
    name: 'Amber Studio',
    description: 'Matte slate + bold gold controls',
    primaryColor: '#FACC15',
    secondaryColor: '#F59E0B',
    gradient: 'linear-gradient(135deg, #1F2937 0%, #FACC15 100%)',
    badge: 'UI #9',
    defaultMode: 'dark'
  },
  {
    id: 'echo-aurora',
    name: 'Echo Aurora',
    description: 'Deep plum + lavender-mint glow',
    primaryColor: '#8B5CF6',
    secondaryColor: '#34D399',
    gradient: 'linear-gradient(135deg, #8B5CF6 0%, #34D399 100%)',
    badge: 'UI #10',
    defaultMode: 'dark'
  },
  {
    id: 'crimson-clean',
    name: 'Crimson Clean',
    description: 'Crisp white + cherry red player',
    primaryColor: '#EF4444',
    secondaryColor: '#F43F5E',
    gradient: 'linear-gradient(135deg, #EF4444 0%, #FB7185 100%)',
    badge: 'UI #11',
    defaultMode: 'light'
  },
  {
    id: 'holo-glass',
    name: 'Holo Glass',
    description: 'Holographic cyan-pink glass UI',
    primaryColor: '#EC4899',
    secondaryColor: '#38BDF8',
    gradient: 'linear-gradient(135deg, #38BDF8 0%, #EC4899 50%, #A855F7 100%)',
    badge: 'UI #12',
    defaultMode: 'dark'
  },
  {
    id: 'clean-air',
    name: 'Clean Air',
    description: 'Pure white + sky-blue pills',
    primaryColor: '#0EA5E9',
    secondaryColor: '#38BDF8',
    gradient: 'linear-gradient(135deg, #E0F2FE 0%, #0EA5E9 100%)',
    badge: 'UI #13',
    defaultMode: 'light'
  },
  {
    id: 'discover-dark',
    name: 'Discover Dark',
    description: 'Charcoal dark + emerald banner',
    primaryColor: '#1DB954',
    secondaryColor: '#10B981',
    gradient: 'linear-gradient(135deg, #1E293B 0%, #1DB954 100%)',
    badge: 'UI #14',
    defaultMode: 'dark'
  },
  {
    id: 'indigo-wave',
    name: 'Indigo Wave',
    description: 'Deep indigo + lavender waveform dock',
    primaryColor: '#7C3AED',
    secondaryColor: '#A78BFA',
    gradient: 'linear-gradient(135deg, #1E1B8B 0%, #6D28D9 55%, #A78BFA 100%)',
    badge: 'UI #15',
    defaultMode: 'dark'
  },
  {
    id: 'teal-holo',
    name: 'Teal Holo',
    description: 'Teal frosted glass + neon pink-cyan',
    primaryColor: '#22D3EE',
    secondaryColor: '#EC4899',
    gradient: 'linear-gradient(135deg, #0D9488 0%, #22D3EE 50%, #EC4899 100%)',
    badge: 'UI #16',
    defaultMode: 'dark'
  },
  {
    id: 'obsidian-glass',
    name: 'Obsidian Frost',
    description: 'Smoked dark glass + ice highlights',
    primaryColor: '#818CF8',
    secondaryColor: '#E0E7FF',
    gradient: 'linear-gradient(135deg, #0F172A 0%, #312E81 55%, #818CF8 100%)',
    badge: 'Glass #1',
    defaultMode: 'dark'
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    description: 'Northern lights mint-violet frost',
    primaryColor: '#34D399',
    secondaryColor: '#A78BFA',
    gradient: 'linear-gradient(135deg, #064E3B 0%, #10B981 50%, #8B5CF6 100%)',
    badge: 'Glass #2',
    defaultMode: 'dark'
  },
  {
    id: 'rose-glass',
    name: 'Rose Quartz Glass',
    description: 'Velvet plum glass + rose gold glow',
    primaryColor: '#FB7185',
    secondaryColor: '#F472B6',
    gradient: 'linear-gradient(135deg, #4C0519 0%, #BE185D 55%, #FB7185 100%)',
    badge: 'Glass #3',
    defaultMode: 'dark'
  },
  {
    id: 'emerald-glass',
    name: 'Emerald Mist',
    description: 'Deep jade glass + mint shimmer',
    primaryColor: '#10B981',
    secondaryColor: '#6EE7B7',
    gradient: 'linear-gradient(135deg, #022C22 0%, #059669 55%, #34D399 100%)',
    badge: 'Glass #4',
    defaultMode: 'dark'
  },
  {
    id: 'custom',
    name: 'Custom Colors',
    description: 'Pick your own accent colors',
    primaryColor: '#1DB954',
    secondaryColor: '#1ED760',
    gradient: 'linear-gradient(135deg, #1DB954 0%, #1ED760 100%)',
    badge: 'Edit'
  }
];

export default function ThemeSettingsModal() {
  const {
    showThemeModal,
    setShowThemeModal,
    themeMode,
    toggleThemeMode,
    themeTemplate,
    setThemeTemplateAction,
    customTheme,
    glassMode,
    toggleGlassMode,
    setCustomThemeAction,
    isAdminRole,
    isSuperAdminRole,
    triggerToast
  } = usePlayer();

  const isStaff = isAdminRole || isSuperAdminRole;
  const [primary, setPrimary] = useState(customTheme?.primary || '#1DB954');
  const [secondary, setSecondary] = useState(customTheme?.secondary || '#1ED760');
  const [selectedForRequest, setSelectedForRequest] = useState(themeTemplate || 'dobbypay');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (customTheme?.primary) setPrimary(customTheme.primary);
    if (customTheme?.secondary) setSecondary(customTheme.secondary);
  }, [customTheme, showThemeModal]);

  if (!showThemeModal) return null;

  const handleSelectMode = (mode) => {
    if (themeMode !== mode) {
      toggleThemeMode();
      triggerToast(`Switched to ${mode === 'dark' ? 'Dark' : 'Light'} mode`);
    }
  };

  const handleSelectTemplate = (tplId) => {
    setSelectedForRequest(tplId);
    if (tplId === 'custom') {
      setCustomThemeAction({ primary, secondary });
      triggerToast('Custom theme active — edit colors below');
      return;
    }
    const found = THEME_TEMPLATES.find(t => t.id === tplId);
    if (found) {
      if (found.defaultMode && found.defaultMode !== themeMode) {
        toggleThemeMode();
      }
      setThemeTemplateAction(tplId, {
        primary: found.primaryColor,
        secondary: found.secondaryColor,
      });
      setPrimary(found.primaryColor);
      setSecondary(found.secondaryColor);
      triggerToast(isStaff ? `Previewing ${found.name} — click Apply to All Pages` : `Selected ${found.name} — click Request Admin Approval`);
    }
  };

  const handleGlobalOrRequest = async () => {
    setSubmitting(true);
    try {
      const tplId = selectedForRequest || themeTemplate || 'dobbypay';
      const found = THEME_TEMPLATES.find(t => t.id === tplId);
      const effectiveMode = found?.defaultMode || themeMode;
      const colors = { primary, secondary };
      if (isStaff) {
        const res = await applyGlobalDesign({ templateId: tplId, themeMode: effectiveMode, customColors: colors });
        window.dispatchEvent(new CustomEvent('dobby-design-updated', { detail: res.active }));
        triggerToast(`🎨 Applied "${found?.name || tplId}" to all pages`);
      } else {
        const res = await requestDesignChange({ templateId: tplId, themeMode: effectiveMode, customColors: colors });
        triggerToast(res.message || '📩 Design request sent to Admin for approval');
      }
      setShowThemeModal(false);
    } catch (err) {
      triggerToast(`❌ ${err.message || 'Action failed'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const applyCustom = () => {
    setCustomThemeAction({ primary, secondary });
    triggerToast('Custom theme saved');
  };

  return (
    <div className="modal-backdrop" onClick={() => setShowThemeModal(false)}>
      <div
        className="theme-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="theme-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="theme-header-icon-box">
              <Palette size={22} color="var(--spotify-green)" />
            </div>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>
                Theme &amp; Appearance
              </h2>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Dark / light mode, presets, and custom colors
              </p>
            </div>
          </div>
          <button className="theme-modal-close-btn" onClick={() => setShowThemeModal(false)}>
            <X size={20} />
          </button>
        </div>

        <div className="theme-modal-body">
          <div className="theme-section">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 12px' }}>Display</h3>
            <div className="theme-mode-grid">
              <div
                className={`theme-mode-card ${themeMode === 'dark' ? 'selected' : ''}`}
                onClick={() => handleSelectMode('dark')}
              >
                <div className="theme-mode-info" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Moon size={16} />
                    <span style={{ fontWeight: 700 }}>Dark</span>
                    {themeMode === 'dark' && <Check size={14} color="var(--spotify-green)" />}
                  </div>
                </div>
              </div>
              <div
                className={`theme-mode-card ${themeMode === 'light' ? 'selected' : ''}`}
                onClick={() => handleSelectMode('light')}
              >
                <div className="theme-mode-info" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sun size={16} />
                    <span style={{ fontWeight: 700 }}>Light</span>
                    {themeMode === 'light' && <Check size={14} color="var(--spotify-green)" />}
                  </div>
                </div>
              </div>
              <div
                className={`theme-mode-card ${glassMode ? 'selected' : ''}`}
                onClick={() => {
                  toggleGlassMode();
                  triggerToast(!glassMode ? '✨ Glassmorphism Frosted UI Enabled' : 'Glassmorphism UI Disabled');
                }}
              >
                <div className="theme-mode-info" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={16} color={glassMode ? 'var(--spotify-green)' : undefined} />
                    <span style={{ fontWeight: 700 }}>Glassmorphism</span>
                    {glassMode && <Check size={14} color="var(--spotify-green)" />}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="theme-section" style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 12px' }}>Color themes</h3>
            <div className="theme-templates-list">
              {THEME_TEMPLATES.map((tpl) => {
                const isSelected = themeTemplate === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    className={`theme-template-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelectTemplate(tpl.id)}
                  >
                    <div className="template-swatch-box" style={{ background: tpl.id === 'custom' ? `linear-gradient(135deg, ${primary}, ${secondary})` : tpl.gradient }}>
                      {tpl.id === 'custom' ? <Pipette size={16} color="#fff" /> : <Sparkles size={16} color="#fff" />}
                    </div>
                    <div className="template-info">
                      <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{tpl.name}</span>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '3px 0 0' }}>{tpl.description}</p>
                    </div>
                    <div className={`template-radio ${isSelected ? 'active' : ''}`}>
                      {isSelected ? <Check size={14} strokeWidth={3} /> : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom color editor */}
          <div className="theme-section" style={{ marginTop: 22 }}>
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 12px' }}>
              Custom accent colors
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Primary</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="color"
                    value={primary}
                    onChange={(e) => setPrimary(e.target.value)}
                    style={{ width: 44, height: 44, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                  <input
                    type="text"
                    value={primary}
                    onChange={(e) => setPrimary(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.15)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fff',
                      fontFamily: 'inherit'
                    }}
                  />
                </div>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Secondary</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <input
                    type="color"
                    value={secondary}
                    onChange={(e) => setSecondary(e.target.value)}
                    style={{ width: 44, height: 44, border: 'none', background: 'transparent', cursor: 'pointer' }}
                  />
                  <input
                    type="text"
                    value={secondary}
                    onChange={(e) => setSecondary(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '10px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.15)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#fff',
                      fontFamily: 'inherit'
                    }}
                  />
                </div>
              </label>
            </div>
            <button
              type="button"
              onClick={applyCustom}
              style={{
                marginTop: 14,
                width: '100%',
                padding: '12px 16px',
                borderRadius: 9999,
                border: 'none',
                background: `linear-gradient(135deg, ${secondary}, ${primary})`,
                color: '#000',
                fontWeight: 800,
                fontSize: '0.95rem',
                cursor: 'pointer',
                fontFamily: 'inherit'
              }}
            >
              Apply custom theme
            </button>
          </div>
        </div>

        <div className="theme-modal-footer">
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {isStaff ? 'Admin: apply to all pages' : 'User: requires Admin approval'}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="theme-save-btn"
              disabled={submitting}
              onClick={handleGlobalOrRequest}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Send size={14} />
              {submitting
                ? 'Saving…'
                : isStaff
                  ? 'Apply to All Pages'
                  : 'Request Admin Approval'}
            </button>
            <button className="theme-save-btn" onClick={() => setShowThemeModal(false)} style={{ opacity: 0.75 }}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
