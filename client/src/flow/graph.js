export const nodeWidth = 172;
export const nodeHeight = 64;

export function createGraphId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function duplicateGameState(graph, id, copyId, position) {
  const node = graph.nodes.find((entry) => entry.id === id);
  if (!node) return graph;

  const copy = { ...node, ...position, id: copyId, title: `${node.title} copy`,
    players: node.players.map((player) => ({ ...player })) };
  if (node.strokes) copy.strokes = node.strokes.map((stroke) => ({ ...stroke,
    points: stroke.points.map((point) => ({ ...point })) }));
  if (node.utilities) copy.utilities = node.utilities.map((utility) => ({ ...utility }));
  return { ...graph, nodes: [...graph.nodes, copy] };
}

export function updateGameStatePlayers(graph, nodeId, update) {
  return updateGameState(graph, nodeId, (node) => {
    const players = update(node.players);
    return players === node.players ? node : { ...node, players };
  });
}

export function addGameStateStroke(graph, nodeId, stroke) {
  return updateGameState(graph, nodeId, (node) => ({ ...node, strokes: [...(node.strokes ?? []), stroke] }));
}

export function updateGameStateUtilities(graph, nodeId, update) {
  return updateGameState(graph, nodeId, (node) => {
    const current = node.utilities ?? [];
    const utilities = update(current);
    return utilities === current ? node : { ...node, utilities };
  });
}

export function updateGameStateNote(graph, nodeId, note) {
  return updateGameState(graph, nodeId, (node) => (node.note ?? '') === note ? node : { ...node, note });
}

export function mapTransitions(edges, nodeId) {
  const incoming = [];
  const outgoing = [];
  for (const edge of edges) {
    if (edge.targetNodeId === nodeId) incoming.push({ ...edge, nodeId: edge.sourceNodeId });
    if (edge.sourceNodeId === nodeId) outgoing.push({ ...edge, nodeId: edge.targetNodeId });
  }
  return { incoming, outgoing };
}

export function eraseGameStateStrokes(graph, nodeId, ids) {
  return updateGameState(graph, nodeId, (node) => {
    if (!node.strokes?.length || !ids.size) return node;
    const strokes = node.strokes.filter(({ id }) => !ids.has(id));
    return strokes.length === node.strokes.length ? node : { ...node, strokes };
  });
}

function updateGameState(graph, nodeId, update) {
  const index = graph.nodes.findIndex((node) => node.id === nodeId);
  if (index === -1) return graph;

  const node = graph.nodes[index];
  const updated = update(node);
  if (updated === node) return graph;

  const nodes = [...graph.nodes];
  nodes[index] = updated;
  return { ...graph, nodes };
}

export function removeGameState(graph, id) {
  return {
    ...graph,
    nodes: graph.nodes.filter((node) => node.id !== id),
    edges: graph.edges.filter((edge) => edge.sourceNodeId !== id && edge.targetNodeId !== id),
  };
}

export function moveGameStates(graph, positions) {
  let moved = false;
  const nodes = graph.nodes.map((node) => {
    const position = positions.get(node.id);
    if (!position || (position.x === node.x && position.y === node.y)) return node;
    moved = true;
    return { ...node, x: position.x, y: position.y };
  });
  return moved ? { ...graph, nodes } : graph;
}

export function transitionLanes(edges) {
  const groups = new Map();
  for (const edge of edges) {
    const pair = JSON.stringify([edge.sourceNodeId, edge.targetNodeId].sort());
    if (!groups.has(pair)) groups.set(pair, []);
    groups.get(pair).push(edge);
  }

  const lanes = new Map();
  for (const group of groups.values()) {
    group.forEach((edge, index) => {
      const lane = edge.sourceNodeId === edge.targetNodeId ? index : index - (group.length - 1) / 2;
      lanes.set(edge.id, lane);
    });
  }
  return lanes;
}

export function transitionPath({ source, target, sourceX, sourceY, targetX, targetY, lane }) {
  const labelX = (sourceX + targetX) / 2;
  if (source === target) {
    const labelY = sourceY - 64 - lane * 42;
    const right = sourceX + 54;
    const left = targetX - 54;
    return {
      path: `M ${sourceX} ${sourceY} C ${right} ${sourceY}, ${right} ${labelY}, ${sourceX} ${labelY} L ${targetX} ${labelY} C ${left} ${labelY}, ${left} ${targetY}, ${targetX} ${targetY}`,
      labelX,
      labelY,
    };
  }

  const bend = Math.max(48, Math.abs(targetX - sourceX) * 0.42);
  const offset = lane * 58 + (targetX < sourceX ? -126 : 0);
  const path = `M ${sourceX} ${sourceY} C ${sourceX + bend} ${sourceY + offset}, ${targetX - bend} ${targetY + offset}, ${targetX} ${targetY}`;
  return { path, labelX, labelY: (sourceY + targetY) / 2 + offset * 0.75 };
}
