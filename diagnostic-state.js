export const diagnosticKey = 'grammar-atelier-diagnostic-v1';
export function validManualEvidence(english, status, quote) {
  return status === 'unobserved' || typeof quote === 'string' && quote.length > 0 && typeof english === 'string' && english.includes(quote);
}
export function reviewStats(attempts) {
  const evidence = attempts.flatMap((attempt) => attempt.diagnosis?.evidence ?? []);
  const reviewed = evidence.filter((item) => item.reviewed);
  return { total: evidence.length, reviewed: reviewed.length, corrected: reviewed.filter((item) => item.originalStatus && item.originalStatus !== item.status).length };
}
export function applyEvidence(previous = {}, evidence, at = Date.now()) {
  const next = { ...previous };
  for (const item of evidence) {
    const old = next[item.id] ?? { correct: 0, issues: 0, streak: 0, status: 'unobserved' };
    const correct = old.correct + Number(item.status === 'correct');
    const issues = old.issues + Number(item.status === 'issue');
    const streak = item.status === 'correct' ? (old.streak ?? 0) + 1 : item.status === 'issue' ? 0 : (old.streak ?? 0);
    next[item.id] = { correct, issues, streak, status: item.status === 'unobserved' ? old.status : item.status, last: at, quote: item.quote || old.quote, note: item.note || old.note };
  }
  return next;
}
export function nextTarget(targets, state) {
  return targets.find((id) => state[id]?.status === 'issue') ?? targets.find((id) => !state[id] || state[id].status === 'unobserved') ?? targets.find((id) => (state[id]?.streak ?? 0) < 2) ?? null;
}
export function targetState(record) {
  if (!record || record.status === 'unobserved') return '未確認';
  if (record.status === 'issue') return '重点練習';
  return record.streak >= 2 ? 'いったん習得' : '別の文脈で再確認';
}
