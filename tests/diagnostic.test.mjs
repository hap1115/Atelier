import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyEvidence, nextTarget, targetState, reviewStats, validManualEvidence } from '../diagnostic-state.js';
import { handleDiagnostic } from '../scripts/serve.mjs';
const data = JSON.parse(readFileSync(new URL('../data/diagnostic.json', import.meta.url)));
test('diagnostic prompts and probes map to real grammar lessons', () => {
  const catalog = JSON.parse(readFileSync(new URL('../data/grammar.json', import.meta.url)));
  const ids = new Set(catalog.lessons.map((x) => x.id));
  for (const prompt of data.open) { assert.ok(prompt.prompt); assert.ok(prompt.targets.every((id) => ids.has(id))); }
  for (const probe of data.probes) { assert.ok(ids.has(probe.target)); assert.ok(probe.prompt && probe.alternate && probe.prompt !== probe.alternate); }
});
test('unobserved is not marked weak; two distinct successful contexts can clear an issue', () => {
  let state = applyEvidence({}, [{ id: 'g052', status: 'unobserved', quote: '', note: '未使用' }], 10);
  assert.equal(targetState(state.g052), '未確認');
  state = applyEvidence(state, [{ id: 'g052', status: 'issue', quote: 'I study', note: '時制' }], 20);
  assert.equal(nextTarget(['g052'], state), 'g052');
  state = applyEvidence(state, [{ id: 'g052', status: 'correct', quote: 'have studied', note: '適切' }], 30);
  assert.equal(targetState(state.g052), '別の文脈で再確認');
  state = applyEvidence(state, [{ id: 'g052', status: 'correct', quote: 'have learned', note: '適切' }], 40);
  assert.equal(targetState(state.g052), 'いったん習得');
  assert.equal(nextTarget(['g052'], state), null);
});
test('review counts include verified judgments and retain original AI labels', () => {
  const attempts = [{ diagnosis: { evidence: [
    { id: 'g047', status: 'issue', reviewed: true },
    { id: 'g048', status: 'correct', originalStatus: 'issue', reviewed: true },
    { id: 'g052', status: 'unobserved' },
  ] } }];
  assert.deepEqual(reviewStats(attempts), { total: 3, reviewed: 2, corrected: 1 });
});
test('manual correction from unobserved requires an exact quote for positive judgments', () => {
  const english = 'When I was young, I use a notebook.';
  assert.equal(validManualEvidence(english, 'issue', 'I use a notebook'), true);
  assert.equal(validManualEvidence(english, 'correct', 'I used a notebook'), false);
  assert.equal(validManualEvidence(english, 'issue', ''), false);
  assert.equal(validManualEvidence(english, 'unobserved', ''), true);
});
test('diagnosis rejects unsupported quotations and accepts actual evidence', async () => {
  const body = { prompt: '英語で経験を書く', english: 'I have studied English since last year, and I enjoy it.', targets: ['g052'] };
  const feedback = { overview: '継続を表現できています。', evidence: [{ id: 'g052', status: 'correct', quote: 'have studied English since last year', note: '継続が適切です。' }], grammarUpgrade: '理由を追加する', vocabularyUpgrade: 'enjoyの言い換え', upgradedExample: 'I have been studying English consistently since last year.', nextStep: '別の文で試す' };
  let sent;
  const fetcher = async (_url, options) => { sent = JSON.parse(options.body); return { ok: true, json: async () => ({ usage: { input_tokens: 410, output_tokens: 135, total_tokens: 545 }, output: [{ content: [{ type: 'output_text', text: JSON.stringify(feedback) }] }] }) }; };
  assert.deepEqual(await handleDiagnostic(body, 'sk-test123456789', fetcher), { diagnosis: feedback, usage: { inputTokens: 410, outputTokens: 135, totalTokens: 545 } });
  assert.equal(sent.store, false);
  assert.match(sent.input, /判定上の注意/);
  assert.match(sent.input, /現在進行形/);
  feedback.evidence[0].quote = 'not present in the writing';
  await assert.rejects(handleDiagnostic(body, 'sk-test123456789', fetcher), /invalid_output/);
});
test('present progressive is not a failed attempt at present perfect continuity', async () => {
  const body = { prompt: '昔と今の学び方を説明してください。', english: 'I used to study with books. However, now I am using an app to study English.', targets: ['g052'] };
  const feedback = { overview: '学習方法が変わりました。', evidence: [{ id: 'g052', status: 'issue', quote: 'I am using an app', note: '現在完了ではありません。' }], grammarUpgrade: '現在完了進行形', vocabularyUpgrade: '語彙', upgradedExample: 'I am now using an app.', nextStep: '続ける' };
  const result = await handleDiagnostic(body, 'sk-test123456789', async () => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(feedback) }] }] }) }));
  assert.equal(result.diagnosis.evidence[0].status, 'unobserved');
  assert.equal(result.diagnosis.evidence[0].quote, '');
});
test('an explicit past error and subject-verb error can be reported outside selected targets', async () => {
  const body = { prompt: '以前と今の学び方', english: 'When I was in school, I use a notebook. Now my teacher make quizzes for me.', targets: ['g052'] };
  const feedback = { overview: '時制と一致を確認します。', evidence: [
    { id: 'g052', status: 'unobserved', quote: '', note: '未使用' },
    { id: 'g048', status: 'issue', quote: 'When I was in school, I use a notebook', note: '過去の出来事なので used。' },
    { id: 'g047', status: 'issue', quote: 'my teacher make quizzes', note: '三単現の makes。' },
  ], grammarUpgrade: 'I used a notebook.', vocabularyUpgrade: '教材', upgradedExample: 'When I was in school, I used a notebook.', nextStep: '過去形を使って書き直す。' };
  const fetcher = async () => ({ ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(feedback) }] }] }) });
  assert.deepEqual((await handleDiagnostic(body, 'sk-test123456789', fetcher)).diagnosis, feedback);
  feedback.evidence[2].quote = 'a phrase absent from the writing';
  await assert.rejects(handleDiagnostic(body, 'sk-test123456789', fetcher), /invalid_output/);
  feedback.evidence[2].quote = 'my teacher make quizzes'; feedback.evidence[2].status = 'unobserved';
  await assert.rejects(handleDiagnostic(body, 'sk-test123456789', fetcher), /invalid_output/);
});
test('independent grammar guidance covers registered lessons and avoids absolute tense assumptions', () => {
  const guide = JSON.parse(readFileSync(new URL('../data/diagnostic-guidance.json', import.meta.url)));
  const catalog = JSON.parse(readFileSync(new URL('../data/grammar.json', import.meta.url)));
  const ids = new Set(catalog.lessons.map((x) => x.id));
  assert.ok(Object.keys(guide.targets).length >= 30);
  assert.ok(Object.keys(guide.targets).every((id) => ids.has(id)));
  assert.match(guide.targets.g052, /失敗ではない/);
  assert.match(guide.targets.g113, /必須にしない/);
  assert.match(catalog.lessons.find((x) => x.id === 'g048').explanation, /現在への影響/);
});
