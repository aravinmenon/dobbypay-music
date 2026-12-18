import React, { useEffect, useMemo, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { ALL_ACTORS, CURATED_TRACKS } from '../data/indianMusicData';
import { getSongCoverUrl } from '../services/phoneStorage';
import { apiFetch } from '../services/authService';
import { Heart, Play, Disc3, Clapperboard, Radio, Sparkles, Car, Download, Users, Waves, Bell, Mic, BarChart3, Podcast, Crown, Gamepad2 } from 'lucide-react';
import { buildDailyMixQueue } from '../services/dailyMix';
import { MOOD_RADIOS, DECADE_RADIOS, buildMoodRadioQueue, buildDecadeRadioQueue } from '../services/radioEngine';

const LIKED_QUICK = {
  id: 'liked',
  title: 'Liked Songs',
  isLiked: true,
};

const FALLBACK_QUICK_REST = [
  {
    id: 'tamil-romance',
    title: 'Tamil Romance',
    coverUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'jailer-2',
    title: 'Jailer 2',
    coverUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'tvk',
    title: 'TVK VIJAY Songs',
    coverUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'yuvan',
    title: 'Yuvan Hits',
    coverUrl: 'https://images.unsplash.com/photo-1518609878373-06d740f60d8b?auto=format&fit=crop&w=300&q=80',
  },
  {
    id: 'sad',
    title: 'Sad Songs',
    coverUrl: 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=300&q=80',
  },
];

function trackQuickKey(track) {
  if (!track) return '';
  if (track.id) return `id:${track.id}`;
  const title = String(track.title || '').toLowerCase().trim();
  const artist = String(track.artist || track.singers || '').toLowerCase().trim();
  return title ? `t:${title}::${artist}` : '';
}

/** Build home quick tiles from listening history (updates as history changes). */
function buildHistoryQuickAccess(recentTracks, limit = 6) {
  if (!Array.isArray(recentTracks) || recentTracks.length === 0) return [];
  const seen = new Set();
  const tiles = [];
  for (const track of recentTracks) {
    const key = trackQuickKey(track);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    tiles.push({
      id: `hist-${key}`,
      title: track.title || 'Unknown',
      coverUrl: getSongCoverUrl(track, ''),
      track,
    });
    if (tiles.length >= limit) break;
  }
  return tiles;
}

const TOP_MIXES = [
  {
    id: 'mix-arr',
    title: 'A.R. Rahman Mix',
    directorQuery: 'A.R. Rahman',
    artists: 'Shankar Mahadevan, Hariharan, Chinmayi and more',
    badge: 'A.R. Rahman Mix',
    badgeColor: '#e11d48',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'mix-yuvan',
    title: 'Yuvan Shankar Raja Mix',
    directorQuery: 'Yuvan Shankar Raja',
    artists: 'Yuvan Shankar Raja, Dhanush, Sid Sriram and more',
    badge: 'Yuvan Mix',
    badgeColor: '#84cc16',
    coverUrl: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=400&q=80',
  },
  {
    id: 'mix-anirudh',
    title: 'Anirudh Mix',
    directorQuery: 'Anirudh Ravichander',
    artists: 'Anirudh Ravichander, Dhanush, Jonita Gandhi',
    badge: 'Anirudh Mix',
    badgeColor: '#f97316',
    coverUrl: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=400&q=80',
  },
];

export default function HomeView() {
  const {
    playTrack,
    playAllSongs,
    setActiveView,
    toggleSidebar,
    currentUser,
    setSearchQuery,
    setShowThemeModal,
    setShowQueue,
    setShowAiPlaylist,
    setShowCollabPlaylist,
    setShowCarMode,
    setShowDownloads,
    setShowWrapped,
    setShowSoundscapes,
    setShowNotifications,
    setShowHumSearch,
    setShowSocialModal,
    setShowFamilyModal,
    followedArtists,
    triggerToast,
    recentlyPlayedTracks,
    likedTracksData,
    recordDailyMixPlay,
    featureFlags,
    kidsGate,
  } = usePlayer();
  const [newEpisodes, setNewEpisodes] = useState([]);

  useEffect(() => {
    let active = true;
    apiFetch('podcasts')
      .then((res) => {
        if (!active || !res?.success) return;
        const eps = [];
        (res.shows || []).forEach((s) => {
          (s.episodes || []).slice(0, 2).forEach((ep) => {
            eps.push({
              id: ep.id,
              title: ep.title,
              artist: s.title,
              audioUrl: ep.audioUrl,
              image: s.cover,
              durationSec: ep.durationSec || 300,
              isPodcast: true,
              showId: s.id,
            });
          });
        });
        setNewEpisodes(eps.slice(0, 8));
      })
      .catch(() => { });
    return () => { active = false; };
  }, []);

  const [filter, setFilter] = useState('All');
  const [personalizedMixes, setPersonalizedMixes] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch('mixes/daily', {
      method: 'POST',
      body: JSON.stringify({
        userId: currentUser?.id || currentUser?.userId || 'guest',
        history: (recentlyPlayedTracks || []).slice(0, 30),
        likedTracks: (likedTracksData || []).slice(0, 30),
        catalog: CURATED_TRACKS.slice(0, 60),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.dailyMixes)) {
          setPersonalizedMixes(data);
        }
      })
      .catch(() => { });
    return () => { cancelled = true; };
  }, [currentUser?.id, recentlyPlayedTracks?.length]);
  const initial = (currentUser?.name || currentUser?.username || 'A').charAt(0).toUpperCase();

  const openSearchPage = (query) => {
    setSearchQuery(query);
    setActiveView('search');
  };

  const recent = Array.isArray(recentlyPlayedTracks) ? recentlyPlayedTracks.slice(0, 10) : [];

  const mixes = useMemo(
    () => TOP_MIXES.map((mix) => ({
      ...mix,
      queue: buildDailyMixQueue(mix.directorQuery, recentlyPlayedTracks),
    })),
    [recentlyPlayedTracks]
  );

  const playMix = (mix) => {
    if (!mix.queue.length) {
      triggerToast(`No songs yet for ${mix.badge}`);
      openSearchPage(mix.directorQuery);
      return;
    }
    playTrack(mix.queue[0], mix.queue);
    setShowQueue(true);
    triggerToast(`${mix.badge} · ${mix.queue.length} songs`);
  };

  const [radioBusy, setRadioBusy] = useState('');

  const handlePlayMoodRadio = async (mood) => {
    if (radioBusy) return;
    setRadioBusy(mood.id);
    try {
      const queue = await buildMoodRadioQueue(mood.id);
      if (queue.length > 0) {
        playTrack(queue[0], queue);
        triggerToast(`📻 ${mood.title} Radio · ${queue.length} songs`);
      }
    } finally {
      setRadioBusy('');
    }
  };

  const handlePlayDecadeRadio = async (decade) => {
    if (radioBusy) return;
    setRadioBusy(decade.id);
    try {
      const queue = await buildDecadeRadioQueue(decade.id);
      if (queue.length > 0) {
        playTrack(queue[0], queue);
        triggerToast(`📻 ${decade.title} Radio · ${queue.length} songs`);
      }
    } finally {
      setRadioBusy('');
    }
  };

  const quickAccess = useMemo(() => {
    // Liked Songs always first; next 5 slots follow listening history (or fallbacks).
    const fromHistory = buildHistoryQuickAccess(recentlyPlayedTracks, 5);
    const rest =
      fromHistory.length > 0
        ? [
          ...fromHistory,
          ...FALLBACK_QUICK_REST.filter(
            (f) => !fromHistory.some((h) => h.title.toLowerCase() === f.title.toLowerCase())
          ),
        ].slice(0, 5)
        : FALLBACK_QUICK_REST;
    return [LIKED_QUICK, ...rest];
  }, [recentlyPlayedTracks]);

  return (
    <div className="view-content sp-home">
      {/* Avatar + filter chips (Spotify home header) */}
      <div className="sp-home-header">
        <button type="button" className="sp-home-avatar" onClick={toggleSidebar} aria-label="Open profile">
          {currentUser?.avatarUrl ? (
            <img src={currentUser.avatarUrl} alt="" className="sp-avatar-img" />
          ) : (
            initial
          )}
        </button>
        <div className="sp-home-chips">
          {['All', 'Music', 'Podcasts'].map((chip) => (
            <button
              key={chip}
              type="button"
              className={`sp-chip ${filter === chip ? 'active' : ''}`}
              onClick={() => setFilter(chip)}
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Play All + Directors + Theme */}
      <div className="sp-home-actions">
        <button type="button" className="sp-play-all-btn" onClick={() => playAllSongs()}>
          <Play size={18} fill="#000" color="#000" />
          <span>Play all songs</span>
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setActiveView('directors')}
          style={{ flexShrink: 0 }}
          title="Music Directors"
        >
          <Disc3 size={16} />
          Directors
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setActiveView('actors')}
          style={{ flexShrink: 0 }}
          title="Actors"
        >
          <Clapperboard size={16} />
          Actors
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowThemeModal(true)}
          style={{ flexShrink: 0 }}
        >
          Theme
        </button>
        <button
          type="button"
          className="sp-chip active"
          onClick={() => setShowAiPlaylist(true)}
          style={{ flexShrink: 0 }}
          title="Create Playlist with AI"
        >
          <Sparkles size={15} />
          Create with AI
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowCollabPlaylist(true)}
          style={{ flexShrink: 0 }}
          title="Collaborative Playlists"
        >
          <Users size={15} />
          Collab
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowCarMode(true)}
          style={{ flexShrink: 0 }}
          title="Car Mode"
        >
          <Car size={15} />
          Car Mode
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowDownloads(true)}
          style={{ flexShrink: 0 }}
          title="Smart Downloads"
        >
          <Download size={15} />
          Downloads
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowWrapped(true)}
          style={{ flexShrink: 0 }}
          title="Sona Wrapped & My Stats"
        >
          <BarChart3 size={15} />
          My Stats
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowSoundscapes(true)}
          style={{ flexShrink: 0 }}
          title="Focus & Sleep Soundscapes"
        >
          <Waves size={15} />
          Soundscapes
        </button>
        {!kidsGate?.hideHumSearch && (
          <button
            type="button"
            className="sp-chip"
            onClick={() => setShowHumSearch(true)}
            style={{ flexShrink: 0 }}
            title="Hum or Sing to Search"
          >
            <Mic size={15} />
            Hum Search
          </button>
        )}
        {featureFlags?.premiumCheckout !== false && (
          <button
            type="button"
            className="sp-chip"
            onClick={() => setActiveView('plans')}
            style={{ flexShrink: 0 }}
            title="Premium Plans"
          >
            <Crown size={15} />
            Premium
          </button>
        )}
        {featureFlags?.musicQuiz !== false && !kidsGate?.kids && (
          <button
            type="button"
            className="sp-chip"
            onClick={() => setActiveView('games')}
            style={{ flexShrink: 0 }}
            title="Music Quiz & Daily Challenges"
          >
            <Gamepad2 size={15} />
            Games
          </button>
        )}
        {featureFlags?.familyProfiles !== false && (
          <button
            type="button"
            className="sp-chip"
            onClick={() => setShowFamilyModal(true)}
            style={{ flexShrink: 0 }}
            title="Family Profiles"
          >
            <Users size={15} />
            Profiles
          </button>
        )}
        <button
          type="button"
          className="sp-chip"
          onClick={() => setShowNotifications(true)}
          style={{ flexShrink: 0 }}
          title="New Release Alerts"
        >
          <Bell size={15} />
          Alerts
        </button>
        <button
          type="button"
          className="sp-chip"
          onClick={() => setActiveView('podcasts')}
          style={{ flexShrink: 0 }}
          title="Podcasts & Audiobooks"
        >
          <Podcast size={15} />
          Podcasts
        </button>
        {!kidsGate?.hideSocial && (
          <button
            type="button"
            className="sp-chip"
            onClick={() => setShowSocialModal(true)}
            style={{ flexShrink: 0 }}
            title="Friend Activity & Social Feed"
          >
            <Users size={15} />
            Friends
          </button>
        )}
      </div>

      {/* 2-column quick access — driven by listening history when available */}
      <div className="sp-quick-grid">
        {quickAccess.map((item) => (
          <button
            key={item.id}
            type="button"
            className="sp-quick-tile"
            onClick={() => {
              if (item.track) {
                playTrack(item.track, recentlyPlayedTracks);
                return;
              }
              if (item.isLiked) {
                setActiveView('liked');
                return;
              }
              openSearchPage(item.title);
            }}
          >
            {item.isLiked ? (
              <div className="sp-quick-liked">
                <Heart size={20} fill="#fff" color="#fff" />
              </div>
            ) : (
              <img src={item.coverUrl} alt="" className="sp-quick-img" />
            )}
            <span className="sp-quick-title">{item.title}</span>
          </button>
        ))}
      </div>

      {recent.length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>Recently played</h2>
            <button type="button" className="sp-chip" onClick={() => setActiveView('history')}>
              See all
            </button>
          </div>
          <div className="sp-shelf-row">
            {recent.map((t, i) => (
              <button
                key={`${t.id || t.title}-${i}`}
                type="button"
                className="sp-album-card"
                onClick={() => playTrack(t, recentlyPlayedTracks)}
              >
                <img src={getSongCoverUrl(t, 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200')} alt="" />
                <span className="sp-album-title">{t.title}</span>
                <span className="sp-album-sub">{t.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Your top mixes */}
      <section className="sp-shelf">
        <div className="sp-shelf-head">
          <h2>Your top mixes</h2>
        </div>
        <div className="sp-shelf-row">
          {mixes.map((mix) => (
            <button
              key={mix.id}
              type="button"
              className="sp-mix-card"
              onClick={() => playMix(mix)}
            >
              <div className="sp-mix-art">
                <img src={mix.coverUrl} alt="" />
                <span className="sp-mix-badge" style={{ background: mix.badgeColor }}>
                  {mix.badge}
                </span>
              </div>
              <p className="sp-mix-artists">{mix.artists}</p>
              <p className="sp-mix-count">{mix.queue.length} songs · plays now</p>
            </button>
          ))}
        </div>
      </section>

      {/* Smart Mood Radio */}
      <section className="sp-shelf">
        <div className="sp-shelf-head">
          <h2>Smart Mood Radio</h2>
        </div>
        <div className="sp-shelf-row">
          {MOOD_RADIOS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              className="sp-mix-card"
              disabled={!!radioBusy}
              onClick={() => handlePlayMoodRadio(mood)}
            >
              <div
                className="sp-mix-art"
                style={{
                  background: `linear-gradient(135deg, ${mood.color} 0%, #111827 100%)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 112,
                  borderRadius: 10,
                }}
              >
                <Radio size={34} color="#fff" />
                <span className="sp-mix-badge" style={{ background: mood.color }}>
                  {radioBusy === mood.id ? 'Loading…' : mood.title}
                </span>
              </div>
              <p className="sp-mix-artists">{mood.title}</p>
              <p className="sp-mix-count">{mood.subtitle}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Daily Mix 1-4 (Personalized 24h Cached) */}
      {personalizedMixes?.dailyMixes?.length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>Daily Mixes for you</h2>
          </div>
          <div className="sp-shelf-row">
            {personalizedMixes.dailyMixes.map((dm) => (
              <button
                key={dm.id}
                type="button"
                className="sp-mix-card"
                onClick={() => {
                  if (dm.tracks?.length) {
                    playTrack(dm.tracks[0], dm.tracks);
                    recordDailyMixPlay?.();
                    triggerToast(`🎧 ${dm.title} · ${dm.tracks.length} songs`);
                  }
                }}
              >
                <div
                  className="sp-mix-art"
                  style={{
                    background: `linear-gradient(135deg, ${dm.color || '#FF6B00'} 0%, #111827 100%)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: 112,
                    borderRadius: 10,
                  }}
                >
                  <Disc3 size={34} color="#fff" />
                  <span className="sp-mix-badge" style={{ background: dm.color || '#FF6B00' }}>
                    {dm.title}
                  </span>
                </div>
                <p className="sp-mix-artists">{dm.title}</p>
                <p className="sp-mix-count">{dm.subtitle}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Because you listened to X */}
      {personalizedMixes?.becauseYouListened?.tracks?.length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>Because you listened to {personalizedMixes.becauseYouListened.anchorTitle}</h2>
          </div>
          <div className="sp-shelf-row">
            {personalizedMixes.becauseYouListened.tracks.slice(0, 10).map((t, i) => (
              <button
                key={`byl-${t.id || t.title}-${i}`}
                type="button"
                className="sp-album-card"
                onClick={() => playTrack(t, personalizedMixes.becauseYouListened.tracks)}
              >
                <img src={getSongCoverUrl(t, 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200')} alt="" />
                <span className="sp-album-title">{t.title}</span>
                <span className="sp-album-sub">{t.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Rediscover (Liked songs not played in 30+ days) */}
      {personalizedMixes?.rediscover?.length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>Rediscover</h2>
          </div>
          <div className="sp-shelf-row">
            {personalizedMixes.rediscover.slice(0, 10).map((t, i) => (
              <button
                key={`rediscover-${t.id || t.title}-${i}`}
                type="button"
                className="sp-album-card"
                onClick={() => playTrack(t, personalizedMixes.rediscover)}
              >
                <img src={getSongCoverUrl(t, 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=200')} alt="" />
                <span className="sp-album-title">{t.title}</span>
                <span className="sp-album-sub">{t.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Decade Radio */}
      <section className="sp-shelf">
        <div className="sp-shelf-head">
          <h2>Decade Radio</h2>
        </div>
        <div className="sp-shelf-row">
          {DECADE_RADIOS.map((dec) => (
            <button
              key={dec.id}
              type="button"
              className="sp-mix-card"
              disabled={!!radioBusy}
              onClick={() => handlePlayDecadeRadio(dec)}
            >
              <div
                className="sp-mix-art"
                style={{
                  background: `linear-gradient(135deg, ${dec.color} 0%, #090d16 100%)`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 112,
                  borderRadius: 10,
                }}
              >
                <Disc3 size={34} color="#fff" />
                <span className="sp-mix-badge" style={{ background: dec.color }}>
                  {radioBusy === dec.id ? 'Loading…' : dec.id}
                </span>
              </div>
              <p className="sp-mix-artists">{dec.title}</p>
              <p className="sp-mix-count">{dec.subtitle}</p>
            </button>
          ))}
        </div>
      </section>

      {/* New from artists you follow */}
      {(followedArtists || []).length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>New from artists you follow</h2>
          </div>
          <div className="sp-shelf-row">
            {CURATED_TRACKS.filter((t) =>
              followedArtists.some((f) => `${t.artist || ''} ${t.director || ''}`.toLowerCase().includes(f.name.toLowerCase()))
            )
              .slice(0, 10)
              .map((t, i) => (
                <button
                  key={`followed-rel-${t.id || t.title}-${i}`}
                  type="button"
                  className="sp-album-card"
                  onClick={() => playTrack(t)}
                >
                  <img src={getSongCoverUrl(t, 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=200')} alt="" />
                  <span className="sp-album-title">{t.title}</span>
                  <span className="sp-album-sub">{t.artist}</span>
                </button>
              ))}
          </div>
        </section>
      )}

      {/* Popular actors — same card style, opens Actors page */}
      <section className="sp-shelf">
        <div className="sp-shelf-head">
          <h2>Popular actors</h2>
          <button type="button" className="sp-chip" onClick={() => setActiveView('actors')}>
            See all
          </button>
        </div>
        <div className="sp-shelf-row">
          {ALL_ACTORS.slice(0, 10).map((actor) => (
            <button
              key={actor.id}
              type="button"
              className="sp-hit-card"
              onClick={() => {
                try {
                  sessionStorage.setItem('open_actor_name', actor.name);
                } catch (_) { }
                setActiveView('actors');
              }}
            >
              <img src={actor.coverUrl} alt="" className="sp-hit-img" />
              <span className="sp-hit-title">{actor.name}</span>
              <span className="sp-hit-sub">{actor.tagline}</span>
            </button>
          ))}
        </div>
      </section>

      {newEpisodes.length > 0 && (
        <section className="sp-shelf">
          <div className="sp-shelf-head">
            <h2>New episodes</h2>
            <button type="button" className="sp-chip" onClick={() => setActiveView('podcasts')}>
              See all
            </button>
          </div>
          <div className="sp-shelf-row">
            {newEpisodes.map((ep) => (
              <button
                key={ep.id}
                type="button"
                className="sp-hit-card"
                onClick={() => playTrack(ep, newEpisodes)}
              >
                <img src={ep.image} alt="" className="sp-hit-img" />
                <span className="sp-hit-title">{ep.title}</span>
                <span className="sp-hit-sub">{ep.artist}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
