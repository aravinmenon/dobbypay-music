import React, { useEffect, useMemo, useState } from 'react';
import {
  Podcast,
  BookOpen,
  Search,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  CheckCircle2,
  Circle,
  Download,
  Bell,
  BellOff,
  Plus,
  ArrowLeft,
} from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import { apiFetch } from '../services/authService';
import { downloadTrackWithProgress } from '../services/downloadsManager';
import { formatLocaleDate, formatLocaleNumber } from '../i18n';

const RESUME_KEY = 'sona_podcast_resume';
const PLAYED_KEY = 'sona_podcast_played';

function loadJsonMap(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || fallback;
  } catch {
    return fallback;
  }
}

export default function PodcastsView() {
  const {
    currentUser,
    currentTrack,
    isPlaying,
    currentTime,
    playTrack,
    togglePlay,
    seekBy,
    seekTo,
    triggerToast,
    isAdminRole,
    isSuperAdminRole,
    uiLocale,
  } = usePlayer();

  const [shows, setShows] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [language, setLanguage] = useState('All');
  const [selectedShow, setSelectedShow] = useState(null);
  const [resumeMap, setResumeMap] = useState(() => loadJsonMap(RESUME_KEY, {}));
  const [playedIds, setPlayedIds] = useState(() => loadJsonMap(PLAYED_KEY, []));
  const [downloadingId, setDownloadingId] = useState(null);

  // Admin RSS / Audiobook form
  const [showAdminImport, setShowAdminImport] = useState(false);
  const [rssUrl, setRssUrl] = useState('');
  const [rssLang, setRssLang] = useState('English');
  const [abTitle, setAbTitle] = useState('');
  const [abAuthor, setAbAuthor] = useState('');
  const [abAudioUrl, setAbAudioUrl] = useState('');

  const loadPodcasts = async () => {
    setLoading(true);
    try {
      const uid = currentUser?.id || currentUser?.email || '';
      const res = await apiFetch(
        `podcasts?category=${encodeURIComponent(category)}&language=${encodeURIComponent(language)}&search=${encodeURIComponent(search)}&userId=${encodeURIComponent(uid)}`
      );
      if (res?.success) {
        setShows(res.shows || []);
        setSubscriptions(res.subscriptions || []);
        if (selectedShow) {
          const updated = (res.shows || []).find((s) => s.id === selectedShow.id);
          if (updated) setSelectedShow(updated);
        }
      }
    } catch {
      triggerToast('Could not load podcasts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPodcasts();
  }, [category, language]);

  // Save resume position for currently playing podcast episode
  useEffect(() => {
    if (!currentTrack?.isPodcast || !currentTrack?.id || !currentTime) return;
    const next = { ...resumeMap, [currentTrack.id]: Math.floor(currentTime) };
    setResumeMap(next);
    try {
      localStorage.setItem(RESUME_KEY, JSON.stringify(next));
    } catch (_) {}
  }, [Math.floor(currentTime / 5)]);

  const categories = useMemo(() => {
    const base = ['All', 'Music & Culture', 'Technology', 'Audiobook', 'Stories', 'Wellness'];
    shows.forEach((s) => {
      if (s.category && !base.includes(s.category)) base.push(s.category);
    });
    return base;
  }, [shows]);

  const languages = ['All', 'English', 'Tamil', 'Hindi', 'Telugu', 'Malayalam', 'Kannada'];

  const filteredShows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return shows;
    return shows.filter(
      (s) =>
        s.title?.toLowerCase().includes(q) ||
        s.author?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q)
    );
  }, [shows, search]);

  const handlePlayEpisode = (show, ep) => {
    const queue = (show.episodes || []).map((item) => ({
      id: item.id,
      title: item.title,
      artist: show.author || show.title,
      album: show.title,
      audioUrl: item.audioUrl,
      image: show.cover,
      durationSec: item.durationSec || 300,
      language: show.language,
      isPodcast: true,
      showId: show.id,
    }));
    const target = queue.find((t) => t.id === ep.id) || queue[0];
    if (!target) return;

    if (currentTrack?.id === target.id) {
      togglePlay();
      return;
    }

    playTrack(target, queue, queue.findIndex((t) => t.id === target.id));
    const savedPos = resumeMap[target.id];
    if (savedPos && savedPos > 5) {
      setTimeout(() => seekTo(savedPos), 450);
    }

    apiFetch('podcasts/play', {
      method: 'POST',
      body: JSON.stringify({ showId: show.id, episodeId: ep.id }),
    }).catch(() => {});
  };

  const togglePlayed = (epId) => {
    const exists = playedIds.includes(epId);
    const next = exists ? playedIds.filter((id) => id !== epId) : [...playedIds, epId];
    setPlayedIds(next);
    try {
      localStorage.setItem(PLAYED_KEY, JSON.stringify(next));
    } catch (_) {}
  };

  const toggleSubscribe = async (showId) => {
    const uid = currentUser?.id || currentUser?.email;
    if (!uid) {
      triggerToast('Sign in to subscribe to shows');
      return;
    }
    try {
      const res = await apiFetch('podcasts/subscribe', {
        method: 'POST',
        body: JSON.stringify({ userId: uid, showId }),
      });
      if (res?.success) {
        setSubscriptions(res.subscriptions || []);
        triggerToast(res.isSubscribed ? 'Subscribed to show' : 'Unsubscribed');
      }
    } catch {
      triggerToast('Failed to update subscription');
    }
  };

  const handleDownloadEpisode = async (show, ep) => {
    setDownloadingId(ep.id);
    try {
      await downloadTrackWithProgress({
        id: ep.id,
        title: ep.title,
        artist: show.author || show.title,
        audioUrl: ep.audioUrl,
        image: show.cover,
        isPodcast: true,
      });
      triggerToast(`Downloaded "${ep.title}" for offline listening`);
    } catch {
      triggerToast('Offline download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleImportRss = async (e) => {
    e.preventDefault();
    if (!rssUrl.trim()) return;
    try {
      const res = await apiFetch('admin/podcasts/rss', {
        method: 'POST',
        body: JSON.stringify({ feedUrl: rssUrl.trim(), language: rssLang }),
      });
      if (res?.success) {
        triggerToast(`Imported "${res.show?.title}"`);
        setRssUrl('');
        loadPodcasts();
      } else {
        triggerToast(res?.message || 'RSS import failed');
      }
    } catch {
      triggerToast('RSS import failed');
    }
  };

  const handleAddAudiobook = async (e) => {
    e.preventDefault();
    if (!abTitle.trim() || !abAudioUrl.trim()) return;
    try {
      const res = await apiFetch('admin/audiobooks', {
        method: 'POST',
        body: JSON.stringify({
          title: abTitle.trim(),
          author: abAuthor.trim() || 'Narrator',
          language: rssLang,
          chapters: [{ title: 'Chapter 1', audioUrl: abAudioUrl.trim(), durationSec: 600 }],
        }),
      });
      if (res?.success) {
        triggerToast(`Added audiobook "${abTitle}"`);
        setAbTitle('');
        setAbAuthor('');
        setAbAudioUrl('');
        loadPodcasts();
      } else {
        triggerToast(res?.message || 'Audiobook upload failed');
      }
    } catch {
      triggerToast('Audiobook upload failed');
    }
  };

  return (
    <div className="view-content" style={{ padding: '16px 20px 100px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {selectedShow ? (
            <button
              type="button"
              className="sp-chip"
              aria-label="Back to all shows"
              onClick={() => setSelectedShow(null)}
            >
              <ArrowLeft size={16} /> Back
            </button>
          ) : null}
          <Podcast size={24} color="#38bdf8" />
          <div>
            <h1 style={{ margin: 0, fontSize: 22 }}>Podcasts & Audiobooks</h1>
            <p style={{ margin: 0, fontSize: 12, opacity: 0.72 }}>
              Resume where you left off · 15s / 30s skip · Offline downloads
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {currentTrack?.isPodcast && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="sp-chip"
                aria-label="Skip back 15 seconds"
                onClick={() => seekBy(-15)}
              >
                <RotateCcw size={14} /> -15s
              </button>
              <button
                type="button"
                className="sp-chip"
                aria-label="Skip forward 30 seconds"
                onClick={() => seekBy(30)}
              >
                <RotateCw size={14} /> +30s
              </button>
            </div>
          )}
          {(isAdminRole || isSuperAdminRole) && (
            <button
              type="button"
              className="sp-chip"
              onClick={() => setShowAdminImport((v) => !v)}
            >
              <Plus size={14} /> Add RSS / Audiobook
            </button>
          )}
        </div>
      </div>

      {showAdminImport && (isAdminRole || isSuperAdminRole) && (
        <div className="glass-panel" style={{ padding: 14, borderRadius: 12, marginBottom: 18 }}>
          <form onSubmit={handleImportRss} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            <input
              type="url"
              placeholder="Podcast RSS feed URL..."
              value={rssUrl}
              onChange={(e) => setRssUrl(e.target.value)}
              style={{ flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 8 }}
            />
            <button type="submit" className="sp-chip active">Import RSS</button>
          </form>
          <form onSubmit={handleAddAudiobook} style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input
              type="text"
              placeholder="Audiobook title"
              value={abTitle}
              onChange={(e) => setAbTitle(e.target.value)}
              style={{ flex: 1, minWidth: 150, padding: '8px 10px', borderRadius: 8 }}
            />
            <input
              type="text"
              placeholder="Author"
              value={abAuthor}
              onChange={(e) => setAbAuthor(e.target.value)}
              style={{ width: 140, padding: '8px 10px', borderRadius: 8 }}
            />
            <input
              type="url"
              placeholder="Chapter 1 audio URL"
              value={abAudioUrl}
              onChange={(e) => setAbAudioUrl(e.target.value)}
              style={{ flex: 1, minWidth: 180, padding: '8px 10px', borderRadius: 8 }}
            />
            <button type="submit" className="sp-chip active">Add Audiobook</button>
          </form>
        </div>
      )}

      {!selectedShow ? (
        <>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.06)', padding: '6px 12px', borderRadius: 10, flex: '1 1 220px' }}>
              <Search size={16} />
              <input
                type="search"
                aria-label="Search podcasts and audiobooks"
                placeholder="Search shows, hosts, or audiobooks..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ background: 'transparent', border: 'none', color: 'inherit', outline: 'none', width: '100%' }}
              />
            </div>
            <select
              aria-label="Filter by language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              style={{ padding: '6px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', color: 'inherit' }}
            >
              {languages.map((lang) => (
                <option key={lang} value={lang} style={{ color: '#000' }}>{lang}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 10, marginBottom: 16 }}>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`sp-chip ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {loading ? (
            <div style={{ padding: 24, opacity: 0.7 }}>Loading shows...</div>
          ) : filteredShows.length === 0 ? (
            <div style={{ padding: 24, opacity: 0.7 }}>No podcasts or audiobooks matched your filter.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
              {filteredShows.map((show) => {
                const isSub = subscriptions.includes(show.id);
                return (
                  <div
                    key={show.id}
                    className="glass-panel"
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedShow(show)}
                      style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', color: 'inherit', cursor: 'pointer' }}
                    >
                      <img
                        src={show.cover}
                        alt={`${show.title} cover`}
                        style={{ width: '100%', aspectRatio: '1 / 1', objectFit: 'cover', borderRadius: 10 }}
                      />
                      <div style={{ marginTop: 8, fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}>
                        {show.kind === 'audiobook' ? <BookOpen size={14} /> : <Podcast size={14} />}
                        <span>{show.title}</span>
                      </div>
                      <div style={{ fontSize: 12, opacity: 0.72 }}>{show.author} · {show.language}</div>
                    </button>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                      <span style={{ fontSize: 11, opacity: 0.7 }}>
                        {formatLocaleNumber((show.episodes || []).length, uiLocale)} {show.kind === 'audiobook' ? 'chapters' : 'episodes'}
                      </span>
                      <button
                        type="button"
                        className={`sp-chip ${isSub ? 'active' : ''}`}
                        aria-label={isSub ? `Unsubscribe from ${show.title}` : `Subscribe to ${show.title}`}
                        onClick={() => toggleSubscribe(show.id)}
                        style={{ padding: '4px 10px', fontSize: 12 }}
                      >
                        {isSub ? <BellOff size={12} /> : <Bell size={12} />}
                        {isSub ? 'Subscribed' : 'Subscribe'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="glass-panel" style={{ padding: 16, borderRadius: 16, background: 'rgba(255,255,255,0.04)' }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', marginBottom: 18 }}>
            <img
              src={selectedShow.cover}
              alt={`${selectedShow.title} cover`}
              style={{ width: 120, height: 120, borderRadius: 12, objectFit: 'cover' }}
            />
            <div style={{ flex: 1, minWidth: 220 }}>
              <div style={{ fontSize: 12, opacity: 0.7 }}>{selectedShow.category} · {selectedShow.language}</div>
              <h2 style={{ margin: '4px 0' }}>{selectedShow.title}</h2>
              <p style={{ margin: '4px 0 10px', fontSize: 13, opacity: 0.8 }}>{selectedShow.description}</p>
              <button
                type="button"
                className={`sp-chip ${subscriptions.includes(selectedShow.id) ? 'active' : ''}`}
                onClick={() => toggleSubscribe(selectedShow.id)}
              >
                {subscriptions.includes(selectedShow.id) ? 'Subscribed' : 'Subscribe'}
              </button>
            </div>
          </div>

          <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>
            {selectedShow.kind === 'audiobook' ? 'Chapters' : 'Episodes'}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(selectedShow.episodes || []).map((ep) => {
              const isCurrent = currentTrack?.id === ep.id;
              const isPlayed = playedIds.includes(ep.id);
              const resumeSec = resumeMap[ep.id] || 0;
              return (
                <div
                  key={ep.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 12,
                    borderRadius: 10,
                    background: isCurrent ? 'rgba(56,189,248,0.14)' : 'rgba(255,255,255,0.03)',
                  }}
                >
                  <button
                    type="button"
                    aria-label={isCurrent && isPlaying ? `Pause ${ep.title}` : `Play ${ep.title}`}
                    onClick={() => handlePlayEpisode(selectedShow, ep)}
                    className="sp-chip active"
                    style={{ borderRadius: '50%', width: 38, height: 38, justifyContent: 'center', padding: 0 }}
                  >
                    {isCurrent && isPlaying ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{ep.title}</div>
                    <div style={{ fontSize: 12, opacity: 0.72 }}>
                      {ep.publishedAt ? formatLocaleDate(ep.publishedAt, uiLocale) : ''} · {Math.round((ep.durationSec || 0) / 60)} min
                      {resumeSec > 5 ? ` · Resume at ${Math.floor(resumeSec / 60)}:${String(resumeSec % 60).padStart(2, '0')}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="sp-chip"
                    aria-label={isPlayed ? `Mark ${ep.title} unplayed` : `Mark ${ep.title} played`}
                    onClick={() => togglePlayed(ep.id)}
                  >
                    {isPlayed ? <CheckCircle2 size={14} color="#22c55e" /> : <Circle size={14} />}
                    {isPlayed ? 'Played' : 'Unplayed'}
                  </button>
                  <button
                    type="button"
                    className="sp-chip"
                    aria-label={`Download ${ep.title}`}
                    disabled={downloadingId === ep.id}
                    onClick={() => handleDownloadEpisode(selectedShow, ep)}
                  >
                    <Download size={14} />
                    {downloadingId === ep.id ? '...' : 'Save'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
