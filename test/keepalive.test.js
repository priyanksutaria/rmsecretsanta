import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { keepAwake } from '../server/keepalive.js';

test('visits its own health page, and stops after the end date', async (t) => {
  const hits = [];
  const server = http.createServer((q, r) => (hits.push(q.url), r.end('ok'))).listen(0);
  await new Promise((r) => server.once('listening', r));
  const url = `http://localhost:${server.address().port}/`;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const on = keepAwake({ url, everyMs: 30 });
  t.after(() => (clearInterval(on), server.closeAllConnections(), server.close()));
  await wait(250);
  clearInterval(on);
  await wait(50);
  assert.ok(hits.length >= 2 && hits.every((h) => h === '/api/health'));
  const before = hits.length;
  keepAwake({ url, until: '2020-01-01', everyMs: 30 });
  await wait(150);
  assert.equal(hits.length, before);
  assert.equal(keepAwake({}), null);
});
