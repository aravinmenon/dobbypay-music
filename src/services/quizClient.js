import { apiFetch } from './authService';

export async function startQuiz(options = {}) {
  const res = await apiFetch('/quiz/start', {
    method: 'POST',
    body: JSON.stringify(options),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not start quiz');
  return data.session;
}

export async function startQuestion(sessionId, questionId) {
  const res = await apiFetch('/quiz/question/start', {
    method: 'POST',
    body: JSON.stringify({ sessionId, questionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Timer failed');
  return data;
}

export async function answerQuestion(sessionId, questionId, answer) {
  const res = await apiFetch('/quiz/answer', {
    method: 'POST',
    body: JSON.stringify({ sessionId, questionId, answer }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Answer failed');
  return data;
}

export async function finishQuiz(sessionId) {
  const res = await apiFetch('/quiz/finish', {
    method: 'POST',
    body: JSON.stringify({ sessionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Finish failed');
  return data;
}

export async function fetchLeaderboard(scope = 'daily') {
  const res = await apiFetch(`/quiz/leaderboard?scope=${encodeURIComponent(scope)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Leaderboard failed');
  return data;
}
