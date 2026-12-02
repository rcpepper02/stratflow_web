export const GRAPH_SCHEMA_VERSION = 1;
export const PLAYER_COLORS = ['green', 'orange', 'purple', 'yellow', 'blue', 'red'];
export const MIN_DRAW_WEIGHT = 1;
export const MAX_DRAW_WEIGHT = 24;
export const MAP_UTILITY_TYPES = ['smoke', 'flash', 'molotov', 'he'];
export const MIN_UTILITY_SIZE = 0.035;
export const MAX_UTILITY_SIZE = 0.5;

/** @typedef {{ id: string, name: string, imageUrl: string }} MapRecord */
/** @typedef {{ id: string, label?: string, x: number, y: number, color?: string }} PlayerMarker */
/** @typedef {{ id: string, name: string, parentId: string | null }} StrategyFolder */
/** @typedef {{ id: string, color: string, weight: number, points: { x: number, y: number }[] }} MapStroke */
/** @typedef {{ id: string, type: string, x: number, y: number, size: number }} MapUtility */
/** @typedef {{ id: string, title: string, x: number, y: number, players: PlayerMarker[], strokes?: MapStroke[], utilities?: MapUtility[], note?: string }} GameStateNode */
/** @typedef {{ id: string, sourceNodeId: string, targetNodeId: string, condition: string }} ConditionEdge */
/** @typedef {{ schemaVersion: number, nodes: GameStateNode[], edges: ConditionEdge[] }} StrategyGraph */
/** @typedef {{ id: string, name: string, mapId: string, folderId: string | null, revision: number, createdAt: string, updatedAt: string }} StrategySummary */
/** @typedef {StrategySummary & { graph: StrategyGraph }} Strategy */
/** @typedef {{ name: string, mapId: string, folderId?: string | null }} CreateStrategyRequest */
/** @typedef {{ name: string, expectedRevision: number, graph: StrategyGraph }} UpdateStrategyRequest */
/** @typedef {{ path: string, message: string }} ValidationIssue */
/** @typedef {{ error: { code: string, message: string, issues?: ValidationIssue[] } }} ApiError */

