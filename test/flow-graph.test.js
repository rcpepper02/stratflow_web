import assert from 'node:assert/strict';
import test from 'node:test';
import { duplicateGameState, moveGameStates, removeGameState, transitionLanes, transitionPath, updateGameStatePlayers } from '../client/src/flow/graph.js';
import { validateGraph } from '../shared/contracts.js';
import { fixtureStrategy } from '../shared/fixtures.js';

test('moving a game state preserves its markers and connections in the serialized graph', () => {
  const { graph } = fixtureStrategy;
  const changed = moveGameStates(graph, new Map([['opening', { x: -82, y: 203 }]]));
  const roundTrip = JSON.parse(JSON.stringify(changed));

  assert.deepEqual(roundTrip.nodes[0], { ...graph.nodes[0], x: -82, y: 203 });
  assert.deepEqual(roundTrip.edges, graph.edges);
  assert.deepEqual(validateGraph(roundTrip), []);
});

test('a copied game state has an independent player list and no inherited transitions', () => {
  const { graph } = fixtureStrategy;
  const original = graph.nodes[0];
  const duplicated = duplicateGameState(graph, original.id, 'opening-copy', { x: 40, y: 220 });
  const copy = duplicated.nodes.at(-1);
  assert.equal(copy.title, `${original.title} copy`);
  assert.deepEqual(copy.players, original.players);
  assert.notEqual(copy.players[0], original.players[0]);
  assert.equal(duplicated.edges, graph.edges);
  const edited = updateGameStatePlayers(duplicated, copy.id, ([first, ...otherPlayers]) => [
    { ...first, color: 'blue', x: 0.7 }, ...otherPlayers,
  ]);
  assert.equal(edited.nodes[0], original);
  assert.equal(edited.nodes.at(-1).players[0].color, 'blue');
  assert.deepEqual(validateGraph(edited), []);
});

test('deleting a game state removes all incoming and outgoing transitions in the same graph', () => {
  const { graph } = fixtureStrategy;
  const returnEdge = { id: 'return', sourceNodeId: 'advance', targetNodeId: 'opening', condition: 'Reset' };
  const changed = removeGameState({ ...graph, edges: [...graph.edges, returnEdge] }, 'advance');

  assert.deepEqual(changed.nodes.map(({ id }) => id), ['opening', 'reset']);
  assert.deepEqual(changed.edges, [graph.edges[1]]);
  assert.deepEqual(validateGraph(changed), []);
});

test('parallel transitions get separate paths and label positions', () => {
  const [first] = fixtureStrategy.graph.edges;
  const alternate = { ...first, id: 'second-condition', condition: 'Smoke fades' };
  const lanes = transitionLanes([first, alternate]);
  const points = { source: 'opening', target: 'advance', sourceX: 120, sourceY: 40, targetX: 360, targetY: 40 };
  const paths = [first, alternate].map(({ id }) => transitionPath({ ...points, lane: lanes.get(id) }));

  assert.notEqual(paths[0].path, paths[1].path);
  assert.ok(Math.abs(paths[0].labelY - paths[1].labelY) > 40);
});
