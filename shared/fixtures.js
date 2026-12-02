import { GRAPH_SCHEMA_VERSION } from './contracts.js';

/** @type {import('./contracts.js').Strategy} */
export const fixtureStrategy = {
  id: 'fixture-mid-control',
  name: 'Mid control',
  mapId: 'training-yard',
  folderId: null,
  revision: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  graph: {
    schemaVersion: GRAPH_SCHEMA_VERSION,
    nodes: [
      {
        id: 'opening', title: 'Opening setup', x: 0, y: 120,
        players: [
          { id: 'player-1', label: 'T1', x: 0.22, y: 0.68 },
          { id: 'player-2', label: 'T2', x: 0.31, y: 0.76 },
        ],
      },
      {
        id: 'advance', title: 'Take mid', x: 320, y: 0,
        players: [
          { id: 'player-1', label: 'T1', x: 0.49, y: 0.39 },
          { id: 'player-2', label: 'T2', x: 0.44, y: 0.55 },
        ],
      },
      { id: 'reset', title: 'Regroup', x: 320, y: 240, players: [] },
    ],
    edges: [
      { id: 'mid-clear', sourceNodeId: 'opening', targetNodeId: 'advance', condition: 'Mid is clear' },
      { id: 'mid-contested', sourceNodeId: 'opening', targetNodeId: 'reset', condition: 'Mid is contested' },
    ],
  },
};