export function createEmptyGraph() {
  return { schemaVersion: GRAPH_SCHEMA_VERSION, nodes: [], edges: [] };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNormalized(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function check(issues, valid, path, message) {
  if (!valid) issues.push({ path, message });
}

function checkRecords(items, path, issues, validateRecord) {
  const ids = new Set();
  if (!Array.isArray(items)) {
    issues.push({ path, message: 'Must be an array.' });
    return ids;
  }

  for (const [index, item] of items.entries()) {
    const itemPath = `${path}.${index}`;
    if (!isRecord(item)) {
      issues.push({ path: itemPath, message: 'Must be an object.' });
      continue;
    }

    if (isText(item.id)) {
      check(issues, !ids.has(item.id), `${itemPath}.id`, 'Must be unique within this list.');
      ids.add(item.id);
    } else {
      issues.push({ path: `${itemPath}.id`, message: 'Must be a non-empty string.' });
    }

    validateRecord(item, itemPath);
  }

  return ids;
}

/** @returns {ValidationIssue[]} */
export function validateGraph(graph) {
  if (!isRecord(graph)) return [{ path: 'graph', message: 'Must be an object.' }];

  const issues = [];
  check(issues, graph.schemaVersion === GRAPH_SCHEMA_VERSION, 'graph.schemaVersion', 'Unsupported graph version.');

  const nodeIds = checkRecords(graph.nodes, 'graph.nodes', issues, (node, path) => {
    check(issues, isText(node.title), `${path}.title`, 'Must be a non-empty string.');
    check(issues, Number.isFinite(node.x), `${path}.x`, 'Must be a finite number.');
    check(issues, Number.isFinite(node.y), `${path}.y`, 'Must be a finite number.');
    check(issues, node.note === undefined || typeof node.note === 'string', `${path}.note`, 'Must be text.');

    checkRecords(node.players, `${path}.players`, issues, (player, playerPath) => {
      check(issues, player.label === undefined || isText(player.label), `${playerPath}.label`, 'Must be a non-empty string when present.');
      check(issues, isNormalized(player.x), `${playerPath}.x`, 'Must be a number from 0 to 1.');
      check(issues, isNormalized(player.y), `${playerPath}.y`, 'Must be a number from 0 to 1.');
      check(issues, player.color === undefined || PLAYER_COLORS.includes(player.color), `${playerPath}.color`, 'Must be a supported player color.');
    });

    if (node.strokes !== undefined) {
      checkRecords(node.strokes, `${path}.strokes`, issues, (stroke, strokePath) => {
        check(issues, PLAYER_COLORS.includes(stroke.color), `${strokePath}.color`, 'Must be a supported drawing color.');
        check(issues, Number.isInteger(stroke.weight) && stroke.weight >= MIN_DRAW_WEIGHT && stroke.weight <= MAX_DRAW_WEIGHT,
          `${strokePath}.weight`, `Must be an integer from ${MIN_DRAW_WEIGHT} to ${MAX_DRAW_WEIGHT}.`);
        if (!Array.isArray(stroke.points) || stroke.points.length === 0) {
          issues.push({ path: `${strokePath}.points`, message: 'Must contain at least one point.' });
          return;
        }
        stroke.points.forEach((point, index) => {
          check(issues, isRecord(point) && isNormalized(point.x) && isNormalized(point.y),
            `${strokePath}.points.${index}`, 'Point coordinates must be numbers from 0 to 1.');
        });
      });
    }

    if (node.utilities !== undefined) {
      checkRecords(node.utilities, `${path}.utilities`, issues, (utility, utilityPath) => {
        check(issues, MAP_UTILITY_TYPES.includes(utility.type), `${utilityPath}.type`, 'Must be a supported map object.');
        check(issues, isNormalized(utility.x), `${utilityPath}.x`, 'Must be a number from 0 to 1.');
        check(issues, isNormalized(utility.y), `${utilityPath}.y`, 'Must be a number from 0 to 1.');
        check(issues, Number.isFinite(utility.size) && utility.size >= MIN_UTILITY_SIZE && utility.size <= MAX_UTILITY_SIZE,
          `${utilityPath}.size`, 'Map object size is out of range.');
      });
    }
  });

  checkRecords(graph.edges, 'graph.edges', issues, (edge, path) => {
    check(issues, nodeIds.has(edge.sourceNodeId), `${path}.sourceNodeId`, 'Must refer to a node in this graph.');
    check(issues, nodeIds.has(edge.targetNodeId), `${path}.targetNodeId`, 'Must refer to a node in this graph.');
    check(issues, isText(edge.condition), `${path}.condition`, 'Must be a non-empty string.');
  });

  return issues;
}

/** @returns {ValidationIssue[]} */
export function validateCreateStrategy(input, mapIds) {
  if (!isRecord(input)) return [{ path: 'body', message: 'Must be an object.' }];

  const issues = [];
  check(issues, isText(input.name), 'name', 'Must be a non-empty string.');
  check(issues, isText(input.mapId) && mapIds.has(input.mapId), 'mapId', 'Must refer to a map in the catalog.');
  check(issues, input.folderId == null || isText(input.folderId), 'folderId', 'Must be a folder ID or null.');
  return issues;
}

export function validateCreateFolder(input) {
  if (!isRecord(input)) return [{ path: 'body', message: 'Must be an object.' }];

  const issues = [];
  check(issues, isText(input.name), 'name', 'Enter a folder name.');
  check(issues, input.parentId == null || isText(input.parentId), 'parentId', 'Must be a folder ID or null.');
  return issues;
}

export function validateMoveStrategy(input) {
  if (!isRecord(input) || (input.folderId !== null && !isText(input.folderId))) {
    return [{ path: 'folderId', message: 'Must be a folder ID or null.' }];
  }
  return [];
}

/** @returns {ValidationIssue[]} */
export function validateUpdateStrategy(input) {
  if (!isRecord(input)) return [{ path: 'body', message: 'Must be an object.' }];

  const issues = [];
  check(issues, isText(input.name), 'name', 'Must be a non-empty string.');
  check(issues, Number.isSafeInteger(input.expectedRevision) && input.expectedRevision >= 1,
    'expectedRevision', 'Must be a positive safe integer.');
  check(issues, !Object.hasOwn(input, 'mapId'), 'mapId', 'The strategy map is fixed at creation.');
  return issues.concat(validateGraph(input.graph));
}
