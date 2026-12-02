import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const data = JSON.parse(readFileSync(new URL('../data/grammar.json', import.meta.url)));
test('all 150 lessons are individually searchable and have valid exercises', () => {
  assert.equal(data.lessons.length, 150);
  assert.equal(data.categories.length, 10);
  for (const category of data.categories) assert.equal(data.lessons.filter((lesson) => lesson.category === category).length, 15);
  for (const lesson of data.lessons) {
    assert.match(lesson.id, /^g\d{3}$/);
    assert.ok(lesson.title && lesson.explanation);
    let i = 0;
    assert.equal(lesson.prompt.replace(/___/g, () => lesson.answers[i++]), lesson.example);
    assert.equal(i, lesson.answers.length);
  }
});
