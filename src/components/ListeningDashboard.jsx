import React, { useEffect, useMemo, useState } from 'react';
import {
  RefreshCw, Clock, Music2, Users, Headphones, BarChart3, PieChart as PieChartIcon, Mic2, Radio, Disc3, Sparkles, Share2, Download, Car, Waves, Bell, Mic
} from 'lucide-react';
import { fetchListeningDashboard, formatListenDuration } from '../services/listeningAnalytics';

const PIE_COLORS = [
  '#FF6B00',
  '#1DB954',
  '#8B5CF6',
  '#EC4899',
  '#38BDF8',
  '#F59E0B',
  '#10B981',
  '#64748B',
];

function buildPieSlices(items, getLabel, getSub, getValue) {
  const positive = (items || [])
    .map((item) => ({
      label: getLabel(item),
      sub: getSub(item),
      value: Math.max(0, Number(getValue(item)) || 0),
    }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value);

  if (positive.length === 0) return { total: 0, slices: [] };

  const top = positive.slice(0, 6);
  const rest = positive.slice(6);
  if (rest.length > 0) {
    top.push({
      label: `Others (${rest.length})`,
      sub: 'Remaining play time',
      value: rest.reduce((acc, r) => acc + r.value, 0),
    });
  }

  const total = top.reduce((acc, d) => acc + d.value, 0);
  let cumulative = 0;
  const slices = top.map((d, idx) => {
    const pct = total > 0 ? (d.value / total) * 100 : 0;
    const startPct = cumulative;
    cumulative += pct;
    return {
      ...d,
      pct,
      startPct,
      color: PIE_COLORS[idx % PIE_COLORS.length],
    };
  });

  return { total, slices };
}

function PlayTimePieChart({ slices, total, centerLabel }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  if (!slices.length || total <= 0) {
    return (
      <div className="listen-dash-empty">
        No play-time data recorded yet. Play time will appear as a pie chart once users listen to songs.
      </div>
    );
  }

  const activeSlice = hoveredIdx !== null ? slices[hoveredIdx] : null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 20, paddingTop: 6 }}>
      {/* SVG Donut Pie Chart */}
      <div style={{ position: 'relative', width: 168, height: 168, flexShrink: 0, margin: '0 auto' }}>
        <svg viewBox="0 0 160 160" width="168" height="168" style={{ transform: 'rotate(-90deg)' }}>
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="transparent"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="26"
          />
          {slices.map((s, idx) => {
            const dash = (s.pct / 100) * circumference;
            const gap = circumference - dash;
            const offset = -((s.startPct / 100) * circumference);
            const isHovered = hoveredIdx === idx;
            return (
              <circle
                key={`${s.label}-${idx}`}
                cx="80"
                cy="80"
                r={radius}
                fill="transparent"
                stroke={s.color}
                strokeWidth={isHovered ? 30 : 26}
                strokeDasharray={`${dash} ${gap}`}
                strokeDashoffset={offset}
                style={{ cursor: 'pointer', transition: 'stroke-width 0.15s ease, opacity 0.15s ease', opacity: hoveredIdx === null || isHovered ? 1 : 0.6 }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            );
          })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
            padding: 18,
          }}
        >
          <strong style={{ fontSize: '0.95rem', color: '#fff', lineHeight: 1.15 }}>
            {activeSlice ? formatListenDuration(activeSlice.value) : formatListenDuration(total)}
          </strong>
          <span style={{ fontSize: '0.68rem', color: '#a1a1aa', marginTop: 3 }}>
            {activeSlice ? `${activeSlice.pct.toFixed(1)}%` : centerLabel}
          </span>
        </div>
      </div>

      {/* Legend */}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 220px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {slices.map((s, idx) => (
          <li
            key={`${s.label}-${idx}`}
            onMouseEnter={() => setHoveredIdx(idx)}
            onMouseLeave={() => setHoveredIdx(null)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '6px 8px',
              borderRadius: 8,
              background: hoveredIdx === idx ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.025)',
              cursor: 'pointer',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 999,
                  background: s.color,
                  flexShrink: 0,
                }}
              />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.label}
                </div>
                {s.sub && (
                  <div style={{ fontSize: '0.7rem', color: '#a1a1aa', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {s.sub}
                  </div>
                )}
              </div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#fff' }}>
                {formatListenDuration(s.value)}
              </div>
              <div style={{ fontSize: '0.68rem', color: s.color, fontWeight: 700 }}>
                {s.pct.toFixed(1)}%
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Shared listening analytics for Admin + Super Admin side dashboards.
 * Shows per-user play time, most-played songs, Pie Chart, and who played which song.
 */
export default function ListeningDashboard({ accent = '#FF6B00' }) {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState({
    totalPlays: 0,
    totalListenSeconds: 0,
    uniqueListeners: 0,
    uniqueSongs: 0
  });
  const [topSongs, setTopSongs] = useState([]);
  const [topListeners, setTopListeners] = useState([]);
  const [userSongBreakdown, setUserSongBreakdown] = useState([]);
  const [featureAnalytics, setFeatureAnalytics] = useState({
    lyricsViews: 0,
    listenTogetherSessions: 0,
    dailyMixPlays: 0,
    aiPlaylistsCreated: 0,
    sharedPlaylists: 0,
    downloadsCount: 0,
    carModeSessions: 0,
    wrappedShares: 0,
    followCount: 0,
    notificationsOpened: 0,
    soundscapePlays: 0,
    humSearchAttempts: 0,
    humSearchSuccesses: 0,
    castSessions: 0,
    kidsProfiles: 0,
    quizCompletes: 0,
  });
  const [growth, setGrowth] = useState({});
  const [pieMode, setPieMode] = useState('songs'); // 'songs' | 'users' | 'pairs'
  const [selectedUserFilter, setSelectedUserFilter] = useState('all');

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchListeningDashboard();
      setSummary(data.summary || summary);
      setTopSongs(data.topSongs || []);
      setTopListeners(data.topListeners || []);
      setUserSongBreakdown(data.userSongBreakdown || []);
      if (data.featureAnalytics) setFeatureAnalytics(data.featureAnalytics);
      if (data.growthAnalytics) setGrowth(data.growthAnalytics);
    } catch (_) {
      setTopSongs([]);
      setTopListeners([]);
      setUserSongBreakdown([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const maxSongPlays = Math.max(1, ...topSongs.map((s) => Number(s.playCount) || 0));
  const maxUserSecs = Math.max(1, ...topListeners.map((u) => Number(u.listenSeconds) || 0));

  const pieData = useMemo(() => {
    if (pieMode === 'users') {
      return buildPieSlices(
        topListeners,
        (u) => u.name || `User #${u.userId}`,
        (u) => `${u.playCount || 0} plays · ${u.uniqueSongs || 0} songs`,
        (u) => u.listenSeconds
      );
    }
    if (pieMode === 'pairs') {
      return buildPieSlices(
        userSongBreakdown,
        (r) => `${r.userName} → ${r.songTitle}`,
        (r) => `${r.playCount || 0} plays`,
        (r) => r.listenSeconds
      );
    }
    return buildPieSlices(
      topSongs,
      (s) => s.title || 'Unknown Song',
      (s) => s.artist || `${s.playCount || 0} plays`,
      (s) => s.listenSeconds
    );
  }, [pieMode, topSongs, topListeners, userSongBreakdown]);

  const userOptions = useMemo(() => {
    const map = new Map();
    for (const row of userSongBreakdown) {
      const key = String(row.userId || row.userName);
      if (!map.has(key)) {
        map.set(key, row.userName || `User #${row.userId}`);
      }
    }
    return [...map.entries()];
  }, [userSongBreakdown]);

  const filteredBreakdown = useMemo(() => {
    if (selectedUserFilter === 'all') return userSongBreakdown;
    return userSongBreakdown.filter(
      (r) => String(r.userId || r.userName) === selectedUserFilter
    );
  }, [userSongBreakdown, selectedUserFilter]);

  const maxBreakdownSecs = Math.max(1, ...filteredBreakdown.map((r) => Number(r.listenSeconds) || 0));

  return (
    <div className="listen-dash">
      <div className="listen-dash-toolbar">
        <div className="listen-dash-intro">
          <BarChart3 size={18} color={accent} />
          <div>
            <strong>Listening dashboard</strong>
            <span>User play time · who played which song</span>
          </div>
        </div>
        <button type="button" className="staff-ghost-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div className="listen-dash-stats">
        <div className="listen-dash-stat">
          <Headphones size={18} color={accent} />
          <div>
            <strong>{summary.totalPlays}</strong>
            <span>Total plays</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Clock size={18} color="#f59e0b" />
          <div>
            <strong>{formatListenDuration(summary.totalListenSeconds)}</strong>
            <span>Total listen time</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Users size={18} color="#22c55e" />
          <div>
            <strong>{summary.uniqueListeners}</strong>
            <span>Active listeners</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Music2 size={18} color="#3b82f6" />
          <div>
            <strong>{summary.uniqueSongs}</strong>
            <span>Unique songs</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Mic2 size={18} color="#ec4899" />
          <div>
            <strong>{featureAnalytics.lyricsViews || 0}</strong>
            <span>Lyrics views</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Radio size={18} color="#8b5cf6" />
          <div>
            <strong>{featureAnalytics.listenTogetherSessions || 0}</strong>
            <span>Listen Together</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Disc3 size={18} color="#10b981" />
          <div>
            <strong>{featureAnalytics.dailyMixPlays || 0}</strong>
            <span>Daily Mix plays</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Sparkles size={18} color="#f59e0b" />
          <div>
            <strong>{featureAnalytics.aiPlaylistsCreated || 0}</strong>
            <span>AI playlists</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Share2 size={18} color="#38bdf8" />
          <div>
            <strong>{featureAnalytics.sharedPlaylists || 0}</strong>
            <span>Shared playlists</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Radio size={18} color="#06b6d4" />
          <div>
            <strong>{featureAnalytics.podcastPlays || 0}</strong>
            <span>Podcast plays</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Users size={18} color="#a855f7" />
          <div>
            <strong>{featureAnalytics.friendConnections || 0}</strong>
            <span>Friend connections</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Sparkles size={18} color="#14b8a6" />
          <div>
            <strong>{Object.keys(featureAnalytics.languageDistribution || {}).length}</strong>
            <span>App locales active</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <BarChart3 size={18} color="#f43f5e" />
          <div>
            <strong>{Object.values(featureAnalytics.accessibilityUsage || {}).reduce((a, b) => a + (Number(b) || 0), 0)}</strong>
            <span>A11y toggles used</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Download size={18} color="#22c55e" />
          <div>
            <strong>{featureAnalytics.downloadsCount || 0}</strong>
            <span>Downloads</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Car size={18} color="#fb7185" />
          <div>
            <strong>{featureAnalytics.carModeSessions || 0}</strong>
            <span>Car Mode</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Share2 size={18} color="#a855f7" />
          <div>
            <strong>{featureAnalytics.wrappedShares || 0}</strong>
            <span>Wrapped shares</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Users size={18} color="#22c55e" />
          <div>
            <strong>{featureAnalytics.followCount || 0}</strong>
            <span>Follows</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Bell size={18} color="#eab308" />
          <div>
            <strong>{featureAnalytics.notificationsOpened || 0}</strong>
            <span>Alerts opened</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Waves size={18} color="#38bdf8" />
          <div>
            <strong>{featureAnalytics.soundscapePlays || 0}</strong>
            <span>Soundscapes</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Mic size={18} color="#f43f5e" />
          <div>
            <strong>
              {featureAnalytics.humSearchAttempts > 0
                ? `${Math.round(((featureAnalytics.humSearchSuccesses || 0) / featureAnalytics.humSearchAttempts) * 100)}%`
                : '0%'}
            </strong>
            <span>Hum match rate</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Users size={18} color="#FF6B00" />
          <div>
            <strong>{growth.activeSubscribers ?? 0}</strong>
            <span>Active Premium</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <BarChart3 size={18} color="#22c55e" />
          <div>
            <strong>{growth.conversionRate != null ? `${growth.conversionRate}%` : '—'}</strong>
            <span>Trial conversion</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <RefreshCw size={18} color="#ef4444" />
          <div>
            <strong>{growth.churnRate != null ? `${growth.churnRate}%` : '0%'}</strong>
            <span>Churn</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Headphones size={18} color="#38bdf8" />
          <div>
            <strong>{growth.castSessions ?? featureAnalytics.castSessions ?? 0}</strong>
            <span>Cast sessions</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Users size={18} color="#f59e0b" />
          <div>
            <strong>{growth.kidsProfiles ?? featureAnalytics.kidsProfiles ?? 0}</strong>
            <span>Kids profiles</span>
          </div>
        </div>
        <div className="listen-dash-stat">
          <Sparkles size={18} color="#a855f7" />
          <div>
            <strong>{growth.quizParticipation ?? featureAnalytics.quizCompletes ?? 0}</strong>
            <span>Quiz plays</span>
          </div>
        </div>
      </div>

      {/* Play Time Pie Chart */}
      <section className="listen-dash-panel" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 7 }}>
            <PieChartIcon size={16} color={accent} />
            Play Time Pie Chart
          </h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'songs', label: 'By Song' },
              { id: 'users', label: 'By User' },
              { id: 'pairs', label: 'Who → Which Song' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`sp-chip ${pieMode === opt.id ? 'active' : ''}`}
                onClick={() => setPieMode(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <PlayTimePieChart
          slices={pieData.slices}
          total={pieData.total}
          centerLabel={pieMode === 'users' ? 'All Users' : pieMode === 'pairs' ? 'User · Song' : 'All Songs'}
        />
      </section>

      {/* Who Played Which Song (by Play Time) */}
      <section className="listen-dash-panel" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
          <h3 style={{ margin: 0 }}>Who Played Which Song (by Play Time)</h3>
          {userOptions.length > 0 && (
            <select
              value={selectedUserFilter}
              onChange={(e) => setSelectedUserFilter(e.target.value)}
              aria-label="Filter by listener"
              style={{
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.16)',
                borderRadius: 8,
                padding: '5px 10px',
                fontSize: '0.78rem',
                fontFamily: 'inherit',
              }}
            >
              <option value="all" style={{ background: '#18181c' }}>All Users ({userOptions.length})</option>
              {userOptions.map(([val, label]) => (
                <option key={val} value={val} style={{ background: '#18181c' }}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredBreakdown.length === 0 ? (
          <div className="listen-dash-empty">
            No user-song play time recorded yet.
          </div>
        ) : (
          <ul className="listen-dash-list">
            {filteredBreakdown.map((row, idx) => {
              const pct = Math.round(((Number(row.listenSeconds) || 0) / maxBreakdownSecs) * 100);
              const initial = (row.userName || '?').charAt(0).toUpperCase();
              return (
                <li key={`${row.userId}-${row.songId}-${idx}`} className="listen-dash-row">
                  <span className="listen-dash-rank">{idx + 1}</span>
                  <div className="listen-dash-avatar" title={row.userName}>{initial}</div>
                  <div className="listen-dash-meta">
                    <div className="listen-dash-title">
                      {row.userName} <span style={{ color: accent, fontWeight: 600 }}>→</span> {row.songTitle}
                    </div>
                    <div className="listen-dash-sub">
                      {row.songArtist || 'Unknown Artist'}
                      {row.userEmail ? ` · ${row.userEmail}` : ''}
                    </div>
                    <div className="listen-dash-bar-track">
                      <div
                        className="listen-dash-bar-fill"
                        style={{ width: `${pct}%`, background: accent }}
                      />
                    </div>
                  </div>
                  <div className="listen-dash-metrics">
                    <strong>{formatListenDuration(row.listenSeconds)}</strong>
                    <span>{row.playCount} plays</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="listen-dash-grid">
        <section className="listen-dash-panel">
          <h3>Most played songs (by play time)</h3>
          {topSongs.length === 0 ? (
            <div className="listen-dash-empty">
              No plays recorded yet. When customers play songs, rankings appear here.
            </div>
          ) : (
            <ul className="listen-dash-list">
              {topSongs.map((song, idx) => {
                const pct = Math.round(((Number(song.playCount) || 0) / maxSongPlays) * 100);
                return (
                  <li key={song.songId || idx} className="listen-dash-row">
                    <span className="listen-dash-rank">{idx + 1}</span>
                    <div
                      className="listen-dash-cover"
                      style={song.coverUrl ? { backgroundImage: `url(${song.coverUrl})` } : undefined}
                    />
                    <div className="listen-dash-meta">
                      <div className="listen-dash-title">{song.title || 'Unknown'}</div>
                      <div className="listen-dash-sub">{song.artist || '—'}</div>
                      <div className="listen-dash-bar-track">
                        <div
                          className="listen-dash-bar-fill"
                          style={{ width: `${pct}%`, background: accent }}
                        />
                      </div>
                    </div>
                    <div className="listen-dash-metrics">
                      <strong>{formatListenDuration(song.listenSeconds)}</strong>
                      <span>{song.playCount} plays</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="listen-dash-panel">
          <h3>Users by listen time</h3>
          {topListeners.length === 0 ? (
            <div className="listen-dash-empty">
              No listener activity yet.
            </div>
          ) : (
            <ul className="listen-dash-list">
              {topListeners.map((user, idx) => {
                const pct = Math.round(((Number(user.listenSeconds) || 0) / maxUserSecs) * 100);
                const initial = (user.name || user.email || '?').charAt(0).toUpperCase();
                return (
                  <li key={user.userId || idx} className="listen-dash-row">
                    <span className="listen-dash-rank">{idx + 1}</span>
                    <div className="listen-dash-avatar">{initial}</div>
                    <div className="listen-dash-meta">
                      <div className="listen-dash-title">{user.name || `User #${user.userId}`}</div>
                      <div className="listen-dash-sub">{user.email || '—'}</div>
                      <div className="listen-dash-bar-track">
                        <div
                          className="listen-dash-bar-fill"
                          style={{ width: `${pct}%`, background: accent }}
                        />
                      </div>
                    </div>
                    <div className="listen-dash-metrics">
                      <strong>{formatListenDuration(user.listenSeconds)}</strong>
                      <span>{user.playCount} plays · {user.uniqueSongs || 0} songs</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
