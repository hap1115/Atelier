import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request as httpRequest } from 'node:http';
import { createApp } from '../scripts/serve.mjs';

const feedback = { meaning: true, accuracy: 'correct', correction: 'I have studied English since last year.', explanation: '現在完了と since が適切です。', alternatives: [], nextStep: '別の文も作る' };
function send(port, path, { method = 'GET', body, host = 'localhost:4173', origin } = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ hostname: '127.0.0.1', port, path, method, headers: { Host: host, ...(origin ? { Origin: origin } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) } }, async (res) => {
      let text = ''; for await (const chunk of res) text += chunk;
      resolve({ status: res.statusCode, data: JSON.parse(text) });
    });
    req.on('error', reject); req.end(body ? JSON.stringify(body) : undefined);
  });
}
test('local settings stay private, grading uses configured key, and cross-origin requests are blocked', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'atelier-test-'));
  let actualRequest;
  const app = createApp({ settingsFile: join(dir, '.local/settings.json'), fetcher: async (_url, options) => {
    actualRequest = options;
    return { ok: true, json: async () => ({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(feedback) }] }] }) };
  } });
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  const port = app.address().port;
  try {
    assert.deepEqual((await send(port, '/api/settings')).data, { configured: false });
    assert.equal((await send(port, '/api/grade', { method: 'POST', body: { japanese: 'a', focus: 'b', english: 'c' } })).status, 503);
    assert.equal((await send(port, '/api/settings', { method: 'POST', origin: 'https://other.example', body: { apiKey: 'sk-validtestkey123' } })).status, 403);
    assert.equal((await send(port, '/api/settings', { host: 'other.example' })).status, 403);
    assert.equal((await send(port, '/api/settings', { method: 'POST', body: { apiKey: 'sk-validtestkey123' } })).status, 200);
    assert.equal((await send(port, '/api/settings')).data.configured, true);
    assert.equal((await send(port, '/.local/settings.json')).status, 404);
    assert.equal((await send(port, '/package.json')).data.version, '0.5.0');
    assert.equal((await stat(join(dir, '.local/settings.json'))).mode & 0o777, 0o600);
    assert.deepEqual(JSON.parse(await readFile(join(dir, '.local/settings.json'), 'utf8')), { apiKey: 'sk-validtestkey123' });
    const result = await send(port, '/api/grade', { method: 'POST', body: { japanese: '私は昨年から英語を勉強しています。', focus: '現在完了', english: 'I have studied English since last year.' } });
    assert.equal(result.status, 200); assert.deepEqual(result.data.feedback, feedback);
    assert.equal(actualRequest.headers.Authorization, 'Bearer sk-validtestkey123');
    assert.equal(JSON.parse(actualRequest.body).store, false);
    assert.equal((await send(port, '/api/settings', { method: 'DELETE' })).status, 200);
    assert.equal((await send(port, '/api/settings')).data.configured, false);
  } finally { await new Promise((resolve) => app.close(resolve)); await rm(dir, { recursive: true, force: true }); }
});
