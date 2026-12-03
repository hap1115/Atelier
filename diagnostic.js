import { diagnosticKey, applyEvidence, nextTarget, targetState, reviewStats, validManualEvidence } from './diagnostic-state.js';
const $ = (id) => document.getElementById(id);
const labels = { correct: '正しく使えた', issue: '使い方を確認', unobserved: '今回は未確認' };
let data;
let names = {};
let state = (() => { try { const value = JSON.parse(localStorage.getItem(diagnosticKey)); return value && typeof value === 'object' && value.records && Array.isArray(value.attempts) ? value : { records: {}, attempts: [] }; } catch { return { records: {}, attempts: [] }; } })();
function allPrompts() { return [...data.open.map((x) => ({ ...x, key: x.id })), ...data.probes.flatMap((x) => [0, 1].map((variant) => ({ key: `${x.target}-${variant}`, prompt: variant ? x.alternate : x.prompt, title: `${names[x.target] ?? x.target} · 練習${variant + 1}`, targets: [x.target] })))]; }
function selected() { return allPrompts().find((x) => x.key === $('diagnostic-prompt').value); }
function renderPrompt() { const p = selected(); if (!p) return; $('diagnostic-question').textContent = p.prompt; $('diagnostic-focus').textContent = p.targets.length === 1 ? `確認する文法：${names[p.targets[0]]}` : '自由に書いてください。指定文法を使わなくても減点しません。'; $('diagnostic-answer').value = ''; $('diagnostic-count').textContent = '0語'; }
function renderMap() {
  const map = $('diagnostic-map'); map.replaceChildren();
  for (const id of data.probes.map((x) => x.target)) {
    const item = state.records[id]; const line = document.createElement('p');
    line.textContent = `${names[id]}：${targetState(item)} `;
    const link = document.createElement('button'); link.type = 'button'; link.className = 'quiet-button'; link.textContent = '文法を確認';
    link.addEventListener('click', () => { document.querySelector('[data-view="grammar"]').click(); location.hash = id; });
    line.append(link); map.append(line);
  }
}
function renderUsage() {
  const totals = state.attempts.reduce((sum, attempt) => {
    if (attempt.usage) { sum.calls++; sum.input += attempt.usage.inputTokens; sum.output += attempt.usage.outputTokens; }
    return sum;
  }, { calls: 0, input: 0, output: 0 });
  $('diagnostic-usage').textContent = totals.calls ? `記録済みの診断 ${totals.calls} 回：入力 ${totals.input.toLocaleString()} / 出力 ${totals.output.toLocaleString()} トークン。料金はご自身のAPI利用明細で確認してください。` : '診断後にAPI使用量を表示します。';
  const review = reviewStats(state.attempts);
  $('diagnostic-review').textContent = `判定の確認：${review.reviewed} / ${review.total} 件、修正 ${review.corrected} 件。未確認の判定は精度の計算に含めません。`;
}
function renderResult(diagnosis) {
  const result = $('diagnostic-result'); result.replaceChildren();
  const add = (text) => { const p = document.createElement('p'); p.textContent = text; result.append(p); };
  add(diagnosis.overview);
  for (const item of diagnosis.evidence) {
    const p = document.createElement('p'); p.textContent = `${names[item.id]}：${labels[item.status]}${item.quote ? `「${item.quote}」` : ''}。${item.note} `;
    const label = document.createElement('label'); label.textContent = '判定を修正 '; label.className = 'diagnostic-override';
    const select = document.createElement('select'); select.setAttribute('aria-label', `${names[item.id]}の判定を修正`);
    const quoteInput = document.createElement('input'); quoteInput.type = 'text'; quoteInput.placeholder = '原文から該当箇所を入力'; quoteInput.setAttribute('aria-label', `${names[item.id]}の原文の該当箇所`);
    if (!item.quote) { label.append(quoteInput); }
    for (const [value, caption] of Object.entries(labels)) {
      const option = document.createElement('option'); option.value = value; option.textContent = caption; option.selected = value === item.status; select.append(option);
    }
    select.addEventListener('change', () => {
      const quote = item.quote || quoteInput.value.trim();
      if (!validManualEvidence(state.attempts[0]?.english, select.value, quote)) {
        $('diagnostic-review').textContent = '判定を変更するには、原文から該当箇所を正確に入力してください。';
        select.value = item.status; return;
      }
      if (!item.originalStatus) item.originalStatus = item.status;
      item.status = select.value; item.reviewed = true;
      item.note = '学習者が判定を修正しました。';
      item.quote = item.status === 'unobserved' ? '' : quote;
      state.records = rebuildRecords(state.attempts);
      try { localStorage.setItem(diagnosticKey, JSON.stringify(state)); } catch { /* 表示は継続 */ }
      renderResult(diagnosis);
    });
    label.append(select); p.append(label); result.append(p);
    if (!item.reviewed) {
      const confirm = document.createElement('button'); confirm.type = 'button'; confirm.className = 'quiet-button'; confirm.textContent = 'この判定は妥当';
      confirm.addEventListener('click', () => { item.reviewed = true; try { localStorage.setItem(diagnosticKey, JSON.stringify(state)); } catch { /* 表示は継続 */ } renderResult(diagnosis); });
      p.append(confirm);
    } else { p.append(' 確認済み'); }
  }
  const priority = diagnosis.evidence.find((item) => item.status === 'issue');
  if (priority) add(`優先する練習：${names[priority.id]}（実際の英文から確認された項目）`);
  if (diagnosis.evidence.some((item) => item.originalStatus && item.originalStatus !== item.status)) add('判定を修正したため、以下のAI提案には修正前の内容が残る場合があります。');
  add(`AIの文法改善案：${diagnosis.grammarUpgrade}`);
  add(`語彙・表現：${diagnosis.vocabularyUpgrade}`);
  add(`一段上げた表現例：${diagnosis.upgradedExample}`);
  add(`次の一歩：${diagnosis.nextStep}`);
  $('diagnostic-next').hidden = !nextTarget(data.probes.map((x) => x.target), state.records);
  renderMap(); renderUsage();
}
function rebuildRecords(attempts) {
  let records = {};
  for (const attempt of [...attempts].reverse()) {
    const updated = applyEvidence(records, attempt.diagnosis.evidence, Date.parse(attempt.date));
    for (const item of attempt.diagnosis.evidence) {
      if (item.status === 'unobserved') continue;
      const old = records[item.id];
      if (old?.lastPrompt === attempt.promptId && old.status === 'correct' && item.status === 'correct') updated[item.id].streak = old.streak ?? 1;
      updated[item.id].lastPrompt = attempt.promptId;
    }
    records = updated;
  }
  return records;
}
try {
  const [a, b] = await Promise.all([fetch('./data/diagnostic.json'), fetch('./data/grammar.json')]);
  if (!a.ok || !b.ok) throw new Error();
  data = await a.json(); const catalog = await b.json();
  names = Object.fromEntries(catalog.lessons.map((x) => [x.id, x.title]));
  for (const p of allPrompts()) { const option = document.createElement('option'); option.value = p.key; option.textContent = p.title; $('diagnostic-prompt').append(option); }
  renderPrompt(); renderMap(); renderUsage();
  $('diagnostic-next').hidden = !nextTarget(data.probes.map((x) => x.target), state.records);
  if (state.attempts.length) renderResult(state.attempts[0].diagnosis);
} catch { $('diagnostic-result').textContent = '診断教材を読み込めませんでした。'; }
$('diagnostic-prompt').addEventListener('change', renderPrompt);
$('diagnostic-answer').addEventListener('input', () => { const value = $('diagnostic-answer').value.trim(); $('diagnostic-count').textContent = `${value ? value.split(/\s+/).length : 0}語`; });
$('diagnostic-next').addEventListener('click', () => {
  const id = nextTarget(data.probes.map((x) => x.target), state.records); if (!id) return;
  const last = state.records[id]?.lastPrompt;
  $('diagnostic-prompt').value = `${id}-${last === `${id}-0` ? 1 : 0}`;
  renderPrompt(); $('diagnostic-answer').focus();
});
$('diagnostic-form').addEventListener('submit', async (event) => {
  event.preventDefault(); const p = selected(); const english = $('diagnostic-answer').value.trim(); if (!p) return;
  const count = english.split(/\s+/).length;
  if (count < (p.targets.length > 1 ? 30 : 8)) { $('diagnostic-result').textContent = p.targets.length > 1 ? '最初の診断は30語以上で書いてください。' : '練習のお題は8語以上で書いてください。'; return; }
  if (!['127.0.0.1', 'localhost'].includes(location.hostname)) { $('diagnostic-result').textContent = '診断はダウンロードしたローカル版で使えます。'; return; }
  $('diagnostic-submit').disabled = true; $('diagnostic-result').textContent = '文法を診断中です…';
  try {
    const response = await fetch('/api/diagnose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: p.prompt, english, targets: p.targets }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error === 'key_not_configured' ? '設定画面でAPIキーを登録してください。' : result.error === 'invalid_key' ? 'APIキーの認証に失敗しました。' : '診断に失敗しました。接続やAPIの利用状況を確認してください。');
    state.attempts = [{ date: new Date().toISOString(), promptId: p.key, prompt: p.prompt, english, diagnosis: result.diagnosis, usage: result.usage }, ...state.attempts].slice(0, 100);
    state.records = rebuildRecords(state.attempts);
    try { localStorage.setItem(diagnosticKey, JSON.stringify(state)); } catch { $('diagnostic-result').textContent = '記録を保存できませんでした。'; }
    renderResult(result.diagnosis);
  } catch (error) { $('diagnostic-result').textContent = error.message; }
  finally { $('diagnostic-submit').disabled = false; }
});
$('diagnostic-export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'grammar-atelier-diagnostic.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
