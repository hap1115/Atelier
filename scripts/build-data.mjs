import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const lines = readFileSync(resolve(root, 'data/grammar.psv'), 'utf8').trim().split(/\r?\n/);
const categories = [...new Set(lines.map((line) => line.split('|')[0]))];
const lessons = lines.map((line, index) => {
  const parts = line.split('|');
  if (parts.length !== 6) throw new Error(`Row ${index + 1}: expected six fields`);
  const [category, title, explanation, example, prompt, answer] = parts.map((part) => part.trim());
  if (parts.some((part) => !part.trim())) throw new Error(`Row ${index + 1}: empty field`);
  const answers = answer.split(' / ');
  const blanks = prompt.match(/___/g)?.length ?? 0;
  if (blanks !== answers.length) throw new Error(`Row ${index + 1}: ${blanks} blanks but ${answers.length} answers`);
  let cursor = 0;
  const reconstructed = prompt.replace(/___/g, () => answers[cursor++]);
  if (reconstructed !== example) throw new Error(`Row ${index + 1}: example does not match cloze answer`);
  return { id: `g${String(index + 1).padStart(3, '0')}`, category, title, explanation, example, prompt, answers };
});

if (lessons.length !== 150 || categories.length !== 10) throw new Error('Expected 150 lessons in 10 categories');
if (categories.some((category) => lessons.filter((lesson) => lesson.category === category).length !== 15)) {
  throw new Error('Expected 15 lessons in each category');
}
if (new Set(lessons.map((lesson) => lesson.title)).size !== lessons.length) throw new Error('Duplicate lesson title');
writeFileSync(resolve(root, 'data/grammar.json'), `${JSON.stringify({ version: 1, categories, lessons }, null, 2)}\n`);
console.log(`Validated ${lessons.length} lessons in ${categories.length} categories.`);
