import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyGraph, validateCreateStrategy, validateGraph, validateUpdateStrategy } from '../shared/contracts.js';
import { fixtureStrategy } from '../shared/fixtures.js';

test('the shared fixture has a valid branch and distinct positions for the same player', () => {
  const { graph } = fixtureStrategy;
  assert.deepEqual(validateGraph(graph), []);
  assert.equal(new Set(graph.edges.map((edge) => edge.sourceNodeId)).size, 1);
  assert.equal(new Set(graph.edges.map((edge) => edge.targetNodeId)).size, 2);

  const [opening, advance] = graph.nodes;
  assert.equal(opening.players[0].id, advance.players[0].id);
  assert.notEqual(opening.players[0].x, advance.players[0].x);
  assert.notEqual(opening.players[0].y, advance.players[0].y);
});

test('graph validation rejects duplicate IDs, invalid coordinates, and missing endpoints', () => {
  const graph = structuredClone(fixtureStrategy.graph);
  graph.nodes[1].id = graph.nodes[0].id;
  graph.nodes[0].x = Infinity;
  graph.nodes[0].players[0].y = 1.1;

  assert.deepEqual(validateGraph(graph).map(({ path }) => path), [
    'graph.nodes.0.x', 'graph.nodes.0.players.0.y', 'graph.nodes.1.id', 'graph.edges.0.targetNodeId',
  ]);
});

test('request validation recognizes map IDs, fixes the map on update, and requires a revision', () => {
  const { name, mapId, revision } = fixtureStrategy;
  const graph = createEmptyGraph();
  const mapIds = new Set([mapId]);

  assert.deepEqual(validateCreateStrategy({ name, mapId }, mapIds), []);
  assert.equal(validateCreateStrategy({ name, mapId: 'missing' }, mapIds)[0].path, 'mapId');
  assert.deepEqual(validateUpdateStrategy({ name, graph, expectedRevision: revision }), []);
  assert.deepEqual(validateUpdateStrategy({ name, graph, mapId }).map(({ path }) => path), [
    'expectedRevision', 'mapId',
  ]);
});
