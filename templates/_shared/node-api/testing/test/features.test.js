import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

test('GET / lists enabled features', async () => {
  const server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  const { port } = server.address();
  const body = await (await fetch(`http://127.0.0.1:${port}/`)).json();
  assert.equal(body.template, '@@TEMPLATE@@');
  assert.ok(Array.isArray(body.features));
  server.close();
});
