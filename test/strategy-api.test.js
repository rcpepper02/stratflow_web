import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openStrategyStore } from '../server/strategy-store.js';
import { createEmptyGraph } from '../shared/contracts.js';
import { fixtureStrategy } from '../shared/fixtures.js';

async function startApi(databasePath) {
  const strategyStore = openStrategyStore(databasePath);
  const server = createApp({ strategyStore }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  return {
    async request(path, method = 'GET', body) {
      const options = body === undefined ? { method } : {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      };
      const response = await fetch(`${origin}/api${path}`, options);
      const data = response.status === 204 ? undefined : await response.json();
      return { status: response.status, headers: response.headers, data };
    },
    async close() {
      const closed = once(server, 'close');
      server.close();
      await closed;
      strategyStore.close();
    },
  };
}

const { mapId, graph } = fixtureStrategy;

test('strategies on the same map round-trip across an HTTP server and database restart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'stratflow-api-'));
  const databasePath = join(directory, 'data', 'strategies.sqlite');
  let api;
  t.after(async () => {
    await api?.close();
    await rm(directory, { recursive: true, force: true });
  });

  api = await startApi(databasePath);
  const maps = await api.request('/maps');
  assert.equal(maps.status, 200);
  assert.ok(maps.data.some((map) => map.id === mapId && map.imageUrl.startsWith('/maps/')));
  assert.deepEqual((await api.request('/strategies')).data, []);

  const first = await api.request('/strategies', 'POST', { name: '  First strategy  ', mapId });
  const second = await api.request('/strategies', 'POST', { name: 'Second strategy', mapId });
  const firstPath = `/strategies/${first.data.id}`;
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(first.headers.get('location'), `/api${firstPath}`);
  assert.equal(first.data.name, 'First strategy');
  assert.equal(first.data.revision, 1);
  assert.equal(first.data.mapId, second.data.mapId);
  assert.notEqual(first.data.id, second.data.id);
  assert.deepEqual(first.data.graph, createEmptyGraph());
  assert.equal(new Date(first.data.createdAt).toISOString(), first.data.createdAt);

  const save = await api.request(firstPath, 'PUT', {
    name: 'Mid control', expectedRevision: 1, graph: { ...graph, viewport: { zoom: 2 } },
  });
  assert.equal(save.status, 200);
  assert.equal(save.data.revision, 2);
  assert.equal(save.data.createdAt, first.data.createdAt);
  assert.deepEqual(save.data.graph, graph);

  const list = await api.request('/strategies');
  assert.equal(list.status, 200);
  assert.equal(list.data.length, 2);
  assert.ok(list.data[0].updatedAt >= list.data[1].updatedAt);
  assert.deepEqual(list.data.find(({ id }) => id === save.data.id), {
    id: save.data.id, name: save.data.name, mapId, folderId: null, revision: 2,
    createdAt: save.data.createdAt, updatedAt: save.data.updatedAt,
  });

  await api.close();
  api = undefined;
  api = await startApi(databasePath);
  assert.deepEqual((await api.request(firstPath)).data, save.data);
  assert.equal((await api.request(firstPath, 'DELETE')).status, 204);
  assert.equal((await api.request(firstPath)).status, 404);
  assert.deepEqual((await api.request(`/strategies/${second.data.id}`)).data, second.data);
});

