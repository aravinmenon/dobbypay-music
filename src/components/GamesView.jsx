import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2, Loader2, Share2, Trophy, X } from 'lucide-react';
import { usePlayer } from '../context/PlayerContext';
import {
  answerQuestion,
  fetchLeaderboard,
  finishQuiz,
  startQuestion,
  startQuiz,
} from '../services/quizClient';

export default function GamesView() {
  const { setActiveView, triggerToast, isPlaying, togglePlay, audioRef } = usePlayer();
  const clipRef = useRef(null);
  const [mode, setMode] = useState('guess_song');
  const [difficulty, setDifficulty] = useState('medium');
  const [language, setLanguage] = useState('');
  const [decade, setDecade] = useState('');
  const [session, setSession] = useState(null);
  const [qIndex, setQIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [result, setResult] = useState(null);
  const [board, setBoard] = useState([]);
  const [scope, setScope] = useState('daily');

  useEffect(() => {
    fetchLeaderboard(scope)
      .then((d) => setBoard(d.leaderboard || []))
      .catch(() => {});
  }, [scope, result]);

  useEffect(() => () => {
    try {
      clipRef.current?.pause();
      clipRef.current = null;
    } catch {}
  }, []);

  const duckMainPlayer = () => {
    try {
      if (isPlaying) togglePlay?.();
      else audioRef?.current?.pause?.();
    } catch {}
  };

  const playClip = async (q) => {
    duckMainPlayer();
    try {
      clipRef.current?.pause();
    } catch {}
    if (!q?.audioUrl) return;
    const audio = new Audio(q.audioUrl);
    clipRef.current = audio;
    audio.volume = 0.9;
    try {
      await audio.play();
      setTimeout(() => {
        try { audio.pause(); } catch {}
      }, (q.clipSec || 10) * 1000);
    } catch {}
  };

  const begin = async (daily = false) => {
    setBusy(true);
    setResult(null);
    setFeedback(null);
    try {
      const s = await startQuiz({
        mode,
        difficulty,
        language: language || undefined,
        decade: decade || undefined,
        daily,
      });
      setSession(s);
      setQIndex(0);
      const first = s.questions?.[0];
      if (first) {
        await startQuestion(s.id, first.id);
        await playClip(first);
      }
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const onAnswer = async (option) => {
    if (!session || feedback) return;
    setBusy(true);
    try {
      const q = session.questions[qIndex];
      const res = await answerQuestion(session.id, q.id, option);
      setFeedback(res);
      if (qIndex >= session.questions.length - 1) {
        const done = await finishQuiz(session.id);
        setResult(done);
        setSession(null);
      }
    } catch (err) {
      triggerToast?.(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const nextQ = async () => {
    if (!session) return;
    const next = qIndex + 1;
    setFeedback(null);
    setQIndex(next);
    const q = session.questions[next];
    if (q) {
      await startQuestion(session.id, q.id);
      await playClip(q);
    }
  };

  const shareResult = async () => {
    const text = `I scored ${result?.score || 0} on Dobby Music ${result?.shareCard?.subtitle || 'Quiz'}!`;
    try {
      if (navigator.share) await navigator.share({ title: 'Dobby Music Quiz', text });
      else {
        await navigator.clipboard.writeText(text);
        triggerToast?.('Result copied');
      }
    } catch {}
  };

  const q = session?.questions?.[qIndex];

  return (
    <div className="view-content games-view glass-panel">
      <header className="plans-hero">
        <button type="button" className="sp-chip" onClick={() => setActiveView('home')}><X size={16} /> Close</button>
        <h1><Gamepad2 size={22} color="#FF6B00" /> Music Quiz & Challenges</h1>
        <p>Guess the Song, Finish the Lyric, Name the Movie — server-validated scores with streak bonuses.</p>
      </header>

      {!session && !result && (
        <section className="games-setup">
          <label>
            Game
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="guess_song">Guess the Song</option>
              <option value="finish_lyric">Finish the Lyric</option>
              <option value="name_movie">Name the Movie</option>
              <option value="mixed">Mixed</option>
            </select>
          </label>
          <label>
            Difficulty
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="easy">Easy (15s)</option>
              <option value="medium">Medium (10s)</option>
              <option value="hard">Hard (5s)</option>
            </select>
          </label>
          <label>
            Language
            <select value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="">Any</option>
              <option value="tamil">Tamil</option>
              <option value="hindi">Hindi</option>
              <option value="telugu">Telugu</option>
            </select>
          </label>
          <label>
            Decade
            <select value={decade} onChange={(e) => setDecade(e.target.value)}>
              <option value="">Any</option>
              <option value="2000s">2000s</option>
              <option value="2010s">2010s</option>
              <option value="2020s">2020s</option>
            </select>
          </label>
          <div className="plans-actions">
            <button type="button" className="plan-cta" disabled={busy} onClick={() => begin(false)}>
              {busy ? <Loader2 className="spin" size={16} /> : null} Play
            </button>
            <button type="button" className="sp-chip active" disabled={busy} onClick={() => begin(true)}>
              Daily Challenge
            </button>
          </div>
        </section>
      )}

      {session && q && (
        <section className="game-play">
          <div className="game-q-meta">
            Question {qIndex + 1}/{session.questions.length} · {q.clipSec}s clip · {q.timeLimitSec}s timer
          </div>
          <h2>{q.prompt}</h2>
          <button type="button" className="sp-chip" onClick={() => playClip(q)}>Replay clip</button>
          <div className="game-options">
            {q.options.map((opt) => (
              <button
                key={opt}
                type="button"
                className="game-option"
                disabled={busy || !!feedback}
                onClick={() => onAnswer(opt)}
              >
                {opt}
              </button>
            ))}
          </div>
          {feedback && (
            <div className={`game-feedback ${feedback.correct ? 'ok' : 'bad'}`}>
              {feedback.timedOut ? 'Time up! ' : ''}
              {feedback.correct ? `Correct! +${feedback.gained}` : `Answer: ${feedback.correctAnswer}`}
              {' · '}Score {feedback.score}
              {qIndex < session.questions.length - 1 && (
                <button type="button" className="sp-chip" onClick={nextQ}>Next</button>
              )}
            </div>
          )}
        </section>
      )}

      {result && (
        <section className="game-result">
          <h2>Score: {result.score}</h2>
          <p>Badges: {(result.badges || []).join(', ') || '—'}</p>
          <div className="share-card glass-panel">
            <strong>{result.shareCard?.title}</strong>
            <span>{result.shareCard?.subtitle}</span>
            <em>{result.shareCard?.name} · {result.shareCard?.score} pts</em>
          </div>
          <button type="button" className="sp-chip" onClick={shareResult}><Share2 size={14} /> Challenge a friend</button>
          <button type="button" className="plan-cta" onClick={() => { setResult(null); }}>Play again</button>
        </section>
      )}

      <section className="game-leaderboard">
        <h2><Trophy size={16} /> Leaderboard</h2>
        <div className="family-tabs">
          {['daily', 'weekly', 'global'].map((s) => (
            <button key={s} type="button" className={`sp-chip ${scope === s ? 'active' : ''}`} onClick={() => setScope(s)}>
              {s}
            </button>
          ))}
        </div>
        <ol>
          {board.map((row) => (
            <li key={`${row.userId}-${row.rank}`}>
              #{row.rank} {row.name} — {row.score}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
