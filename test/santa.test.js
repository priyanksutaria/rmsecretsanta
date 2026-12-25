import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createApp } from '../server/app.js';
import { draw } from '../server/draw.js';
import { openStore } from '../server/store.js';

test('draw: one gift each, nobody draws themselves, no swaps', () => {
  for (const n of [3, 4, 5, 17, 60]) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    for (let k = 0; k < 300; k++) {
      const m = draw(ids);
      assert.equal(new Set(m.values()).size, n);
      for (const [a, b] of m) {
        assert.notEqual(a, b);
        assert.notEqual(m.get(b), a);
      }
    }
  }
  assert.throws(() => draw(['a', 'b']));
});

test('full flow over HTTP', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'santa-'));
  const file = path.join(dir, 'state.json');
  const store = await openStore({ file });
  const server = createApp({ store, adminPassword: 'pw', eventLabel: 'Sunday' }).listen(0);
  await new Promise((r) => server.once('listening', r));
  t.after(async () => {
    server.close();
    await rm(dir, { recursive: true });
  });
  const call = async (method, url, { token, body } = {}) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${url}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, data: await r.json() };
  };
  const join = (name) => call('POST', '/join', { body: { name } });

  const names = ['Asha', 'Ravi', 'મીરા', 'Zoya K'];
  const tokens = [];
  // All at once: none may be lost.
  for (const r of await Promise.all(names.map(join))) {
    assert.equal(r.status, 201);
    tokens.push(r.data.token);
  }
  assert.equal((await join(' asha ')).status, 409);
  assert.equal((await join('   ')).status, 400);
  assert.equal((await join('x'.repeat(25))).status, 400);
  assert.equal((await call('POST', '/open', { token: tokens[0] })).status, 409);
  assert.equal((await call('POST', '/admin/start', { token: 'nope', body: { count: 4 } })).status, 401);
  assert.equal((await call('POST', '/admin/start', { token: tokens[0], body: { count: 4 } })).status, 401);
  assert.equal((await call('POST', '/admin/start', { token: 'pw', body: { count: 3 } })).status, 409);
  assert.equal((await call('PATCH', '/me', { token: tokens[1], body: { name: 'Ravi S' } })).status, 200);
  assert.equal((await call('POST', '/admin/start', { token: 'pw', body: { count: 4 } })).status, 200);
  assert.equal((await join('Late')).status, 409);

  const got = [];
  for (const token of tokens) {
    const a = await call('POST', '/open', { token });
    const b = await call('POST', '/open', { token });
    assert.equal(a.data.givesTo, b.data.givesTo);
    got.push(a.data.givesTo);
  }
  assert.deepEqual([...got].sort(), ['Asha', 'Ravi S', 'મીરા', 'Zoya K'].sort());
  assert.equal((await call('POST', '/open', {})).status, 401);

  // The public state must never leak tokens or pairs.
  const pub = JSON.stringify((await call('GET', '/state', { token: tokens[0] })).data);
  assert.ok(!pub.includes('givesTo') && !tokens.some((x) => pub.includes(x)));

  // A restart keeps the draw.
  assert.deepEqual((await openStore({ file })).get(), store.get());
  assert.equal((await call('POST', '/admin/reopen', { token: 'pw' })).status, 200);
  assert.equal((await call('GET', '/state')).data.phase, 'open');
});