test('a version-one database gains nested folders while moves and graph revisions stay independent', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'stratflow-folders-'));
  const path = join(directory, 'strategies.sqlite');
  const migration = await readFile(new URL('../server/migrations/001-create-strategies.sql', import.meta.url), 'utf8');
  const db = new DatabaseSync(path);
  try {
    db.exec(migration);
    db.exec('PRAGMA user_version = 1');
    db.prepare('INSERT INTO strategies VALUES (?, ?, ?, ?, ?, ?, ?)').run('existing', 'Existing strategy', mapId, 1,
      fixtureStrategy.createdAt, fixtureStrategy.updatedAt, JSON.stringify(graph));
  } finally {
    db.close();
  }

  let api = await startApi(path);
  t.after(async () => {
    await api?.close();
    await rm(directory, { recursive: true, force: true });
  });
  const original = (await api.request('/strategies/existing')).data;
  assert.equal(original.folderId, null);
  assert.deepEqual(original.graph, graph);
  const folder = await api.request('/folders', 'POST', { name: 'Practice' });
  assert.equal(folder.status, 201);
  assert.equal((await api.request('/folders', 'POST', { name: 'practice' })).status, 409);
  const nested = await api.request('/folders', 'POST', { name: 'Openers', parentId: folder.data.id });
  assert.equal(nested.status, 201);
  assert.equal(nested.data.parentId, folder.data.id);
  assert.equal((await api.request('/strategies/existing/folder', 'PATCH', { folderId: 'missing' })).status, 400);
  const moved = await api.request('/strategies/existing/folder', 'PATCH', { folderId: nested.data.id });
  assert.equal(moved.status, 200);
  assert.equal(moved.data.revision, original.revision);
  const colored = structuredClone(graph);
  const annotation = { id: 'route', color: 'blue', weight: 10, points: [{ x: 0.2, y: 0.4 }, { x: 0.6, y: 0.8 }] };
  colored.nodes[0].players[0] = { id: 'player-1', color: 'red', x: 0.22, y: 0.68 };
  colored.nodes[0].strokes = [annotation];
  const smoke = { id: 'mid-smoke', type: 'smoke', size: 0.16, x: 0.4, y: 0.4 };
  colored.nodes[0].utilities = [smoke];
  colored.nodes[0].note = 'Hold this position.\nWait for the signal.';
  const saved = await api.request('/strategies/existing', 'PUT', { name: original.name, expectedRevision: original.revision, graph: colored });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.folderId, nested.data.id);

  await api.close();
  api = undefined;
  api = await startApi(path);
  assert.deepEqual((await api.request('/folders')).data, [nested.data, folder.data]);
  assert.deepEqual((await api.request('/strategies/existing')).data, saved.data);
  assert.deepEqual(saved.data.graph.nodes[0].players[0], colored.nodes[0].players[0]);
  assert.deepEqual(saved.data.graph.nodes[0].strokes, [annotation]);
  assert.deepEqual(saved.data.graph.nodes[0].utilities, [smoke]);
  assert.equal(saved.data.graph.nodes[0].note, colored.nodes[0].note);
  const root = await api.request('/strategies/existing/folder', 'PATCH', { folderId: null });
  assert.equal(root.data.folderId, null);
});

test('the API rejects invalid strategy requests and reports missing strategies', async (t) => {
  const api = await startApi(':memory:');
  t.after(() => api.close());

  const unknownMap = await api.request('/strategies', 'POST', { name: 'Example', mapId: 'unknown' });
  assert.equal(unknownMap.status, 400);
  assert.equal(unknownMap.data.error.code, 'INVALID_REQUEST');
  assert.equal(unknownMap.data.error.issues[0].path, 'mapId');
  assert.equal((await api.request('/strategies', 'POST', '{')).status, 400);

  const { data: created } = await api.request('/strategies', 'POST', { name: 'Example', mapId });
  const path = `/strategies/${created.id}`;
  const invalid = structuredClone(graph);
  invalid.nodes[0].players[0].y = 2;
  invalid.edges[0].targetNodeId = 'absent';
  const rejected = await api.request(path, 'PUT', { name: created.name, expectedRevision: 1, graph: invalid });
  assert.equal(rejected.status, 400);
  assert.deepEqual(rejected.data.error.issues.map(({ path }) => path), [
    'graph.nodes.0.players.0.y', 'graph.edges.0.targetNodeId',
  ]);
  assert.deepEqual((await api.request(path)).data, created);

  const missing = '/strategies/missing';
  for (const response of [
    await api.request(missing),
    await api.request(missing, 'PUT', { name: 'Example', expectedRevision: 1, graph }),
    await api.request(missing, 'DELETE'),
  ]) {
    assert.equal(response.status, 404);
    assert.equal(response.data.error.code, 'NOT_FOUND');
  }
});

test('only one save can claim a revision across separate SQLite connections', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'stratflow-conflict-'));
  const databasePath = join(directory, 'strategies.sqlite');
  const servers = [];
  t.after(async () => {
    await Promise.all(servers.map((api) => api.close()));
    await rm(directory, { recursive: true, force: true });
  });
  servers.push(await startApi(databasePath));
  servers.push(await startApi(databasePath));

  const { data: created } = await servers[0].request('/strategies', 'POST', { name: 'Example', mapId });
  const path = `/strategies/${created.id}`;
  const responses = await Promise.all(servers.map((api, index) => (
    api.request(path, 'PUT', { name: `Save ${index}`, expectedRevision: 1, graph })
  )));

  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  const winner = responses.find(({ status }) => status === 200);
  const loser = responses.find(({ status }) => status === 409);
  assert.equal(loser.data.error.code, 'REVISION_CONFLICT');
  assert.equal(winner.data.revision, 2);
  assert.deepEqual((await servers[1].request(path)).data, winner.data);
});
