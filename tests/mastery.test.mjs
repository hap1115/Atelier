import test from 'node:test';
import assert from 'node:assert/strict';
import { recordAttempt, reviewQueue, summary } from '../mastery.js';
import { handleGrade } from '../scripts/serve.mjs';
const day = 86400000;
test('incorrect attempts become due immediately; correct streaks extend review intervals', () => {
  const lessons = [{ id: 'g001' }, { id: 'g002' }, { id: 'g003' }];
  let a = recordAttempt(undefined, true, 0);
  assert.equal(a.due, day);
  a = recordAttempt(a, true, day); assert.equal(a.due, day * 4);
  a = recordAttempt(a, true, day * 4); assert.equal(a.due, day * 11);
  const b = recordAttempt(undefined, false, day * 4);
  const records = { g001: a, g002: b };
  assert.equal(reviewQueue(lessons, records, day * 4)[0].id, 'g002');
  assert.deepEqual(summary(lessons, records, day * 4), { practiced: 2, due: 1, stable: 1 });
  assert.equal(recordAttempt(a, false, day * 5).streak, 0);
});
test('advanced writing returns four bounded rubric scores without storing API input', async () => {
  const result = { task: 3, structure: 3, language: 2, precision: 3, strengths: ['明確な主張'], priorities: ['根拠を具体化'], revisedExample: 'This may improve access.', nextStep: '理由を一つ深める' };
  let sent;
  const feedback = await handleGrade({ mode: 'essay', japanese: '大学の教育について論じてください。', focus: '根拠と反論', english: 'In my view, universities should consider different ways to evaluate learning. For example, projects can show how students apply their knowledge. However, exams still provide useful evidence of individual understanding. A balanced approach could use both.' }, 'sk-test123456789', async (_url, options) => { sent = JSON.parse(options.body); return { ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(result) }] }] }) }; });
  assert.deepEqual(feedback, result);
  assert.equal(sent.store, false);
  assert.equal(sent.text.format.name, 'essay_feedback');
});
