const $ = (id) => document.getElementById(id);
const views = ['diagnostic', 'grammar', 'writing', 'essay', 'history', 'settings'];
const historyKey = 'grammar-atelier-writing-v1';
let prompts = [];
let history = readHistory();
let localServer = false;
let essays = [];
function readHistory() { try { const value = JSON.parse(localStorage.getItem(historyKey)); return Array.isArray(value) ? value : []; } catch { return []; } }
function switchView(name) {
  if (!views.includes(name)) return;
  for (const view of views) $(`${view}-view`).hidden = view !== name;
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-current', button.dataset.view === name ? 'page' : 'false');
  if (name === 'history') renderHistory();
  if (name === 'settings') loadSettings();
}
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
try {
  const response = await fetch('./data/writing.json');
  prompts = await response.json();
  for (const prompt of prompts) {
    const option = document.createElement('option'); option.value = prompt.id; option.textContent = `${prompt.id.toUpperCase()} · ${prompt.focus}`; $('writing-prompt').append(option);
  }
  showPrompt();
} catch { $('writing-feedback').textContent = '英作文のお題を読み込めませんでした。'; }
function selectedPrompt() { return prompts.find((prompt) => prompt.id === $('writing-prompt').value); }
function showPrompt() {
  const prompt = selectedPrompt(); if (!prompt) return;
  $('writing-focus').textContent = `重点文法：${prompt.focus}`;
  $('writing-japanese').textContent = prompt.japanese;
  $('writing-answer').value = '';
  $('sample-answer').hidden = true;
  $('writing-feedback').textContent = '英文を入力して添削を押してください。';
}
$('writing-prompt').addEventListener('change', showPrompt);
try {
  const response = await fetch('./data/essay.json'); if (!response.ok) throw new Error();
  essays = await response.json();
  for (const item of essays) { const option = document.createElement('option'); option.value = item.id; option.textContent = item.title; $('essay-prompt').append(option); }
  showEssay();
} catch { $('essay-feedback').textContent = '応用英作文のお題を読み込めませんでした。'; }
function currentEssay() { return essays.find((item) => item.id === $('essay-prompt').value); }
function showEssay() { const item = currentEssay(); if (!item) return; $('essay-question').textContent = item.question; $('essay-points').textContent = `意識する点：${item.points.join('・')}`; $('essay-answer').value = ''; $('essay-count').textContent = '0語'; $('essay-feedback').textContent = '30語以上で添削できます。'; }
$('essay-prompt').addEventListener('change', showEssay);
$('essay-answer').addEventListener('input', () => { const value = $('essay-answer').value.trim(); $('essay-count').textContent = `${value ? value.split(/\s+/).length : 0}語`; });
$('essay-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const item = currentEssay(); const english = $('essay-answer').value.trim(); if (!item) return;
  if (english.split(/\s+/).length < 30) { $('essay-feedback').textContent = '30語以上で入力してください。'; return; }
  if (!localServer) { $('essay-feedback').textContent = 'AI添削はダウンロードしたローカル版で使えます。'; return; }
  $('essay-submit').disabled = true; $('essay-feedback').textContent = '添削中です…';
  try {
    const response = await fetch('/api/grade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'essay', japanese: item.question, focus: item.points.join('・'), english }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error === 'key_not_configured' ? '設定画面でAPIキーを登録してください。' : result.error === 'invalid_key' ? 'APIキーが認証されませんでした。' : '添削できませんでした。入力とAPIの接続を確認してください。');
    renderEssayFeedback($('essay-feedback'), result.feedback);
    history.unshift({ id: crypto.randomUUID(), date: new Date().toISOString(), mode: 'essay', promptId: item.id, japanese: item.question, english, feedback: result.feedback });
    history = history.slice(0, 200);
    try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch { $('essay-feedback').append(document.createTextNode(' 履歴を保存できませんでした。')); }
  } catch (error) { $('essay-feedback').textContent = error.message; }
  finally { $('essay-submit').disabled = false; }
});
function renderEssayFeedback(container, value) {
  container.replaceChildren();
  const lines = [`課題への回答：${value.task}/4`, `構成：${value.structure}/4`, `表現・正確さ：${value.language}/4`, `論証の精度：${value.precision}/4`, `良かった点：${value.strengths.join(' / ')}`, `優先して直す点：${value.priorities.join(' / ')}`, `改善例：${value.revisedExample}`, `次の一歩：${value.nextStep}`];
  for (const line of lines) { const p = document.createElement('p'); p.textContent = line; container.append(p); }
}
$('show-sample').addEventListener('click', () => { $('sample-answer').textContent = `例文：${selectedPrompt().sample}（別の正しい表現もあります）`; $('sample-answer').hidden = false; });
$('writing-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const prompt = selectedPrompt(); const english = $('writing-answer').value.trim();
  if (!prompt || !english) return;
  if (!localServer) { $('writing-feedback').textContent = 'AI添削はローカル起動時のみ使えます。GitHubからダウンロードし、npm startで起動してください。'; return; }
  $('grade-button').disabled = true; $('writing-feedback').textContent = '添削中です…';
  try {
    const response = await fetch('/api/grade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ japanese: prompt.japanese, focus: prompt.focus, english }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error === 'key_not_configured' ? '設定画面でAPIキーを登録してください。' : result.error === 'invalid_key' ? 'APIキーが認証されませんでした。設定画面で確認してください。' : '添削に失敗しました。接続とAPIの利用状況を確認してください。');
    const feedback = result.feedback;
    renderFeedback(feedback);
    history.unshift({ id: crypto.randomUUID(), date: new Date().toISOString(), promptId: prompt.id, japanese: prompt.japanese, english, feedback });
    history = history.slice(0, 200);
    try { localStorage.setItem(historyKey, JSON.stringify(history)); } catch { $('writing-feedback').append(document.createTextNode(' 履歴を保存できませんでした。')); }
  } catch (error) { $('writing-feedback').textContent = error.message; }
  finally { $('grade-button').disabled = false; }
});
function renderFeedback(value) {
  const result = $('writing-feedback'); result.replaceChildren();
  const lines = [
    `意味：${value.meaning ? '伝わっています' : '確認が必要です'}`,
    `文法：${{ correct: '正確', minor_errors: '小さな修正あり', needs_revision: '修正が必要' }[value.accuracy] ?? '確認中'}`,
    `修正例：${value.correction}`, `解説：${value.explanation}`,
    ...(Array.isArray(value.alternatives) && value.alternatives.length ? [`別の表現：${value.alternatives.join(' / ')}`] : []),
    `次に意識すること：${value.nextStep}`,
  ];
  for (const line of lines) { const p = document.createElement('p'); p.textContent = line; result.append(p); }
}
function renderHistory() {
  const list = $('history-list'); list.replaceChildren();
  if (!history.length) { list.textContent = 'まだ添削履歴はありません。'; return; }
  for (const item of history) {
    const card = document.createElement('article'); card.className = 'history-card';
    const heading = document.createElement('h2'); heading.textContent = `${new Date(item.date).toLocaleString('ja-JP')} · ${item.promptId}`;
    const answer = document.createElement('p'); answer.textContent = `${item.japanese} → ${item.english}`;
    if (item.mode === 'essay') { card.append(heading, answer); const feedback = document.createElement('div'); renderEssayFeedback(feedback, item.feedback); card.append(feedback); list.append(card); continue; }
    const details = document.createElement('p');
    const labels = { correct: '正確', minor_errors: '小さな修正あり', needs_revision: '修正が必要' };
    details.textContent = `意味：${item.feedback.meaning ? '伝わっています' : '確認が必要です'} / 文法：${labels[item.feedback.accuracy] ?? '確認中'}`;
    const correction = document.createElement('p'); correction.textContent = `修正例：${item.feedback.correction}`;
    const explanation = document.createElement('p'); explanation.textContent = `解説：${item.feedback.explanation}`;
    const next = document.createElement('p'); next.textContent = `次に意識すること：${item.feedback.nextStep}`;
    card.append(heading, answer, details, correction, explanation, next); list.append(card);
  }
}
$('export-history').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'grammar-atelier-history.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
async function loadSettings() {
  try {
    const response = await fetch('/api/settings'); if (!response.ok) throw new Error();
    const state = await response.json(); localServer = true;
    $('key-status').textContent = state.configured ? 'APIキーは登録済みです。' : 'APIキーは未登録です。';
  } catch {
    localServer = false; $('key-status').textContent = '公開ページではAPIキーを登録できません。ダウンロードしてローカルで起動してください。';
    $('api-key').disabled = true; $('key-form').querySelector('button[type=submit]').disabled = true; $('delete-key').disabled = true;
  }
}
await loadSettings();
$('key-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const apiKey = $('api-key').value.trim();
  try {
    const response = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey }) });
    if (!response.ok) throw new Error('キーの形式を確認してください。');
    $('api-key').value = ''; $('key-message').textContent = '保存しました。'; await loadSettings();
  } catch (error) { $('key-message').textContent = error.message; }
});
$('delete-key').addEventListener('click', async () => { await fetch('/api/settings', { method: 'DELETE' }); $('key-message').textContent = 'キーを削除しました。'; await loadSettings(); });
async function checkUpdate() {
  try {
    const [local, remote] = await Promise.all([fetch('./package.json').then((r) => r.json()), fetch('https://raw.githubusercontent.com/hap1115/Atelier/main/package.json', { cache: 'no-store' }).then((r) => r.json())]);
    $('local-version').textContent = local.version; $('remote-version').textContent = remote.version;
    const a = local.version.split('.').map(Number); const b = remote.version.split('.').map(Number);
    const newer = b.findIndex((n, i) => n !== a[i]);
    $('update-message').textContent = newer >= 0 && b[newer] > a[newer] ? '新しいバージョンがあります。最新版をダウンロードしてください。' : '最新版です。';
  } catch { $('update-message').textContent = '更新を確認できませんでした。ネットワーク接続を確認してください。'; }
}
$('check-update').addEventListener('click', checkUpdate);
fetch('./package.json').then((r) => r.json()).then((data) => { $('local-version').textContent = data.version; }).catch(() => { $('local-version').textContent = '不明'; });
