import assert from 'node:assert/strict';
import test from 'node:test';
import { addGameStateStroke, duplicateGameState, eraseGameStateStrokes, mapTransitions, updateGameStateNote, updateGameStatePlayers, updateGameStateUtilities } from '../client/src/flow/graph.js';
import { dragPosition, erasedStrokeIds, mapRadius, pointerPosition, utilitySize } from '../client/src/flow/map-position.js';
import { validateGraph } from '../shared/contracts.js';
import { fixtureStrategy } from '../shared/fixtures.js';

test('pointer positions use the displayed image bounds at different sizes', () => {
  const first = pointerPosition({ clientX: 130, clientY: 120 }, { left: 30, top: 70, width: 400, height: 200 });
  const resized = pointerPosition({ clientX: 100, clientY: 105 }, { left: 50, top: 80, width: 200, height: 100 });

  assert.deepEqual(first, { x: 0.25, y: 0.25 });
  assert.deepEqual(resized, first);
});

test('dragging keeps the initial pointer offset and clamps the marker to the image', () => {
  const offset = { x: 0.125, y: 0.25 };
  assert.deepEqual(dragPosition({ x: 0.5, y: 0.75 }, offset), { x: 0.375, y: 0.5 });
  assert.deepEqual(dragPosition({ x: -0.5, y: 1.5 }, offset), { x: 0, y: 1 });
});

test('updating one game state leaves the same player ID in another state untouched', () => {
  const { graph } = fixtureStrategy;
  const selected = graph.nodes[0];
  const other = graph.nodes[1];
  assert.equal(selected.players[0].id, other.players[0].id);

  const updated = updateGameStatePlayers(graph, selected.id, ([first, ...remaining]) => [
    { ...first, label: 'Entry', x: 0.4, y: 0.2 }, ...remaining,
  ]);

  assert.equal(updated.nodes[0].players[0].label, 'Entry');
  assert.equal(updated.nodes[1], other);
  assert.equal(updated.edges, graph.edges);
  assert.deepEqual(validateGraph(updated), []);
});

test('drawings are scoped to one state and duplicated as independent points', () => {
  const { graph } = fixtureStrategy;
  const stroke = { id: 'route', color: 'red', weight: 12, points: [{ x: 0.2, y: 0.3 }, { x: 1, y: 0 }] };
  const annotated = addGameStateStroke(graph, 'opening', stroke);
  const duplicated = duplicateGameState(annotated, 'opening', 'copy', { x: 0, y: 200 });
  assert.equal(duplicated.nodes[1], graph.nodes[1]);
  assert.deepEqual(duplicated.nodes.at(-1).strokes, [stroke]);
  assert.notEqual(duplicated.nodes.at(-1).strokes[0].points[0], stroke.points[0]);
  assert.deepEqual(validateGraph(duplicated), []);

  const invalid = addGameStateStroke(annotated, 'opening', { ...stroke, id: 'invalid', weight: 99, points: [{ x: 1.1, y: 0 }] });
  assert.deepEqual(validateGraph(invalid).map(({ path }) => path), [
    'graph.nodes.0.strokes.1.weight', 'graph.nodes.0.strokes.1.points.0',
  ]);
});

test('the eraser finds strokes and dots along a sweep and changes only the active game state', () => {
  const strokes = [
    { id: 'line', color: 'green', weight: 4, points: [{ x: 0.2, y: 0.3 }, { x: 0.2, y: 0.8 }] },
    { id: 'dot', color: 'red', weight: 15, points: [{ x: 0.6, y: 0.51 }] },
    { id: 'untouched', color: 'blue', weight: 10, points: [{ x: 0.6, y: 0.2 }] },
  ];
  const bounds = { width: 500, height: 300 };
  const ids = erasedStrokeIds(strokes, { x: 0.1, y: 0.5 }, { x: 0.9, y: 0.5 }, bounds);
  assert.deepEqual([...ids], ['line', 'dot']);
  const annotated = strokes.reduce((graph, stroke) => addGameStateStroke(graph, 'opening', stroke), fixtureStrategy.graph);
  const duplicated = duplicateGameState(annotated, 'opening', 'copy', { x: 0, y: 200 });
  const erased = eraseGameStateStrokes(duplicated, 'opening', ids);
  assert.deepEqual(erased.nodes[0].strokes, [strokes[2]]);
  assert.equal(erased.nodes[0].players, duplicated.nodes[0].players);
  assert.equal(erased.nodes.at(-1), duplicated.nodes.at(-1));
  assert.equal(eraseGameStateStrokes(erased, 'opening', ids), erased);
});

test('utility size stays circular across map aspect ratios and copies are independent', () => {
  const bounds = { width: 800, height: 400 };
  const center = { x: 0.5, y: 0.5 };
  assert.ok(Math.abs(mapRadius({ x: 0.6, y: 0.5 }, center, bounds) - mapRadius({ x: 0.5, y: 0.7 }, center, bounds)) < 1e-9);
  assert.equal(utilitySize(0), 0.035);
  assert.equal(utilitySize(0.8), 0.5);
  const smoke = { id: 'smoke', type: 'smoke', ...center, size: 0.15 };
  const annotated = updateGameStateUtilities(fixtureStrategy.graph, 'opening', () => [smoke]);
  const copied = duplicateGameState(annotated, 'opening', 'copy', { x: 0, y: 200 });
  assert.deepEqual(copied.nodes.at(-1).utilities, [smoke]);
  assert.notEqual(copied.nodes.at(-1).utilities[0], smoke);
  assert.deepEqual(validateGraph(copied), []);
  const invalid = updateGameStateUtilities(annotated, 'opening', () => [{ ...smoke, type: 'missing', size: 0 }]);
  assert.deepEqual(validateGraph(invalid).map(({ path }) => path), ['graph.nodes.0.utilities.0.type', 'graph.nodes.0.utilities.0.size']);
});

test('map notes belong to their game state and transitions follow each edge direction', () => {
  const { graph } = fixtureStrategy;
  const noted = updateGameStateNote(graph, 'opening', 'First line\nSecond line');
  assert.equal(noted.nodes[0].note, 'First line\nSecond line');
  assert.equal(noted.nodes[1], graph.nodes[1]);
  assert.deepEqual(validateGraph(noted), []);
  assert.equal(updateGameStateNote(noted, 'opening', noted.nodes[0].note), noted);

  const edges = [...graph.edges, { id: 'parallel', sourceNodeId: 'opening', targetNodeId: 'advance', condition: 'Continue' }];
  assert.deepEqual(mapTransitions(edges, 'opening').outgoing.map(({ id, nodeId }) => [id, nodeId]), [
    ['mid-clear', 'advance'], ['mid-contested', 'reset'], ['parallel', 'advance'],
  ]);
  assert.deepEqual(mapTransitions(edges, 'advance').incoming.map(({ nodeId }) => nodeId), ['opening', 'opening']);
  assert.deepEqual(mapTransitions(edges, 'opening').incoming, []);
});
