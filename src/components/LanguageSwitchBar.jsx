import React, { useEffect, useState } from 'react';
import { Languages, RefreshCw } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { SWITCHABLE_LANGUAGES, findLanguageVariants, languageMeta } from '../services/songLanguageVariants';

/**
 * Demo control: while a song plays, tap another language to swap to that version.
 */
export default function LanguageSwitchBar({ compact = false }) {
  const {
    currentTrack,
    switchTrackLanguage,
    languageSwitchBusy,
  } = usePlayer();

  const [available, setAvailable] = useState([]);
  const [scanning, setScanning] = useState(false);
  const currentLang = String(currentTrack?.language || '').toLowerCase().trim();

  useEffect(() => {
    let cancelled = false;
    if (!currentTrack?.title) {
      setAvailable([]);
      return undefined;
    }

    setScanning(true);
    setAvailable([]);
    // Prefetch a few popular languages for the demo chips
    const demoLangs = ['tamil', 'telugu', 'hindi', 'malayalam', 'kannada', 'english']
      .filter((l) => l !== currentLang);

    findLanguageVariants(currentTrack, { languages: demoLangs, limitPerLang: 6 })
      .then((list) => {
        if (!cancelled) setAvailable(list);
      })
      .catch(() => {
        if (!cancelled) setAvailable([]);
      })
      .finally(() => {
        if (!cancelled) setScanning(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id, currentTrack?.saavnId, currentTrack?.title, currentLang]);

  if (!currentTrack) return null;

  const currentMeta = languageMeta(currentLang || 'tamil');
  const chips = SWITCHABLE_LANGUAGES.filter((l) =>
    ['tamil', 'telugu', 'hindi', 'malayalam', 'kannada', 'english', 'punjabi'].includes(l.id)
  );

  const onPick = async (langId) => {
    if (languageSwitchBusy || langId === currentLang) return;
    await switchTrackLanguage(langId);
  };

  return (
    <div className={`lang-switch-bar ${compact ? 'is-compact' : ''}`}>
      <div className="lang-switch-head">
        <Languages size={compact ? 14 : 16} color="#FF8C35" />
        <span>Change language</span>
        <em className="lang-switch-current" style={{ color: currentMeta.color }}>
          {currentMeta.icon} {currentMeta.name}
        </em>
        {(scanning || languageSwitchBusy) && (
          <RefreshCw size={14} className="animate-spin" color="#a1a1aa" />
        )}
      </div>
      <div className="lang-switch-chips" role="listbox" aria-label="Song language">
        {chips.map((lang) => {
          const isActive = lang.id === currentLang;
          const found = available.some((v) => v.language === lang.id);
          return (
            <button
              key={lang.id}
              type="button"
              role="option"
              aria-selected={isActive}
              className={`lang-switch-chip ${isActive ? 'is-active' : ''} ${found ? 'is-found' : ''}`}
              style={{
                borderColor: isActive || found ? lang.color : undefined,
                color: isActive ? lang.color : undefined,
              }}
              disabled={languageSwitchBusy || isActive}
              title={
                isActive
                  ? `Playing in ${lang.name}`
                  : found
                    ? `Play ${lang.name} version`
                    : `Search ${lang.name} version`
              }
              onClick={() => onPick(lang.id)}
            >
              <span>{lang.icon}</span>
              <span>{lang.name}</span>
            </button>
          );
        })}
      </div>
      {!compact && (
        <p className="lang-switch-hint">
          Demo: play a dubbed hit (e.g. Arabic Kuthu / Oo Antava), then tap Telugu / Hindi / Tamil.
          Highlighted chips mean a match was found.
        </p>
      )}
    </div>
  );
}
