import { masteryKey, recordAttempt, reviewQueue, summary } from './mastery.js';
const elements = Object.fromEntries(['search', 'categories', 'lesson-list', 'empty', 'result-count', 'hero-count', 'lesson-index', 'lesson-category', 'lesson-title', 'explanation', 'example-text', 'copy-example', 'practice-form', 'prompt', 'answer-fields', 'feedback', 'practice-status', 'prev', 'next', 'reveal', 'progress-count', 'progress-bar', 'review-status', 'review-next'].map((id) => [id, document.getElementById(id)]));
const storageKey = 'grammar-atelier-phase1-v1';
let data;
let selectedCategory = 'すべて';
let selectedId;
let progress = readProgress();
let mastery = (() => { try { const value = JSON.parse(localStorage.getItem(masteryKey)); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } })();
function saveMastery() { try { localStorage.setItem(masteryKey, JSON.stringify(mastery)); } catch { /* 学習は続行できます */ } }
function renderReview() { const s = summary(data.lessons, mastery); elements['review-status'].textContent = `練習済み ${s.practiced} / ${data.lessons.length} · 復習待ち ${s.due} · 3回連続正解 ${s.stable}`; }

function readProgress() {
  try { const value = JSON.parse(localStorage.getItem(storageKey)); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
  catch { return {}; }
}
function saveProgress() { try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch { /* Storage can be unavailable. Practice still works. */ } }
function normalize(text) { return text.normalize('NFKC').trim().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/[.!?]+$/, '').toLocaleLowerCase('en'); }
function filteredLessons() {
  const query = elements.search.value.trim().toLocaleLowerCase();
  return data.lessons.filter((lesson) => (selectedCategory === 'すべて' || lesson.category === selectedCategory) && (!query || [lesson.title, lesson.explanation, lesson.example, lesson.category].some((value) => value.toLocaleLowerCase().includes(query))));
}
function renderCategories() {
  elements.categories.replaceChildren();
  for (const category of ['すべて', ...data.categories]) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = category;
    button.className = `category-chip${category === selectedCategory ? ' active' : ''}`;
    button.setAttribute('aria-pressed', String(category === selectedCategory));
    button.addEventListener('click', () => { selectedCategory = category; renderCategories(); renderList(); });
    elements.categories.append(button);
  }
}
function renderList() {
  const lessons = filteredLessons();
  elements['result-count'].textContent = `${lessons.length} 件`;
  elements.empty.hidden = lessons.length > 0;
  elements['lesson-list'].replaceChildren();
  for (const lesson of lessons) {
    const button = document.createElement('button');
    button.type = 'button'; button.className = `lesson-row${lesson.id === selectedId ? ' selected' : ''}`;
    button.setAttribute('aria-current', lesson.id === selectedId ? 'true' : 'false');
    const number = document.createElement('span'); number.className = 'row-number'; number.textContent = lesson.id.slice(1);
    const label = document.createElement('span'); label.textContent = lesson.title;
    const done = document.createElement('span'); done.className = 'row-done'; done.textContent = progress[lesson.id] ? '✓' : '·'; done.setAttribute('aria-label', progress[lesson.id] ? '正解済み' : '未正解');
    button.append(number, label, done);
    button.addEventListener('click', () => selectLesson(lesson.id));
    elements['lesson-list'].append(button);
  }
}
function selectLesson(id) {
  const lesson = data.lessons.find((item) => item.id === id);
  if (!lesson) return;
  selectedId = id;
  history.replaceState(null, '', `#${id}`);
  elements['lesson-index'].textContent = `LESSON ${lesson.id.slice(1)} / ${data.lessons.length}`;
  elements['lesson-category'].textContent = lesson.category;
  elements['lesson-title'].textContent = lesson.title;
  elements.explanation.textContent = lesson.explanation;
  elements['example-text'].textContent = lesson.example;
  elements['practice-status'].textContent = progress[id] ? '正解済み' : '未正解';
  elements.prompt.textContent = lesson.prompt;
  elements['answer-fields'].replaceChildren();
  for (const [index] of lesson.answers.entries()) {
    const label = document.createElement('label'); label.textContent = `空欄 ${index + 1}`;
    const input = document.createElement('input'); input.type = 'text'; input.autocomplete = 'off'; input.spellcheck = false; input.required = true; input.setAttribute('aria-label', `空欄 ${index + 1} の答え`);
    label.append(input); elements['answer-fields'].append(label);
  }
  elements.feedback.hidden = true; elements.feedback.replaceChildren();
  const position = data.lessons.indexOf(lesson);
  elements.prev.disabled = position === 0;
  elements.next.disabled = position === data.lessons.length - 1;
  renderList();
}
function updateProgress() {
  const total = Object.keys(progress).filter((id) => data.lessons.some((lesson) => lesson.id === id) && progress[id]).length;
  elements['progress-count'].textContent = `${total} / ${data.lessons.length}`;
  elements['progress-bar'].style.width = `${(total / data.lessons.length) * 100}%`;
}
function showFeedback(message, success = false) {
  elements.feedback.textContent = message;
  elements.feedback.className = `feedback ${success ? 'success' : 'try-again'}`;
  elements.feedback.hidden = false;
}
elements['practice-form'].addEventListener('submit', (event) => {
  event.preventDefault();
  const lesson = data.lessons.find((item) => item.id === selectedId);
  const inputs = [...elements['answer-fields'].querySelectorAll('input')];
  if (inputs.some((input) => !input.value.trim())) { showFeedback('空欄を入力してから確認してください。'); inputs.find((input) => !input.value.trim())?.focus(); return; }
  const correct = inputs.every((input, index) => normalize(input.value) === normalize(lesson.answers[index]));
  mastery[selectedId] = recordAttempt(mastery[selectedId], correct); saveMastery(); renderReview();
  if (correct) {
    progress[selectedId] = true; saveProgress(); updateProgress(); renderList();
    elements['practice-status'].textContent = '正解済み'; showFeedback(`正解です。${lesson.example}`, true);
  } else { showFeedback('もう一度考えてみましょう。意味が通る別の表現でも、この段階の自動判定では不正解になる場合があります。'); }
});
elements.reveal.addEventListener('click', () => {
  const lesson = data.lessons.find((item) => item.id === selectedId);
  showFeedback(`例文の答え：${lesson.answers.join(' / ')}。${lesson.example}`);
});
elements.prev.addEventListener('click', () => selectLesson(data.lessons[data.lessons.findIndex((item) => item.id === selectedId) - 1].id));
elements.next.addEventListener('click', () => selectLesson(data.lessons[data.lessons.findIndex((item) => item.id === selectedId) + 1].id));
elements['review-next'].addEventListener('click', () => { const next = reviewQueue(data.lessons, mastery)[0]; if (next) { selectedCategory = 'すべて'; elements.search.value = ''; renderCategories(); selectLesson(next.id); document.querySelector('[data-view="grammar"]').click(); document.querySelector('.lesson').scrollIntoView({ behavior: 'smooth' }); } });
elements.search.addEventListener('input', renderList);
elements['copy-example'].addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(elements['example-text'].textContent); elements['copy-example'].textContent = 'コピーしました'; setTimeout(() => { elements['copy-example'].textContent = '例文をコピー'; }, 1700); }
  catch { elements['copy-example'].textContent = 'コピーできませんでした'; }
});
window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (data?.lessons.some((item) => item.id === id)) selectLesson(id); });

try {
  const response = await fetch('./data/grammar.json');
  if (!response.ok) throw new Error('catalog unavailable');
  data = await response.json();
  elements['hero-count'].textContent = data.lessons.length;
  renderCategories(); updateProgress(); renderReview();
  selectLesson(data.lessons.find((item) => item.id === location.hash.slice(1))?.id ?? data.lessons[0].id);
} catch {
  elements['lesson-title'].textContent = '教材を読み込めませんでした';
  elements.explanation.textContent = 'ページを再読み込みしてください。ローカルで開く場合は npm start で起動します。';
  elements['practice-form'].hidden = true;
}
