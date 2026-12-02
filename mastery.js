export const masteryKey = 'grammar-atelier-mastery-v1';
const intervals = [1, 3, 7, 14, 30];
export function recordAttempt(previous, correct, now = Date.now()) {
  const old = previous && typeof previous === 'object' ? previous : {};
  const streak = correct ? Math.min(5, (Number(old.streak) || 0) + 1) : 0;
  return { attempts: (Number(old.attempts) || 0) + 1, correct: (Number(old.correct) || 0) + Number(correct), streak, last: now, due: now + (correct ? intervals[streak - 1] : 0) * 86400000 };
}
export function reviewQueue(lessons, records, now = Date.now()) {
  const priority = (lesson) => { const r = records[lesson.id]; return !r ? 2 : r.due <= now ? (r.streak ? 1 : 0) : 3; };
  return [...lessons].sort((a, b) => priority(a) - priority(b) || (records[a.id]?.due ?? 0) - (records[b.id]?.due ?? 0) || a.id.localeCompare(b.id));
}
export function summary(lessons, records, now = Date.now()) {
  const practiced = lessons.filter((lesson) => records[lesson.id]?.attempts).length;
  const due = lessons.filter((lesson) => records[lesson.id]?.attempts && records[lesson.id].due <= now).length;
  const stable = lessons.filter((lesson) => records[lesson.id]?.streak >= 3).length;
  return { practiced, due, stable };
}
